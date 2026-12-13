import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { BrowserWindow, dialog, type WebContentsPrintOptions } from "electron";
import ExcelJS from "exceljs";
import {
  buildPrintPageSetup,
  injectPageSetup,
  normalizePageOrientation,
  resolveDesignHeightMm,
  resolveDesignWidthMm,
  resolvePaperSize,
  resolvePrintSheet
} from "@ready-mix/shared";
import type { AccountantReportResult } from "./appService";
import type { FleetCostReport } from "@ready-mix/domain";

const execFileAsync = promisify(execFile);

export interface PrintOptions {
  silent?: boolean;
  printBackground?: boolean;
  deviceName?: string;
  landscape?: boolean;
  orientation?: string;
  pageSize?: NonNullable<WebContentsPrintOptions["pageSize"]> | "THERMAL_80" | "THERMAL_58";
  marginMm?: number;
}

export async function printHtml(html: string, options: PrintOptions = {}): Promise<void> {
  const window = createPrintWindow();
  try {
    const requestedPaper = typeof options.pageSize === "string" ? options.pageSize : null;
    const physicalPaper = resolvePaperSize(requestedPaper) === "A5" ? await resolveDefaultPrinterPaper() : null;
    const sheet = resolvePrintSheet(requestedPaper, physicalPaper);
    const effectiveOptions: PrintOptions =
      sheet && sheet !== options.pageSize ? { ...options, pageSize: sheet as PrintOptions["pageSize"] } : options;
    const prepared = withPageSetup(html, effectiveOptions);
    await loadPrintDocument(window, prepared.html);
    const printOptions = buildElectronPrintOptions({
      ...effectiveOptions,
      landscape: prepared.setup.orientation ? prepared.setup.orientation === "landscape" : effectiveOptions.landscape
    });
    if (prepared.setup.css) {
      // A full-bleed page (margin 0) is exactly one sheet. Reserving the printer's
      // unprintable border would shrink it or push it onto a second page.
      printOptions.margins = { marginType: options.marginMm === 0 ? "none" : "printableArea" };
    }
    try {
      await executePrint(window, printOptions);
    } catch (error) {
      // A missing/offline default printer is a common workstation setup issue.
      // Fall back to the system dialog so the operator can choose an available printer.
      if (printOptions.silent === true && !printOptions.deviceName) {
        await executePrint(window, { ...printOptions, silent: false });
      } else {
        throw error;
      }
    }
  } finally {
    window.destroy();
  }
}

export async function exportHtmlToPdf(
  html: string,
  defaultFileName: string,
  options: Pick<PrintOptions, "landscape" | "orientation" | "pageSize" | "marginMm"> = {}
): Promise<string | null> {
  const target = await dialog.showSaveDialog({
    title: "حفظ PDF",
    defaultPath: defaultFileName,
    filters: [{ name: "PDF", extensions: ["pdf"] }]
  });
  if (target.canceled || !target.filePath) {
    return null;
  }

  const window = createPrintWindow();
  try {
    const prepared = withPageSetup(html, options);
    await loadPrintDocument(window, prepared.html);
    const printOptions = buildElectronPrintOptions(options);
    // Page setup CSS is authoritative when present (paper size, orientation,
    // margins). Custom margins below are in inches for printToPDF.
    const marginInches = options.marginMm !== undefined ? options.marginMm / 25.4 : undefined;
    const pdf = await window.webContents.printToPDF(
      prepared.setup.css
        ? { printBackground: true, preferCSSPageSize: true }
        : {
            printBackground: true,
            pageSize: printOptions.pageSize ?? "A4",
            landscape: printOptions.landscape ?? false,
            margins:
              marginInches !== undefined
                ? { marginType: "custom", top: marginInches, bottom: marginInches, left: marginInches, right: marginInches }
                : { marginType: "default" }
          }
    );
    await writeFile(target.filePath, pdf);
    return target.filePath;
  } finally {
    window.destroy();
  }
}

interface PreparedPrintDocument {
  html: string;
  setup: ReturnType<typeof buildPrintPageSetup>;
}

