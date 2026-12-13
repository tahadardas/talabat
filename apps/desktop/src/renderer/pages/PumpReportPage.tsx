import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileDown, Printer, RefreshCw, X } from "lucide-react";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { useToast } from "../components/ToastProvider";
import { Button, Field, Input, PageTitle, Select, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { buildStandardReportHtml } from "../lib/printDocuments";
import type {
  BootstrapData,
  ConcreteGrade,
  Customer,
  Mixture,
  Project,
  PumpReport,
  PumpReportRow,
  PumpReportSummaryRow,
  PumpType
} from "../lib/types";

const today = new Date().toISOString().slice(0, 10);

interface PumpReportFilterData {
  customers: Customer[];
  projects: Project[];
  pumpTypes: PumpType[];
  concreteGrades: ConcreteGrade[];
  mixtures: Mixture[];
}

interface PumpReportFilters {
  fromDate: string;
  toDate: string;
  pumpTypeId: string;
  customerId: string;
  projectId: string;
  materialKey: string;
  statusMode: "POSTED_ONLY" | "ALL";
}

const emptyReport: PumpReport = {
  rows: [],
  totals: {
    totalOrderCount: 0,
    totalTicketCount: 0,
    totalRequestedQuantityM3: 0,
    totalLoadedQuantityM3: 0,
    totalCementConsumptionKg: 0
  },
  summary: []
};

export function PumpReportPage(): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState<PumpReportFilters>({
    fromDate: today,
    toDate: today,
    pumpTypeId: "",
    customerId: "",
    projectId: "",
    materialKey: "",
    statusMode: "POSTED_ONLY"
  });

  const filterData = useQuery({
    queryKey: ["pump-report-filters"],
    queryFn: () => invokeApi<PumpReportFilterData>("reports.pumpsFilters", auth.token ?? undefined),
    enabled: auth.has("reports.view")
  });

  const report = useQuery({
    queryKey: ["pump-report", filters],
    queryFn: () => invokeApi<PumpReport>("reports.pumps", auth.token ?? undefined, buildReportFilters(filters)),
    enabled: auth.has("reports.view")
  });

  const bootstrap = useQuery({
    queryKey: ["bootstrap"],
    queryFn: () => invokeApi<BootstrapData>("bootstrap.get", auth.token ?? undefined)
  });

  const projects = useMemo(() => {
    const rows = filterData.data?.projects ?? [];
    return filters.customerId ? rows.filter((project) => project.customerId === filters.customerId) : rows;
  }, [filterData.data?.projects, filters.customerId]);

  const data = report.data ?? emptyReport;

  const buildReportDocument = (): string => {
    const settings = bootstrap.data?.settings;
    if (!settings) throw new Error("إعدادات الشركة غير متوفرة للطباعة.");
    return buildStandardReportHtml({
      settings,
      fallbackLogoSource: defaultBrandLogoUrl,
      titleAr: "تقرير المضخات وأنواع الصب",
      titleEn: "Pumps Report",
      filters,
      orientation: "landscape",
      stats: [
        { label: "الطلبيات", value: formatNumber(data.totals.totalOrderCount) },
        { label: "الإيصالات", value: formatNumber(data.totals.totalTicketCount) },
        { label: "المطلوب م3", value: formatNumber(data.totals.totalRequestedQuantityM3) },
        { label: "المحمل م3", value: formatNumber(data.totals.totalLoadedQuantityM3) },
        { label: "مصروف الإسمنت", value: formatNumber(data.totals.totalCementConsumptionKg) }
      ],
      tables: [
        {
          title: "الملخص حسب نوع الصب",
          headers: ["نوع الصب", "الطلبيات", "الإيصالات", "الكمية م3", "مصروف الإسمنت", "النسبة"],
          rows: data.summary.map((row) => [
            row.pumpTypeName,
            String(row.totalOrderCount),
            String(row.totalTicketCount),
            formatNumber(row.totalLoadedQuantityM3),
            formatNumber(row.totalCementConsumptionKg),
            `${formatNumber(row.percentageOfTotal)}%`
          ])
        },
        {
          title: "تفاصيل الطلبيات",
          headers: ["التاريخ", "الطلبية", "الزبون", "المشروع", "المنطقة", "نوع الصب", "العيار", "المطلوب م3", "المحمل م3", "مصروف الإسمنت", "الإيصالات", "الحالة"],
          rows: data.rows.map((row) => [
            row.orderDate,
            String(row.orderNo),
            row.customerName,
            row.projectName,
            row.projectArea,
            row.pumpTypeName || "غير محدد",
            row.concreteGradeName,
            formatNumber(row.requestedQuantityM3),
            formatNumber(row.loadedQuantityM3),
            formatNumber(row.cementConsumptionKg),
            String(row.activeTicketCount),
            orderStatusLabels[row.orderStatus] ?? row.orderStatus
          ])
        }
      ]
    });
  };

  const printReport = useMutation({
    mutationFn: () => invokeApi<boolean>("print.html", auth.token ?? undefined, {
      html: buildReportDocument(),
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8,
      silent: false
    }),
    onError: (error: Error) => toast.showToast(error.message || "تعذرت طباعة تقرير المضخات.", "error")
  });
  const exportPdf = useMutation({
    mutationFn: () => invokeApi<string | null>("print.exportPdf", auth.token ?? undefined, {
      html: buildReportDocument(),
      defaultFileName: `pumps-report-${filters.fromDate}-${filters.toDate}.pdf`,
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8
    }),
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير تقرير المضخات.", "error")
  });

  const summaryColumns: Array<ColumnDef<PumpReportSummaryRow>> = [
    { header: "نوع الصب", accessorKey: "pumpTypeName" },
    { header: "عدد الطلبيات", cell: ({ row }) => row.original.totalOrderCount },
    { header: "عدد الإيصالات", cell: ({ row }) => row.original.totalTicketCount },
    { header: "إجمالي الكمية م3", cell: ({ row }) => formatNumber(row.original.totalLoadedQuantityM3) },
    { header: "إجمالي مصروف الإسمنت", cell: ({ row }) => formatNumber(row.original.totalCementConsumptionKg) },
    { header: "النسبة", cell: ({ row }) => `${formatNumber(row.original.percentageOfTotal)}%` }
  ];

  const detailColumns: Array<ColumnDef<PumpReportRow>> = [
    { header: "التاريخ", accessorKey: "orderDate" },
    { header: "رقم الطلبية", cell: ({ row }) => row.original.orderNo },
    { header: "الزبون", accessorKey: "customerName" },
    { header: "المشروع", accessorKey: "projectName" },
    { header: "المنطقة", accessorKey: "projectArea" },
    { header: "نوع الصب/المضخة", cell: ({ row }) => row.original.pumpTypeName || "غير محدد" },
    { header: "العيار/الخلطة", accessorKey: "concreteGradeName" },
    { header: "الكمية المطلوبة", cell: ({ row }) => formatNumber(row.original.requestedQuantityM3) },
    { header: "الكمية المحملة", cell: ({ row }) => formatNumber(row.original.loadedQuantityM3) },
    { header: "مصروف الإسمنت", cell: ({ row }) => formatNumber(row.original.cementConsumptionKg) },
    { header: "الإيصالات", cell: ({ row }) => row.original.activeTicketCount },
    { header: "حالة الطلبية", cell: ({ row }) => <OrderStatusBadge status={row.original.orderStatus} /> }
  ];

  const clearFilters = (): void => {
    setFilters({
      fromDate: today,
      toDate: today,
      pumpTypeId: "",
      customerId: "",
      projectId: "",
      materialKey: "",
      statusMode: "POSTED_ONLY"
    });
  };

  return (
    <section>
      <PageTitle
        title="تقرير المضخات وأنواع الصب"
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}>
              <RefreshCw size={16} className={report.isFetching ? "animate-spin" : ""} />
              تحديث
            </Button>
            {auth.has("reports.export_pdf") && (
              <Button type="button" variant="secondary" loading={exportPdf.isPending} onClick={() => exportPdf.mutate()}>
                <FileDown size={16} />
                PDF
              </Button>
            )}
            {auth.has("reports.print") && (
              <Button type="button" loading={printReport.isPending} onClick={() => printReport.mutate()}>
                <Printer size={16} />
                طباعة
              </Button>
            )}
          </div>
        }
      />

      <FilterPanel
        className="mb-4 rounded-lg border border-line bg-white shadow-sm"
        filtersActive={Boolean(
          filters.pumpTypeId ||
            filters.customerId ||
            filters.projectId ||
            filters.materialKey ||
            filters.statusMode !== "POSTED_ONLY" ||
            filters.fromDate !== today ||
            filters.toDate !== today
        )}
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(170px,1fr))_auto]">
          <Field label="من تاريخ">
            <Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} />
          </Field>
          <Field label="نوع الصب">
            <Select value={filters.pumpTypeId} onChange={(event) => setFilters({ ...filters, pumpTypeId: event.target.value })}>
              <option value="">كل الأنواع</option>
              {(filterData.data?.pumpTypes ?? []).map((pumpType) => (
                <option key={pumpType.id} value={pumpType.id}>
                  {pumpType.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="الحالة">
            <Select
              value={filters.statusMode}
              onChange={(event) => setFilters({ ...filters, statusMode: event.target.value as PumpReportFilters["statusMode"] })}
            >
              <option value="POSTED_ONLY">مرحلة فقط</option>
              <option value="ALL">الكل</option>
            </Select>
          </Field>
          <Button type="button" variant="secondary" onClick={clearFilters}>
            <X size={16} />
            مسح
          </Button>
          <Field label="الزبون">
            <Select
              value={filters.customerId}
              onChange={(event) => setFilters({ ...filters, customerId: event.target.value, projectId: "" })}
            >
              <option value="">كل الزبائن</option>
              {(filterData.data?.customers ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="المشروع">
            <Select value={filters.projectId} onChange={(event) => setFilters({ ...filters, projectId: event.target.value })}>
              <option value="">كل المشاريع</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="العيار/الخلطة">
            <Select value={filters.materialKey} onChange={(event) => setFilters({ ...filters, materialKey: event.target.value })}>
              <option value="">كل العيارات والخلطات</option>
              {(filterData.data?.concreteGrades ?? []).map((grade) => (
                <option key={grade.id} value={`grade:${grade.id}`}>
                  عيار {grade.name}
                </option>
              ))}
              {(filterData.data?.mixtures ?? []).map((mixture) => (
                <option key={mixture.id} value={`mixture:${mixture.id}`}>
                  خلطة {mixture.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-3 text-xs font-semibold text-slate-500">النتائج: {data.rows.length} طلبية.</div>
      </FilterPanel>

      <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="الطلبيات" value={formatNumber(data.totals.totalOrderCount)} />
        <StatCard title="الإيصالات" value={formatNumber(data.totals.totalTicketCount)} />
        <StatCard title="المطلوب م3" value={formatNumber(data.totals.totalRequestedQuantityM3)} />
        <StatCard title="المحمل م3" value={formatNumber(data.totals.totalLoadedQuantityM3)} />
        <StatCard title="مصروف الإسمنت" value={formatNumber(data.totals.totalCementConsumptionKg)} />
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-black text-ink">الملخص حسب نوع الصب</h2>
        <DataTable data={data.summary} columns={summaryColumns} empty="لا توجد كميات ضمن الفلاتر المحددة" />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-black text-ink">تفاصيل الطلبيات</h2>
        <div className="overflow-auto rounded-lg">
          <div className="min-w-[1250px]">
            <DataTable data={data.rows} columns={detailColumns} empty="لا توجد طلبيات ضمن الفلاتر المحددة" />
          </div>
        </div>
      </section>
    </section>
  );
}

function buildReportFilters(filters: PumpReportFilters): Record<string, string> {
  const payload: Record<string, string> = {
    fromDate: filters.fromDate,
    toDate: filters.toDate,
    statusMode: filters.statusMode
  };
  if (filters.pumpTypeId) payload.pumpTypeId = filters.pumpTypeId;
  if (filters.customerId) payload.customerId = filters.customerId;
  if (filters.projectId) payload.projectId = filters.projectId;
  if (filters.materialKey.startsWith("grade:")) payload.concreteGradeId = filters.materialKey.slice("grade:".length);
  if (filters.materialKey.startsWith("mixture:")) payload.mixtureId = filters.materialKey.slice("mixture:".length);
  return payload;
}

function OrderStatusBadge({ status }: { status: string }): JSX.Element {
  const styles: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700",
    POSTED: "bg-green-100 text-green-700",
    UNPOSTED: "bg-amber-100 text-amber-700",
    CLOSED: "bg-blue-100 text-blue-700",
    CANCELLED: "bg-red-100 text-red-700"
  };
  const labels: Record<string, string> = {
    DRAFT: "مسودة",
    POSTED: "مرحل",
    UNPOSTED: "إلغاء ترحيل",
    CLOSED: "مغلق",
    CANCELLED: "ملغى"
  };
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${styles[status] ?? styles.DRAFT}`}>
      {labels[status] ?? status}
    </span>
  );
}

const orderStatusLabels: Record<string, string> = {
  DRAFT: "مسودة",
  POSTED: "مرحل",
  UNPOSTED: "إلغاء ترحيل",
  CLOSED: "مغلق",
  CANCELLED: "ملغى"
};

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
