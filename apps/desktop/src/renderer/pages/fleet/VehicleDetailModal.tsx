import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Ban, Gauge, Plus, Wrench } from "lucide-react";
import { Button, Field, Input, Modal, Textarea } from "../../components/ui";
import { useToast } from "../../components/ToastProvider";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetAlert, FleetMaintenanceRecord, FleetOdometerReading, FleetPart, FleetVehicleOverview } from "./types";
import { alertSeverityLabels, fleetStatusLabels, formatFleetNumber, maintenanceTypeLabels, odometerSourceLabels, todayIso } from "./types";
import { severityClass } from "./AlertsTab";

export function VehicleDetailModal({
  vehicleId,
  overview,
  onClose
}: {
  vehicleId: string;
  overview: FleetVehicleOverview | undefined;
  onClose(): void;
}): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canManage = auth.has("fleet.assets.manage");
  const [readingForm, setReadingForm] = useState({ readingDate: todayIso(), odometerKm: 0, notes: "" });
  const [voidTarget, setVoidTarget] = useState<FleetOdometerReading | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const readings = useQuery({
    queryKey: ["fleet-odometer", vehicleId],
    queryFn: () => invokeApi<FleetOdometerReading[]>("fleet.odometer", auth.token ?? undefined, { vehicleId, includeVoided: true }),
    enabled: Boolean(vehicleId) && auth.has("fleet.assets.view")
  });

  const parts = useQuery({
    queryKey: ["fleet-parts-detail", vehicleId],
    queryFn: () => invokeApi<FleetPart[]>("fleet.parts", auth.token ?? undefined, { vehicleId, status: "ALL" }),
    enabled: Boolean(vehicleId) && auth.has("fleet.assets.view")
  });

  const maintenance = useQuery({
    queryKey: ["fleet-maintenance-detail", vehicleId],
    queryFn: () => invokeApi<FleetMaintenanceRecord[]>("fleet.maintenance", auth.token ?? undefined, { vehicleId, status: "ALL" }),
    enabled: Boolean(vehicleId) && auth.has("fleet.assets.view")
  });

  const alerts = useQuery({
    queryKey: ["fleet-alerts-detail", vehicleId],
    queryFn: () => invokeApi<FleetAlert[]>("fleet.alerts", auth.token ?? undefined, {}),
    enabled: Boolean(vehicleId) && auth.has("fleet.assets.view")
  });

  const invalidate = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["fleet-odometer", vehicleId] }),
      queryClient.invalidateQueries({ queryKey: ["fleet-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["fleet-alerts"] })
    ]);
  };

  const addReading = useMutation({
    mutationFn: () => invokeApi("fleet.odometer.create", auth.token ?? undefined, {
      vehicleId,
      readingDate: readingForm.readingDate,
      odometerKm: readingForm.odometerKm,
      notes: readingForm.notes
    }),
    onSuccess: async () => {
      await invalidate();
      setReadingForm({ readingDate: todayIso(), odometerKm: 0, notes: "" });
      toast.showToast("تمت إضافة قراءة العداد.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر إضافة قراءة العداد.", "error")
  });

  const voidReading = useMutation({
    mutationFn: () => invokeApi("fleet.odometer.void", auth.token ?? undefined, { readingId: voidTarget?.id, values: { voidReason } }),
    onSuccess: async () => {
      await invalidate();
      setVoidTarget(null);
      setVoidReason("");
      toast.showToast("تم إلغاء قراءة العداد.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر إلغاء القراءة.", "error")
  });

  const submitReading = (event: FormEvent): void => {
    event.preventDefault();
    if (readingForm.odometerKm <= 0) {
      toast.showToast("أدخل قراءة عداد أكبر من صفر.", "warning");
      return;
    }
    addReading.mutate();
  };

  const submitVoid = (event: FormEvent): void => {
    event.preventDefault();
    if (!voidReason.trim()) {
      toast.showToast("اكتب سبب إلغاء قراءة العداد.", "warning");
      return;
    }
    voidReading.mutate();
  };

  const vehicle = overview?.vehicle;
  const vehicleAlerts = (alerts.data ?? []).filter((alert) => alert.vehicleId === vehicleId);
  const installedParts = (parts.data ?? []).filter((part) => part.status === "INSTALLED");
  const activeMaintenance = (maintenance.data ?? []).filter((record) => record.status === "ACTIVE").slice(0, 8);

  return (
    <Modal title={`بطاقة السيارة ${vehicle?.vehicleNo ?? ""}`} open={Boolean(vehicleId)} onClose={onClose} wide>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 text-sm xl:grid-cols-4">
          <InfoTile title="اللوحة" value={vehicle?.plateNo ?? "-"} />
          <InfoTile title="آخر عداد" value={overview?.latestOdometerKm === null || overview?.latestOdometerKm === undefined ? "لا توجد قراءة" : `${formatFleetNumber(overview.latestOdometerKm, 0)} كم`} hint={overview?.latestReadingDate ?? undefined} />
          <InfoTile title="قطع مركبة" value={`${overview?.installedParts ?? installedParts.length}`} />
          <InfoTile title="تنبيهات فعالة" value={`${overview?.activeAlerts ?? vehicleAlerts.length}`} tone={(overview?.activeAlerts ?? vehicleAlerts.length) > 0 ? "danger" : "neutral"} />
          <InfoTile title="تكلفة الوقود" value={formatFleetNumber(overview?.fuelCost ?? 0)} hint={overview?.lastFuelDate ? `آخر تعبئة: ${overview.lastFuelDate}` : "لا توجد تعبئات"} />
          <InfoTile title="تكلفة الصيانة" value={formatFleetNumber(overview?.maintenanceCost ?? 0)} hint={overview?.lastMaintenanceAt ? `آخر صيانة: ${overview.lastMaintenanceAt}` : "لا توجد صيانات"} />
          <InfoTile title="تكلفة القطع" value={formatFleetNumber(overview?.partsCost ?? 0)} />
          <InfoTile title="إجمالي التكاليف" value={formatFleetNumber((overview?.fuelCost ?? 0) + (overview?.maintenanceCost ?? 0) + (overview?.partsCost ?? 0))} />
        </div>

        {vehicleAlerts.length > 0 && (
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-black text-amber-900"><AlertTriangle size={16} /> تنبيهات السيارة</h4>
            <ul className="space-y-1.5">
              {vehicleAlerts.map((alert) => (
                <li key={alert.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold">
                  <span>{alert.title}</span>
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-black ${severityClass(alert.severity)}`}>{alertSeverityLabels[alert.severity] ?? alert.severity}</span>
                  <span className="text-slate-500">
                    {alert.daysRemaining !== null ? `${formatFleetNumber(alert.daysRemaining, 0)} يوم` : ""}
                    {alert.kmRemaining !== null ? ` — ${formatFleetNumber(alert.kmRemaining, 0)} كم` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h4 className="mb-2 flex items-center gap-2 text-sm font-black text-slate-800"><Gauge size={16} /> قراءات العداد</h4>
          {canManage && (
            <form onSubmit={submitReading} className="mb-3 grid grid-cols-1 items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[160px_150px_minmax(180px,1fr)_auto]">
              <Field label="التاريخ"><Input type="date" value={readingForm.readingDate} onChange={(event) => setReadingForm({ ...readingForm, readingDate: event.target.value })} required /></Field>
              <Field label="العداد كم"><Input type="number" min={1} value={readingForm.odometerKm || ""} onChange={(event) => setReadingForm({ ...readingForm, odometerKm: Number(event.target.value) })} required /></Field>
              <Field label="ملاحظات"><Input value={readingForm.notes} onChange={(event) => setReadingForm({ ...readingForm, notes: event.target.value })} placeholder="قراءة من العداد، ملاحظة..." /></Field>
              <Button type="submit" loading={addReading.isPending}><Plus size={15} /> إضافة قراءة</Button>
            </form>
          )}
          <div className="max-h-52 overflow-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[620px] text-right text-xs">
              <thead className="sticky top-0 bg-slate-100 text-slate-700">
                <tr><th className="px-3 py-2">التاريخ</th><th className="px-3 py-2">العداد</th><th className="px-3 py-2">المصدر</th><th className="px-3 py-2">الحالة</th><th className="px-3 py-2">ملاحظات</th><th className="px-3 py-2">إجراء</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                {(readings.data ?? []).map((reading) => (
                  <tr key={reading.id}>
                    <td className="px-3 py-2">{reading.readingDate}</td>
                    <td className="px-3 py-2 font-black">{formatFleetNumber(reading.odometerKm, 0)} كم</td>
                    <td className="px-3 py-2">{odometerSourceLabels[reading.source] ?? reading.source}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-black ${reading.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>{fleetStatusLabels[reading.status] ?? reading.status}</span>
                    </td>
                    <td className="px-3 py-2">{reading.notes || "-"}</td>
                    <td className="px-3 py-2">
                      {canManage && reading.status === "ACTIVE" && reading.source === "MANUAL" && (
                        <Button type="button" variant="danger" className="min-h-7 px-2 text-[11px]" onClick={() => { setVoidTarget(reading); setVoidReason(""); }}><Ban size={11} /> إلغاء</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(readings.data ?? []).length === 0 && <div className="p-6 text-center text-xs font-bold text-slate-500">لا توجد قراءات عداد بعد.</div>}
          </div>
        </section>

        <section>
          <h4 className="mb-2 flex items-center gap-2 text-sm font-black text-slate-800"><Wrench size={16} /> آخر الصيانات الفعالة</h4>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full min-w-[640px] text-right text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr><th className="px-3 py-2">التاريخ</th><th className="px-3 py-2">النوع</th><th className="px-3 py-2">العمل</th><th className="px-3 py-2">العداد</th><th className="px-3 py-2">التكلفة</th><th className="px-3 py-2">الاستحقاق القادم</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                {activeMaintenance.map((record) => (
                  <tr key={record.id}>
                    <td className="px-3 py-2">{record.performedAt}</td>
                    <td className="px-3 py-2">{maintenanceTypeLabels[record.maintenanceType] ?? record.maintenanceType}</td>
                    <td className="px-3 py-2 font-black">{record.title}</td>
                    <td className="px-3 py-2">{formatFleetNumber(record.odometerKm, 0)} كم</td>
                    <td className="px-3 py-2">{formatFleetNumber(record.cost + record.partsCost)}</td>
                    <td className="px-3 py-2">{record.nextDueDate || (record.nextDueOdometerKm ? `${formatFleetNumber(record.nextDueOdometerKm, 0)} كم` : "-")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {activeMaintenance.length === 0 && <div className="p-6 text-center text-xs font-bold text-slate-500">لا توجد صيانات فعالة.</div>}
          </div>
        </section>

        <section>
          <h4 className="mb-2 text-sm font-black text-slate-800">القطع المركبة حالياً ({installedParts.length})</h4>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full min-w-[560px] text-right text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr><th className="px-3 py-2">القطعة</th><th className="px-3 py-2">التصنيف</th><th className="px-3 py-2">تاريخ التركيب</th><th className="px-3 py-2">الضمان</th><th className="px-3 py-2">التكلفة</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold">
                {installedParts.map((part) => (
                  <tr key={part.id}>
                    <td className="px-3 py-2 font-black">{part.partName}</td>
                    <td className="px-3 py-2">{part.category || "-"}</td>
                    <td className="px-3 py-2">{part.installedAt}</td>
                    <td className="px-3 py-2">{part.warrantyUntil || "-"}</td>
                    <td className="px-3 py-2">{formatFleetNumber(part.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {installedParts.length === 0 && <div className="p-6 text-center text-xs font-bold text-slate-500">لا توجد قطع مركبة.</div>}
          </div>
        </section>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>إغلاق</Button>
        </div>
      </div>

      <Modal title={`إلغاء قراءة عداد — ${voidTarget?.readingDate ?? ""}`} open={Boolean(voidTarget)} onClose={() => setVoidTarget(null)}>
        <form onSubmit={submitVoid} className="space-y-4">
          <Field label="سبب الإلغاء *"><Textarea autoFocus value={voidReason} onChange={(event) => setVoidReason(event.target.value)} required /></Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>رجوع</Button><Button type="submit" variant="danger" loading={voidReading.isPending}>تأكيد الإلغاء</Button></div>
        </form>
      </Modal>
    </Modal>
  );
}

function InfoTile({ title, value, hint, tone = "neutral" }: { title: string; value: string; hint?: string; tone?: "neutral" | "danger" }): JSX.Element {
  return (
    <div className={`rounded-xl border p-3 ${tone === "danger" ? "border-red-200 bg-red-50 text-red-800" : "border-slate-200 bg-slate-50 text-slate-800"}`}>
      <div className="text-[11px] font-black text-slate-500">{title}</div>
      <div className="mt-0.5 text-base font-black">{value}</div>
      {hint && <div className="text-[11px] font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}