function withPageSetup(html: string, options: PrintOptions): PreparedPrintDocument {
  const setup = buildPrintPageSetup(
    {
      paperSize: typeof options.pageSize === "string" ? options.pageSize : null,
      orientation: options.orientation ?? (options.landscape === undefined ? null : options.landscape ? "landscape" : "portrait"),
      marginMm: options.marginMm
    },
    resolveDesignWidthMm(html),
    resolveDesignHeightMm(html)
  );
  return { html: injectPageSetup(html, setup.css), setup };
}

export function buildElectronPrintOptions(options: PrintOptions = {}): WebContentsPrintOptions {
  const printOptions: WebContentsPrintOptions = {
    silent: options.silent === true,
    printBackground: options.printBackground !== false,
    deviceName: options.deviceName || undefined,
    landscape: options.landscape ?? normalizePageOrientation(options.orientation) === "landscape"
  };

  if (options.pageSize === "THERMAL_80") {
    printOptions.pageSize = { width: 80000, height: 220000 };
  } else if (options.pageSize === "THERMAL_58") {
    printOptions.pageSize = { width: 58000, height: 220000 };
  } else if (options.pageSize) {
    printOptions.pageSize = options.pageSize;
  }

  if (options.marginMm !== undefined) {
    const marginPixels = Math.max(0, Math.round(options.marginMm * (96 / 25.4)));
    printOptions.margins = {
      marginType: "custom",
      top: marginPixels,
      bottom: marginPixels,
      left: marginPixels,
      right: marginPixels
    };
  } else {
    printOptions.margins = { marginType: "default" };
  }

  return printOptions;
}

function createPrintWindow(): BrowserWindow {
  const window = new BrowserWindow({
    show: false,
    width: 1024,
    height: 768,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  return window;
}

const DEFAULT_PAPER_TTL_MS = 300_000;
let defaultPaperCache: { value: Promise<string | null>; readAt: number } | null = null;

/** Paper configured in the workstation's default printer. */
function resolveDefaultPrinterPaper(): Promise<string | null> {
  if (process.platform !== "win32") {
    return Promise.resolve(null);
  }
  if (!defaultPaperCache || Date.now() - defaultPaperCache.readAt > DEFAULT_PAPER_TTL_MS) {
    defaultPaperCache = { value: queryDefaultPrinterPaper(), readAt: Date.now() };
  }
  return defaultPaperCache.value;
}

async function queryDefaultPrinterPaper(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        '$p=(Get-CimInstance Win32_Printer -Filter "Default=TRUE").Name; if($p){(Get-PrintConfiguration -PrinterName $p).PaperSize}'
      ],
      { timeout: 8000, windowsHide: true }
    );
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Loaded from a temporary file rather than a data: URL, which Chromium rejects above
 * 2MB (an uploaded company logo is enough). Scripts in the document stay disabled.
 */
async function loadPrintDocument(window: BrowserWindow, html: string): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "talabat-print-"));
  try {
    const file = join(directory, "document.html");
    const policy = `<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`;
    const guarded = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (head) => head + policy) : policy + html;
    await writeFile(file, `\uFEFF${guarded.trimStart()}`, "utf8");
    await window.loadFile(file);
    await waitForAssets(window);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function waitForAssets(window: BrowserWindow): Promise<void> {
  await window.webContents.executeJavaScript(`
    Promise.race([
      Promise.all([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        Promise.all(Array.from(document.images).map((image) => image.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              image.addEventListener('load', resolve, { once: true });
              image.addEventListener('error', resolve, { once: true });
            })))
      ]),
      new Promise((resolve) => setTimeout(resolve, 3000))
    ])
  `);
  await new Promise<void>((resolve) => setTimeout(resolve, 50));
}

async function executePrint(window: BrowserWindow, options: WebContentsPrintOptions): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    window.webContents.print(options, (success, failureReason) => {
      if (success) {
        resolve();
      } else {
        reject(new Error(failureReason || "تعذرت الطباعة. تحقق من الطابعة الافتراضية أو اختر طابعة أخرى."));
      }
    });
  });
}

