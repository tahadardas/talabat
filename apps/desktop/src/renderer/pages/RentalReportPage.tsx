import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileText, Printer, RefreshCw, X } from "lucide-react";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { Button, Field, Input, PageTitle, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { buildRentedAssetsReportHtml } from "../lib/printDocuments";
import type { BootstrapData, RentalPumpReportRow, RentalReport, RentalVehicleOwnerSummaryRow, RentalVehicleReportRow } from "../lib/types";
import { useToast } from "../components/ToastProvider";

const today = new Date().toISOString().slice(0, 10);

interface RentalReportFilters {
  fromDate: string;
  toDate: string;
}

const emptyReport: RentalReport = {
  vehicles: [],
  pumps: [],
  vehicleOwners: [],
  totals: {
    rentedVehicleTripCount: 0,
    rentedVehicleQuantityM3: 0,
    rentedVehicleDistanceKm: 0,
    rentedPumpOrderCount: 0,
    rentedPumpTicketCount: 0,
    rentedPumpRequestedQuantityM3: 0,
    rentedPumpLoadedQuantityM3: 0
  }
};

export function RentalReportPage(): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState<RentalReportFilters>({ fromDate: today, toDate: today });

  const report = useQuery({
    queryKey: ["rental-report", filters],
    queryFn: () => invokeApi<RentalReport>("reports.rentals", auth.token ?? undefined, filters),
    enabled: auth.has("reports.view")
  });

  const bootstrap = useQuery({
    queryKey: ["bootstrap"],
    queryFn: () => invokeApi<BootstrapData>("bootstrap.get", auth.token ?? undefined)
  });

  const data = report.data ?? emptyReport;

  const ownerColumns: Array<ColumnDef<RentalVehicleOwnerSummaryRow>> = [
    { header: "صاحب السيارة", accessorKey: "ownerName" },
    { header: "عدد الرحلات", cell: ({ row }) => formatNumber(row.original.tripCount) },
    { header: "الكمية المصبوبة م3", cell: ({ row }) => formatNumber(row.original.deliveredQuantityM3) },
    { header: "المسافة كم", cell: ({ row }) => formatNumber(row.original.distanceKm) }
  ];

  const vehicleColumns: Array<ColumnDef<RentalVehicleReportRow>> = [
    { header: "التاريخ", accessorKey: "ticketDate" },
    { header: "الإيصال", cell: ({ row }) => row.original.ticketNo },
    { header: "وقت الخروج", accessorKey: "departureTime" },
    { header: "السيارة", accessorKey: "vehicleNo" },
    { header: "اللوحة", accessorKey: "plateNo" },
    { header: "صاحب السيارة", accessorKey: "rentalOwnerName" },
    { header: "نهاية الإيجار", accessorKey: "rentalEndDate" },
    { header: "السائق", accessorKey: "driverName" },
    { header: "الطلبية", cell: ({ row }) => row.original.orderNo },
    { header: "الزبون", accessorKey: "customerName" },
    { header: "المشروع", accessorKey: "projectName" },
    { header: "الكمية م3", cell: ({ row }) => formatNumber(row.original.deliveredQuantityM3) },
    { header: "المسافة كم", cell: ({ row }) => formatNumber(row.original.ticketDistanceSnapshotKm) }
  ];

  const pumpColumns: Array<ColumnDef<RentalPumpReportRow>> = [
    { header: "التاريخ", accessorKey: "orderDate" },
    { header: "الطلبية", cell: ({ row }) => row.original.orderNo },
    { header: "نوع الصب", cell: ({ row }) => row.original.pumpTypeName || "غير محدد" },
    { header: "الزبون", accessorKey: "customerName" },
    { header: "المشروع", accessorKey: "projectName" },
    { header: "المنطقة", accessorKey: "projectArea" },
    { header: "المطلوب م3", cell: ({ row }) => formatNumber(row.original.requestedQuantityM3) },
    { header: "المحمل م3", cell: ({ row }) => formatNumber(row.original.loadedQuantityM3) },
    { header: "الإيصالات", cell: ({ row }) => row.original.activeTicketCount },
    { header: "حالة الطلبية", cell: ({ row }) => translateOrderStatus(row.original.orderStatus) }
  ];

  const clearFilters = (): void => setFilters({ fromDate: today, toDate: today });

  const printReport = useMutation({
    mutationFn: async () => {
      const settings = bootstrap.data?.settings;
      if (!settings) throw new Error("إعدادات الشركة غير متوفرة للطباعة.");
      const html = buildRentedAssetsReportHtml({ settings, report: data, filters, fallbackLogoSource: defaultBrandLogoUrl });
      return invokeApi<boolean>("print.html", auth.token ?? undefined, {
        html,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 10,
        silent: false
      });
    },
    onError: (error) => toast.showToast((error as Error).message, "error")
  });

  const exportPdf = useMutation({
    mutationFn: async () => {
      const settings = bootstrap.data?.settings;
      if (!settings) throw new Error("إعدادات الشركة غير متوفرة لتصدير التقرير.");
      const html = buildRentedAssetsReportHtml({ settings, report: data, filters, fallbackLogoSource: defaultBrandLogoUrl });
      return invokeApi<string | null>("print.exportPdf", auth.token ?? undefined, {
        html,
        defaultFileName: `rented-assets-${filters.fromDate}-${filters.toDate}.pdf`,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 10
      });
    },
    onError: (error) => toast.showToast((error as Error).message, "error")
  });

  return (
    <section>
      <PageTitle
        title="تقرير المستأجرات"
        actions={
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}>
              <RefreshCw size={16} className={report.isFetching ? "animate-spin" : ""} />
              تحديث
            </Button>
            {auth.has("reports.export_pdf") && (
              <Button type="button" variant="secondary" loading={exportPdf.isPending} onClick={() => exportPdf.mutate()}>
                <FileText size={16} />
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
        filtersActive={filters.fromDate !== today || filters.toDate !== today}
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[180px_180px_auto]">
          <Field label="من تاريخ">
            <Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} />
          </Field>
          <Button type="button" variant="secondary" onClick={clearFilters}>
            <X size={16} />
            مسح
          </Button>
        </div>
      </FilterPanel>

      <section className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="رحلات سيارات مستأجرة" value={formatNumber(data.totals.rentedVehicleTripCount)} />
        <StatCard title="كمية السيارات المستأجرة م3" value={formatNumber(data.totals.rentedVehicleQuantityM3)} />
        <StatCard title="مسافة السيارات المستأجرة كم" value={formatNumber(data.totals.rentedVehicleDistanceKm)} />
        <StatCard title="طلبيات مضخات مستأجرة" value={formatNumber(data.totals.rentedPumpOrderCount)} />
      </section>

      <section className="mb-6 grid grid-cols-3 gap-3">
        <StatCard title="إيصالات المضخات المستأجرة" value={formatNumber(data.totals.rentedPumpTicketCount)} />
        <StatCard title="مطلوب المضخات المستأجرة م3" value={formatNumber(data.totals.rentedPumpRequestedQuantityM3)} />
        <StatCard title="محمل المضخات المستأجرة م3" value={formatNumber(data.totals.rentedPumpLoadedQuantityM3)} />
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-black text-ink">ملخص أصحاب السيارات المستأجرة</h2>
        <DataTable data={data.vehicleOwners} columns={ownerColumns} empty="لا توجد كميات مصبوبة لسيارات مستأجرة ضمن الفترة المحددة" />
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-black text-ink">السيارات المستأجرة</h2>
        <DataTable data={data.vehicles} columns={vehicleColumns} empty="لا توجد إيصالات سيارات مستأجرة ضمن الفترة المحددة" />
      </section>

      <section>
        <h2 className="mb-2 text-sm font-black text-ink">المضخات المستأجرة</h2>
        <DataTable data={data.pumps} columns={pumpColumns} empty="لا توجد طلبيات مضخات مستأجرة ضمن الفترة المحددة" />
      </section>
    </section>
  );
}

function translateOrderStatus(status: string): string {
  const labels: Record<string, string> = {
    DRAFT: "مسودة",
    POSTED: "مرحل",
    UNPOSTED: "إلغاء ترحيل",
    CLOSED: "مغلق",
    CANCELLED: "ملغى"
  };
  return labels[status] ?? status;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}
