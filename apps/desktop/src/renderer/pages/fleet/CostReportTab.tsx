import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { FileDown, FileSpreadsheet, Printer, RefreshCw, Wallet } from "lucide-react";
import { DataTable } from "../../components/DataTable";
import { ErrorBanner } from "../../components/ErrorBanner";
import { FilterPanel } from "../../components/FilterPanel";
import { useToast } from "../../components/ToastProvider";
import { Button, Field, Input, Select, StatCard } from "../../components/ui";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetCostReport, FleetVehicle } from "./types";
import { formatEfficiency, formatFleetNumber, formatVehicleType, monthStartIso, todayIso } from "./types";
import { escapeHtml } from "./shared";

type CostVehicleRow = FleetCostReport["byVehicle"][number];
type CostTypeRow = FleetCostReport["byType"][number];
type CostMonthRow = FleetCostReport["byMonth"][number];

export function CostReportTab({ vehicles }: { vehicles: FleetVehicle[] }): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ fromDate: monthStartIso(), toDate: todayIso(), vehicleType: "" });
  const vehicleTypes = useMemo(() => [...new Set(vehicles.map((vehicle) => vehicle.type || "غير محدد"))].sort(), [vehicles]);

  const report = useQuery({
    queryKey: ["fleet-costs", filters],
    queryFn: () => invokeApi<FleetCostReport>("fleet.costs", auth.token ?? undefined, filters),
    enabled: auth.has("fleet.costs.view")
  });

  const exportExcel = useMutation({
    mutationFn: () => invokeApi("fleet.exportExcel", auth.token ?? undefined, filters),
    onSuccess: () => toast.showToast("تم تصدير تقرير تكاليف الأسطول إلى Excel."),
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير ملف Excel.", "error")
  });

  const exportPdf = useMutation({
    mutationFn: () => invokeApi("print.exportPdf", auth.token ?? undefined, {
      html: buildCostReportHtml(report.data, filters.fromDate, filters.toDate),
      defaultFileName: `fleet-costs-${filters.fromDate}-${filters.toDate}.pdf`,
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8
    }),
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير PDF.", "error")
  });

  const printReport = useMutation({
    mutationFn: () => invokeApi("print.html", auth.token ?? undefined, {
      html: buildCostReportHtml(report.data, filters.fromDate, filters.toDate),
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8
    }),
    onError: (error: Error) => toast.showToast(error.message || "تعذر طباعة التقرير.", "error")
  });

  const vehicleColumns = useMemo<Array<ColumnDef<CostVehicleRow>>>(() => [
    { header: "السيارة", cell: ({ row }) => <span className="font-black">{row.original.vehicleNo} — {row.original.plateNo}</span> },
    { header: "النوع", cell: ({ row }) => formatVehicleType(row.original.type) },
    { header: "الوقود", cell: ({ row }) => formatFleetNumber(row.original.fuelCost) },
    { header: "الصيانة", cell: ({ row }) => formatFleetNumber(row.original.maintenanceCost) },
    { header: "القطع", cell: ({ row }) => formatFleetNumber(row.original.partsCost) },
    { header: "الإجمالي", cell: ({ row }) => <span className="font-black">{formatFleetNumber(row.original.totalCost)}</span> },
    { header: "المسافة كم", cell: ({ row }) => formatFleetNumber(row.original.totalDistanceKm) },
    { header: "المازوت لتر", cell: ({ row }) => formatFleetNumber(row.original.litersFilled) },
    { header: "الاستهلاك", cell: ({ row }) => formatEfficiency(row.original.litersPer100Km) },
    { header: "التكلفة/كم", cell: ({ row }) => row.original.costPerKm === null ? "-" : formatFleetNumber(row.original.costPerKm) },
    { header: "سجلات", cell: ({ row }) => `${row.original.fuelEntryCount} وقود / ${row.original.maintenanceCount} صيانة / ${row.original.partsCount} قطعة` }
  ], []);

  const typeColumns = useMemo<Array<ColumnDef<CostTypeRow>>>(() => [
    { header: "نوع السيارة", cell: ({ row }) => formatVehicleType(row.original.vehicleType) },
    { header: "السيارات", accessorKey: "vehicleCount" },
    { header: "الوقود", cell: ({ row }) => formatFleetNumber(row.original.fuelCost) },
    { header: "الصيانة", cell: ({ row }) => formatFleetNumber(row.original.maintenanceCost) },
    { header: "القطع", cell: ({ row }) => formatFleetNumber(row.original.partsCost) },
    { header: "الإجمالي", cell: ({ row }) => <span className="font-black">{formatFleetNumber(row.original.totalCost)}</span> },
    { header: "المسافة كم", cell: ({ row }) => formatFleetNumber(row.original.totalDistanceKm) },
    { header: "الاستهلاك", cell: ({ row }) => formatEfficiency(row.original.litersPer100Km) },
    { header: "التكلفة/كم", cell: ({ row }) => row.original.costPerKm === null ? "-" : formatFleetNumber(row.original.costPerKm) }
  ], []);

  const monthColumns = useMemo<Array<ColumnDef<CostMonthRow>>>(() => [
    { header: "الشهر", accessorKey: "key" },
    { header: "الوقود", cell: ({ row }) => formatFleetNumber(row.original.fuelCost) },
    { header: "الصيانة", cell: ({ row }) => formatFleetNumber(row.original.maintenanceCost) },
    { header: "القطع", cell: ({ row }) => formatFleetNumber(row.original.partsCost) },
    { header: "الإجمالي", cell: ({ row }) => <span className="font-black">{formatFleetNumber(row.original.totalCost)}</span> }
  ], []);

  const error = report.error || exportExcel.error || exportPdf.error || printReport.error;

  return (
    <section className="space-y-4">
      <FilterPanel
        className="section-panel"
        filtersActive={Boolean(filters.vehicleType || filters.fromDate !== monthStartIso() || filters.toDate !== todayIso())}
        actions={
          <>
            <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}><RefreshCw size={16} /> تحديث</Button>
            <Button type="button" variant="secondary" loading={exportExcel.isPending} disabled={!report.data} onClick={() => exportExcel.mutate()}><FileSpreadsheet size={16} /> Excel</Button>
            <Button type="button" variant="secondary" loading={exportPdf.isPending} disabled={!report.data} onClick={() => exportPdf.mutate()}><FileDown size={16} /> PDF</Button>
            <Button type="button" loading={printReport.isPending} disabled={!report.data} onClick={() => printReport.mutate()}><Printer size={16} /> طباعة</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[170px_170px_minmax(200px,1fr)]">
          <Field label="من تاريخ"><Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} /></Field>
          <Field label="إلى تاريخ"><Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} /></Field>
          <Field label="نوع السيارة"><Select value={filters.vehicleType} onChange={(event) => setFilters({ ...filters, vehicleType: event.target.value })}><option value="">كل الأنواع</option>{vehicleTypes.map((type) => <option key={type} value={type}>{formatVehicleType(type)}</option>)}</Select></Field>
        </div>
      </FilterPanel>

      {error && <ErrorBanner message={(error as Error).message} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="إجمالي التكاليف" value={formatFleetNumber(report.data?.totals.totalCost ?? 0)} />
        <StatCard title="وقود" value={formatFleetNumber(report.data?.totals.fuelCost ?? 0)} />
        <StatCard title="صيانة + قطع" value={formatFleetNumber((report.data?.totals.maintenanceCost ?? 0) + (report.data?.totals.partsCost ?? 0))} />
        <StatCard title="تكلفة/كم" value={report.data?.totals.costPerKm === null || report.data?.totals.costPerKm === undefined ? "-" : formatFleetNumber(report.data.totals.costPerKm)} />
      </div>

      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-sm font-semibold text-blue-900">
        <div className="flex items-center gap-2 font-black"><Wallet size={17} /> تقرير التكاليف الفعلية</div>
        <p className="mt-1 text-xs leading-6 text-blue-800">
          يجمع هذا التقرير تكاليف الوقود الفعلية من دفتر المازوت مع سجلات الصيانة الفعالة والقطع غير الملغاة، ضمن الفترة المحددة. المسافة المحسوبة تعتمد على معامل مسافة الرحلة المضبوط في تقرير الاستهلاك.
        </p>
      </div>

      <section className="section-panel">
        <h3 className="mb-4 text-base font-black">حسب النوع</h3>
        <DataTable data={report.data?.byType ?? []} columns={typeColumns} loading={report.isLoading} density="compact" empty="لا توجد تكاليف ضمن الفترة" />
      </section>

      <section className="section-panel">
        <h3 className="mb-4 text-base font-black">حسب السيارة</h3>
        <DataTable data={[...(report.data?.byVehicle ?? [])].sort((left, right) => right.totalCost - left.totalCost)} columns={vehicleColumns} loading={report.isLoading} density="compact" empty="لا توجد تكاليف ضمن الفترة" />
      </section>

      <section className="section-panel">
        <h3 className="mb-4 text-base font-black">حسب الشهر</h3>
        <DataTable data={report.data?.byMonth ?? []} columns={monthColumns} loading={report.isLoading} density="compact" empty="لا توجد بيانات شهرية" />
      </section>
    </section>
  );
}