export async function exportAccountantReportToExcel(report: AccountantReportResult): Promise<string | null> {
  const target = await dialog.showSaveDialog({
    title: "تصدير Excel",
    defaultPath: "accountant-report.xlsx",
    filters: [{ name: "Excel", extensions: ["xlsx"] }]
  });
  if (target.canceled || !target.filePath) {
    return null;
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Ready Mix ERP";
  workbook.created = new Date();

  const ordersSheet = workbook.addWorksheet("الطلبيات");
  ordersSheet.columns = [
    { header: "الرقم", key: "rowNo", width: 8 },
    { header: "الزبون", key: "customerName", width: 28 },
    { header: "الكمية م3", key: "deliveredQuantityM3", width: 14 },
    { header: "العيار", key: "concreteGradeName", width: 12 },
    { header: "نوع الصب", key: "pumpType", width: 16 },
    { header: "المشروع", key: "projectArea", width: 20 },
    { header: "العنوان", key: "projectAddress", width: 28 },
    { header: "المندوب", key: "delegateName", width: 20 },
    { header: "مصروف الإسمنت كغ", key: "cementConsumptionKg", width: 20 }
  ];
  report.orders.forEach((order, index) => {
    ordersSheet.addRow({
      ...order,
      rowNo: index + 1
    });
  });

  const purchasesSheet = workbook.addWorksheet("مشتريات الإسمنت");
  purchasesSheet.columns = [
    { header: "Invoice No", key: "invoiceNo", width: 16 },
    { header: "Date", key: "purchaseDate", width: 16 },
    { header: "Quantity", key: "quantityKg", width: 16 },
    { header: "Supplier", key: "supplierName", width: 28 }
  ];
  for (const purchase of report.cementPurchases) {
    purchasesSheet.addRow(purchase);
  }

  const totalsSheet = workbook.addWorksheet("الإجماليات");
  totalsSheet.columns = [
    { header: "Label", key: "label", width: 28 },
    { header: "Value", key: "value", width: 20 }
  ];
  totalsSheet.addRows([
    { label: "Total Quantities", value: report.totals.deliveredQuantityM3 },
    { label: "Total Cement Consumption", value: report.totals.cementConsumptionKg },
    { label: "Total Checks", value: report.totals.cementPurchasesQuantityKg },
    { label: "Cement Balance", value: report.cementBalanceKg }
  ]);

  if (report.fleetCosts) {
    const fleetSheet = workbook.addWorksheet("تكاليف الأسطول");
    fleetSheet.columns = [
      { header: "البند", key: "label", width: 28 },
      { header: "القيمة", key: "value", width: 20 }
    ];
    fleetSheet.addRows([
      { label: "تكلفة الوقود", value: report.fleetCosts.fuelCost },
      { label: "تكلفة الصيانة", value: report.fleetCosts.maintenanceCost },
      { label: "تكلفة القطع", value: report.fleetCosts.partsCost },
      { label: "إجمالي تكاليف الأسطول", value: report.fleetCosts.totalCost },
      { label: "المسافة كم", value: report.fleetCosts.totalDistanceKm },
      { label: "اللترات", value: report.fleetCosts.litersFilled }
    ]);
  }

  await workbook.xlsx.writeFile(target.filePath);
  return target.filePath;
}

export async function exportFleetCostReportToExcel(report: FleetCostReport): Promise<string | null> {
  const target = await dialog.showSaveDialog({
    title: "تصدير تكاليف الأسطول",
    defaultPath: "fleet-cost-report.xlsx",
    filters: [{ name: "Excel", extensions: ["xlsx"] }]
  });
  if (target.canceled || !target.filePath) {
    return null;
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Ready Mix ERP";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("الإجماليات");
  summary.columns = [
    { header: "البند", key: "label", width: 28 },
    { header: "القيمة", key: "value", width: 20 }
  ];
  summary.addRows([
    { label: "من تاريخ", value: report.fromDate },
    { label: "إلى تاريخ", value: report.toDate },
    { label: "عدد السيارات", value: report.totals.vehicleCount },
    { label: "تكلفة الوقود", value: report.totals.fuelCost },
    { label: "تكلفة الصيانة", value: report.totals.maintenanceCost },
    { label: "تكلفة القطع", value: report.totals.partsCost },
    { label: "إجمالي التكاليف", value: report.totals.totalCost },
    { label: "المسافة كم", value: report.totals.totalDistanceKm },
    { label: "اللترات", value: report.totals.litersFilled },
    { label: "لتر/100 كم", value: report.totals.litersPer100Km ?? "-" },
    { label: "تكلفة الوقود/كم", value: report.totals.costPerKm ?? "-" }
  ]);

  const byVehicle = workbook.addWorksheet("حسب السيارة");
  byVehicle.columns = [
    { header: "رقم السيارة", key: "vehicleNo", width: 14 },
    { header: "اللوحة", key: "plateNo", width: 18 },
    { header: "النوع", key: "vehicleType", width: 12 },
    { header: "الوقود", key: "fuelCost", width: 14 },
    { header: "الصيانة", key: "maintenanceCost", width: 14 },
    { header: "القطع", key: "partsCost", width: 14 },
    { header: "الإجمالي", key: "totalCost", width: 14 },
    { header: "المسافة كم", key: "totalDistanceKm", width: 14 },
    { header: "لتر/100 كم", key: "litersPer100Km", width: 14 },
    { header: "تكلفة/كم", key: "costPerKm", width: 14 }
  ];
  report.byVehicle.forEach((row) => {
    byVehicle.addRow({ ...row, litersPer100Km: row.litersPer100Km ?? "-", costPerKm: row.costPerKm ?? "-" });
  });

  const byType = workbook.addWorksheet("حسب النوع");
  byType.columns = [
    { header: "النوع", key: "vehicleType", width: 14 },
    { header: "عدد السيارات", key: "vehicleCount", width: 14 },
    { header: "الوقود", key: "fuelCost", width: 14 },
    { header: "الصيانة", key: "maintenanceCost", width: 14 },
    { header: "القطع", key: "partsCost", width: 14 },
    { header: "الإجمالي", key: "totalCost", width: 14 }
  ];
  report.byType.forEach((row) => byType.addRow(row));

  const byMonth = workbook.addWorksheet("حسب الشهر");
  byMonth.columns = [
    { header: "الشهر", key: "key", width: 14 },
    { header: "الوقود", key: "fuelCost", width: 14 },
    { header: "الصيانة", key: "maintenanceCost", width: 14 },
    { header: "القطع", key: "partsCost", width: 14 },
    { header: "الإجمالي", key: "totalCost", width: 14 }
  ];
  report.byMonth.forEach((row) => byMonth.addRow(row));

  await workbook.xlsx.writeFile(target.filePath);
  return target.filePath;
}

export function buildAccountantReportHtml(
  report: AccountantReportResult,
  fromDate: string,
  toDate: string,
  orientation: "portrait" | "landscape" = "portrait"
): string {
  const reportDate = fromDate === toDate ? fromDate : `${fromDate} - ${toDate}`;
  const isPortrait = orientation === "portrait";

  const orderRows = report.orders
    .map(
      (order, index) => `
        <tr>
          <td style="font-weight: 800;">${index + 1}</td>
          <td style="text-align: right; padding-right: 6px; font-weight: 600;">${escapeHtml(order.customerName)}</td>
          <td style="font-weight: 800; color: #0f2f60;">${formatNumber(order.deliveredQuantityM3)}</td>
          <td>${escapeHtml(order.concreteGradeName)}</td>
          <td>${escapeHtml(order.pumpType || "-")}</td>
          <td style="text-align: right; padding-right: 6px;">${escapeHtml(order.projectName || "-")}</td>
          <td style="text-align: right; padding-right: 6px;">${escapeHtml(order.projectAddress || order.projectArea || "-")}</td>
          <td>${escapeHtml(order.delegateName || "-")}</td>
          <td style="font-weight: 800; color: #0b3b82;">${formatNumber(order.cementConsumptionKg)}</td>
        </tr>`
    )
    .join("");

  const purchaseRows = report.cementPurchases
    .map(
      (purchase) => `
        <tr>
          <td>${escapeHtml(purchase.invoiceNo)}</td>
          <td>${purchase.purchaseDate}</td>
          <td style="font-weight: 800;">${formatNumber(purchase.quantityKg)}</td>
          <td>${escapeHtml(purchase.supplierName)}</td>
        </tr>`
    )
    .join("");

  return `
    <!doctype html>
    <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <title>تقرير الإنتاج المرحّل</title>
        <style>
          @page {
            size: A4 ${orientation};
            margin: ${isPortrait ? "10mm 8mm 10mm 8mm" : "8mm 8mm 8mm 8mm"};
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            background: #ffffff;
            color: #0f172a;
            direction: rtl;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, Tahoma, sans-serif;
            font-size: ${isPortrait ? "12px" : "12.5px"};
            line-height: 1.4;
          }
          .paper {
            width: 100%;
            min-height: ${isPortrait ? "272mm" : "190mm"};
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            margin: 0 auto;
            padding: 0;
            box-sizing: border-box;
          }
          .top-content {
            flex: 1 0 auto;
            display: flex;
            flex-direction: column;
          }
          .header {
            display: grid;
            grid-template-columns: 1fr auto 1fr;
            align-items: center;
            border-bottom: 2.5px solid #0f172a;
            padding-bottom: ${isPortrait ? "8px" : "6px"};
            margin-bottom: ${isPortrait ? "12px" : "10px"};
            gap: 12px;
          }
          .company {
            text-align: right;
            line-height: 1.4;
          }
          .company-name {
            font-size: ${isPortrait ? "16px" : "17px"};
            font-weight: 900;
            color: #0b3b82;
            margin-bottom: 3px;
          }
          .report-badge {
            font-size: ${isPortrait ? "11.5px" : "12px"};
            font-weight: 700;
            color: #475569;
          }
          .header-center {
            text-align: center;
          }
          .report-main-title {
            font-size: ${isPortrait ? "20px" : "22px"};
            font-weight: 900;
            color: #0f172a;
            margin: 0 0 4px 0;
            letter-spacing: -0.3px;
          }
          .report-date {
            font-size: ${isPortrait ? "13px" : "13.5px"};
            font-weight: 700;
            color: #1e293b;
            background: #f1f5f9;
            display: inline-block;
            padding: 2px 12px;
            border-radius: 4px;
            border: 1px solid #cbd5e1;
          }
          .header-left {
            text-align: left;
            direction: ltr;
          }
          .brand-logo {
            height: ${isPortrait ? "18mm" : "16mm"};
            max-width: 45mm;
            object-fit: contain;
          }
          table.orders-table {
            width: 100%;
            border-collapse: collapse;
            text-align: center;
            font-size: ${isPortrait ? "12px" : "12.5px"};
            table-layout: fixed;
            page-break-inside: auto;
            margin-bottom: ${isPortrait ? "14px" : "12px"};
          }
          thead {
            display: table-header-group;
          }
          tr {
            page-break-inside: avoid;
          }
          table.orders-table th, table.orders-table td {
            border: 1.5px solid #334155;
            padding: ${isPortrait ? "9px 4px" : "8px 5px"};
            vertical-align: middle;
            word-break: break-word;
            overflow-wrap: break-word;
          }
          table.orders-table th {
            background-color: #e2e8f0;
            color: #0f2f60;
            font-weight: 900;
            font-size: ${isPortrait ? "12px" : "13px"};
          }
          .bottom {
            display: grid;
            grid-template-columns: ${isPortrait ? "1fr 1fr" : "1.15fr 1fr"};
            gap: ${isPortrait ? "16px" : "24px"};
            margin-top: ${isPortrait ? "10px" : "8px"};
            align-items: start;
            page-break-inside: avoid;
          }
          .bottom-table {
            width: 100%;
            border-collapse: collapse;
            text-align: center;
            font-size: ${isPortrait ? "11px" : "12px"};
            table-layout: fixed;
          }
          .bottom-table th, .bottom-table td {
            border: 1px solid #475569;
            padding: ${isPortrait ? "7px 4px" : "7px 6px"};
            vertical-align: middle;
          }
          .bottom-table th {
            background-color: #f1f5f9;
            color: #0f2f60;
            font-weight: 800;
          }
          .summary {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: ${isPortrait ? "8px" : "8px 12px"};
            text-align: center;
          }
          .summary-card {
            border: 1.5px solid #94a3b8;
            border-radius: 6px;
            padding: ${isPortrait ? "8px 6px" : "8px 10px"};
            background: #f8fafc;
          }
          .summary-label {
            font-size: ${isPortrait ? "11px" : "11.5px"};
            font-weight: 700;
            color: #475569;
            margin-bottom: 3px;
          }
          .summary-value {
            font-size: ${isPortrait ? "17px" : "18px"};
            font-weight: 900;
            color: #0b3b82;
          }
          .signatures {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: ${isPortrait ? "60px" : "80px"};
            margin-top: auto;
            padding-top: ${isPortrait ? "28px" : "20px"};
            padding-bottom: 6px;
            page-break-inside: avoid;
          }
          .signature-box {
            border-top: 2px solid #0f172a;
            padding-top: 8px;
            text-align: center;
            font-size: ${isPortrait ? "13px" : "13.5px"};
            font-weight: 800;
            color: #0f172a;
          }
        </style>
      </head>
      <body>
        <div class="paper">
          <div class="top-content">
            <div class="header">
              <div class="company">
                <div class="company-name">${escapeHtml(report.companyNameAr)}</div>
                <div class="report-badge">إدارة وتشغيل الخرسانة الجاهزة</div>
              </div>
              <div class="header-center">
                <h1 class="report-main-title">تقرير الإنتاج المرحّل</h1>
                <div class="report-date">${reportDate}</div>
              </div>
              <div class="header-left">
                ${report.companyLogo ? `<img class="brand-logo" src="${escapeHtml(report.companyLogo)}" alt="الشعار" />` : `<div></div>`}
              </div>
            </div>
            <table class="orders-table">
              <thead>
                <tr>
                  <th style="width: ${isPortrait ? "5%" : "4%"};">الرقم</th>
                  <th style="width: ${isPortrait ? "20%" : "21%"};">اسم الزبون</th>
                  <th style="width: ${isPortrait ? "9%" : "8%"};">الكمية م3</th>
                  <th style="width: 12%;">العيار</th>
                  <th style="width: 10%;">نوع الصب</th>
                  <th style="width: ${isPortrait ? "16%" : "18%"};">المشروع</th>
                  <th style="width: ${isPortrait ? "12%" : "13%"};">العنوان</th>
                  <th style="width: ${isPortrait ? "8%" : "7%"};">المندوب</th>
                  <th style="width: ${isPortrait ? "8%" : "7%"};">المصروف كغ</th>
                </tr>
              </thead>
              <tbody>
                ${orderRows || `<tr><td colspan="9" style="padding: 16px; font-weight: 700; color: #64748b;">لا توجد طلبيات مرحلة ضمن التاريخ المحدد</td></tr>`}
              </tbody>
            </table>
            <div class="bottom">
              <div>
                <div style="font-weight: 800; font-size: ${isPortrait ? "12px" : "13px"}; color: #0b3b82; margin-bottom: 6px; text-align: right;">مشتريات الإسمنت خلال الفترة</div>
                <table class="bottom-table">
                  <thead>
                    <tr>
                      <th style="width: 25%;">رقم الفاتورة</th>
                      <th style="width: 25%;">التاريخ</th>
                      <th style="width: 25%;">الكمية (كغ)</th>
                      <th style="width: 25%;">اسم المورد</th>
                    </tr>
                  </thead>
                  <tbody>${purchaseRows || `<tr><td colspan="4" style="color: #64748b; padding: 10px;">لا توجد مشتريات إسمنت</td></tr>`}</tbody>
                </table>
              </div>
              <div class="summary">
                <div class="summary-card"><div class="summary-label">مجموع الكميات (م3)</div><div class="summary-value">${formatNumber(report.totals.deliveredQuantityM3)}</div></div>
                <div class="summary-card"><div class="summary-label">مجموع مصروف الإسمنت (كغ)</div><div class="summary-value">${formatNumber(report.totals.cementConsumptionKg)}</div></div>
                <div class="summary-card"><div class="summary-label">إجمالي الإسمنت الوارد (كغ)</div><div class="summary-value">${formatNumber(report.totals.cementPurchasesQuantityKg)}</div></div>
                <div class="summary-card"><div class="summary-label">رصيد الإسمنت (كغ)</div><div class="summary-value">${formatNumber(report.cementBalanceKg)}</div></div>
                ${
                  report.fleetCosts
                    ? `<div class="summary-card"><div class="summary-label">وقود الأسطول</div><div class="summary-value">${formatNumber(report.fleetCosts.fuelCost)}</div></div>
                       <div class="summary-card"><div class="summary-label">صيانة وقطع الأسطول</div><div class="summary-value">${formatNumber(report.fleetCosts.maintenanceCost + report.fleetCosts.partsCost)}</div></div>`
                    : ""
                }
              </div>
            </div>
          </div>
          <div class="signatures">
            <div class="signature-box">توقيع مسؤول الإنتاج</div>
            <div class="signature-box">توقيع المدير العام</div>
          </div>
        </div>
      </body>
    </html>
  `;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
