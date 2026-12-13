import type {
  CompanySettings,
  LeasedOutTicketDetailsRow,
  RentalReport,
  RentalPumpReportRow,
  OrderListRow
} from "./types";
import { orderStatusStyles, type OrderStatus } from "./statusStyles";

export interface DateRangeFilters {
  fromDate: string;
  toDate: string;
}

export function escapePrintHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function toPrintableLogoSource(configuredSource: string | undefined, fallbackSource: string): string {
  const source = configuredSource?.trim() || fallbackSource;
  if (/^data:image\/(?:png|jpe?g|webp);base64,/i.test(source) || /^https?:\/\//i.test(source) || /^file:\/\//i.test(source)) {
    return source;
  }
  if (/^[a-z]:[\\/]/i.test(source)) {
    return encodeURI(`file:///${source.replaceAll("\\", "/")}`);
  }
  return fallbackSource;
}

export function buildLeasedOutStatementHtml(input: {
  settings: CompanySettings;
  tickets: LeasedOutTicketDetailsRow[];
  filters: DateRangeFilters;
  fallbackLogoSource: string;
  generatedAt?: Date;
}): string {
  const { settings, tickets, filters } = input;
  const totalQuantity = tickets.reduce((sum, ticket) => sum + ticket.deliveredQuantityM3, 0);
  const totalFuel = tickets.reduce((sum, ticket) => sum + ticket.fuelConsumedLiters, 0);
  const fuelRatio = totalQuantity > 0 ? totalFuel / totalQuantity : 0;
  const rows = tickets.map((ticket) => `
    <tr>
      <td>${formatNumber(ticket.ticketNo)}</td>
      <td>${escapePrintHtml(ticket.ticketDate)}</td>
      <td>${escapePrintHtml(ticket.vehicleNo)}</td>
      <td>${escapePrintHtml(ticket.plateNo)}</td>
      <td>${escapePrintHtml(ticket.customerName)}</td>
      <td>${formatNumber(ticket.deliveredQuantityM3)}</td>
      <td>${formatNumber(ticket.fuelConsumedLiters)}</td>
    </tr>`).join("");

  return buildDocumentShell({
    settings,
    fallbackLogoSource: input.fallbackLogoSource,
    titleAr: "كشف تشغيل وتأجير الآليات للغير",
    titleEn: "Leased Out Equipment Statement",
    filters,
    generatedAt: input.generatedAt,
    orientation: "portrait",
    content: `
      <section class="stats stats-four">
        ${stat("عدد الإيصالات", tickets.length)}
        ${stat("إجمالي الكميات م3", totalQuantity)}
        ${stat("المازوت المستهلك لتر", totalFuel)}
        ${stat("الاستهلاك لتر/م3", fuelRatio)}
      </section>
      <table>
        <thead><tr>
          <th>الإيصال</th><th>التاريخ</th><th>رقم الآلية</th><th>اللوحة</th>
          <th>الجهة المستأجرة</th><th>الكمية م3</th><th>المازوت لتر</th>
        </tr></thead>
        <tbody>${rows || '<tr><td colspan="7">لا توجد إيصالات ضمن الفترة المحددة</td></tr>'}</tbody>
      </table>
      ${signatures()}`
  });
}

