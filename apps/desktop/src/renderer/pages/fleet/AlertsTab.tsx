import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { BellRing, RefreshCw, Truck } from "lucide-react";
import { DataTable } from "../../components/DataTable";
import { ErrorBanner } from "../../components/ErrorBanner";
import { FilterPanel } from "../../components/FilterPanel";
import { Button, Field, Input, StatCard } from "../../components/ui";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetAlert } from "./types";
import { alertKindLabels, alertSeverityLabels, formatFleetNumber, formatVehicleType } from "./types";

export function AlertsTab({ onOpenVehicle }: { onOpenVehicle?(vehicleId: string): void }): JSX.Element {
  const auth = useAuth();
  const [filters, setFilters] = useState({ withinDays: 30, withinKm: 1000 });

  const alerts = useQuery({
    queryKey: ["fleet-alerts", filters],
    queryFn: () => invokeApi<FleetAlert[]>("fleet.alerts", auth.token ?? undefined, filters),
    enabled: auth.has("fleet.assets.view")
  });

  const rows = alerts.data ?? [];
  const critical = rows.filter((alert) => alert.severity === "CRITICAL").length;
  const warning = rows.filter((alert) => alert.severity === "WARNING").length;
  const info = rows.filter((alert) => alert.severity === "INFO").length;

  const columns = useMemo<Array<ColumnDef<FleetAlert>>>(() => [
    {
      header: "الأهمية",
      cell: ({ row }) => (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-black ${severityClass(row.original.severity)}`}>
          {alertSeverityLabels[row.original.severity] ?? row.original.severity}
        </span>
      )
    },
    { header: "السبب", cell: ({ row }) => alertKindLabels[row.original.kind] ?? row.original.kind },
    {
      header: "السيارة",
      cell: ({ row }) => (
        <button type="button" className="text-right font-black text-accent hover:underline" onClick={() => onOpenVehicle?.(row.original.vehicleId)}>
          {row.original.vehicleNo} — {row.original.plateNo}
        </button>
      )
    },
    { header: "النوع", cell: ({ row }) => formatVehicleType(row.original.vehicleType) },
    { header: "البند", accessorKey: "title" },
    { header: "تاريخ الاستحقاق", cell: ({ row }) => row.original.dueDate || "-" },
    {
      header: "الأيام المتبقية",
      cell: ({ row }) => {
        if (row.original.daysRemaining === null) return "-";
        return <span className={row.original.daysRemaining < 0 ? "font-black text-red-700" : "font-bold"}>{formatFleetNumber(row.original.daysRemaining, 0)}</span>;
      }
    },
    {
      header: "عداد الاستحقاق",
      cell: ({ row }) => row.original.dueOdometerKm === null ? "-" : `${formatFleetNumber(row.original.dueOdometerKm, 0)} كم`
    },
    {
      header: "العداد الحالي",
      cell: ({ row }) => row.original.latestOdometerKm === null ? "-" : `${formatFleetNumber(row.original.latestOdometerKm, 0)} كم`
    },
    {
      header: "الكيلومترات المتبقية",
      cell: ({ row }) => {
        if (row.original.kmRemaining === null) return "-";
        return <span className={row.original.kmRemaining < 0 ? "font-black text-red-700" : "font-bold"}>{formatFleetNumber(row.original.kmRemaining, 0)} كم</span>;
      }
    },
    {
      header: "إجراء",
      enableSorting: false,
      cell: ({ row }) => (
        <Button type="button" variant="secondary" className="min-h-8 px-2 text-[11px]" onClick={() => onOpenVehicle?.(row.original.vehicleId)}>
          <Truck size={12} /> فتح السيارة
        </Button>
      )
    }
  ], [onOpenVehicle]);

  return (
    <section className="space-y-4">
      <FilterPanel
        className="section-panel"
        filtersActive={filters.withinDays !== 30 || filters.withinKm !== 1000}
        actions={<Button type="button" variant="secondary" loading={alerts.isFetching} onClick={() => void alerts.refetch()}><RefreshCw size={16} /> تحديث</Button>}
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[220px_220px]">
          <Field label="نافذة الأيام القادمة">
            <Input type="number" min={0} max={365} value={filters.withinDays} onChange={(event) => setFilters({ ...filters, withinDays: Number(event.target.value) })} />
          </Field>
          <Field label="نافذة الكيلومترات القادمة">
            <Input type="number" min={0} max={100000} value={filters.withinKm} onChange={(event) => setFilters({ ...filters, withinKm: Number(event.target.value) })} />
          </Field>
        </div>
      </FilterPanel>

      {alerts.error && <ErrorBanner message={(alerts.error as Error).message} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="إجمالي التنبيهات" value={rows.length} />
        <StatCard title="حرجة" value={critical} />
        <StatCard title="تحذيرات" value={warning} />
        <StatCard title="معلومات" value={info} />
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm font-semibold text-amber-900">
        <div className="flex items-center gap-2 font-black"><BellRing size={17} /> تنبيهات الصيانة والضمان</div>
        <p className="mt-1 text-xs leading-6 text-amber-800">تُبنى التنبيهات من تواريخ الاستحقاق وعدادات السيارات وضمانات القطع المركبة. «حرج» يعني تجاوز الاستحقاق، و«تحذير» يعني اقترابه خلال 7 أيام أو 200 كم.</p>
      </div>

      <DataTable data={rows} columns={columns} loading={alerts.isLoading} density="compact" empty="لا توجد استحقاقات أو ضمانات قريبة ضمن النافذة المحددة" />
    </section>
  );
}

export function severityClass(severity: string): string {
  if (severity === "CRITICAL") return "bg-red-100 text-red-700";
  if (severity === "WARNING") return "bg-amber-100 text-amber-800";
  return "bg-blue-100 text-blue-800";
}
