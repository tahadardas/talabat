import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BarChart3, BellRing, Boxes, Fuel, Gauge, History, ShieldAlert, Truck, Wallet, Wrench } from "lucide-react";
import { ErrorBanner } from "../components/ErrorBanner";
import { Button, PageTitle, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { AlertsTab, severityClass } from "./fleet/AlertsTab";
import { CostReportTab } from "./fleet/CostReportTab";
import { FuelLedgerTab } from "./fleet/FuelLedgerTab";
import { FuelReportTab } from "./fleet/FuelReportTab";
import { MaintenanceHistoryTab } from "./fleet/MaintenanceHistoryTab";
import { PartsTab } from "./fleet/PartsTab";
import { VehicleDetailModal } from "./fleet/VehicleDetailModal";
import type { FleetAlert, FleetVehicle, FleetVehicleOverview } from "./fleet/types";
import { alertSeverityLabels, formatFleetNumber, formatVehicleType } from "./fleet/types";

type FleetTab = "overview" | "alerts" | "parts" | "maintenance" | "fuel" | "report" | "costs";

export function FleetAssetsPage(): JSX.Element {
  const auth = useAuth();
  const [activeTab, setActiveTab] = useState<FleetTab>("overview");
  const [detailVehicleId, setDetailVehicleId] = useState<string | null>(null);
  const canViewAssets = auth.has("fleet.assets.view");

  const vehicles = useQuery({
    queryKey: ["fleet-vehicles"],
    queryFn: () => invokeApi<FleetVehicle[]>("fleet.vehicles", auth.token ?? undefined),
    enabled: canViewAssets || auth.has("fleet.fuel.view") || auth.has("fleet.reports") || auth.has("fleet.costs.view")
  });
  const overview = useQuery({
    queryKey: ["fleet-overview"],
    queryFn: () => invokeApi<FleetVehicleOverview[]>("fleet.overview", auth.token ?? undefined),
    enabled: canViewAssets
  });
  const alerts = useQuery({
    queryKey: ["fleet-alerts", "default"],
    queryFn: () => invokeApi<FleetAlert[]>("fleet.alerts", auth.token ?? undefined, {}),
    enabled: canViewAssets
  });

  const tabs = useMemo(
    () => [
      { key: "overview" as const, label: "ملخص الأصول", icon: Gauge, visible: canViewAssets },
      { key: "alerts" as const, label: "التنبيهات", icon: BellRing, visible: canViewAssets, badge: alerts.data?.length ?? 0 },
      { key: "parts" as const, label: "القطع المركبة", icon: Boxes, visible: canViewAssets },
      { key: "maintenance" as const, label: "تاريخ الصيانة", icon: Wrench, visible: canViewAssets },
      { key: "fuel" as const, label: "دفتر المازوت", icon: Fuel, visible: auth.has("fleet.fuel.view") },
      { key: "report" as const, label: "تقرير الاستهلاك", icon: BarChart3, visible: auth.has("fleet.reports") },
      { key: "costs" as const, label: "تقرير التكاليف", icon: Wallet, visible: auth.has("fleet.costs.view") }
    ].filter((tab) => tab.visible),
    [alerts.data?.length, auth, canViewAssets]
  );

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((tab) => tab.key === activeTab)) {
      setActiveTab(tabs[0]!.key);
    }
  }, [activeTab, tabs]);

  if (tabs.length === 0) {
    return (
      <section className="flex min-h-[60vh] items-center justify-center">
        <div className="max-w-lg rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center text-amber-900">
          <ShieldAlert className="mx-auto mb-3" size={34} />
          <h1 className="text-xl font-black">لا توجد صلاحية لعرض أصول الأسطول</h1>
          <p className="mt-2 text-sm font-semibold">اطلب من مدير النظام منح صلاحيات الأصول أو دفتر المازوت أو التقارير أو التكاليف.</p>
        </div>
      </section>
    );
  }

  const error = vehicles.error || overview.error || alerts.error;
  const overviewRows = overview.data ?? [];
  const detailOverview = overviewRows.find((row) => row.vehicle.id === detailVehicleId);

  return (
    <section>
      <PageTitle title="أصول وأسطول الشركة" />

      {canViewAssets && (alerts.data ?? []).length > 0 && (
        <button
          type="button"
          onClick={() => setActiveTab("alerts")}
          className="mb-4 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-right text-sm font-black text-amber-900 shadow-sm transition hover:bg-amber-100"
        >
          <span className="flex items-center gap-2"><AlertTriangle size={18} /> يوجد {(alerts.data ?? []).length} تنبيه صيانة أو ضمان يحتاج متابعة.</span>
          <span className="flex flex-wrap gap-1.5">
            {(alerts.data ?? []).slice(0, 4).map((alert) => (
              <span key={alert.id} className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-black ${severityClass(alert.severity)}`}>
                {alert.vehicleNo} — {alertSeverityLabels[alert.severity] ?? alert.severity}
              </span>
            ))}
            {(alerts.data ?? []).length > 4 && <span className="inline-flex rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-amber-800">+{(alerts.data ?? []).length - 4}</span>}
          </span>
        </button>
      )}

      <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm" role="tablist" aria-label="أقسام نظام الأصول">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const badge = (tab as { badge?: number }).badge ?? 0;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${activeTab === tab.key ? "bg-accent text-white shadow-md" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}
              >
                <Icon size={17} /> {tab.label}
                {badge > 0 && (
                  <span className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-black ${activeTab === tab.key ? "bg-white text-accent" : "bg-amber-100 text-amber-800"}`}>{badge}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {error && <ErrorBanner message={(error as Error).message} />}
      {activeTab === "overview" && (
        <FleetOverview
          rows={overviewRows}
          alerts={alerts.data ?? []}
          loading={overview.isLoading}
          onOpenVehicle={setDetailVehicleId}
          onShowAlerts={() => setActiveTab("alerts")}
        />
      )}
      {activeTab === "alerts" && <AlertsTab onOpenVehicle={setDetailVehicleId} />}
      {activeTab === "parts" && <PartsTab vehicles={vehicles.data ?? []} />}
      {activeTab === "maintenance" && <MaintenanceHistoryTab vehicles={vehicles.data ?? []} />}
      {activeTab === "fuel" && <FuelLedgerTab />}
      {activeTab === "report" && <FuelReportTab vehicles={vehicles.data ?? []} />}
      {activeTab === "costs" && <CostReportTab vehicles={vehicles.data ?? []} />}

      {detailVehicleId && (
        <VehicleDetailModal vehicleId={detailVehicleId} overview={detailOverview} onClose={() => setDetailVehicleId(null)} />
      )}
    </section>
  );
}

function FleetOverview({
  rows,
  alerts,
  loading,
  onOpenVehicle,
  onShowAlerts
}: {
  rows: FleetVehicleOverview[];
  alerts: FleetAlert[];
  loading: boolean;
  onOpenVehicle(vehicleId: string): void;
  onShowAlerts(): void;
}): JSX.Element {
  const totals = rows.reduce(
    (sum, row) => ({
      installedParts: sum.installedParts + row.installedParts,
      fuelCost: sum.fuelCost + row.fuelCost,
      maintenanceCost: sum.maintenanceCost + row.maintenanceCost,
      partsCost: sum.partsCost + row.partsCost,
      activeAlerts: sum.activeAlerts + row.activeAlerts
    }),
    { installedParts: 0, fuelCost: 0, maintenanceCost: 0, partsCost: 0, activeAlerts: 0 }
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="سيارات الشركة الفعالة" value={rows.length} />
        <StatCard title="القطع المركبة حالياً" value={totals.installedParts} />
        <StatCard title="تنبيهات تحتاج متابعة" value={totals.activeAlerts} />
        <StatCard title="تكاليف الوقود" value={formatFleetNumber(totals.fuelCost)} />
        <StatCard title="الصيانة والقطع" value={formatFleetNumber(totals.maintenanceCost + totals.partsCost)} />
      </div>

      {alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm font-bold text-amber-900">
          <button type="button" className="flex w-full items-center justify-between gap-3 text-right" onClick={onShowAlerts}>
            <span className="flex items-center gap-2"><BellRing size={17} /> أقرب تنبيه: {alerts[0]!.vehicleNo} — {alerts[0]!.title}</span>
            <span className="text-xs font-black underline">عرض كل التنبيهات</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
        {rows.map((row) => {
          const vehicleAlerts = alerts.filter((alert) => alert.vehicleId === row.vehicle.id);
          const critical = vehicleAlerts.filter((alert) => alert.severity === "CRITICAL").length;
          return (
            <article key={row.vehicle.id} className="surface-card overflow-hidden p-0">
              <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-l from-blue-50 to-white p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-black text-slate-950">{row.vehicle.vehicleNo}</span>
                    {vehicleAlerts.length > 0 && (
                      <button type="button" onClick={onShowAlerts} className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-black ${critical > 0 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                        {vehicleAlerts.length} تنبيه
                      </button>
                    )}
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-600">{row.vehicle.plateNo} — {formatVehicleType(row.vehicle.type)}</div>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700"><Truck size={25} /></div>
              </header>
              <div className="space-y-3 p-5 text-sm">
                <InfoRow label="آخر عداد" value={row.latestOdometerKm === null ? "لا توجد قراءة" : `${formatFleetNumber(row.latestOdometerKm, 0)} كم`} />
                <InfoRow label="آخر صيانة" value={row.lastMaintenanceAt || "لا يوجد سجل"} />
                <InfoRow label="آخر تعبئة" value={row.lastFuelDate || "لا يوجد سجل"} />
                <InfoRow label="القطع المركبة" value={`${row.installedParts} قطعة`} />
                <InfoRow label="تكلفة الوقود" value={formatFleetNumber(row.fuelCost)} />
                <InfoRow label="الصيانة والقطع" value={formatFleetNumber(row.maintenanceCost + row.partsCost)} />
                {vehicleAlerts.length > 0 && (
                  <div className="rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                    <AlertTriangle size={14} className="mb-1 inline" /> أقرب استحقاق: {vehicleAlerts[0]!.title}
                    {vehicleAlerts[0]!.daysRemaining !== null ? ` — ${formatFleetNumber(vehicleAlerts[0]!.daysRemaining, 0)} يوم` : ""}
                    {vehicleAlerts[0]!.kmRemaining !== null ? ` — ${formatFleetNumber(vehicleAlerts[0]!.kmRemaining, 0)} كم` : ""}
                  </div>
                )}
                <div className="flex gap-2 pt-1">
                  <Button type="button" variant="secondary" className="min-h-9 flex-1 px-3 text-xs" onClick={() => onOpenVehicle(row.vehicle.id)}>
                    <History size={14} /> بطاقة السيارة
                  </Button>
                  <Button type="button" variant="secondary" className="min-h-9 px-3 text-xs" onClick={() => onOpenVehicle(row.vehicle.id)}>
                    <Gauge size={14} /> العداد
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!loading && rows.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center font-bold text-slate-500">لا توجد سيارات مملوكة للشركة بحالة فعالة. أضفها أولاً من صفحة السيارات.</div>}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }): JSX.Element {
  return <div className="flex items-start justify-between gap-3"><span className="font-bold text-slate-500">{label}</span><span className="text-left font-black text-slate-800">{value}</span></div>;
}