export function buildRentedAssetsReportHtml(input: {
  settings: CompanySettings;
  report: RentalReport;
  filters: DateRangeFilters;
  fallbackLogoSource: string;
  generatedAt?: Date;
}): string {
  const { settings, report, filters } = input;
  const ownerRows = report.vehicleOwners.map((row) => `
    <tr><td>${escapePrintHtml(row.ownerName)}</td><td>${formatNumber(row.tripCount)}</td><td>${formatNumber(row.deliveredQuantityM3)}</td><td>${formatNumber(row.distanceKm)}</td></tr>`).join("");
  const vehicleRows = report.vehicles.map((row) => `
    <tr>
      <td>${escapePrintHtml(row.ticketDate)}</td><td>${formatNumber(row.ticketNo)}</td>
      <td>${escapePrintHtml(row.vehicleNo)}</td><td>${escapePrintHtml(row.plateNo)}</td>
      <td>${escapePrintHtml(row.rentalOwnerName || "غير محدد")}</td><td>${escapePrintHtml(row.driverName)}</td>
      <td>${escapePrintHtml(row.customerName)}</td><td>${escapePrintHtml(row.projectName)}</td>
      <td>${formatNumber(row.deliveredQuantityM3)}</td><td>${formatNumber(row.ticketDistanceSnapshotKm)}</td>
    </tr>`).join("");
  const pumpRows = report.pumps.map((row) => `
    <tr>
      <td>${escapePrintHtml(row.orderDate)}</td><td>${formatNumber(row.orderNo)}</td>
      <td>${escapePrintHtml(row.pumpTypeName || "غير محدد")}</td><td>${escapePrintHtml(row.customerName)}</td>
      <td>${escapePrintHtml(row.projectName)}</td><td>${formatNumber(row.requestedQuantityM3)}</td>
      <td>${formatNumber(row.loadedQuantityM3)}</td><td>${formatNumber(row.activeTicketCount)}</td>
      <td>${escapePrintHtml(translateOrderStatus(row))}</td>
    </tr>`).join("");

  return buildDocumentShell({
    settings,
    fallbackLogoSource: input.fallbackLogoSource,
    titleAr: "تقرير الآليات والمضخات المستأجرة",
    titleEn: "Rented Vehicles & Pumps Report",
    filters,
    generatedAt: input.generatedAt,
    orientation: "landscape",
    content: `
      <section class="stats stats-four">
        ${stat("رحلات السيارات", report.totals.rentedVehicleTripCount)}
        ${stat("كمية السيارات م3", report.totals.rentedVehicleQuantityM3)}
        ${stat("مسافة السيارات كم", report.totals.rentedVehicleDistanceKm)}
        ${stat("طلبيات المضخات", report.totals.rentedPumpOrderCount)}
      </section>
      <h2>ملخص أصحاب السيارات المستأجرة</h2>
      <table class="summary-table">
        <thead><tr><th>صاحب السيارة</th><th>الرحلات</th><th>الكمية م3</th><th>المسافة كم</th></tr></thead>
        <tbody>${ownerRows || '<tr><td colspan="4">لا توجد بيانات</td></tr>'}</tbody>
      </table>
      <h2>تفاصيل السيارات المستأجرة</h2>
      <table>
        <thead><tr>
          <th>التاريخ</th><th>الإيصال</th><th>السيارة</th><th>اللوحة</th><th>صاحب السيارة</th>
          <th>السائق</th><th>الزبون</th><th>المشروع</th><th>الكمية م3</th><th>المسافة كم</th>
        </tr></thead>
        <tbody>${vehicleRows || '<tr><td colspan="10">لا توجد إيصالات سيارات مستأجرة</td></tr>'}</tbody>
      </table>
      <h2>تفاصيل المضخات المستأجرة</h2>
      <table>
        <thead><tr>
          <th>التاريخ</th><th>الطلبية</th><th>نوع الصب</th><th>الزبون</th><th>المشروع</th>
          <th>المطلوب م3</th><th>المحمل م3</th><th>الإيصالات</th><th>الحالة</th>
        </tr></thead>
        <tbody>${pumpRows || '<tr><td colspan="9">لا توجد طلبيات مضخات مستأجرة</td></tr>'}</tbody>
      </table>
      ${signatures()}`
  });
}

