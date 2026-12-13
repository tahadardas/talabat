import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Ban, FileDown, Paperclip, Pencil, Plus, RefreshCw, Wrench } from "lucide-react";
import { DataTable } from "../../components/DataTable";
import { ErrorBanner } from "../../components/ErrorBanner";
import { FilterPanel } from "../../components/FilterPanel";
import { useToast } from "../../components/ToastProvider";
import { Button, Field, Input, Modal, Select, Textarea } from "../../components/ui";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetMaintenanceRecord, FleetVehicle } from "./types";
import { fleetStatusLabels, formatFleetNumber, maintenanceTypeLabels, todayIso } from "./types";
import { AttachmentManager, buildListExportHtml } from "./shared";

interface MaintenanceFormState {
  vehicleId: string;
  maintenanceType: string;
  title: string;
  performedAt: string;
  odometerKm: number;
  workshop: string;
  invoiceNo: string;
  cost: number;
  description: string;
  nextDueDate: string;
  nextDueOdometerKm: number | "";
}

function emptyForm(vehicleId = ""): MaintenanceFormState {
  return {
    vehicleId,
    maintenanceType: "PREVENTIVE",
    title: "",
    performedAt: todayIso(),
    odometerKm: 0,
    workshop: "",
    invoiceNo: "",
    cost: 0,
    description: "",
    nextDueDate: "",
    nextDueOdometerKm: ""
  };
}

