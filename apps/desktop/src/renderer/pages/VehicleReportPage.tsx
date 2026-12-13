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
  Customer,
  Driver,
  Project,
  Vehicle,
  VehicleReport,
  VehicleReportByVehicleRow,
  VehicleReportRow
} from "../lib/types";

const today = new Date().toISOString().slice(0, 10);

interface VehicleReportFilterData {
  customers: Customer[];
  projects: Project[];
  vehicles: Vehicle[];
  drivers: Driver[];
}

interface VehicleReportFilters {
  fromDate: string;
  toDate: string;
  vehicleId: string;
  driverId: string;
  customerId: string;
  projectId: string;
  orderStatus: string;
  ticketStatus: string;
}

const emptyReport: VehicleReport = {
  rows: [],
  totals: {
    totalOrderCount: 0,
    totalTicketCount: 0,
    totalDeliveredQuantityM3: 0,
    totalDistanceKm: 0,
    averageDistanceKm: 0
  },
  byVehicle: []
};

export function VehicleReportPage(): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState<VehicleReportFilters>({
    fromDate: today,
    toDate: today,
    vehicleId: "",
    driverId: "",
    customerId: "",
    projectId: "",
    orderStatus: "",
    ticketStatus: ""
  });

  const filterData = useQuery({
    queryKey: ["vehicle-report-filters"],
    queryFn: () => invokeApi<VehicleReportFilterData>("reports.vehiclesFilters", auth.token ?? undefined),
    enabled: auth.has("vehicles.reports")
  });

  const report = useQuery({
    queryKey: ["vehicle-report", filters],
    queryFn: () => invokeApi<VehicleReport>("reports.vehicles", auth.token ?? undefined, cleanFilters(filters)),
    enabled: auth.has("vehicles.reports")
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
      titleAr: "تقرير السيارات",
      titleEn: "Vehicles Report",
      filters,
      orientation: "landscape",
      stats: [
        { label: "الطلبيات", value: formatNumber(data.totals.totalOrderCount) },
        { label: "الإيصالات", value: formatNumber(data.totals.totalTicketCount) },
        { label: "إجمالي الكمية م3", value: formatNumber(data.totals.totalDeliveredQuantityM3) },
        { label: "إجمالي المسافة كم", value: formatNumber(data.totals.totalDistanceKm) },
        { label: "متوسط المسافة/رحلة", value: formatNumber(data.totals.averageDistanceKm) }
      ],
      tables: [
        {
          title: "إجماليات حسب السيارة",
          headers: ["رقم السيارة", "اللوحة", "الموديل", "الطلبيات", "الإيصالات", "الكمية م3", "المسافة كم", "متوسط المسافة"],
          rows: data.byVehicle.map((row) => [
            row.vehicleNo,
            row.plateNo,
            row.modelName || "-",
            String(row.totalOrderCount),
            String(row.totalTicketCount),
            formatNumber(row.totalDeliveredQuantityM3),
            formatNumber(row.totalDistanceKm),
            formatNumber(row.averageDistanceKm)
          ])
        },
        {
          title: "تفاصيل الرحلات",
          headers: ["رقم السيارة", "اللوحة", "السائق", "الطلبية", "الإيصال", "التاريخ", "الزبون", "المشروع", "العيار", "الكمية م3", "المسافة كم", "حالة الطلب", "حالة الإيصال"],
          rows: data.rows.map((row) => [
            row.vehicleNo,
            row.plateNo,
            row.driverName,
            String(row.orderNo),
            String(row.ticketNo),
            row.ticketDate,
            row.customerName,
            row.projectName,
            row.concreteGradeName,
            formatNumber(row.deliveredQuantityM3),
            formatNumber(row.ticketDistanceSnapshotKm),
            orderStatusLabels[row.orderStatus] ?? row.orderStatus,
            ticketStatusLabels[row.ticketStatus] ?? row.ticketStatus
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
    onError: (error: Error) => toast.showToast(error.message || "تعذرت طباعة تقرير السيارات.", "error")
  });
  const exportPdf = useMutation({
    mutationFn: () => invokeApi<string | null>("print.exportPdf", auth.token ?? undefined, {
      html: buildReportDocument(),
      defaultFileName: `vehicles-report-${filters.fromDate}-${filters.toDate}.pdf`,
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8
    }),
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير تقرير السيارات.", "error")
  });

  const columns: Array<ColumnDef<VehicleReportRow>> = [
    { header: "رقم السيارة", accessorKey: "vehicleNo" },
    { header: "رقم اللوحة", accessorKey: "plateNo" },
    { header: "الموديل / الصانع", accessorKey: "modelName" },
    { header: "السائق", accessorKey: "driverName" },
    { header: "رقم الطلب", cell: ({ row }) => row.original.orderNo },
    { header: "رقم الإيصال", cell: ({ row }) => row.original.ticketNo },
    { header: "التاريخ", accessorKey: "ticketDate" },
    { header: "وقت الخروج", accessorKey: "departureTime" },
    { header: "الزبون", accessorKey: "customerName" },
    { header: "المشروع", accessorKey: "projectName" },
    { header: "المنطقة", accessorKey: "projectArea" },
    { header: "العيار/الخلطة", accessorKey: "concreteGradeName" },
    { header: "الكمية م3", cell: ({ row }) => formatNumber(row.original.deliveredQuantityM3) },
    { header: "المسافة كم", cell: ({ row }) => formatNumber(row.original.ticketDistanceSnapshotKm) },
    { header: "حالة الطلب", cell: ({ row }) => <StatusBadge status={row.original.orderStatus} labels={orderStatusLabels} /> },
    { header: "حالة الإيصال", cell: ({ row }) => <StatusBadge status={row.original.ticketStatus} labels={ticketStatusLabels} /> }
  ];

  const byVehicleColumns: Array<ColumnDef<VehicleReportByVehicleRow>> = [
    { header: "رقم السيارة", accessorKey: "vehicleNo" },
    { header: "رقم اللوحة", accessorKey: "plateNo" },
    { header: "الموديل / الصانع", accessorKey: "modelName" },
    { header: "الطلبيات", cell: ({ row }) => row.original.totalOrderCount },
    { header: "الإيصالات", cell: ({ row }) => row.original.totalTicketCount },
    { header: "إجمالي الكمية م3", cell: ({ row }) => formatNumber(row.original.totalDeliveredQuantityM3) },
    { header: "إجمالي المسافة كم", cell: ({ row }) => formatNumber(row.original.totalDistanceKm) },
    { header: "متوسط المسافة/رحلة", cell: ({ row }) => formatNumber(row.original.averageDistanceKm) }
  ];

  const clearFilters = (): void => {
    setFilters({
      fromDate: today,
      toDate: today,
      vehicleId: "",
      driverId: "",
      customerId: "",
      projectId: "",
      orderStatus: "",
      ticketStatus: ""
    });
  };

  return (
    <section>
      <PageTitle
        title="تقرير السيارات"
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
          filters.vehicleId ||
            filters.driverId ||
            filters.customerId ||
            filters.projectId ||
            filters.orderStatus ||
            filters.ticketStatus ||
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
          <Field label="السيارة">
            <Select value={filters.vehicleId} onChange={(event) => setFilters({ ...filters, vehicleId: event.target.value })}>
              <option value="">كل السيارات</option>
              {(filterData.data?.vehicles ?? []).map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.vehicleNo} - {vehicle.plateNo}{vehicle.modelName ? ` — ${vehicle.modelName}` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="السائق">
            <Select value={filters.driverId} onChange={(event) => setFilters({ ...filters, driverId: event.target.value })}>
              <option value="">كل السائقين</option>
              {(filterData.data?.drivers ?? []).map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name}
                </option>
              ))}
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
          <Field label="حالة الطلب">
            <Select value={filters.orderStatus} onChange={(event) => setFilters({ ...filters, orderStatus: event.target.value })}>
              <option value="">كل الحالات</option>
              <option value="DRAFT">مسودة</option>
              <option value="POSTED">مرحل</option>
              <option value="UNPOSTED">إلغاء ترحيل</option>
              <option value="CLOSED">مغلق</option>
              <option value="CANCELLED">ملغى</option>
            </Select>
          </Field>
          <Field label="حالة الإيصال">
            <Select value={filters.ticketStatus} onChange={(event) => setFilters({ ...filters, ticketStatus: event.target.value })}>
              <option value="">كل الحالات</option>
              <option value="ACTIVE">فعال</option>
              <option value="CANCELLED">ملغى</option>
            </Select>
          </Field>
        </div>
        <div className="mt-3 text-xs font-semibold text-slate-500">
          النتائج: {data.rows.length} صف. الإجماليات تحتسب الإيصالات الفعالة فقط.
        </div>
      </FilterPanel>

      <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="الطلبيات" value={formatNumber(data.totals.totalOrderCount)} />
        <StatCard title="الإيصالات" value={formatNumber(data.totals.totalTicketCount)} />
        <StatCard title="إجمالي الكمية م3" value={formatNumber(data.totals.totalDeliveredQuantityM3)} />
        <StatCard title="إجمالي المسافة كم" value={formatNumber(data.totals.totalDistanceKm)} />
        <StatCard title="متوسط المسافة/رحلة" value={formatNumber(data.totals.averageDistanceKm)} />
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-black text-ink">إجماليات حسب السيارة</h2>
        <DataTable data={data.byVehicle} columns={byVehicleColumns} empty="لا توجد إجماليات سيارات ضمن الفلاتر المحددة" />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-black text-ink">تفاصيل الرحلات</h2>
        <div className="overflow-auto rounded-lg">
          <div className="min-w-[1500px]">
            <DataTable data={data.rows} columns={columns} empty="لا توجد إيصالات ضمن الفلاتر المحددة" />
          </div>
        </div>
      </section>
    </section>
  );
}

function cleanFilters(filters: VehicleReportFilters): Partial<VehicleReportFilters> {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== "")) as Partial<VehicleReportFilters>;
}

function StatusBadge({ status, labels }: { status: string; labels: Record<string, string> }): JSX.Element {
  const styles: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700",
    POSTED: "bg-green-100 text-green-700",
    UNPOSTED: "bg-amber-100 text-amber-700",
    CLOSED: "bg-blue-100 text-blue-700",
    CANCELLED: "bg-red-100 text-red-700",
    ACTIVE: "bg-green-100 text-green-700"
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

const ticketStatusLabels: Record<string, string> = {
  ACTIVE: "فعال",
  CANCELLED: "ملغى"
};

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
