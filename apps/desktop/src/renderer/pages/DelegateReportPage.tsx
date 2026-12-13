import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileDown, Printer, RefreshCw, X } from "lucide-react";
import { DataTable } from "../components/DataTable";
import { ErrorBanner } from "../components/ErrorBanner";
import { FilterPanel } from "../components/FilterPanel";
import { useToast } from "../components/ToastProvider";
import { Button, Field, Input, PageTitle, Select, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";

const today = new Date().toISOString().slice(0, 10);

interface DelegateRef { id: string; name: string }
interface MaterialRef { id: string; name: string }

interface DelegateReportFilterData {
  delegates: DelegateRef[];
  concreteGrades: MaterialRef[];
  mixtures: MaterialRef[];
}

interface DelegateReportRow {
  orderId: string;
  orderNo: number;
  orderDate: string;
  firstTicketDate: string;
  lastTicketDate: string;
  delegateId: string | null;
  delegateName: string;
  customerName: string;
  projectName: string;
  projectArea: string;
  materialType: "GRADE" | "MIXTURE" | "UNKNOWN";
  materialId: string | null;
  materialName: string;
  activeTicketCount: number;
  deliveredQuantityM3: number;
}

interface DelegateSummary {
  delegateId: string | null;
  delegateName: string;
  totalOrderCount: number;
  totalTicketCount: number;
  totalDeliveredQuantityM3: number;
  commissionAmount: number | null;
}

interface DelegateMaterialSummary {
  delegateId: string | null;
  delegateName: string;
  materialType: DelegateReportRow["materialType"];
  materialId: string | null;
  materialName: string;
  totalOrderCount: number;
  totalTicketCount: number;
  totalDeliveredQuantityM3: number;
  percentageOfDelegate: number;
  commissionAmount: number | null;
}

interface OverallMaterialSummary {
  materialType: DelegateReportRow["materialType"];
  materialId: string | null;
  materialName: string;
  delegateCount: number;
  totalOrderCount: number;
  totalTicketCount: number;
  totalDeliveredQuantityM3: number;
  percentageOfTotal: number;
  commissionAmount: number | null;
}

interface DelegateReport {
  companyNameAr: string;
  companyLogo: string;
  commissionPerM3: number | null;
  rows: DelegateReportRow[];
  byDelegate: DelegateSummary[];
  byDelegateMaterial: DelegateMaterialSummary[];
  byMaterial: OverallMaterialSummary[];
  totals: {
    delegateCount: number;
    totalOrderCount: number;
    totalTicketCount: number;
    totalDeliveredQuantityM3: number;
    totalCommission: number | null;
  };
}

interface Filters {
  fromDate: string;
  toDate: string;
  delegateId: string;
  materialKey: string;
  commissionPerM3: string;
}

const emptyReport: DelegateReport = {
  companyNameAr: "",
  companyLogo: "",
  commissionPerM3: null,
  rows: [],
  byDelegate: [],
  byDelegateMaterial: [],
  byMaterial: [],
  totals: { delegateCount: 0, totalOrderCount: 0, totalTicketCount: 0, totalDeliveredQuantityM3: 0, totalCommission: null }
};

export function DelegateReportPage(): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState<Filters>({ fromDate: today, toDate: today, delegateId: "", materialKey: "", commissionPerM3: "" });
  const payload = useMemo(() => buildReportPayload(filters), [filters]);

  const filterData = useQuery({
    queryKey: ["delegate-report-filters"],
    queryFn: () => invokeApi<DelegateReportFilterData>("reports.delegatesFilters", auth.token ?? undefined),
    enabled: auth.has("reports.view")
  });
  const report = useQuery({
    queryKey: ["delegate-report", payload],
    queryFn: () => invokeApi<DelegateReport>("reports.delegates", auth.token ?? undefined, payload),
    enabled: auth.has("reports.view") && filters.fromDate <= filters.toDate
  });
  const data = report.data ?? emptyReport;
  const showCommission = data.commissionPerM3 !== null;

  const printReport = useMutation({
    mutationFn: () => invokeApi("print.html", auth.token ?? undefined, {
      html: buildDelegateReportHtml(data, filters.fromDate, filters.toDate),
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8,
      silent: false
    }),
    onError: (error: Error) => toast.showToast(error.message || "تعذرت طباعة تقرير المندوبين.", "error")
  });
  const exportPdf = useMutation({
    mutationFn: () => invokeApi("print.exportPdf", auth.token ?? undefined, {
      html: buildDelegateReportHtml(data, filters.fromDate, filters.toDate),
      defaultFileName: `delegate-report-${filters.fromDate}-${filters.toDate}.pdf`,
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8
    }),
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير تقرير المندوبين.", "error")
  });

  const delegateColumns = useMemo<Array<ColumnDef<DelegateSummary>>>(() => {
    const columns: Array<ColumnDef<DelegateSummary>> = [
      { header: "المندوب", accessorKey: "delegateName" },
      { header: "الطلبيات", cell: ({ row }) => formatNumber(row.original.totalOrderCount) },
      { header: "الإيصالات", cell: ({ row }) => formatNumber(row.original.totalTicketCount) },
      { header: "إجمالي المتر م3", cell: ({ row }) => formatNumber(row.original.totalDeliveredQuantityM3) }
    ];
    if (showCommission) {
      columns.push(
        { header: "عمولة المتر", cell: () => formatNumber(data.commissionPerM3 ?? 0) },
        { header: "إجمالي العمولة", cell: ({ row }) => formatNumber(row.original.commissionAmount ?? 0) }
      );
    }
    return columns;
  }, [data.commissionPerM3, showCommission]);

  const delegateMaterialColumns = useMemo<Array<ColumnDef<DelegateMaterialSummary>>>(() => {
    const columns: Array<ColumnDef<DelegateMaterialSummary>> = [
      { header: "المندوب", accessorKey: "delegateName" },
      { header: "العيار/الخلطة", cell: ({ row }) => materialLabel(row.original.materialType, row.original.materialName) },
      { header: "الطلبيات", cell: ({ row }) => formatNumber(row.original.totalOrderCount) },
      { header: "الإيصالات", cell: ({ row }) => formatNumber(row.original.totalTicketCount) },
      { header: "الكمية م3", cell: ({ row }) => formatNumber(row.original.totalDeliveredQuantityM3) },
      { header: "من إنتاج المندوب", cell: ({ row }) => `${formatNumber(row.original.percentageOfDelegate)}%` }
    ];
    if (showCommission) columns.push({ header: "العمولة", cell: ({ row }) => formatNumber(row.original.commissionAmount ?? 0) });
    return columns;
  }, [showCommission]);

  const materialColumns = useMemo<Array<ColumnDef<OverallMaterialSummary>>>(() => {
    const columns: Array<ColumnDef<OverallMaterialSummary>> = [
      { header: "العيار/الخلطة", cell: ({ row }) => materialLabel(row.original.materialType, row.original.materialName) },
      { header: "المندوبون", cell: ({ row }) => formatNumber(row.original.delegateCount) },
      { header: "الطلبيات", cell: ({ row }) => formatNumber(row.original.totalOrderCount) },
      { header: "الإيصالات", cell: ({ row }) => formatNumber(row.original.totalTicketCount) },
      { header: "الكمية م3", cell: ({ row }) => formatNumber(row.original.totalDeliveredQuantityM3) },
      { header: "من الإجمالي", cell: ({ row }) => `${formatNumber(row.original.percentageOfTotal)}%` }
    ];
    if (showCommission) columns.push({ header: "العمولة", cell: ({ row }) => formatNumber(row.original.commissionAmount ?? 0) });
    return columns;
  }, [showCommission]);

  const detailColumns: Array<ColumnDef<DelegateReportRow>> = [
    { header: "تاريخ التوريد", cell: ({ row }) => formatDeliveryDates(row.original.firstTicketDate, row.original.lastTicketDate) },
    { header: "الطلبية", cell: ({ row }) => row.original.orderNo },
    { header: "المندوب", accessorKey: "delegateName" },
    { header: "الزبون", accessorKey: "customerName" },
    { header: "المشروع", cell: ({ row }) => row.original.projectName || row.original.projectArea || "-" },
    { header: "العيار/الخلطة", cell: ({ row }) => materialLabel(row.original.materialType, row.original.materialName) },
    { header: "الإيصالات", cell: ({ row }) => row.original.activeTicketCount },
    { header: "الكمية م3", cell: ({ row }) => formatNumber(row.original.deliveredQuantityM3) }
  ];

  const clearFilters = (): void => setFilters({ fromDate: today, toDate: today, delegateId: "", materialKey: "", commissionPerM3: "" });

  return (
    <section>
      <PageTitle
        title="تقرير المندوبين والإنتاج حسب العيار"
        actions={<>
          <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}><RefreshCw size={16} /> تحديث</Button>
          {auth.has("reports.export_pdf") && <Button type="button" variant="secondary" loading={exportPdf.isPending} disabled={!report.data} onClick={() => exportPdf.mutate()}><FileDown size={16} /> PDF</Button>}
          {auth.has("reports.print") && <Button type="button" loading={printReport.isPending} disabled={!report.data} onClick={() => printReport.mutate()}><Printer size={16} /> طباعة</Button>}
        </>}
      />

      {(report.error || filterData.error) && <ErrorBanner message={((report.error || filterData.error) as Error).message} />}
      {filters.fromDate > filters.toDate && <ErrorBanner message="تاريخ البداية يجب ألا يتجاوز تاريخ النهاية." />}

      <FilterPanel
        className="section-panel mb-4"
        hint="تُحتسب الكميات من الإيصالات الفعالة للطلبيات المرحلة فقط. العمولة مؤقتة لهذا التقرير، ولا تظهر في الشاشة أو الطباعة عند تركها فارغة."
        filtersActive={Boolean(
          filters.delegateId || filters.materialKey || filters.commissionPerM3 || filters.fromDate !== today || filters.toDate !== today
        )}
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(5,minmax(170px,1fr))_auto]">
          <Field label="من تاريخ"><Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} /></Field>
          <Field label="إلى تاريخ"><Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} /></Field>
          <Field label="المندوب">
            <Select value={filters.delegateId} onChange={(event) => setFilters({ ...filters, delegateId: event.target.value })}>
              <option value="">كل المندوبين</option>
              {(filterData.data?.delegates ?? []).map((delegate) => <option key={delegate.id} value={delegate.id}>{delegate.name}</option>)}
            </Select>
          </Field>
          <Field label="العيار/الخلطة">
            <Select value={filters.materialKey} onChange={(event) => setFilters({ ...filters, materialKey: event.target.value })}>
              <option value="">كل العيارات والخلطات</option>
              {(filterData.data?.concreteGrades ?? []).map((grade) => <option key={grade.id} value={`grade:${grade.id}`}>عيار {grade.name}</option>)}
              {(filterData.data?.mixtures ?? []).map((mixture) => <option key={mixture.id} value={`mixture:${mixture.id}`}>خلطة {mixture.name}</option>)}
            </Select>
          </Field>
          <Field label="عمولة المتر (اختيارية)">
            <Input type="number" min={0} max={1_000_000} step="0.01" value={filters.commissionPerM3} placeholder="اتركها فارغة لإخفائها" onChange={(event) => setFilters({ ...filters, commissionPerM3: event.target.value })} />
          </Field>
          <Button type="button" variant="secondary" onClick={clearFilters}><X size={16} /> مسح</Button>
        </div>
      </FilterPanel>

      <section className={`mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 ${showCommission ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        <StatCard title="المندوبون" value={formatNumber(data.totals.delegateCount)} />
        <StatCard title="الطلبيات" value={formatNumber(data.totals.totalOrderCount)} />
        <StatCard title="الإيصالات" value={formatNumber(data.totals.totalTicketCount)} />
        <StatCard title="إجمالي الإنتاج" value={`${formatNumber(data.totals.totalDeliveredQuantityM3)} م3`} />
        {showCommission && <StatCard title="إجمالي العمولات" value={formatNumber(data.totals.totalCommission ?? 0)} />}
      </section>

      <ReportSection title="ملخص كل مندوب"><DataTable data={data.byDelegate} columns={delegateColumns} loading={report.isLoading} empty="لا توجد كميات للمندوبين ضمن الفترة المحددة" /></ReportSection>
      <ReportSection title="كمية كل عيار لكل مندوب"><DataTable data={data.byDelegateMaterial} columns={delegateMaterialColumns} loading={report.isLoading} empty="لا توجد تفاصيل عيارات للمندوبين" /></ReportSection>
      <ReportSection title="الإجمالي حسب العيار والخلطة"><DataTable data={data.byMaterial} columns={materialColumns} loading={report.isLoading} empty="لا توجد عيارات ضمن الفترة المحددة" /></ReportSection>
      <ReportSection title="تفاصيل الطلبيات والإيصالات"><div className="overflow-auto"><div className="min-w-[1150px]"><DataTable data={data.rows} columns={detailColumns} loading={report.isLoading} empty="لا توجد طلبيات مرحلة ضمن الفترة المحددة" /></div></div></ReportSection>
    </section>
  );
}

function ReportSection({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return <section className="mb-6"><h2 className="mb-2 text-sm font-black text-ink">{title}</h2>{children}</section>;
}

function buildReportPayload(filters: Filters): Record<string, string | number> {
  const payload: Record<string, string | number> = { fromDate: filters.fromDate, toDate: filters.toDate };
  if (filters.delegateId) payload.delegateId = filters.delegateId;
  if (filters.materialKey.startsWith("grade:")) payload.concreteGradeId = filters.materialKey.slice("grade:".length);
  if (filters.materialKey.startsWith("mixture:")) payload.mixtureId = filters.materialKey.slice("mixture:".length);
  if (filters.commissionPerM3.trim() !== "") payload.commissionPerM3 = Number(filters.commissionPerM3);
  return payload;
}

export function buildDelegateReportHtml(report: DelegateReport, fromDate: string, toDate: string): string {
  const showCommission = report.commissionPerM3 !== null;
  const commissionHead = showCommission ? "<th>عمولة المتر</th><th>إجمالي العمولة</th>" : "";
  const delegateRows = report.byDelegate.map((row) => `<tr><td>${escapeHtml(row.delegateName)}</td><td>${row.totalOrderCount}</td><td>${row.totalTicketCount}</td><td>${formatNumber(row.totalDeliveredQuantityM3)}</td>${showCommission ? `<td>${formatNumber(report.commissionPerM3 ?? 0)}</td><td>${formatNumber(row.commissionAmount ?? 0)}</td>` : ""}</tr>`).join("");
  const materialRows = report.byDelegateMaterial.map((row) => `<tr><td>${escapeHtml(row.delegateName)}</td><td>${escapeHtml(materialLabel(row.materialType, row.materialName))}</td><td>${row.totalOrderCount}</td><td>${row.totalTicketCount}</td><td>${formatNumber(row.totalDeliveredQuantityM3)}</td><td>${formatNumber(row.percentageOfDelegate)}%</td>${showCommission ? `<td>${formatNumber(row.commissionAmount ?? 0)}</td>` : ""}</tr>`).join("");
  const overallMaterialRows = report.byMaterial.map((row) => `<tr><td>${escapeHtml(materialLabel(row.materialType, row.materialName))}</td><td>${row.delegateCount}</td><td>${row.totalOrderCount}</td><td>${row.totalTicketCount}</td><td>${formatNumber(row.totalDeliveredQuantityM3)}</td><td>${formatNumber(row.percentageOfTotal)}%</td>${showCommission ? `<td>${formatNumber(row.commissionAmount ?? 0)}</td>` : ""}</tr>`).join("");
  const detailRows = report.rows.map((row) => `<tr><td>${escapeHtml(formatDeliveryDates(row.firstTicketDate, row.lastTicketDate))}</td><td>${row.orderNo}</td><td>${escapeHtml(row.delegateName)}</td><td>${escapeHtml(row.customerName)}</td><td>${escapeHtml(row.projectName || row.projectArea || "-")}</td><td>${escapeHtml(materialLabel(row.materialType, row.materialName))}</td><td>${row.activeTicketCount}</td><td>${formatNumber(row.deliveredQuantityM3)}</td></tr>`).join("");
  const commissionTotal = showCommission ? `<div><b>عمولة المتر:</b> ${formatNumber(report.commissionPerM3 ?? 0)}</div><div><b>إجمالي العمولات:</b> ${formatNumber(report.totals.totalCommission ?? 0)}</div>` : "";
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}body{font-family:Tahoma,Arial,sans-serif;color:#111827;font-size:10px}h1{font-size:20px;margin:0 0 4px}h2{font-size:13px;margin:16px 0 6px}.head{text-align:center;border-bottom:2px solid #1d4ed8;padding-bottom:10px}.meta{display:flex;justify-content:center;gap:24px;margin-top:6px}.totals{display:grid;grid-template-columns:repeat(${showCommission ? 6 : 4},1fr);gap:6px;margin:12px 0}.totals div{border:1px solid #bfdbfe;background:#eff6ff;padding:7px;text-align:center}table{width:100%;border-collapse:collapse;page-break-inside:auto}tr{page-break-inside:avoid}th,td{border:1px solid #94a3b8;padding:5px;text-align:right}th{background:#dbeafe;font-weight:700}</style></head><body><header class="head"><h1>${escapeHtml(report.companyNameAr || "Talabat Ready Mix")}</h1><div>تقرير المندوبين والإنتاج حسب العيار</div><div class="meta"><span>الفترة: ${escapeHtml(fromDate)} إلى ${escapeHtml(toDate)}</span></div></header><section class="totals"><div><b>المندوبون:</b> ${report.totals.delegateCount}</div><div><b>الطلبيات:</b> ${report.totals.totalOrderCount}</div><div><b>الإيصالات:</b> ${report.totals.totalTicketCount}</div><div><b>الإنتاج:</b> ${formatNumber(report.totals.totalDeliveredQuantityM3)} م3</div>${commissionTotal}</section><h2>ملخص كل مندوب</h2><table><thead><tr><th>المندوب</th><th>الطلبيات</th><th>الإيصالات</th><th>الإنتاج م3</th>${commissionHead}</tr></thead><tbody>${delegateRows || `<tr><td colspan="${showCommission ? 6 : 4}">لا توجد بيانات</td></tr>`}</tbody></table><h2>كمية كل عيار لكل مندوب</h2><table><thead><tr><th>المندوب</th><th>العيار/الخلطة</th><th>الطلبيات</th><th>الإيصالات</th><th>الكمية م3</th><th>النسبة</th>${showCommission ? "<th>العمولة</th>" : ""}</tr></thead><tbody>${materialRows || `<tr><td colspan="${showCommission ? 7 : 6}">لا توجد بيانات</td></tr>`}</tbody></table><h2>الإجمالي حسب العيار والخلطة</h2><table><thead><tr><th>العيار/الخلطة</th><th>المندوبون</th><th>الطلبيات</th><th>الإيصالات</th><th>الكمية م3</th><th>من الإجمالي</th>${showCommission ? "<th>العمولة</th>" : ""}</tr></thead><tbody>${overallMaterialRows || `<tr><td colspan="${showCommission ? 7 : 6}">لا توجد بيانات</td></tr>`}</tbody></table><h2>تفاصيل الطلبيات</h2><table><thead><tr><th>تاريخ التوريد</th><th>الطلبية</th><th>المندوب</th><th>الزبون</th><th>المشروع</th><th>العيار/الخلطة</th><th>الإيصالات</th><th>الكمية م3</th></tr></thead><tbody>${detailRows || "<tr><td colspan='8'>لا توجد بيانات</td></tr>"}</tbody></table></body></html>`;
}

function materialLabel(type: DelegateReportRow["materialType"], name: string): string {
  if (type === "GRADE") return `عيار ${name}`;
  if (type === "MIXTURE") return `خلطة ${name}`;
  return name || "غير محدد";
}

function formatDeliveryDates(first: string, last: string): string {
  return first === last ? first : `${first} - ${last}`;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