function buildCostReportHtml(report: FleetCostReport | undefined, fromDate: string, toDate: string): string {
  const vehicleRows = (report?.byVehicle ?? []).map((row) => `<tr><td>${escapeHtml(row.vehicleNo)}</td><td>${escapeHtml(row.plateNo)}</td><td>${escapeHtml(formatVehicleType(row.type))}</td><td>${formatFleetNumber(row.fuelCost)}</td><td>${formatFleetNumber(row.maintenanceCost)}</td><td>${formatFleetNumber(row.partsCost)}</td><td>${formatFleetNumber(row.totalCost)}</td><td>${formatFleetNumber(row.totalDistanceKm)}</td><td>${formatEfficiency(row.litersPer100Km)}</td><td>${row.costPerKm === null ? "-" : formatFleetNumber(row.costPerKm)}</td></tr>`).join("");
  const typeRows = (report?.byType ?? []).map((row) => `<tr><td>${escapeHtml(formatVehicleType(row.vehicleType))}</td><td>${row.vehicleCount}</td><td>${formatFleetNumber(row.fuelCost)}</td><td>${formatFleetNumber(row.maintenanceCost)}</td><td>${formatFleetNumber(row.partsCost)}</td><td>${formatFleetNumber(row.totalCost)}</td><td>${formatFleetNumber(row.totalDistanceKm)}</td></tr>`).join("");
  const monthRows = (report?.byMonth ?? []).map((row) => `<tr><td>${escapeHtml(row.key)}</td><td>${formatFleetNumber(row.fuelCost)}</td><td>${formatFleetNumber(row.maintenanceCost)}</td><td>${formatFleetNumber(row.partsCost)}</td><td>${formatFleetNumber(row.totalCost)}</td></tr>`).join("");
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>@page{size:A4 landscape;margin:8mm}body{font-family:Tahoma,Arial,sans-serif;color:#172033;padding:12px}h1,h2{margin:0 0 10px}p{font-size:11px;color:#526071}table{width:100%;border-collapse:collapse;margin:10px 0 18px;font-size:10px}th,td{border:1px solid #ccd5e2;padding:6px;text-align:right}th{background:#edf4ff}.totals{display:flex;gap:18px;margin:12px 0;font-weight:700;font-size:11px}</style></head><body><h1>تقرير تكاليف أسطول الشركة</h1><p>الفترة: ${escapeHtml(fromDate)} إلى ${escapeHtml(toDate)}</p><div class="totals"><span>الوقود: ${formatFleetNumber(report?.totals.fuelCost ?? 0)}</span><span>الصيانة: ${formatFleetNumber(report?.totals.maintenanceCost ?? 0)}</span><span>القطع: ${formatFleetNumber(report?.totals.partsCost ?? 0)}</span><span>الإجمالي: ${formatFleetNumber(report?.totals.totalCost ?? 0)}</span><span>التكلفة/كم: ${report?.totals.costPerKm == null ? "-" : formatFleetNumber(report.totals.costPerKm)}</span></div><h2>حسب النوع</h2><table><thead><tr><th>النوع</th><th>السيارات</th><th>الوقود</th><th>الصيانة</th><th>القطع</th><th>الإجمالي</th><th>المسافة</th></tr></thead><tbody>${typeRows || "<tr><td colspan='7'>لا توجد بيانات</td></tr>"}</tbody></table><h2>حسب السيارة</h2><table><thead><tr><th>السيارة</th><th>اللوحة</th><th>النوع</th><th>الوقود</th><th>الصيانة</th><th>القطع</th><th>الإجمالي</th><th>المسافة</th><th>الاستهلاك</th><th>التكلفة/كم</th></tr></thead><tbody>${vehicleRows || "<tr><td colspan='10'>لا توجد بيانات</td></tr>"}</tbody></table><h2>حسب الشهر</h2><table><thead><tr><th>الشهر</th><th>الوقود</th><th>الصيانة</th><th>القطع</th><th>الإجمالي</th></tr></thead><tbody>${monthRows || "<tr><td colspan='5'>لا توجد بيانات</td></tr>"}</tbody></table></body></html>`;
}
