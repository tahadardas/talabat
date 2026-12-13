import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileDown, Printer, RefreshCw, X } from "lucide-react";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { ServerPager } from "../components/ServerPager";
import { filterSmartOptions } from "../components/search/filterSmartOptions";
import { SmartCombobox, type SmartSearchResult } from "../components/search/SmartCombobox";
import { useToast } from "../components/ToastProvider";
import { Button, Field, Input, PageTitle, Select, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { buildStandardReportHtml } from "../lib/printDocuments";
import type {
  BootstrapData,
  Customer,
  Driver,
  Project,
  TicketsReport,
  TicketsReportRow,
  Vehicle
} from "../lib/types";

const PAGE_SIZE = 100;
const PRINT_ROW_LIMIT = 1000;

interface TicketsReportFilterData {
  customers: Customer[];
  projects: Project[];
  vehicles: Vehicle[];
  drivers: Driver[];
}

interface TicketsReportFilters {
  fromDate: string;
  toDate: string;
  ticketNo: string;
  orderNo: string;
  customerId: string;
  projectId: string;
  vehicleId: string;
  driverId: string;
  ticketStatus: string;
}

const emptyFilters: TicketsReportFilters = {
  fromDate: "",
  toDate: "",
  ticketNo: "",
  orderNo: "",
  customerId: "",
  projectId: "",
  vehicleId: "",
  driverId: "",
  ticketStatus: ""
};

const TODAY_ISO = localDateIso(new Date());
const YEAR_START_ISO = `${TODAY_ISO.slice(0, 4)}-01-01`;

function createDefaultFilters(): TicketsReportFilters {
  return { ...emptyFilters, fromDate: YEAR_START_ISO, toDate: TODAY_ISO };
}

const emptyReport: TicketsReport = {
  rows: [],
  totalCount: 0,
  totals: {
    ticketCount: 0,
    activeTicketCount: 0,
    cancelledTicketCount: 0,
    deliveredQuantityM3: 0,
    totalDistanceKm: 0
  }
};

export function TicketsReportPage(): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState<TicketsReportFilters>(createDefaultFilters);
  const [page, setPage] = useState(0);

  const filterData = useQuery({
    queryKey: ["tickets-report-filters"],
    queryFn: () => invokeApi<TicketsReportFilterData>("reports.ticketsListFilters", auth.token ?? undefined),
    enabled: auth.has("reports.view")
  });

  const report = useQuery({
    queryKey: ["tickets-report", filters, page],
    queryFn: () =>
      invokeApi<TicketsReport>("reports.ticketsList", auth.token ?? undefined, buildPayload(filters, page, PAGE_SIZE)),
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

  const updateFilters = (patch: Partial<TicketsReportFilters>): void => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };

  const loadFullReport = (): Promise<TicketsReport> =>
    invokeApi<TicketsReport>("reports.ticketsList", auth.token ?? undefined, buildPayload(filters, 0, PRINT_ROW_LIMIT));

  const buildReportDocument = (fullReport: TicketsReport): string => {
    const settings = bootstrap.data?.settings;
    if (!settings) throw new Error("إعدادات الشركة غير متوفرة للطباعة.");
    const truncated = fullReport.totalCount > fullReport.rows.length;
    return buildStandardReportHtml({
      settings,
      fallbackLogoSource: defaultBrandLogoUrl,
      titleAr: "تقرير الإيصالات",
      titleEn: "Delivery Tickets Report",
      filters: {
        fromDate: filters.fromDate || "البداية",
        toDate: filters.toDate || "النهاية"
      },
      orientation: "landscape",
      stats: [
        { label: "الإيصالات", value: formatNumber(fullReport.totals.ticketCount) },
        { label: "الفعالة", value: formatNumber(fullReport.totals.activeTicketCount) },
        { label: "الملغاة", value: formatNumber(fullReport.totals.cancelledTicketCount) },
        { label: "الكمية المسلّمة م3", value: formatNumber(fullReport.totals.deliveredQuantityM3) },
        { label: "إجمالي المسافة كم", value: formatNumber(fullReport.totals.totalDistanceKm) }
      ],
      tables: [
        ...(truncated
          ? [
              {
                title: "تنبيه",
                headers: ["الملاحظة"],
                rows: [
                  [
                    `يوجد ${fullReport.totalCount} إيصالًا مطابقًا، وعُرض أول ${fullReport.rows.length} في هذا التقرير. ضيّق الفلاتر لطباعة الباقي.`
                  ]
                ]
              }
            ]
          : []),
        {
          title: "الإيصالات",
          headers: [
            "رقم الإيصال",
            "التاريخ",
            "الوقت",
            "رقم الطلبية",
            "الزبون",
            "المشروع",
            "السيارة",
            "اللوحة",
            "السائق",
            "العيار/الخلطة",
            "الكمية م3",
            "المسافة كم",
            "حالة الإيصال",
            "حالة الطباعة"
          ],
          rows: fullReport.rows.map((row) => [
            String(row.ticketNo),
            row.ticketDate,
            row.departureTime,
            String(row.orderNo),
            row.customerName,
            row.projectName,
            row.vehicleNo,
            row.plateNo,
            row.driverName,
            row.materialName || "-",
            formatNumber(row.deliveredQuantityM3),
            formatNumber(row.distanceKm),
            ticketStatusLabels[row.ticketStatus] ?? row.ticketStatus,
            printStatusLabels[row.printStatus] ?? row.printStatus
          ])
        }
      ]
    });
  };

  const printReport = useMutation({
    mutationFn: async () => {
      const fullReport = await loadFullReport();
      await invokeApi<boolean>("print.html", auth.token ?? undefined, {
        html: buildReportDocument(fullReport),
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8,
        silent: false
      });
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذرت طباعة تقرير الإيصالات.", "error")
  });
  const exportPdf = useMutation({
    mutationFn: async () => {
      const fullReport = await loadFullReport();
      await invokeApi<string | null>("print.exportPdf", auth.token ?? undefined, {
        html: buildReportDocument(fullReport),
        defaultFileName: `tickets-report-${dateStamp()}.pdf`,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8
      });
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير تقرير الإيصالات.", "error")
  });

  const columns: Array<ColumnDef<TicketsReportRow>> = [
    { header: "رقم الإيصال", cell: ({ row }) => row.original.ticketNo },
    { header: "التاريخ", accessorKey: "ticketDate" },
    { header: "الوقت", accessorKey: "departureTime" },
    { header: "رقم الطلبية", cell: ({ row }) => row.original.orderNo },
    { header: "الزبون", accessorKey: "customerName" },
    { header: "المشروع", accessorKey: "projectName" },
    { header: "المنطقة", accessorKey: "projectArea" },
    { header: "السيارة", accessorKey: "vehicleNo" },
    { header: "اللوحة", accessorKey: "plateNo" },
    { header: "السائق", accessorKey: "driverName" },
    { header: "العيار/الخلطة", accessorKey: "materialName" },
    { header: "الكمية م3", cell: ({ row }) => formatNumber(row.original.deliveredQuantityM3) },
    { header: "المسافة كم", cell: ({ row }) => formatNumber(row.original.distanceKm) },
    {
      header: "حالة الإيصال",
      cell: ({ row }) => <StatusBadge status={row.original.ticketStatus} labels={ticketStatusLabels} />
    },
    {
      header: "حالة الطباعة",
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
            row.original.printStatus === "PRINTED" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          {printStatusLabels[row.original.printStatus] ?? row.original.printStatus}
        </span>
      )
    }
  ];

  const filtersActive =
    (filters.fromDate !== "" && filters.fromDate !== YEAR_START_ISO) ||
    (filters.toDate !== "" && filters.toDate !== TODAY_ISO) ||
    Boolean(
      filters.ticketNo ||
        filters.orderNo ||
        filters.customerId ||
        filters.projectId ||
        filters.vehicleId ||
        filters.driverId ||
        filters.ticketStatus
    );

  return (
    <section>
      <PageTitle
        title="تقرير الإيصالات"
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
          <Field label="رقم الإيصال">
            <Input
              type="text"
              inputMode="numeric"
              placeholder="مثال: 200006"
              value={filters.ticketNo}
              onChange={(event) => updateFilters({ ticketNo: event.target.value })}
            />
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
          <Field label="السيارة">
            <Select value={filters.vehicleId} onChange={(event) => updateFilters({ vehicleId: event.target.value })}>
              <option value="">كل السيارات</option>
              {(filterData.data?.vehicles ?? []).map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.vehicleNo} - {vehicle.plateNo}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="السائق">
            <Select value={filters.driverId} onChange={(event) => updateFilters({ driverId: event.target.value })}>
              <option value="">كل السائقين</option>
              {(filterData.data?.drivers ?? []).map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="حالة الإيصال">
            <Select
              value={filters.ticketStatus}
              onChange={(event) => updateFilters({ ticketStatus: event.target.value })}
            >
              <option value="">كل الحالات</option>
              <option value="ACTIVE">فعال</option>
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
          إجمالي الإيصالات المطابقة: {formatNumber(data.totalCount)} — الإجماليات أدناه تحتسب الإيصالات الفعالة فقط.
        </div>
      </FilterPanel>

      <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="الإيصالات المطابقة" value={formatNumber(data.totalCount)} />
        <StatCard title="الفعالة" value={formatNumber(data.totals.activeTicketCount)} />
        <StatCard title="الملغاة" value={formatNumber(data.totals.cancelledTicketCount)} />
        <StatCard title="الكمية المسلّمة م3" value={formatNumber(data.totals.deliveredQuantityM3)} />
        <StatCard title="إجمالي المسافة كم" value={formatNumber(data.totals.totalDistanceKm)} />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-black text-ink">نتائج البحث</h2>
        <div className="overflow-auto rounded-lg">
          <div className="min-w-[1500px]">
            <DataTable
              data={data.rows}
              columns={columns}
              pageSize={PAGE_SIZE}
              enableSorting={false}
              loading={report.isLoading}
              empty="لا توجد إيصالات ضمن الفلاتر المحددة"
              emptyDescription="جرّب توسيع نطاق التاريخ أو إدخال رقم إيصال أو طلبية آخر."
              footer={
                <ServerPager page={page} pageSize={PAGE_SIZE} totalCount={data.totalCount} onPageChange={setPage} />
              }
            />
          </div>
        </div>
      </section>
    </section>
  );
}

function buildPayload(filters: TicketsReportFilters, page: number, pageSize: number): Record<string, string | number> {
  const payload: Record<string, string | number> = { page, pageSize };
  if (filters.fromDate) payload.fromDate = filters.fromDate;
  if (filters.toDate) payload.toDate = filters.toDate;
  if (filters.ticketNo.trim()) payload.ticketNo = filters.ticketNo.trim();
  if (filters.orderNo.trim()) payload.orderNo = filters.orderNo.trim();
  if (filters.customerId) payload.customerId = filters.customerId;
  if (filters.projectId) payload.projectId = filters.projectId;
  if (filters.vehicleId) payload.vehicleId = filters.vehicleId;
  if (filters.driverId) payload.driverId = filters.driverId;
  if (filters.ticketStatus) payload.ticketStatus = filters.ticketStatus;
  return payload;
}

function StatusBadge({ status, labels }: { status: string; labels: Record<string, string> }): JSX.Element {
  const styles: Record<string, string> = {
    ACTIVE: "bg-green-100 text-green-700",
    CANCELLED: "bg-red-100 text-red-700"
  };
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${styles[status] ?? styles.ACTIVE}`}>
      {labels[status] ?? status}
    </span>
  );
}

const ticketStatusLabels: Record<string, string> = {
  ACTIVE: "فعال",
  CANCELLED: "ملغى"
};

const printStatusLabels: Record<string, string> = {
  NOT_PRINTED: "لم يُطبع",
  PRINTED: "مطبوع",
  REPRINTED: "أعيد طبعه"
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
