import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { BarChart3, FileDown, Printer, RefreshCw, Settings2, TrendingDown, TrendingUp } from "lucide-react";
import { DataTable } from "../../components/DataTable";
import { ErrorBanner } from "../../components/ErrorBanner";
import { FilterPanel } from "../../components/FilterPanel";
import { useToast } from "../../components/ToastProvider";
import { Button, Field, Input, Select, StatCard } from "../../components/ui";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetFuelMonthSummary, FleetFuelReport, FleetFuelTypeSummary, FleetFuelVehicleSummary, FleetFuelYearSummary, FleetSettings, FleetVehicle } from "./types";
import { formatCoverage, formatEfficiency, formatFleetNumber, formatVehicleType, monthStartIso, todayIso } from "./types";

export function FuelReportTab({ vehicles }: { vehicles: FleetVehicle[] }): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ fromDate: monthStartIso(), toDate: todayIso(), vehicleType: "" });
  const [factor, setFactor] = useState<number | "">("");
  const vehicleTypes = useMemo(() => [...new Set(vehicles.map((vehicle) => vehicle.type || "غير محدد"))].sort(), [vehicles]);

  const report = useQuery({
    queryKey: ["fleet-fuel-report", filters],
    queryFn: () => invokeApi<FleetFuelReport>("fleet.fuel.report", auth.token ?? undefined, filters),
    enabled: auth.has("fleet.reports")
  });

  const settings = useQuery({
    queryKey: ["fleet-settings"],
    queryFn: () => invokeApi<FleetSettings>("fleet.settings", auth.token ?? undefined),
    enabled: auth.has("fleet.assets.view")
  });

  const saveFactor = useMutation({
    mutationFn: () => invokeApi("fleet.settings.update", auth.token ?? undefined, { tripDistanceFactor: factor === "" ? 1 : factor }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["fleet-settings"] }),
        queryClient.invalidateQueries({ queryKey: ["fleet-fuel-report"] }),
        queryClient.invalidateQueries({ queryKey: ["fleet-fuel-ledger"] }),
        queryClient.invalidateQueries({ queryKey: ["fleet-costs"] })
      ]);
      setFactor("");
      toast.showToast("تم تحديث معامل مسافة الرحلة وإعادة احتساب التقارير.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تحديث معامل المسافة.", "error")
  });

  const printReport = useMutation({
    mutationFn: () => invokeApi("print.html", auth.token ?? undefined, {
      html: buildFuelReportHtml(report.data, filters.fromDate, filters.toDate, settings.data?.tripDistanceFactor ?? 1),
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8
    })
  });
  const exportPdf = useMutation({
    mutationFn: () => invokeApi("print.exportPdf", auth.token ?? undefined, {
      html: buildFuelReportHtml(report.data, filters.fromDate, filters.toDate, settings.data?.tripDistanceFactor ?? 1),
      defaultFileName: `fleet-fuel-${filters.fromDate}-${filters.toDate}.pdf`,
      pageSize: "A4",
      orientation: "landscape",
      marginMm: 8
    })
  });

  const vehicleColumns = useMemo<Array<ColumnDef<FleetFuelVehicleSummary>>>(() => [
    { header: "الترتيب", cell: ({ row }) => row.original.consumptionRank ? `#${row.original.consumptionRank}` : "-" },
    { header: "السيارة", cell: ({ row }) => <span className="font-black">{row.original.vehicleNo} — {row.original.plateNo}</span> },
    { header: "النوع", cell: ({ row }) => formatVehicleType(row.original.type) },
    { header: "أيام مسجلة", accessorKey: "entryCount" },
    { header: "تعبئات بمسافة", accessorKey: "entriesWithDistance" },
    { header: "التغطية", cell: ({ row }) => formatCoverage(row.original.coveragePercent) },
    { header: "المسافة كم", cell: ({ row }) => formatFleetNumber(row.original.totalDistanceKm) },
    { header: "المازوت لتر", cell: ({ row }) => formatFleetNumber(row.original.totalLiters) },
    {
      header: "الاستهلاك",
      cell: ({ row }) => (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${consumptionClass(row.original, report.data?.byVehicle ?? [])}`}>
          {formatEfficiency(row.original.litersPer100Km)}
        </span>
      )
    },
    { header: "التكلفة/كم", cell: ({ row }) => row.original.costPerKm === null ? "-" : formatFleetNumber(row.original.costPerKm) },
    { header: "التكلفة", cell: ({ row }) => formatFleetNumber(row.original.totalCost) }
  ], [report.data?.byVehicle]);

  const typeColumns = useMemo<Array<ColumnDef<FleetFuelTypeSummary>>>(() => [
    { header: "نوع السيارة", cell: ({ row }) => formatVehicleType(row.original.vehicleType) },
    { header: "عدد السيارات", accessorKey: "vehicleCount" },
    { header: "سيارات لها حركة", accessorKey: "activeVehicleCount" },
    { header: "تعبئات بمسافة", accessorKey: "entriesWithDistance" },
    { header: "التغطية", cell: ({ row }) => formatCoverage(row.original.coveragePercent) },
    { header: "المسافة كم", cell: ({ row }) => formatFleetNumber(row.original.totalDistanceKm) },
    { header: "المازوت لتر", cell: ({ row }) => formatFleetNumber(row.original.totalLiters) },
    { header: "المتوسط", cell: ({ row }) => formatEfficiency(row.original.litersPer100Km) },
    { header: "التكلفة/كم", cell: ({ row }) => row.original.costPerKm === null ? "-" : formatFleetNumber(row.original.costPerKm) },
    { header: "التكلفة", cell: ({ row }) => formatFleetNumber(row.original.totalCost) }
  ], []);

  const monthColumns = useMemo<Array<ColumnDef<FleetFuelMonthSummary>>>(() => [
    { header: "الشهر", accessorKey: "month" },
    { header: "التعبئات", accessorKey: "entryCount" },
    { header: "التغطية", cell: ({ row }) => formatCoverage(row.original.coveragePercent) },
    { header: "المسافة كم", cell: ({ row }) => formatFleetNumber(row.original.totalDistanceKm) },
    { header: "المازوت لتر", cell: ({ row }) => formatFleetNumber(row.original.totalLiters) },
    { header: "الاستهلاك", cell: ({ row }) => formatEfficiency(row.original.litersPer100Km) },
    { header: "التكلفة", cell: ({ row }) => formatFleetNumber(row.original.totalCost) }
  ], []);

  const yearColumns = useMemo<Array<ColumnDef<FleetFuelYearSummary>>>(() => [
    { header: "السنة", accessorKey: "year" },
    { header: "التعبئات", accessorKey: "entryCount" },
    { header: "التغطية", cell: ({ row }) => formatCoverage(row.original.coveragePercent) },
    { header: "المسافة كم", cell: ({ row }) => formatFleetNumber(row.original.totalDistanceKm) },
    { header: "المازوت لتر", cell: ({ row }) => formatFleetNumber(row.original.totalLiters) },
    { header: "الاستهلاك", cell: ({ row }) => formatEfficiency(row.original.litersPer100Km) },
    { header: "التكلفة", cell: ({ row }) => formatFleetNumber(row.original.totalCost) }
  ], []);

  const comparable = (report.data?.byVehicle ?? []).filter((row) => row.litersPer100Km !== null);
  const heaviest = comparable.reduce<FleetFuelVehicleSummary | null>((best, row) => !best || (row.litersPer100Km ?? 0) > (best.litersPer100Km ?? 0) ? row : best, null);
  const lightest = comparable.reduce<FleetFuelVehicleSummary | null>((best, row) => !best || (row.litersPer100Km ?? Infinity) < (best.litersPer100Km ?? Infinity) ? row : best, null);

  return (
    <section className="space-y-4">
      <FilterPanel
        className="section-panel"
        filtersActive={Boolean(filters.vehicleType || filters.fromDate !== monthStartIso() || filters.toDate !== todayIso())}
        actions={
          <>
            <Button type="button" variant="secondary" loading={report.isFetching} onClick={() => void report.refetch()}><RefreshCw size={16} /> تحديث</Button>
            {auth.has("reports.export_pdf") && <Button type="button" variant="secondary" loading={exportPdf.isPending} disabled={!report.data} onClick={() => exportPdf.mutate()}><FileDown size={16} /> PDF</Button>}
            {auth.has("reports.print") && <Button type="button" loading={printReport.isPending} disabled={!report.data} onClick={() => printReport.mutate()}><Printer size={16} /> طباعة التقرير</Button>}
          </>
        }
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[170px_170px_minmax(200px,1fr)]">
          <Field label="من تاريخ"><Input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} /></Field>
          <Field label="إلى تاريخ"><Input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} /></Field>
          <Field label="نوع السيارة"><Select value={filters.vehicleType} onChange={(event) => setFilters({ ...filters, vehicleType: event.target.value })}><option value="">كل الأنواع</option>{vehicleTypes.map((type) => <option key={type} value={type}>{formatVehicleType(type)}</option>)}</Select></Field>
        </div>
      </FilterPanel>

      {(report.error || printReport.error || exportPdf.error) && <ErrorBanner message={((report.error || printReport.error || exportPdf.error) as Error).message} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="إجمالي المسافة" value={`${formatFleetNumber(report.data?.totals.totalDistanceKm ?? 0)} كم`} />
        <StatCard title="إجمالي المازوت" value={`${formatFleetNumber(report.data?.totals.totalLiters ?? 0)} لتر`} />
        <StatCard title="متوسط الأسطول" value={formatEfficiency(report.data?.totals.litersPer100Km ?? null)} />
        <StatCard title="التغطية" value={formatCoverage(report.data?.totals.coveragePercent ?? null)} />
        <StatCard title="إجمالي التكلفة" value={formatFleetNumber(report.data?.totals.totalCost ?? 0)} />
      </div>

      {auth.has("fleet.assets.view") && (
        <div className="section-panel flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-2 text-sm font-black text-slate-700"><Settings2 size={16} /> معامل مسافة الرحلة</div>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="معامل المسافة (1 = ذهاب فقط)">
              <Input
                type="number"
                min={1}
                max={5}
                step="0.05"
                className="w-40"
                value={factor === "" ? settings.data?.tripDistanceFactor ?? "" : factor}
                disabled={!auth.has("fleet.assets.manage")}
                onChange={(event) => setFactor(event.target.value === "" ? "" : Number(event.target.value))}
              />
            </Field>
            {auth.has("fleet.assets.manage") && (
              <Button type="button" variant="secondary" loading={saveFactor.isPending} disabled={factor === ""} onClick={() => saveFactor.mutate()}>حفظ المعامل</Button>
            )}
            <p className="max-w-md text-xs font-semibold leading-5 text-slate-500">يُضرب مجموع مسافات الإيصالات بهذا المعامل لتمثيل الذهاب والعودة. القيمة الحالية: {formatFleetNumber(settings.data?.tripDistanceFactor ?? 1)}.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <InsightCard icon={TrendingUp} tone="red" title="الأعلى استهلاكاً" vehicle={heaviest} />
        <InsightCard icon={TrendingDown} tone="green" title="الأخف استهلاكاً" vehicle={lightest} />
      </div>

      <section className="section-panel">
        <h3 className="mb-4 flex items-center gap-2 text-base font-black"><BarChart3 size={18} className="text-accent" /> مقارنة أنواع السيارات</h3>
        <DataTable data={report.data?.byType ?? []} columns={typeColumns} loading={report.isLoading} density="compact" empty="لا توجد بيانات كافية لمقارنة الأنواع" />
      </section>

      <section className="section-panel">
        <h3 className="mb-4 text-base font-black">مقارنة سيارات الأسطول</h3>
        <DataTable data={[...(report.data?.byVehicle ?? [])].sort((left, right) => (left.consumptionRank ?? 9999) - (right.consumptionRank ?? 9999))} columns={vehicleColumns} loading={report.isLoading} density="compact" empty="لا توجد سجلات مازوت ضمن الفترة المحددة" />
        <p className="mt-3 text-xs font-semibold leading-6 text-slate-500">المؤشر الأساسي هو ليتر لكل 100 كم، ويُحسب فقط من التعبئات التي لها مسافة. التغطية توضّح نسبة التعبئات التي أمكن ربطها بمسافة؛ التعبئات بلا مسافة تبقى في الإجماليات لكنها لا تدخل ترتيب الكفاءة.</p>
      </section>

      <section className="section-panel">
        <h3 className="mb-4 text-base font-black">الاتجاه الشهري</h3>
        <DataTable data={report.data?.byMonth ?? []} columns={monthColumns} loading={report.isLoading} density="compact" empty="لا توجد بيانات شهرية ضمن الفترة" />
      </section>

      <section className="section-panel">
        <h3 className="mb-4 text-base font-black">المقارنة السنوية</h3>
        <DataTable data={report.data?.byYear ?? []} columns={yearColumns} loading={report.isLoading} density="compact" empty="لا توجد بيانات سنوية" />
      </section>
    </section>
  );
}

function InsightCard({ icon: Icon, tone, title, vehicle }: { icon: typeof TrendingUp; tone: "red" | "green"; title: string; vehicle: FleetFuelVehicleSummary | null }): JSX.Element {
  const color = tone === "red" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800";
  return (
    <div className={`rounded-2xl border p-5 ${color}`}>
      <div className="mb-2 flex items-center gap-2 text-sm font-black"><Icon size={18} /> {title}</div>
      {vehicle ? <div><span className="text-xl font-black">{vehicle.vehicleNo}</span><span className="mx-2 text-sm font-bold">{vehicle.plateNo}</span><div className="mt-1 text-sm font-extrabold">{formatEfficiency(vehicle.litersPer100Km)} — تغطية {formatCoverage(vehicle.coveragePercent)}</div></div> : <div className="text-sm font-semibold opacity-80">لا توجد مسافات كافية للمقارنة.</div>}
    </div>
  );
}

function consumptionClass(row: FleetFuelVehicleSummary, allRows: FleetFuelVehicleSummary[]): string {
  const comparable = allRows.filter((item) => item.litersPer100Km !== null);
  if (comparable.length < 2 || row.litersPer100Km === null) return "bg-slate-100 text-slate-700";
  const max = Math.max(...comparable.map((item) => item.litersPer100Km ?? 0));
  const min = Math.min(...comparable.map((item) => item.litersPer100Km ?? 0));
  if (row.litersPer100Km === max) return "bg-red-100 text-red-800";
  if (row.litersPer100Km === min) return "bg-emerald-100 text-emerald-800";
  return "bg-amber-100 text-amber-800";
}

function buildFuelReportHtml(report: FleetFuelReport | undefined, fromDate: string, toDate: string, tripFactor: number): string {
  const vehicleRows = (report?.byVehicle ?? []).map((row) => `<tr><td>${escapeHtml(row.vehicleNo)}</td><td>${escapeHtml(row.plateNo)}</td><td>${escapeHtml(formatVehicleType(row.type))}</td><td>${row.entryCount}</td><td>${formatCoverage(row.coveragePercent)}</td><td>${formatFleetNumber(row.totalDistanceKm)}</td><td>${formatFleetNumber(row.totalLiters)}</td><td>${formatEfficiency(row.litersPer100Km)}</td><td>${formatFleetNumber(row.totalCost)}</td></tr>`).join("");
  const typeRows = (report?.byType ?? []).map((row) => `<tr><td>${escapeHtml(formatVehicleType(row.vehicleType))}</td><td>${row.vehicleCount}</td><td>${formatCoverage(row.coveragePercent)}</td><td>${formatFleetNumber(row.totalDistanceKm)}</td><td>${formatFleetNumber(row.totalLiters)}</td><td>${formatEfficiency(row.litersPer100Km)}</td><td>${formatFleetNumber(row.totalCost)}</td></tr>`).join("");
  const monthRows = (report?.byMonth ?? []).map((row) => `<tr><td>${escapeHtml(row.month)}</td><td>${row.entryCount}</td><td>${formatCoverage(row.coveragePercent)}</td><td>${formatFleetNumber(row.totalDistanceKm)}</td><td>${formatFleetNumber(row.totalLiters)}</td><td>${formatEfficiency(row.litersPer100Km)}</td><td>${formatFleetNumber(row.totalCost)}</td></tr>`).join("");
  const yearRows = (report?.byYear ?? []).map((row) => `<tr><td>${escapeHtml(row.year)}</td><td>${row.entryCount}</td><td>${formatCoverage(row.coveragePercent)}</td><td>${formatFleetNumber(row.totalDistanceKm)}</td><td>${formatFleetNumber(row.totalLiters)}</td><td>${formatEfficiency(row.litersPer100Km)}</td><td>${formatFleetNumber(row.totalCost)}</td></tr>`).join("");
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>@page{size:A4 landscape;margin:8mm}body{font-family:Tahoma,Arial,sans-serif;color:#172033;padding:12px}h1,h2{margin:0 0 10px}p{font-size:11px;color:#526071}table{width:100%;border-collapse:collapse;margin:10px 0 18px;font-size:10px}th,td{border:1px solid #ccd5e2;padding:6px;text-align:right}th{background:#edf4ff}.totals{display:flex;gap:18px;margin:12px 0;font-weight:700;font-size:11px}</style></head><body><h1>تقرير استهلاك مازوت أسطول الشركة</h1><p>الفترة: ${escapeHtml(fromDate)} إلى ${escapeHtml(toDate)} — معامل المسافة: ${formatFleetNumber(tripFactor)}</p><div class="totals"><span>المسافة: ${formatFleetNumber(report?.totals.totalDistanceKm ?? 0)} كم</span><span>المازوت: ${formatFleetNumber(report?.totals.totalLiters ?? 0)} لتر</span><span>المتوسط: ${formatEfficiency(report?.totals.litersPer100Km ?? null)}</span><span>التغطية: ${formatCoverage(report?.totals.coveragePercent ?? null)}</span><span>التكلفة: ${formatFleetNumber(report?.totals.totalCost ?? 0)}</span></div><h2>حسب النوع</h2><table><thead><tr><th>النوع</th><th>السيارات</th><th>التغطية</th><th>المسافة</th><th>المازوت</th><th>المتوسط</th><th>التكلفة</th></tr></thead><tbody>${typeRows || "<tr><td colspan='7'>لا توجد بيانات</td></tr>"}</tbody></table><h2>حسب السيارة</h2><table><thead><tr><th>السيارة</th><th>اللوحة</th><th>النوع</th><th>التعبئات</th><th>التغطية</th><th>المسافة</th><th>المازوت</th><th>الاستهلاك</th><th>التكلفة</th></tr></thead><tbody>${vehicleRows || "<tr><td colspan='9'>لا توجد بيانات</td></tr>"}</tbody></table><h2>الاتجاه الشهري</h2><table><thead><tr><th>الشهر</th><th>التعبئات</th><th>التغطية</th><th>المسافة</th><th>المازوت</th><th>الاستهلاك</th><th>التكلفة</th></tr></thead><tbody>${monthRows || "<tr><td colspan='7'>لا توجد بيانات</td></tr>"}</tbody></table><h2>المقارنة السنوية</h2><table><thead><tr><th>السنة</th><th>التعبئات</th><th>التغطية</th><th>المسافة</th><th>المازوت</th><th>الاستهلاك</th><th>التكلفة</th></tr></thead><tbody>${yearRows || "<tr><td colspan='7'>لا توجد بيانات</td></tr>"}</tbody></table></body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] ?? character);
}
