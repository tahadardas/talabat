import { writeFile } from "node:fs/promises";
import { BrowserWindow, dialog } from "electron";
import ExcelJS from "exceljs";
import type { AccountantReportResult } from "./appService";

export interface PrintOptions {
  silent?: boolean;
  printBackground?: boolean;
  deviceName?: string;
  landscape?: boolean;
  orientation?: string;
  pageSize?: string | { width: number; height: number };
  marginMm?: number;
}

export async function printHtml(html: string, options: PrintOptions = {}): Promise<void> {
  const window = new BrowserWindow({ show: false, width: 1024, height: 768 });
  try {
    await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    // Wait for layout calculation and rendering paint tick
    await new Promise<void>((resolve) => setTimeout(resolve, 250));
    
    const printOptions: any = {
      silent: options.silent !== false, // Silent printing is TRUE by default now!
      printBackground: options.printBackground !== false // Background graphics printing is TRUE by default
    };

    if (options.landscape !== undefined) {
      printOptions.landscape = options.landscape;
    } else if (options.orientation) {
      printOptions.landscape = options.orientation === "LANDSCAPE";
    }

    if (options.pageSize) {
      if (options.pageSize === "THERMAL_80") {
        printOptions.pageSize = { width: 80000, height: 220000 }; // 80mm roll
      } else if (options.pageSize === "THERMAL_58") {
        printOptions.pageSize = { width: 58000, height: 220000 }; // 58mm roll
      } else {
        printOptions.pageSize = options.pageSize;
      }
    }

    if (options.marginMm !== undefined) {
      // Electron custom margins are in pixels (96 DPI: 1 inch = 25.4 mm = 96 pixels)
      const marginPixels = Math.round(options.marginMm * (96 / 25.4));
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

    await new Promise<void>((resolve, reject) => {
      window.webContents.print(printOptions, (success, failureReason) => {
        if (success) {
          resolve();
        } else {
          reject(new Error(failureReason || "Print failed."));
        }
      });
    });
  } finally {
    window.close();
  }
}

export async function exportHtmlToPdf(html: string, defaultFileName: string): Promise<string | null> {
  const target = await dialog.showSaveDialog({
    title: "حفظ PDF",
    defaultPath: defaultFileName,
    filters: [{ name: "PDF", extensions: ["pdf"] }]
  });
  if (target.canceled || !target.filePath) {
    return null;
  }

  const window = new BrowserWindow({ show: false, width: 1024, height: 768 });
  try {
    await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    // Wait for layout calculation and rendering paint tick
    await new Promise<void>((resolve) => setTimeout(resolve, 250));
    const pdf = await window.webContents.printToPDF({
      printBackground: true,
      pageSize: "A4",
      landscape: true,
      margins: { marginType: "default" }
    });
    await writeFile(target.filePath, pdf);
    return target.filePath;
  } finally {
    window.close();
  }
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

  const ordersSheet = workbook.addWorksheet("Orders");
  ordersSheet.columns = [
    { header: "No", key: "rowNo", width: 8 },
    { header: "Customer", key: "customerName", width: 28 },
    { header: "Quantity", key: "deliveredQuantityM3", width: 14 },
    { header: "Grade", key: "concreteGradeName", width: 12 },
    { header: "Pump Type", key: "pumpType", width: 16 },
    { header: "Project", key: "projectArea", width: 20 },
    { header: "Address", key: "projectAddress", width: 28 },
    { header: "Delegate", key: "delegateName", width: 20 },
    { header: "Cement Consumption", key: "cementConsumptionKg", width: 20 }
  ];
  report.orders.forEach((order, index) => {
    ordersSheet.addRow({
      ...order,
      rowNo: index + 1
    });
  });

  const purchasesSheet = workbook.addWorksheet("Cement Purchases");
  purchasesSheet.columns = [
    { header: "Invoice No", key: "invoiceNo", width: 16 },
    { header: "Date", key: "purchaseDate", width: 16 },
    { header: "Quantity", key: "quantityKg", width: 16 },
    { header: "Supplier", key: "supplierName", width: 28 }
  ];
  for (const purchase of report.cementPurchases) {
    purchasesSheet.addRow(purchase);
  }

  const totalsSheet = workbook.addWorksheet("Totals");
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

  await workbook.xlsx.writeFile(target.filePath);
  return target.filePath;
}

export function buildAccountantReportHtml(report: AccountantReportResult, fromDate: string, toDate: string): string {
  const reportDate = fromDate === toDate ? fromDate : `${fromDate} - ${toDate}`;
  const orderRows = report.orders
    .map(
      (order, index) => `
        <tr>
          <td>${index + 1}</td>
          <td>${escapeHtml(order.customerName)}</td>
          <td>${formatNumber(order.deliveredQuantityM3)}</td>
          <td>${escapeHtml(order.concreteGradeName)}</td>
          <td>${escapeHtml(order.pumpType || "-")}</td>
          <td>${escapeHtml(order.projectArea || "-")}</td>
          <td>${escapeHtml(order.projectAddress || "-")}</td>
          <td>${escapeHtml(order.delegateName || "-")}</td>
          <td>${formatNumber(order.cementConsumptionKg)}</td>
        </tr>`
    )
    .join("");

  const purchaseRows = report.cementPurchases
    .map(
      (purchase) => `
        <tr>
          <td>${escapeHtml(purchase.invoiceNo)}</td>
          <td>${purchase.purchaseDate}</td>
          <td>${formatNumber(purchase.quantityKg)}</td>
          <td>${escapeHtml(purchase.supplierName)}</td>
        </tr>`
    )
    .join("");

  return `
    <!doctype html>
    <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          * { box-sizing: border-box; }
          body { font-family: Tahoma, Arial, sans-serif; color: #000; direction: rtl; margin: 0; }
          .paper { width: 100%; }
          .header { display: grid; grid-template-columns: 1fr 220px 1fr; align-items: start; margin-bottom: 14px; }
          .company { text-align: right; font-size: 13px; line-height: 1.8; }
          .date { text-align: center; font-size: 24px; font-weight: 700; }
          table { width: 100%; border-collapse: collapse; text-align: center; font-size: 12px; }
          th, td { border: 2px solid #000; padding: 8px 6px; vertical-align: middle; }
          th { font-weight: 700; }
          .bottom { display: grid; grid-template-columns: 1fr 430px; gap: 38px; margin-top: 30px; align-items: start; }
          .summary { display: grid; grid-template-columns: 1fr 1fr; gap: 16px 24px; text-align: center; font-weight: 700; }
          .summary-label { margin-bottom: 8px; }
          .summary-value { border: 2px solid #000; padding: 11px 16px; font-size: 17px; }
        </style>
      </head>
      <body>
        <div class="paper">
          <div class="header">
            <div class="company">
              <div>${escapeHtml(report.companyNameAr)}</div>
              <div>جدول المحاسب</div>
            </div>
            <div class="date">${reportDate}</div>
            <div></div>
          </div>
          <table>
            <thead>
              <tr>
                <th>الرقم</th>
                <th>اسم الزبون</th>
                <th>الكمية</th>
                <th>العيار</th>
                <th>نوع الضخ</th>
                <th>المشروع</th>
                <th>العنوان</th>
                <th>المعتمد/المندوب</th>
                <th>المصروف</th>
              </tr>
            </thead>
            <tbody>
              ${orderRows || `<tr><td colspan="10">لا توجد طلبيات مرحلة ضمن التاريخ المحدد</td></tr>`}
            </tbody>
          </table>
          <div class="bottom">
            <table>
              <thead>
                <tr>
                  <th>رقم الفاتورة</th>
                  <th>التاريخ</th>
                  <th>الكمية</th>
                  <th>اسم المورد</th>
                </tr>
              </thead>
              <tbody>${purchaseRows || `<tr><td colspan="4">لا توجد مشتريات إسمنت ضمن التاريخ المحدد</td></tr>`}</tbody>
            </table>
            <div class="summary">
              <div><div class="summary-label">مجموع الكميات</div><div class="summary-value">${formatNumber(report.totals.deliveredQuantityM3)}</div></div>
              <div><div class="summary-label">مجموع مصروف الإسمنت</div><div class="summary-value">${formatNumber(report.totals.cementConsumptionKg)}</div></div>
              <div><div class="summary-label">مجموع الشيكات</div><div class="summary-value">${formatNumber(report.totals.cementPurchasesQuantityKg)}</div></div>
              <div><div class="summary-label">رصيد الإسمنت</div><div class="summary-value">${formatNumber(report.cementBalanceKg)}</div></div>
            </div>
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