/** The orders table of one operating day, as listed on the daily operations page. */
export function buildDailyOrdersHtml(input: {
  settings: CompanySettings;
  orders: OrderListRow[];
  date: string;
  fallbackLogoSource: string;
  generatedAt?: Date;
}): string {
  const { orders, date } = input;
  const total = (pick: (order: OrderListRow) => number): string => formatNumber(orders.reduce((sum, order) => sum + pick(order), 0));
  return buildStandardReportHtml({
    settings: input.settings,
    fallbackLogoSource: input.fallbackLogoSource,
    titleAr: "جدول الطلبيات اليومي",
    titleEn: "Daily Orders Schedule",
    filters: { fromDate: date, toDate: date },
    generatedAt: input.generatedAt,
    orientation: "portrait",
    stats: [
      { label: "عدد الطلبيات", value: formatNumber(orders.length) },
      { label: "المطلوب م3", value: total((order) => order.requestedQuantityM3) },
      { label: "المحمل م3", value: total((order) => order.deliveredQuantityM3) },
      { label: "المتبقي م3", value: total((order) => order.remainingQuantityM3) }
    ],
    tables: [
      {
        title: "الطلبيات",
        headers: ["رقم", "الزبون", "المشروع", "العيار", "نوع الصب", "المطلوب", "المحمل", "المتبقي", "المسافة", "الحالة"],
        rows: orders.map((order, index) => [
          String(index + 1),
          order.customerName,
          order.projectName,
          order.concreteGradeName || "-",
          order.pumpType || "-",
          formatNumber(order.requestedQuantityM3),
          formatNumber(order.deliveredQuantityM3),
          formatNumber(order.remainingQuantityM3),
          formatNumber(order.distanceKm),
          orderStatusStyles[order.postingStatus as OrderStatus]?.label ?? order.postingStatus
        ])
      }
    ]
  });
}

export interface ReportTableInput {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface StandardReportInput {
  settings: CompanySettings;
  fallbackLogoSource: string;
  titleAr: string;
  titleEn: string;
  filters: DateRangeFilters;
  orientation: "portrait" | "landscape";
  stats?: Array<{ label: string; value: string }>;
  tables: ReportTableInput[];
  generatedAt?: Date;
}

export function buildStandardReportHtml(input: StandardReportInput): string {
  const stats = input.stats?.length
    ? `<section class="stats" style="grid-template-columns: repeat(${Math.min(input.stats.length, 6)}, 1fr);">${input.stats
        .map((item) => `<div class="stat"><div class="stat-label">${escapePrintHtml(item.label)}</div><div class="stat-value">${escapePrintHtml(item.value)}</div></div>`)
        .join("")}</section>`
    : "";
  const tables = input.tables
    .map((table) => {
      const head = `<thead><tr>${table.headers.map((header) => `<th>${escapePrintHtml(header)}</th>`).join("")}</tr></thead>`;
      const body = table.rows.length
        ? table.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapePrintHtml(cell)}</td>`).join("")}</tr>`).join("")
        : `<tr><td colspan="${table.headers.length}">لا توجد بيانات</td></tr>`;
      return `<h2>${escapePrintHtml(table.title)}</h2><table>${head}<tbody>${body}</tbody></table>`;
    })
    .join("");
  return buildDocumentShell({
    settings: input.settings,
    fallbackLogoSource: input.fallbackLogoSource,
    titleAr: input.titleAr,
    titleEn: input.titleEn,
    filters: input.filters,
    generatedAt: input.generatedAt,
    orientation: input.orientation,
    content: `${stats}${tables}${signatures()}`
  });
}