export function MaintenanceHistoryTab({ vehicles }: { vehicles: FleetVehicle[] }): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [vehicleId, setVehicleId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<FleetMaintenanceRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<FleetMaintenanceRecord | null>(null);
  const [attachmentTarget, setAttachmentTarget] = useState<FleetMaintenanceRecord | null>(null);
  const [form, setForm] = useState<MaintenanceFormState>(emptyForm());
  const [voidReason, setVoidReason] = useState("");
  const canManage = auth.has("fleet.assets.manage");

  const maintenance = useQuery({
    queryKey: ["fleet-maintenance", vehicleId, fromDate, toDate, status, search],
    queryFn: () => invokeApi<FleetMaintenanceRecord[]>("fleet.maintenance", auth.token ?? undefined, { vehicleId, fromDate, toDate, status, search }),
    enabled: auth.has("fleet.assets.view")
  });

  const invalidate = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["fleet-maintenance"] }),
      queryClient.invalidateQueries({ queryKey: ["fleet-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["fleet-alerts"] }),
      queryClient.invalidateQueries({ queryKey: ["fleet-odometer"] })
    ]);
  };

  const createMaintenance = useMutation({
    mutationFn: () => invokeApi("fleet.maintenance.create", auth.token ?? undefined, {
      ...form,
      nextDueDate: form.nextDueDate || null,
      nextDueOdometerKm: form.nextDueOdometerKm === "" ? null : form.nextDueOdometerKm
    }),
    onSuccess: async () => {
      await invalidate();
      setCreateOpen(false);
      setForm(emptyForm(vehicleId));
      toast.showToast("تمت إضافة الصيانة إلى تاريخ السيارة.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر حفظ سجل الصيانة.", "error")
  });

  const updateMaintenance = useMutation({
    mutationFn: () => {
      if (!editTarget) throw new Error("لم يتم اختيار سجل الصيانة.");
      return invokeApi("fleet.maintenance.update", auth.token ?? undefined, {
        recordId: editTarget.id,
        values: {
          maintenanceType: form.maintenanceType,
          title: form.title,
          performedAt: form.performedAt,
          odometerKm: form.odometerKm,
          workshop: form.workshop,
          invoiceNo: form.invoiceNo,
          cost: form.cost,
          description: form.description,
          nextDueDate: form.nextDueDate || null,
          nextDueOdometerKm: form.nextDueOdometerKm === "" ? null : form.nextDueOdometerKm
        }
      });
    },
    onSuccess: async () => {
      await invalidate();
      setEditTarget(null);
      toast.showToast("تم تحديث سجل الصيانة.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تحديث سجل الصيانة.", "error")
  });

  const voidMaintenance = useMutation({
    mutationFn: () => invokeApi("fleet.maintenance.void", auth.token ?? undefined, { recordId: voidTarget?.id, values: { voidReason } }),
    onSuccess: async () => {
      await invalidate();
      setVoidTarget(null);
      setVoidReason("");
      toast.showToast("تم إلغاء سجل الصيانة مع الاحتفاظ به في السجل.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر إلغاء سجل الصيانة.", "error")
  });

  const exportPdf = useMutation({
    mutationFn: () => {
      const rows = maintenance.data ?? [];
      if (rows.length === 0) throw new Error("لا توجد سجلات صيانة مطابقة للتصدير.");
      const html = buildListExportHtml({
        title: "سجل صيانة أسطول الشركة",
        subtitle: `الفترة: ${fromDate || "البداية"} إلى ${toDate || "النهاية"} — عدد السجلات: ${rows.length}`,
        columns: ["السيارة", "اللوحة", "التاريخ", "النوع", "العمل", "العداد", "الورشة", "الفاتورة", "تكلفة الصيانة", "تكلفة القطع", "الإجمالي", "الحالة"],
        rows: rows.map((row) => [
          row.vehicleNo,
          row.plateNo,
          row.performedAt,
          maintenanceTypeLabels[row.maintenanceType] ?? row.maintenanceType,
          row.title,
          `${formatFleetNumber(row.odometerKm, 0)} كم`,
          row.workshop || "-",
          row.invoiceNo || "-",
          formatFleetNumber(row.cost),
          formatFleetNumber(row.partsCost),
          formatFleetNumber(row.cost + row.partsCost),
          fleetStatusLabels[row.status] ?? row.status
        ])
      });
      return invokeApi("print.exportPdf", auth.token ?? undefined, {
        html,
        defaultFileName: `fleet-maintenance-${todayIso()}.pdf`,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8
      });
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير سجل الصيانة.", "error")
  });

  const columns = useMemo<Array<ColumnDef<FleetMaintenanceRecord>>>(() => [
    { header: "التاريخ", accessorKey: "performedAt" },
    { header: "السيارة", cell: ({ row }) => <span className="font-black">{row.original.vehicleNo} — {row.original.plateNo}</span> },
    {
      header: "النوع",
      cell: ({ row }) => (
        <div>
          <div className="font-bold">{maintenanceTypeLabels[row.original.maintenanceType] ?? row.original.maintenanceType}</div>
          {row.original.legacySource && <div className="text-[11px] font-semibold text-slate-500">سجل غيار زيت قديم — للعرض فقط</div>}
        </div>
      )
    },
    { header: "العمل المنفذ", accessorKey: "title" },
    { header: "العداد", cell: ({ row }) => `${formatFleetNumber(row.original.odometerKm, 0)} كم` },
    { header: "الورشة", cell: ({ row }) => row.original.workshop || "-" },
    { header: "الفاتورة", cell: ({ row }) => row.original.invoiceNo || "-" },
    {
      header: "التكلفة",
      cell: ({ row }) => (
        <div>
          <div className="font-black">{formatFleetNumber(row.original.cost + row.original.partsCost)}</div>
          <div className="text-[11px] font-semibold text-slate-500">
            صيانة {formatFleetNumber(row.original.cost)}{row.original.partsCount > 0 ? ` + ${row.original.partsCount} قطعة` : ""}
          </div>
        </div>
      )
    },
    { header: "الاستحقاق القادم", cell: ({ row }) => row.original.nextDueDate || (row.original.nextDueOdometerKm ? `${formatFleetNumber(row.original.nextDueOdometerKm, 0)} كم` : "-") },
    {
      header: "الحالة",
      cell: ({ row }) => (
        <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-black ${row.original.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
          {fleetStatusLabels[row.original.status] ?? row.original.status}
        </span>
      )
    },
    {
      header: "مرفقات",
      enableSorting: false,
      cell: ({ row }) => (
        <Button type="button" variant="secondary" className="min-h-8 px-2 text-[11px]" onClick={(event) => { event.stopPropagation(); setAttachmentTarget(row.original); }}>
          <Paperclip size={13} /> {row.original.attachmentCount}
        </Button>
      )
    },
    {
      header: "إجراء",
      enableSorting: false,
      cell: ({ row }) => {
        const record = row.original;
        if (!canManage) return <span className="text-xs text-slate-400">-</span>;
        if (record.status === "VOIDED") return <span className="text-[11px] font-semibold text-red-600">{record.voidReason || "ملغى"}</span>;
        if (record.legacySource) return <span className="text-[11px] font-semibold text-slate-500">يُدار من شاشة الصيانة والزيت</span>;
        return (
          <div className="flex flex-wrap gap-1">
            <Button type="button" variant="secondary" className="min-h-8 px-2 text-[11px]" onClick={(event) => { event.stopPropagation(); openEdit(record); }}>
              <Pencil size={12} /> تعديل
            </Button>
            <Button type="button" variant="danger" className="min-h-8 px-2 text-[11px]" onClick={(event) => { event.stopPropagation(); setVoidTarget(record); setVoidReason(""); }}>
              <Ban size={12} /> إلغاء
            </Button>
          </div>
        );
      }
    }
  ], [canManage]);

  const openEdit = (record: FleetMaintenanceRecord): void => {
    setForm({
      vehicleId: record.vehicleId,
      maintenanceType: record.maintenanceType,
      title: record.title,
      performedAt: record.performedAt,
      odometerKm: record.odometerKm,
      workshop: record.workshop,
      invoiceNo: record.invoiceNo,
      cost: record.cost,
      description: record.description,
      nextDueDate: record.nextDueDate ?? "",
      nextDueOdometerKm: record.nextDueOdometerKm ?? ""
    });
    setEditTarget(record);
  };

  const submitCreate = (event: FormEvent): void => {
    event.preventDefault();
    if (!form.vehicleId || !form.title.trim()) {
      toast.showToast("اختر السيارة واكتب العمل المنفذ.", "warning");
      return;
    }
    createMaintenance.mutate();
  };

  const submitEdit = (event: FormEvent): void => {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.showToast("اكتب العمل المنفذ.", "warning");
      return;
    }
    updateMaintenance.mutate();
  };

  const submitVoid = (event: FormEvent): void => {
    event.preventDefault();
    if (!voidReason.trim()) {
      toast.showToast("اكتب سبب إلغاء السجل.", "warning");
      return;
    }
    voidMaintenance.mutate();
  };

  const formFields = (
    <>
      <Field label="نوع الصيانة"><Select value={form.maintenanceType} onChange={(event) => setForm({ ...form, maintenanceType: event.target.value })}>{Object.entries(maintenanceTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
      <Field label="العمل المنفذ *"><Input autoFocus value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required placeholder="مثال: تبديل فلاتر وفرامل" /></Field>
      <Field label="تاريخ الصيانة"><Input type="date" value={form.performedAt} onChange={(event) => setForm({ ...form, performedAt: event.target.value })} required /></Field>
      <Field label="عداد السيارة كم"><Input type="number" min={0} value={form.odometerKm || ""} onChange={(event) => setForm({ ...form, odometerKm: Number(event.target.value) })} /></Field>
      <Field label="التكلفة"><Input type="number" min={0} step="0.01" value={form.cost || ""} onChange={(event) => setForm({ ...form, cost: Number(event.target.value) })} /></Field>
      <Field label="الورشة/المنفذ"><Input value={form.workshop} onChange={(event) => setForm({ ...form, workshop: event.target.value })} /></Field>
      <Field label="رقم الفاتورة"><Input value={form.invoiceNo} onChange={(event) => setForm({ ...form, invoiceNo: event.target.value })} /></Field>
      <Field label="الاستحقاق القادم بتاريخ"><Input type="date" min={form.performedAt} value={form.nextDueDate} onChange={(event) => setForm({ ...form, nextDueDate: event.target.value })} /></Field>
      <Field label="الاستحقاق القادم عند عداد"><Input type="number" min={form.odometerKm} value={form.nextDueOdometerKm} onChange={(event) => setForm({ ...form, nextDueOdometerKm: event.target.value === "" ? "" : Number(event.target.value) })} /></Field>
      <div className="md:col-span-2 xl:col-span-3"><Field label="وصف الأعمال والنتيجة"><Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field></div>
    </>
  );

  return (
    <section className="space-y-4">
      <FilterPanel
        className="section-panel"
        filtersActive={Boolean(vehicleId || fromDate || toDate || status !== "ACTIVE" || search)}
        actions={
          <>
            <Button type="button" variant="secondary" loading={exportPdf.isPending} disabled={(maintenance.data ?? []).length === 0} onClick={() => exportPdf.mutate()}><FileDown size={16} /> تصدير PDF</Button>
            <Button type="button" variant="secondary" loading={maintenance.isFetching} onClick={() => void maintenance.refetch()}><RefreshCw size={16} /> تحديث</Button>
            {canManage && <Button type="button" onClick={() => { setForm(emptyForm(vehicleId)); setCreateOpen(true); }}><Plus size={16} /> إضافة صيانة</Button>}
          </>
        }
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1fr)_165px_165px_160px_minmax(190px,1fr)]">
          <Field label="السيارة"><Select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}><option value="">كل سيارات الشركة</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicleNo} — {vehicle.plateNo}</option>)}</Select></Field>
          <Field label="من تاريخ"><Input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></Field>
          <Field label="إلى تاريخ"><Input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></Field>
          <Field label="الحالة"><Select value={status} onChange={(event) => setStatus(event.target.value)}><option value="ACTIVE">الفعالة</option><option value="VOIDED">الملغاة</option><option value="ALL">الكل</option></Select></Field>
          <Field label="بحث"><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="العمل، الورشة، الفاتورة..." /></Field>
        </div>
      </FilterPanel>

      {maintenance.error && <ErrorBanner message={(maintenance.error as Error).message} />}
      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 text-sm font-semibold text-blue-900">
        <div className="flex items-center gap-2 font-black"><Wrench size={17} /> سجل موحد</div>
        <p className="mt-1 text-xs leading-6 text-blue-800">سجلات غيار الزيت القديمة تظهر تلقائياً كسجلات صيانة من نوع «غيار زيت» للعرض فقط، بينما تُدار الإضافة والتعديل والإلغاء من هذه الشاشة. تكلفة القطع المرتبطة بسجل الصيانة تُضاف إلى إجمالي تكلفته.</p>
      </div>
      <DataTable data={maintenance.data ?? []} columns={columns} loading={maintenance.isLoading} density="compact" empty="لا توجد صيانات ضمن الفلاتر المحددة" />

      <Modal title="إضافة صيانة لسيارة الشركة" open={createOpen} onClose={() => setCreateOpen(false)} wide>
        <form onSubmit={submitCreate} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field label="السيارة *"><Select value={form.vehicleId} onChange={(event) => setForm({ ...form, vehicleId: event.target.value })} required><option value="">اختر السيارة</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicleNo} — {vehicle.plateNo}</option>)}</Select></Field>
          {formFields}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 md:col-span-2 xl:col-span-3"><Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>إلغاء</Button><Button type="submit" loading={createMaintenance.isPending}>حفظ الصيانة</Button></div>
        </form>
      </Modal>

      <Modal title={`تعديل الصيانة — ${editTarget?.title ?? ""}`} open={Boolean(editTarget)} onClose={() => setEditTarget(null)} wide>
        <form onSubmit={submitEdit} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3 text-sm font-bold md:col-span-2 xl:col-span-3">السيارة: {editTarget?.vehicleNo} — {editTarget?.plateNo}</div>
          {formFields}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 md:col-span-2 xl:col-span-3"><Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>إلغاء</Button><Button type="submit" loading={updateMaintenance.isPending}>حفظ التعديل</Button></div>
        </form>
      </Modal>

      <Modal title={`إلغاء سجل الصيانة — ${voidTarget?.title ?? ""}`} open={Boolean(voidTarget)} onClose={() => setVoidTarget(null)}>
        <form onSubmit={submitVoid} className="space-y-4">
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800">سيُنقل السجل إلى حالة «ملغى» مع سبب واضح، وتُفصل القطع المرتبطة به وتُلغى قراءة العداد التابعة له.</p>
          <Field label="سبب الإلغاء *"><Textarea autoFocus value={voidReason} onChange={(event) => setVoidReason(event.target.value)} required placeholder="خطأ إدخال، صيانة مكررة..." /></Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>رجوع</Button><Button type="submit" variant="danger" loading={voidMaintenance.isPending}>تأكيد الإلغاء</Button></div>
        </form>
      </Modal>

      <Modal title={`مرفقات الصيانة — ${attachmentTarget?.title ?? ""}`} open={Boolean(attachmentTarget)} onClose={() => setAttachmentTarget(null)}>
        {attachmentTarget && (
          <AttachmentManager vehicleId={attachmentTarget.vehicleId} entityType="MAINTENANCE" entityId={attachmentTarget.id} canManage={canManage} />
        )}
      </Modal>
    </section>
  );
}
