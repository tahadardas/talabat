import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarDays, Fuel, RefreshCw, Save } from "lucide-react";
import { Button, Field, Input, Modal, Select, StatCard, Textarea } from "../../components/ui";
import { ErrorBanner } from "../../components/ErrorBanner";
import { useToast } from "../../components/ToastProvider";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetFuelLedgerRow } from "./types";
import { fleetStatusLabels, formatFleetNumber, formatVehicleType, fuelTypeLabels, todayIso } from "./types";

export function FuelLedgerTab(): JSX.Element {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [fuelDate, setFuelDate] = useState(todayIso());
  const [rows, setRows] = useState<FleetFuelLedgerRow[]>([]);
  const [dirtyVehicleIds, setDirtyVehicleIds] = useState<Set<string>>(new Set());
  const [commonUnitPrice, setCommonUnitPrice] = useState(0);
  const [voidTarget, setVoidTarget] = useState<FleetFuelLedgerRow | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const canManage = auth.has("fleet.fuel.manage");

  const ledger = useQuery({
    queryKey: ["fleet-fuel-ledger", fuelDate],
    queryFn: () => invokeApi<FleetFuelLedgerRow[]>("fleet.fuel.ledger", auth.token ?? undefined, { fuelDate }),
    enabled: auth.has("fleet.fuel.view")
  });

  useEffect(() => {
    setRows(ledger.data ?? []);
    setDirtyVehicleIds(new Set());
  }, [ledger.data, fuelDate]);

  const saveLedger = useMutation({
    mutationFn: () => {
      const entries = rows
        .filter((row) => dirtyVehicleIds.has(row.vehicleId))
        .filter((row) => row.manualDistanceKm > 0 || row.litersFilled > 0 || row.notes.trim().length > 0)
        .map((row) => ({
          vehicleId: row.vehicleId,
          fuelDate,
          manualDistanceKm: row.manualDistanceKm,
          litersFilled: row.litersFilled,
          unitPrice: row.unitPrice,
          station: row.station,
          supplierName: row.supplierName,
          invoiceNo: row.invoiceNo,
          fuelType: row.fuelType || "DIESEL",
          fueledByName: row.fueledByName,
          expectedVersion: row.version ?? 0,
          notes: row.notes
        }));
      if (entries.length === 0) {
        throw new Error("أدخل كمية المازوت أو مسافة يدوية أو ملاحظة في سيارة واحدة على الأقل قبل الحفظ.");
      }
      return invokeApi("fleet.fuel.save", auth.token ?? undefined, { fuelDate, entries });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["fleet-fuel-ledger", fuelDate] }),
        queryClient.invalidateQueries({ queryKey: ["fleet-fuel-report"] }),
        queryClient.invalidateQueries({ queryKey: ["fleet-costs"] }),
        queryClient.invalidateQueries({ queryKey: ["fleet-overview"] })
      ]);
      toast.showToast("تم حفظ دفتر المازوت اليومي بنجاح.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر حفظ دفتر المازوت.", "error")
  });

  const voidEntry = useMutation({
    mutationFn: () => invokeApi("fleet.fuel.void", auth.token ?? undefined, { entryId: voidTarget?.entryId, values: { voidReason } }),
    onSuccess: async () => {
      setVoidTarget(null);
      setVoidReason("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["fleet-fuel-ledger", fuelDate] }),
        queryClient.invalidateQueries({ queryKey: ["fleet-fuel-report"] })
      ]);
      toast.showToast("تم إلغاء سجل تعبئة المازوت.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر إلغاء سجل المازوت.", "error")
  });

  const totals = useMemo(
    () =>
      rows.reduce(
        (sum, row) => ({
          ticketDistanceKm: sum.ticketDistanceKm + row.ticketDistanceKm,
          manualDistanceKm: sum.manualDistanceKm + row.manualDistanceKm,
          distanceKm: sum.distanceKm + row.distanceKm,
          liters: sum.liters + row.litersFilled,
          cost: sum.cost + row.litersFilled * row.unitPrice,
          recorded: sum.recorded + (row.entryId && row.status === "ACTIVE" ? 1 : 0)
        }),
        { ticketDistanceKm: 0, manualDistanceKm: 0, distanceKm: 0, liters: 0, cost: 0, recorded: 0 }
      ),
    [rows]
  );

  const updateRow = (vehicleId: string, changes: Partial<FleetFuelLedgerRow>): void => {
    setRows((current) =>
      current.map((row) => {
        if (row.vehicleId !== vehicleId) return row;
        const next = { ...row, ...changes };
        next.distanceKm = next.ticketDistanceKm + next.manualDistanceKm;
        next.totalCost = next.litersFilled * next.unitPrice;
        return next;
      })
    );
    setDirtyVehicleIds((current) => new Set(current).add(vehicleId));
  };

  const applyCommonPrice = (): void => {
    if (commonUnitPrice <= 0) {
      toast.showToast("أدخل سعر ليتر صالحاً أولاً.", "warning");
      return;
    }
    setRows((current) =>
      current.map((row) =>
        row.litersFilled > 0 || row.entryId
          ? { ...row, unitPrice: commonUnitPrice, totalCost: row.litersFilled * commonUnitPrice }
          : row
      )
    );
    setDirtyVehicleIds((current) => {
      const next = new Set(current);
      rows.forEach((row) => {
        if (row.litersFilled > 0 || row.entryId) next.add(row.vehicleId);
      });
      return next;
    });
  };

  const changeDate = (nextDate: string): void => {
    if (dirtyVehicleIds.size > 0 && !window.confirm("لديك تغييرات غير محفوظة في هذا اليوم. تغيير التاريخ سيتجاهلها. متابعة؟")) {
      return;
    }
    setFuelDate(nextDate);
  };

  const submitVoid = (event: FormEvent): void => {
    event.preventDefault();
    if (!voidReason.trim()) {
      toast.showToast("اكتب سبب إلغاء تعبئة المازوت.", "warning");
      return;
    }
    voidEntry.mutate();
  };

  return (
    <section className="space-y-4">
      <div className="section-panel flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid flex-1 grid-cols-1 items-end gap-3 md:grid-cols-[220px_220px_auto]">
          <Field label="تاريخ دفتر المازوت">
            <Input type="date" value={fuelDate} onChange={(event) => changeDate(event.target.value)} />
          </Field>
          <Field label="سعر الليتر الموحد (اختياري)">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={commonUnitPrice || ""}
              onChange={(event) => setCommonUnitPrice(Number(event.target.value))}
              placeholder="يطبق على الصفوف المعبأة"
            />
          </Field>
          <Button type="button" variant="secondary" onClick={applyCommonPrice}>تطبيق السعر</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" loading={ledger.isFetching} onClick={() => void ledger.refetch()}>
            <RefreshCw size={16} /> تحديث
          </Button>
          {canManage && (
            <Button type="button" loading={saveLedger.isPending} disabled={dirtyVehicleIds.size === 0} onClick={() => saveLedger.mutate()}>
              <Save size={16} /> حفظ التغييرات ({dirtyVehicleIds.size})
            </Button>
          )}
        </div>
      </div>

      {ledger.error && <ErrorBanner message={(ledger.error as Error).message} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard title="سيارات الشركة" value={rows.length} />
        <StatCard title="مسافة الرحلات" value={`${formatFleetNumber(totals.ticketDistanceKm)} كم`} />
        <StatCard title="مسافة يدوية" value={`${formatFleetNumber(totals.manualDistanceKm)} كم`} />
        <StatCard title="المازوت المعبأ" value={`${formatFleetNumber(totals.liters)} لتر`} />
        <StatCard title="تكلفة التعبئة" value={formatFleetNumber(totals.cost)} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-black text-slate-950"><Fuel size={19} className="text-accent" /> دفتر الأسطول اليومي</h3>
            <p className="mt-1 text-xs font-semibold text-slate-500">المسافة التلقائية محسوبة من الإيصالات الفعالة مضروبة بمعامل المسافة (يُضبط من تقرير الاستهلاك). أضف المسافة اليدوية عند نقص الإيصالات. إعادة حفظ سجل ملغى تعيد تفعيله.</p>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-black text-blue-700">
            <CalendarDays size={14} /> {fuelDate}
          </div>
        </div>
        <div className="max-h-[620px] overflow-auto">
          <table className="w-full min-w-[1750px] border-collapse text-right text-sm">
            <thead className="sticky top-0 z-10 bg-slate-100 text-xs font-black text-slate-700">
              <tr>
                <th className="px-4 py-3">السيارة</th>
                <th className="px-4 py-3">النوع</th>
                <th className="w-36 px-3 py-3">مسافة الرحلات</th>
                <th className="w-36 px-3 py-3">مسافة يدوية</th>
                <th className="w-32 px-3 py-3">الإجمالي</th>
                <th className="w-32 px-3 py-3">المازوت لتر</th>
                <th className="w-32 px-3 py-3">سعر الليتر</th>
                <th className="px-3 py-3">التكلفة</th>
                <th className="w-28 px-3 py-3">النوع</th>
                <th className="w-40 px-3 py-3">المحطة</th>
                <th className="w-40 px-3 py-3">المورد</th>
                <th className="w-32 px-3 py-3">رقم الفاتورة</th>
                <th className="w-40 px-3 py-3">العبّأ</th>
                <th className="w-56 px-3 py-3">ملاحظات</th>
                <th className="px-4 py-3">الحالة</th>
                <th className="px-3 py-3">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const isDirty = dirtyVehicleIds.has(row.vehicleId);
                const isVoided = row.status === "VOIDED";
                const disabled = !canManage || isVoided;
                return (
                  <tr key={row.vehicleId} className={isDirty ? "bg-amber-50/45" : isVoided ? "bg-red-50/40" : "hover:bg-blue-50/30"}>
                    <td className="px-4 py-3">
                      <div className="font-black text-slate-950">{row.vehicleNo}</div>
                      <div className="text-[11px] font-semibold text-slate-500">{row.plateNo}</div>
                    </td>
                    <td className="px-4 py-3">{formatVehicleType(row.vehicleType)}</td>
                    <td className="px-3 py-2">
                      <div className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-center">
                        <div className="font-black tabular-nums text-blue-900">{formatFleetNumber(row.ticketDistanceKm)} كم</div>
                        <div className="mt-0.5 text-[11px] font-bold text-blue-600">{row.tripCount} رحلة فعالة</div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <Input type="number" min={0} max={5000} step="0.1" value={row.manualDistanceKm || ""} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { manualDistanceKm: Number(event.target.value) })} />
                    </td>
                    <td className="px-3 py-3 text-center font-black tabular-nums text-slate-800">{formatFleetNumber(row.distanceKm)} كم</td>
                    <td className="px-3 py-2">
                      <Input type="number" min={0} max={5000} step="0.1" value={row.litersFilled || ""} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { litersFilled: Number(event.target.value) })} />
                    </td>
                    <td className="px-3 py-2">
                      <Input type="number" min={0} step="0.01" value={row.unitPrice || ""} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { unitPrice: Number(event.target.value) })} />
                    </td>
                    <td className="px-3 py-3 font-black tabular-nums">{formatFleetNumber(row.litersFilled * row.unitPrice)}</td>
                    <td className="px-3 py-2">
                      <Select value={row.fuelType || "DIESEL"} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { fuelType: event.target.value })}>
                        {Object.entries(fuelTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </Select>
                    </td>
                    <td className="px-3 py-2"><Input value={row.station} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { station: event.target.value })} placeholder="اسم المحطة" /></td>
                    <td className="px-3 py-2"><Input value={row.supplierName} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { supplierName: event.target.value })} placeholder="المورد" /></td>
                    <td className="px-3 py-2"><Input value={row.invoiceNo} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { invoiceNo: event.target.value })} placeholder="رقم الفاتورة" /></td>
                    <td className="px-3 py-2"><Input value={row.fueledByName} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { fueledByName: event.target.value })} placeholder="اسم من عبّأ" /></td>
                    <td className="px-3 py-2"><Input value={row.notes} disabled={disabled} onChange={(event) => updateRow(row.vehicleId, { notes: event.target.value })} placeholder="وردية، ملاحظة..." /></td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-black ${isDirty ? "bg-amber-100 text-amber-800" : isVoided ? "bg-red-100 text-red-700" : row.entryId ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                        {isDirty ? "غير محفوظ" : row.entryId ? `${fleetStatusLabels[row.status] ?? row.status} v${row.version}` : "فارغ"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {row.entryId && row.status === "ACTIVE" && canManage && (
                        <Button type="button" variant="danger" className="min-h-8 px-2 text-[11px]" onClick={() => { setVoidTarget(row); setVoidReason(""); }}>
                          <Ban size={12} /> إلغاء
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!ledger.isLoading && rows.length === 0 && <div className="p-12 text-center font-bold text-slate-500">لا توجد سيارات شركة فعالة لإظهارها في الدفتر.</div>}
        </div>
      </div>

      <Modal title={`إلغاء تعبئة مازوت — ${voidTarget?.vehicleNo ?? ""} (${voidTarget?.fuelDate ?? ""})`} open={Boolean(voidTarget)} onClose={() => setVoidTarget(null)}>
        <form onSubmit={submitVoid} className="space-y-4">
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800">يبقى السجل في التاريخ مع حالة «ملغى» ويُستثنى من تقارير الاستهلاك. إعادة حفظه لاحقاً تعيد تفعيله.</p>
          <Field label="سبب الإلغاء *"><Textarea autoFocus value={voidReason} onChange={(event) => setVoidReason(event.target.value)} required placeholder="خطأ إدخال، تعبئة مكررة..." /></Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>رجوع</Button><Button type="submit" variant="danger" loading={voidEntry.isPending}>تأكيد الإلغاء</Button></div>
        </form>
      </Modal>
    </section>
  );
}