function buildDocumentShell(input: {
  settings: CompanySettings;
  fallbackLogoSource: string;
  titleAr: string;
  titleEn: string;
  filters: DateRangeFilters;
  generatedAt?: Date;
  orientation: "portrait" | "landscape";
  content: string;
}): string {
  const logoSource = toPrintableLogoSource(input.settings.logoPath, input.fallbackLogoSource);
  const generatedDate = (input.generatedAt ?? new Date()).toLocaleDateString("ar-SY-u-nu-latn");
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapePrintHtml(input.titleAr)}</title>
  <style>
    @page { size: A4 ${input.orientation}; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #0f172a; background: #fff; direction: rtl; font-family: "Segoe UI", Tahoma, Arial, sans-serif; font-size: 10px; line-height: 1.4; }
    .header { display: grid; grid-template-columns: 1fr 1.1fr 1fr; gap: 5mm; align-items: center; padding-bottom: 4mm; border-bottom: 2px solid #0f172a; }
    .header-side { font-weight: 650; }
    .header-side.ltr { direction: ltr; text-align: left; }
    .company-name { font-size: 14px; font-weight: 900; color: #0b3b82; }
    .header-center { text-align: center; }
    .logo { display: block; height: 18mm; max-width: 40mm; margin: 0 auto 1mm; object-fit: contain; }
    h1 { margin: 0; font-size: 16px; font-weight: 900; }
    .title-en { direction: ltr; font-size: 9px; font-weight: 700; color: #475569; }
    .meta { display: flex; justify-content: space-between; margin: 3mm 0; font-weight: 750; }
    .stats { display: grid; gap: 2mm; margin-bottom: 4mm; }
    .stats-four { grid-template-columns: repeat(4, 1fr); }
    .stat { border: 1px solid #94a3b8; border-radius: 4px; padding: 2mm; text-align: center; background: #f8fafc; }
    .stat-label { font-size: 8.5px; color: #475569; font-weight: 750; }
    .stat-value { margin-top: .5mm; font-size: 13px; color: #0b3b82; font-weight: 900; }
    h2 { margin: 4mm 0 1.5mm; font-size: 12px; color: #0b3b82; page-break-after: avoid; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 4mm; text-align: center; page-break-inside: auto; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td { border: 1px solid #334155; padding: 1.7mm 1mm; vertical-align: middle; }
    th { background: #eaf2ff; color: #0f2f60; font-weight: 900; }
    td { font-weight: 650; }
    .summary-table { width: 62%; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12mm; margin-top: 10mm; page-break-inside: avoid; }
    .signature { border-top: 1px solid #334155; padding-top: 2mm; text-align: center; font-weight: 850; }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-side"><div class="company-name">${escapePrintHtml(input.settings.companyNameAr)}</div><div>هاتف: ${escapePrintHtml(input.settings.phone)}</div><div>جوال: ${escapePrintHtml(input.settings.mobile)}</div><div>${escapePrintHtml(input.settings.address)}</div></div>
    <div class="header-center"><img class="logo" src="${escapePrintHtml(logoSource)}" alt="الشعار" /><h1>${escapePrintHtml(input.titleAr)}</h1><div class="title-en">${escapePrintHtml(input.titleEn)}</div></div>
    <div class="header-side ltr"><div class="company-name">${escapePrintHtml(input.settings.companyNameEn)}</div><div>Ready Mix Concrete</div><div>Tel: ${escapePrintHtml(input.settings.phone)}</div><div>Mob: ${escapePrintHtml(input.settings.mobile)}</div></div>
  </header>
  <div class="meta"><span>${input.filters.fromDate === input.filters.toDate ? "التاريخ" : "الفترة"}: ${escapePrintHtml(input.filters.fromDate)}${input.filters.fromDate === input.filters.toDate ? "" : ` - ${escapePrintHtml(input.filters.toDate)}`}</span><span>تاريخ الاستخراج: ${escapePrintHtml(generatedDate)}</span></div>
  ${input.content}
</body>
</html>`;
}

function stat(label: string, value: number): string {
  return `<div class="stat"><div class="stat-label">${escapePrintHtml(label)}</div><div class="stat-value">${formatNumber(value)}</div></div>`;
}

function signatures(): string {
  return '<section class="signatures"><div class="signature">مسؤول الحركة</div><div class="signature">مسؤول الإنتاج</div><div class="signature">المدير العام</div></section>';
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function translateOrderStatus(row: RentalPumpReportRow): string {
  const labels: Record<string, string> = {
    DRAFT: "مسودة",
    POSTED: "مرحل",
    UNPOSTED: "إلغاء ترحيل",
    CLOSED: "مغلق",
    CANCELLED: "ملغى"
  };
  return labels[row.orderStatus] ?? row.orderStatus;
}
