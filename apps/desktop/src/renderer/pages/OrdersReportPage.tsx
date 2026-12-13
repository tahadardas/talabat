import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileDown, ListChecks, Printer, RefreshCw, X, CheckCircle2 } from "lucide-react";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { ServerPager } from "../components/ServerPager";
import { filterSmartOptions } from "../components/search/filterSmartOptions";
import { SmartCombobox, type SmartSearchResult } from "../components/search/SmartCombobox";
import { useToast } from "../components/ToastProvider";
import { Button, Field, Input, Modal, PageTitle, Select, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { buildStandardReportHtml } from "../lib/printDocuments";
import type {
  BootstrapData,
  ConcreteGrade,
  Customer,
  Mixture,
  OrdersReport,
  OrdersReportRow,
  Project
} from "../lib/types";

const PAGE_SIZE = 100;
const PRINT_ROW_LIMIT = 1000;

interface OrdersReportFilterData {
  customers: Customer[];
  projects: Project[];
  concreteGrades: ConcreteGrade[];
  mixtures: Mixture[];
}

interface OrdersReportFilters {
  fromDate: string;
  toDate: string;
  orderNo: string;
  customerId: string;
  projectId: string;
  materialKey: string;
  postingStatus: string;
}

interface BulkPostOrdersResult {
  totalMatchedCount: number;
  postableCount: number;
  postedCount: number;
  failed: Array<{ orderId: string; orderNo: number; reason: string }>;
}

const emptyFilters: OrdersReportFilters = {
  fromDate: "",
  toDate: "",
  orderNo: "",
  customerId: "",
  projectId: "",
  materialKey: "",
  postingStatus: ""
};

const TODAY_ISO = localDateIso(new Date());
const YEAR_START_ISO = `${TODAY_ISO.slice(0, 4)}-01-01`;

function createDefaultFilters(): OrdersReportFilters {
  return { ...emptyFilters, fromDate: YEAR_START_ISO, toDate: TODAY_ISO };
}

const emptyReport: OrdersReport = {
  rows: [],
  totalCount: 0,
  totals: {
    orderCount: 0,
    ticketCount: 0,
    deliveredQuantityM3: 0,
    cementConsumptionKg: 0
  }
};

export function OrdersReportPage(): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState<OrdersReportFilters>(createDefaultFilters);
  const [page, setPage] = useState(0);
  const [postAllConfirmOpen, setPostAllConfirmOpen] = useState(false);

  const filterData = useQuery({
    queryKey: ["orders-report-filters"],
    queryFn: () => invokeApi<OrdersReportFilterData>("reports.ordersListFilters", auth.token ?? undefined),
    enabled: auth.has("reports.view")
  });

  const report = useQuery({
    queryKey: ["orders-report", filters, page],
    queryFn: () =>
      invokeApi<OrdersReport>("reports.ordersList", auth.token ?? undefined, buildPayload(filters, page, PAGE_SIZE)),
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

  const customerOptions = useMemo<SmartSearchResult[]>(
    () => (filterData.data?.customers ?? []).map((customer) => ({ id: customer.id, label: customer.name })),
    [filterData.data?.customers]
  );

  const projectOptions = useMemo<SmartSearchResult[]>(
    () => projects.map((project) => ({ id: project.id, label: project.name })),
    [projects]
  );

  const customerName = filterData.data?.customers.find((customer) => customer.id === filters.customerId)?.name ?? "";
  const projectName = projects.find((project) => project.id === filters.projectId)?.name ?? "";

  const data = report.data ?? emptyReport;

  const updateFilters = (patch: Partial<OrdersReportFilters>): void => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };

  const loadFullReport = (): Promise<OrdersReport> =>
    invokeApi<OrdersReport>("reports.ordersList", auth.token ?? undefined, buildPayload(filters, 0, PRINT_ROW_LIMIT));

  const buildReportDocument = (fullReport: OrdersReport): string => {
    const settings = bootstrap.data?.settings;
    if (!settings) throw new Error("إعدادات الشركة غير متوفرة للطباعة.");
    const truncated = fullReport.totalCount > fullReport.rows.length;
    return buildStandardReportHtml({
      settings,
      fallbackLogoSource: defaultBrandLogoUrl,
      titleAr: "تقرير الطلبيات",
      titleEn: "Orders Report",
      filters: {
        fromDate: filters.fromDate || "البداية",
        toDate: filters.toDate || "النهاية"
      },
      orientation: "landscape",
      stats: [
        { label: "الطلبيات", value: formatNumber(fullReport.totals.orderCount) },
        { label: "الإيصالات", value: formatNumber(fullReport.totals.ticketCount) },
        { label: "الكمية المسلّمة م3", value: formatNumber(fullReport.totals.deliveredQuantityM3) },
        { label: "الإسمنت المصروف كغ", value: formatNumber(fullReport.totals.cementConsumptionKg) }
      ],
      tables: [
        ...(truncated
          ? [
              {
                title: "تنبيه",
                headers: ["الملاحظة"],
                rows: [
                  [
                    `يوجد ${fullReport.totalCount} طلبية مطابقة، وعُرض أول ${fullReport.rows.length} في هذا التقرير. ضيّق الفلاتر لطباعة الباقي.`
                  ]
                ]
              }
            ]
          : []),
        {
          title: "الطلبيات",
          headers: [
            "رقم الطلبية",
            "التاريخ",
            "الزبون",
            "المشروع",
            "العيار/الخلطة",
            "المطلوب م3",
            "المسلّم م3",
            "الإيصالات",
            "نوع الضخ",
            "المندوب",
            "الحالة"
          ],
          rows: fullReport.rows.map((row) => [
            String(row.orderNo),
            row.orderDate,
            row.customerName,
            row.projectName,
            row.materialName || "-",
            formatNumber(row.requestedQuantityM3),
            formatNumber(row.deliveredQuantityM3),
            String(row.activeTicketCount),
            row.pumpType || "-",
            row.delegateName || "-",
            orderStatusLabels[row.postingStatus] ?? row.postingStatus
          ])
        }
      ]
    });
  };

  const postAllUnposted = useMutation({
    mutationFn: () =>
      invokeApi<BulkPostOrdersResult>("reports.ordersPostAll", auth.token ?? undefined, buildPayload(filters, 0, 1)),
    onSuccess: async (result) => {
      setPostAllConfirmOpen(false);
      await report.refetch();
      if (result.failed.length > 0) {
        const failedOrders = result.failed.slice(0, 10).map((row) => row.orderNo).join(", ");
        const suffix = result.failed.length > 10 ? "..." : "";
        toast.showToast(
          `تم ترحيل ${result.postedCount} طلبية، وتعذر ترحيل ${result.failed.length}: ${failedOrders}${suffix}`,
          "warning"
        );
        return;
      }
      const message =
        result.postedCount > 0
          ? `تم ترحيل ${result.postedCount} طلبية بنجاح.`
          : "لا توجد طلبيات غير مرحلة ضمن النتائج الحالية.";
      toast.showToast(message, "success");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر ترحيل الطلبيات.", "error")
  });

  const showUnpostedOrders = (): void => {
    setFilters({ ...emptyFilters, postingStatus: "NOT_POSTED" });
    setPage(0);
  };

  const printReport = useMutation({    mutationFn: async () => {
      const fullReport = await loadFullReport();
      await invokeApi<boolean>("print.html", auth.token ?? undefined, {
        html: buildReportDocument(fullReport),
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8,
        silent: false
      });
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذرت طباعة تقرير الطلبيات.", "error")
  });
  const exportPdf = useMutation({
    mutationFn: async () => {
      const fullReport = await loadFullReport();
      await invokeApi<string | null>("print.exportPdf", auth.token ?? undefined, {
        html: buildReportDocument(fullReport),
        defaultFileName: `orders-report-${dateStamp()}.pdf`,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8
      });
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير تقرير الطلبيات.", "error")
  });

  const columns: Array<ColumnDef<OrdersReportRow>> = [
    { header: "رقم الطلبية", cell: ({ row }) => row.original.orderNo },
    { header: "التاريخ", accessorKey: "orderDate" },
    { header: "الزبون", accessorKey: "customerName" },
    { header: "المشروع", accessorKey: "projectName" },
    { header: "المنطقة", accessorKey: "projectArea" },
    { header: "العيار/الخلطة", accessorKey: "materialName" },
    { header: "المطلوب م3", cell: ({ row }) => formatNumber(row.original.requestedQuantityM3) },
    { header: "المسلّم م3", cell: ({ row }) => formatNumber(row.original.deliveredQuantityM3) },
    { header: "الإيصالات", cell: ({ row }) => row.original.activeTicketCount },
    { header: "نوع الضخ", cell: ({ row }) => row.original.pumpType || "-" },
    { header: "المندوب", cell: ({ row }) => row.original.delegateName || "-" },
    {
      header: "الحالة",
      cell: ({ row }) => <StatusBadge status={row.original.postingStatus} labels={orderStatusLabels} />
    }
  ];

  const filtersActive =
    (filters.fromDate !== "" && filters.fromDate !== YEAR_START_ISO) ||
    (filters.toDate !== "" && filters.toDate !== TODAY_ISO) ||
    Boolean(filters.orderNo || filters.customerId || filters.projectId || filters.materialKey || filters.postingStatus);

  return (
    <section>
      <PageTitle
        title="تقرير الطلبيات"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {auth.has("orders.post") && (
              <Button type="button" variant="secondary" onClick={showUnpostedOrders}>
                <ListChecks size={16} />
                عرض غير المرحلة
              </Button>
            )}
            {auth.has("orders.post") && filters.postingStatus === "NOT_POSTED" && (
              <Button
                type="button"
                variant="danger"
                disabled={data.totalCount === 0}
                onClick={() => setPostAllConfirmOpen(true)}
              >
                <CheckCircle2 size={16} />
                ترحيل الكل ({formatNumber(data.totalCount)})
              </Button>
            )}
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
        filtersActive={filtersActive}
        summary={<span className="text-xs font-bold text-slate-500">النتائج: {formatNumber(data.totalCount)}</span>}
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(170px,1fr))_auto]">
          <Field label="من تاريخ">
            <Input type="date" value={filters.fromDate} onChange={(event) => updateFilters({ fromDate: event.target.value })} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={filters.toDate} onChange={(event) => updateFilters({ toDate: event.target.value })} />
          </Field>
          <Field label="رقم الطلبية">
            <Input
              type="text"
              inputMode="numeric"
              placeholder="مثال: 2276"
              value={filters.orderNo}
              onChange={(event) => updateFilters({ orderNo: event.target.value })}
            />
          </Field>
          <Field label="الزبون">
            <SmartCombobox
              value={filters.customerId}
              displayValue={customerName}
              onSearch={async (query) => filterSmartOptions(customerOptions, query)}
              onChange={(id) => updateFilters({ customerId: id, projectId: "" })}
              placeholder="اكتب اسم الزبون..."
              emptyMessage="لا يوجد زبون بهذا الاسم"
            />
          </Field>
          <Field label="المشروع">
            <SmartCombobox
              value={filters.projectId}
              displayValue={projectName}
              onSearch={async (query) => filterSmartOptions(projectOptions, query)}
              onChange={(id) => updateFilters({ projectId: id })}
              placeholder="اكتب اسم المشروع..."
              emptyMessage="لا يوجد مشروع بهذا الاسم"
            />
          </Field>
          <Field label="العيار/الخلطة">
            <Select value={filters.materialKey} onChange={(event) => updateFilters({ materialKey: event.target.value })}>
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
          <Field label="حالة الطلبية">
            <Select
              value={filters.postingStatus}
              onChange={(event) => updateFilters({ postingStatus: event.target.value })}
            >
              <option value="">كل الحالات</option>
              <option value="NOT_POSTED">غير مرحلة</option>
              <option value="POSTED">مرحل</option>
              <option value="UNPOSTED">إلغاء ترحيل</option>
              <option value="DRAFT">مسودة</option>
              <option value="CLOSED">مغلق</option>
              <option value="CANCELLED">ملغى</option>
            </Select>
          </Field>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setFilters(emptyFilters);
              setPage(0);
            }}
          >
            <X size={16} />
            مسح
          </Button>
        </div>
        <div className="mt-3 text-xs font-semibold text-slate-500">
          إجمالي الطلبيات المطابقة: {formatNumber(data.totalCount)}
        </div>
      </FilterPanel>

      <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="الطلبيات المطابقة" value={formatNumber(data.totalCount)} />
        <StatCard title="الإيصالات" value={formatNumber(data.totals.ticketCount)} />
        <StatCard title="الكمية المسلّمة م3" value={formatNumber(data.totals.deliveredQuantityM3)} />
        <StatCard title="الإسمنت المصروف كغ" value={formatNumber(data.totals.cementConsumptionKg)} />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-black text-ink">نتائج البحث</h2>
        <div className="overflow-auto rounded-lg">
          <div className="min-w-[1300px]">
            <DataTable
              data={data.rows}
              columns={columns}
              pageSize={PAGE_SIZE}
              enableSorting={false}
              loading={report.isLoading}
              empty="لا توجد طلبيات ضمن الفلاتر المحددة"
              emptyDescription="جرّب توسيع نطاق التاريخ أو إدخال رقم طلبية آخر."
              footer={
                <ServerPager page={page} pageSize={PAGE_SIZE} totalCount={data.totalCount} onPageChange={setPage} />
              }
            />
          </div>
        </div>
      </section>

      <Modal
        title="تأكيد ترحيل الطلبيات غير المرحلة"
        open={postAllConfirmOpen}
        onClose={() => setPostAllConfirmOpen(false)}
      >
        <div className="space-y-3">
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
            سيتم ترحيل {formatNumber(data.totalCount)} طلبية غير مرحلة (مسودة أو ملغى ترحيلها) ضمن الفلاتر الحالية.
            يُخصم الإسمنت لكل طلبية حسب عيارها أو خلطتها، والطلبيات التي لا تحتوي إيصالات فعالة لن تُرحّل.
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPostAllConfirmOpen(false)}>
              إلغاء
            </Button>
            <Button type="button" variant="danger" loading={postAllUnposted.isPending} onClick={() => postAllUnposted.mutate()}>
              تأكيد الترحيل
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

function buildPayload(filters: OrdersReportFilters, page: number, pageSize: number): Record<string, string | number> {
  const payload: Record<string, string | number> = { page, pageSize };
  if (filters.fromDate) payload.fromDate = filters.fromDate;
  if (filters.toDate) payload.toDate = filters.toDate;
  if (filters.orderNo.trim()) payload.orderNo = filters.orderNo.trim();
  if (filters.customerId) payload.customerId = filters.customerId;
  if (filters.projectId) payload.projectId = filters.projectId;
  if (filters.postingStatus) payload.postingStatus = filters.postingStatus;
  if (filters.materialKey.startsWith("grade:")) payload.concreteGradeId = filters.materialKey.slice("grade:".length);
  if (filters.materialKey.startsWith("mixture:")) payload.mixtureId = filters.materialKey.slice("mixture:".length);
  return payload;
}

function StatusBadge({ status, labels }: { status: string; labels: Record<string, string> }): JSX.Element {
  const styles: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700",
    POSTED: "bg-green-100 text-green-700",
    UNPOSTED: "bg-amber-100 text-amber-700",
    CLOSED: "bg-blue-100 text-blue-700",
    CANCELLED: "bg-red-100 text-red-700"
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

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function localDateIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
