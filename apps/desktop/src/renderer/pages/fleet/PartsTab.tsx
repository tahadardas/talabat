import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Ban, FileDown, Paperclip, PackagePlus, Pencil, RefreshCw, Unplug } from "lucide-react";
import { DataTable } from "../../components/DataTable";
import { ErrorBanner } from "../../components/ErrorBanner";
import { FilterPanel } from "../../components/FilterPanel";
import { useToast } from "../../components/ToastProvider";
import { Button, Field, Input, Modal, Select, Textarea } from "../../components/ui";
import { invokeApi } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { FleetMaintenanceRecord, FleetPart, FleetVehicle } from "./types";
import { fleetStatusLabels, formatFleetNumber, maintenanceTypeLabels, todayIso } from "./types";
import { AttachmentManager, buildListExportHtml } from "./shared";

interface PartFormState {
  vehicleId: string;
  partName: string;
  category: string;
  partNumber: string;
  serialNumber: string;
  manufacturer: string;
  installedAt: string;
  installedOdometerKm: number;
  cost: number;
  supplier: string;
  warrantyUntil: string;
  maintenanceRecordId: string;
  notes: string;
}

function emptyPart(vehicleId = ""): PartFormState {
  return {
    vehicleId,
    partName: "",
    category: "",
    partNumber: "",
    serialNumber: "",
    manufacturer: "",
    installedAt: todayIso(),
    installedOdometerKm: 0,
    cost: 0,
    supplier: "",
    warrantyUntil: "",
    maintenanceRecordId: "",
    notes: ""
  };
}

export function PartsTab({ vehicles }: { vehicles: FleetVehicle[] }): JSX.Element {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [vehicleId, setVehicleId] = useState("");
  const [status, setStatus] = useState("INSTALLED");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<FleetPart | null>(null);
  const [removeTarget, setRemoveTarget] = useState<FleetPart | null>(null);
  const [voidTarget, setVoidTarget] = useState<FleetPart | null>(null);
  const [attachmentTarget, setAttachmentTarget] = useState<FleetPart | null>(null);
  const [partForm, setPartForm] = useState<PartFormState>(emptyPart());
  const [removeForm, setRemoveForm] = useState({ removedAt: todayIso(), removedOdometerKm: 0, removalReason: "" });
  const [voidReason, setVoidReason] = useState("");
  const canManage = auth.has("fleet.assets.manage");

  const parts = useQuery({
    queryKey: ["fleet-parts", vehicleId, status, search],
    queryFn: () => invokeApi<FleetPart[]>("fleet.parts", auth.token ?? undefined, { vehicleId, status, search }),
    enabled: auth.has("fleet.assets.view")
  });

  const selectableVehicleId = editTarget?.vehicleId ?? partForm.vehicleId;
  const maintenanceOptions = useQuery({
    queryKey: ["fleet-maintenance-options", selectableVehicleId],
    queryFn: () => invokeApi<FleetMaintenanceRecord[]>("fleet.maintenance", auth.token ?? undefined, {
      vehicleId: selectableVehicleId,
      status: "ACTIVE"
    }),
    enabled: (createOpen || Boolean(editTarget)) && Boolean(selectableVehicleId)
  });

  const invalidate = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["fleet-parts"] }),
      queryClient.invalidateQueries({ queryKey: ["fleet-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["fleet-alerts"] })
    ]);
  };

  const createPart = useMutation({
    mutationFn: () => invokeApi("fleet.parts.create", auth.token ?? undefined, {
      ...partForm,
      warrantyUntil: partForm.warrantyUntil || null,
      maintenanceRecordId: partForm.maintenanceRecordId || null
    }),
    onSuccess: async () => {
      await invalidate();
      setCreateOpen(false);
      setPartForm(emptyPart(vehicleId));
      toast.showToast("تم تسجيل القطعة المركبة في أصول السيارة.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تسجيل القطعة.", "error")
  });

  const updatePart = useMutation({
    mutationFn: () => {
      if (!editTarget) throw new Error("لم يتم اختيار القطعة.");
      return invokeApi("fleet.parts.update", auth.token ?? undefined, {
        partId: editTarget.id,
        values: {
          partName: partForm.partName,
          category: partForm.category,
          partNumber: partForm.partNumber,
          serialNumber: partForm.serialNumber,
          manufacturer: partForm.manufacturer,
          installedAt: partForm.installedAt,
          installedOdometerKm: partForm.installedOdometerKm,
          cost: partForm.cost,
          supplier: partForm.supplier,
          warrantyUntil: partForm.warrantyUntil || null,
          maintenanceRecordId: partForm.maintenanceRecordId || null,
          notes: partForm.notes
        }
      });
    },
    onSuccess: async () => {
      await invalidate();
      setEditTarget(null);
      toast.showToast("تم تحديث بيانات القطعة.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تحديث القطعة.", "error")
  });

  const removePart = useMutation({
    mutationFn: () => invokeApi("fleet.parts.remove", auth.token ?? undefined, { partId: removeTarget?.id, values: removeForm }),
    onSuccess: async () => {
      await invalidate();
      setRemoveTarget(null);
      setRemoveForm({ removedAt: todayIso(), removedOdometerKm: 0, removalReason: "" });
      toast.showToast("تم نقل القطعة إلى سجل القطع المفكوكة.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر فك القطعة.", "error")
  });

  const voidPart = useMutation({
    mutationFn: () => invokeApi("fleet.parts.void", auth.token ?? undefined, { partId: voidTarget?.id, values: { voidReason } }),
    onSuccess: async () => {
      await invalidate();
      setVoidTarget(null);
      setVoidReason("");
      toast.showToast("تم إلغاء سجل القطعة مع بقائه في السجل.");
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر إلغاء القطعة.", "error")
  });

  const exportPdf = useMutation({
    mutationFn: () => {
      const rows = parts.data ?? [];
      if (rows.length === 0) throw new Error("لا توجد قطع مطابقة للتصدير.");
      const html = buildListExportHtml({
        title: "سجل قطع غيار أسطول الشركة",
        subtitle: `تاريخ التصدير: ${todayIso()} — عدد السجلات: ${rows.length}`,
        columns: ["السيارة", "اللوحة", "القطعة", "التصنيف", "رقم القطعة", "التركيب", "عداد التركيب", "الضمان", "التكلفة", "الحالة"],
        rows: rows.map((row) => [
          row.vehicleNo,
          row.plateNo,
          row.partName,
          row.category || "-",
          row.partNumber || "-",
          row.installedAt,
          `${formatFleetNumber(row.installedOdometerKm, 0)} كم`,
          row.warrantyUntil || "-",
          formatFleetNumber(row.cost),
          fleetStatusLabels[row.status] ?? row.status
        ])
      });
      return invokeApi("print.exportPdf", auth.token ?? undefined, {
        html,
        defaultFileName: `fleet-parts-${todayIso()}.pdf`,
        pageSize: "A4",
        orientation: "landscape",
        marginMm: 8
      });
    },
    onError: (error: Error) => toast.showToast(error.message || "تعذر تصدير سجل القطع.", "error")
  });

  const columns = useMemo<Array<ColumnDef<FleetPart>>>(() => [
    { header: "السيارة", cell: ({ row }) => <span className="font-black">{row.original.vehicleNo} — {row.original.plateNo}</span> },
    {
      header: "القطعة",
      cell: ({ row }) => (
        <div>
          <div className="font-black">{row.original.partName}</div>
          <div className="text-[11px] font-semibold text-slate-500">{row.original.category || "بدون تصنيف"}{row.original.maintenanceRecordId ? " — مرتبطة بصيانة" : ""}</div>
        </div>
      )
    },
    { header: "رقم القطعة", cell: ({ row }) => row.original.partNumber || "-" },
    { header: "الرقم التسلسلي", cell: ({ row }) => row.original.serialNumber || "-" },
    { header: "التركيب", accessorKey: "installedAt" },
    { header: "عداد التركيب", cell: ({ row }) => `${formatFleetNumber(row.original.installedOdometerKm, 0)} كم` },
    { header: "الضمان", cell: ({ row }) => row.original.warrantyUntil || "-" },
    { header: "التكلفة", cell: ({ row }) => formatFleetNumber(row.original.cost) },
    {
      header: "الحالة",
      cell: ({ row }) => (
        <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-black ${
          row.original.status === "INSTALLED" ? "bg-emerald-100 text-emerald-800" : row.original.status === "VOIDED" ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"
        }`}>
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
        const part = row.original;
        if (!canManage) return <span className="text-xs text-slate-400">-</span>;
        if (part.status === "VOIDED") return <span className="text-[11px] font-semibold text-red-600">{part.voidReason || "ملغاة"}</span>;
        return (
          <div className="flex flex-wrap gap-1">
            <Button type="button" variant="secondary" className="min-h-8 px-2 text-[11px]" onClick={(event) => { event.stopPropagation(); openEdit(part); }}>
              <Pencil size={12} /> تعديل
            </Button>
            {part.status === "INSTALLED" && (
              <Button type="button" variant="secondary" className="min-h-8 px-2 text-[11px]" onClick={(event) => { event.stopPropagation(); setRemoveTarget(part); setRemoveForm({ removedAt: todayIso(), removedOdometerKm: part.installedOdometerKm, removalReason: "" }); }}>
                <Unplug size={12} /> فك
              </Button>
            )}
            <Button type="button" variant="danger" className="min-h-8 px-2 text-[11px]" onClick={(event) => { event.stopPropagation(); setVoidTarget(part); setVoidReason(""); }}>
              <Ban size={12} /> إلغاء
            </Button>
          </div>
        );
      }
    }
  ], [canManage]);

  const openEdit = (part: FleetPart): void => {
    setPartForm({
      vehicleId: part.vehicleId,
      partName: part.partName,
      category: part.category,
      partNumber: part.partNumber,
      serialNumber: part.serialNumber,
      manufacturer: part.manufacturer,
      installedAt: part.installedAt,
      installedOdometerKm: part.installedOdometerKm,
      cost: part.cost,
      supplier: part.supplier,
      warrantyUntil: part.warrantyUntil ?? "",
      maintenanceRecordId: part.maintenanceRecordId ?? "",
      notes: part.notes
    });
    setEditTarget(part);
  };

  const submitCreate = (event: FormEvent): void => {
    event.preventDefault();
    if (!partForm.vehicleId || !partForm.partName.trim()) {
      toast.showToast("اختر السيارة واكتب اسم القطعة.", "warning");
      return;
    }
    createPart.mutate();
  };

  const submitEdit = (event: FormEvent): void => {
    event.preventDefault();
    if (!partForm.partName.trim()) {
      toast.showToast("اكتب اسم القطعة.", "warning");
      return;
    }
    updatePart.mutate();
  };

  const submitRemove = (event: FormEvent): void => {
    event.preventDefault();
    if (!removeForm.removalReason.trim()) {
      toast.showToast("اكتب سبب فك أو استبدال القطعة.", "warning");
      return;
    }
    removePart.mutate();
  };

  const submitVoid = (event: FormEvent): void => {
    event.preventDefault();
    if (!voidReason.trim()) {
      toast.showToast("اكتب سبب إلغاء السجل.", "warning");
      return;
    }
    voidPart.mutate();
  };

  const formFields = (
    <>
      <Field label="اسم القطعة *"><Input autoFocus value={partForm.partName} onChange={(event) => setPartForm({ ...partForm, partName: event.target.value })} required placeholder="مثال: بطارية 180 أمبير" /></Field>
      <Field label="التصنيف"><Input value={partForm.category} onChange={(event) => setPartForm({ ...partForm, category: event.target.value })} placeholder="محرك، كهرباء، فرامل..." /></Field>
      <Field label="رقم القطعة"><Input value={partForm.partNumber} onChange={(event) => setPartForm({ ...partForm, partNumber: event.target.value })} /></Field>
      <Field label="الرقم التسلسلي"><Input value={partForm.serialNumber} onChange={(event) => setPartForm({ ...partForm, serialNumber: event.target.value })} /></Field>
      <Field label="الشركة المصنعة"><Input value={partForm.manufacturer} onChange={(event) => setPartForm({ ...partForm, manufacturer: event.target.value })} /></Field>
      <Field label="تاريخ التركيب"><Input type="date" value={partForm.installedAt} onChange={(event) => setPartForm({ ...partForm, installedAt: event.target.value })} required /></Field>
      <Field label="عداد التركيب كم"><Input type="number" min={0} value={partForm.installedOdometerKm || ""} onChange={(event) => setPartForm({ ...partForm, installedOdometerKm: Number(event.target.value) })} /></Field>
      <Field label="التكلفة"><Input type="number" min={0} step="0.01" value={partForm.cost || ""} onChange={(event) => setPartForm({ ...partForm, cost: Number(event.target.value) })} /></Field>
      <Field label="المورد"><Input value={partForm.supplier} onChange={(event) => setPartForm({ ...partForm, supplier: event.target.value })} /></Field>
      <Field label="الضمان حتى"><Input type="date" value={partForm.warrantyUntil} onChange={(event) => setPartForm({ ...partForm, warrantyUntil: event.target.value })} /></Field>
      <Field label="مرتبطة بصيانة">
        <Select value={partForm.maintenanceRecordId} onChange={(event) => setPartForm({ ...partForm, maintenanceRecordId: event.target.value })}>
          <option value="">غير مرتبطة</option>
          {(maintenanceOptions.data ?? []).map((record) => (
            <option key={record.id} value={record.id}>{record.performedAt} — {record.title} ({maintenanceTypeLabels[record.maintenanceType] ?? record.maintenanceType})</option>
          ))}
        </Select>
      </Field>
      <div className="md:col-span-2 xl:col-span-3"><Field label="ملاحظات"><Textarea value={partForm.notes} onChange={(event) => setPartForm({ ...partForm, notes: event.target.value })} /></Field></div>
    </>
  );

  return (
    <section className="space-y-4">
      <FilterPanel
        className="section-panel"
        filtersActive={Boolean(vehicleId || status !== "INSTALLED" || search)}
        actions={
          <>
            <Button type="button" variant="secondary" loading={exportPdf.isPending} disabled={(parts.data ?? []).length === 0} onClick={() => exportPdf.mutate()}><FileDown size={16} /> تصدير PDF</Button>
            <Button type="button" variant="secondary" loading={parts.isFetching} onClick={() => void parts.refetch()}><RefreshCw size={16} /> تحديث</Button>
            {canManage && <Button type="button" onClick={() => { setPartForm(emptyPart(vehicleId)); setCreateOpen(true); }}><PackagePlus size={16} /> تركيب قطعة</Button>}
          </>
        }
      >
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(220px,1fr)_190px_minmax(200px,1fr)]">
          <Field label="السيارة">
            <Select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
              <option value="">كل سيارات الشركة</option>
              {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicleNo} — {vehicle.plateNo}</option>)}
            </Select>
          </Field>
          <Field label="حالة القطعة">
            <Select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="INSTALLED">المركبة حالياً</option>
              <option value="REMOVED">المفكوكة/المستبدلة</option>
              <option value="VOIDED">الملغاة</option>
              <option value="ALL">الكل</option>
            </Select>
          </Field>
          <Field label="بحث">
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="اسم القطعة، الرقم، التسلسلي، المورد..." />
          </Field>
        </div>
      </FilterPanel>

      {parts.error && <ErrorBanner message={(parts.error as Error).message} />}
      <DataTable data={parts.data ?? []} columns={columns} loading={parts.isLoading} density="compact" empty="لا توجد قطع مطابقة للفلاتر" />

      <Modal title="تسجيل قطعة مركبة" open={createOpen} onClose={() => setCreateOpen(false)} wide>
        <form onSubmit={submitCreate} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field label="السيارة *"><Select autoFocus value={partForm.vehicleId} onChange={(event) => setPartForm({ ...partForm, vehicleId: event.target.value, maintenanceRecordId: "" })} required><option value="">اختر السيارة</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.vehicleNo} — {vehicle.plateNo}</option>)}</Select></Field>
          {formFields}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 md:col-span-2 xl:col-span-3"><Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>إلغاء</Button><Button type="submit" loading={createPart.isPending}>حفظ القطعة</Button></div>
        </form>
      </Modal>

      <Modal title={`تعديل القطعة — ${editTarget?.partName ?? ""}`} open={Boolean(editTarget)} onClose={() => setEditTarget(null)} wide>
        <form onSubmit={submitEdit} className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3 text-sm font-bold md:col-span-2 xl:col-span-3">
            السيارة: {editTarget?.vehicleNo} — {editTarget?.plateNo} (لا يمكن نقل القطعة إلى سيارة أخرى؛ سجّل قطعة جديدة)
          </div>
          {formFields}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 md:col-span-2 xl:col-span-3"><Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>إلغاء</Button><Button type="submit" loading={updatePart.isPending}>حفظ التعديل</Button></div>
        </form>
      </Modal>

      <Modal title={`فك القطعة — ${removeTarget?.partName ?? ""}`} open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)}>
        <form onSubmit={submitRemove} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="تاريخ الفك"><Input autoFocus type="date" value={removeForm.removedAt} onChange={(event) => setRemoveForm({ ...removeForm, removedAt: event.target.value })} required /></Field>
            <Field label="عداد الفك كم"><Input type="number" min={removeTarget?.installedOdometerKm ?? 0} value={removeForm.removedOdometerKm || ""} onChange={(event) => setRemoveForm({ ...removeForm, removedOdometerKm: Number(event.target.value) })} /></Field>
          </div>
          <Field label="سبب الفك أو الاستبدال *"><Textarea value={removeForm.removalReason} onChange={(event) => setRemoveForm({ ...removeForm, removalReason: event.target.value })} required placeholder="تلف، انتهاء عمر، ترقية..." /></Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="secondary" onClick={() => setRemoveTarget(null)}>إلغاء</Button><Button type="submit" variant="danger" loading={removePart.isPending}>تأكيد فك القطعة</Button></div>
        </form>
      </Modal>

      <Modal title={`إلغاء سجل القطعة — ${voidTarget?.partName ?? ""}`} open={Boolean(voidTarget)} onClose={() => setVoidTarget(null)}>
        <form onSubmit={submitVoid} className="space-y-4">
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800">الإلغاء يحفظ السجل مع سبب واضح داخل سجل التدقيق، ولا يحذفه نهائياً.</p>
          <Field label="سبب الإلغاء *"><Textarea autoFocus value={voidReason} onChange={(event) => setVoidReason(event.target.value)} required placeholder="خطأ إدخال، قطعة مسجلة مرتين..." /></Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>رجوع</Button><Button type="submit" variant="danger" loading={voidPart.isPending}>تأكيد الإلغاء</Button></div>
        </form>
      </Modal>

      <Modal title={`مرفقات القطعة — ${attachmentTarget?.partName ?? ""}`} open={Boolean(attachmentTarget)} onClose={() => setAttachmentTarget(null)}>
        {attachmentTarget && (
          <AttachmentManager vehicleId={attachmentTarget.vehicleId} entityType="PART" entityId={attachmentTarget.id} canManage={canManage} />
        )}
      </Modal>
    </section>
  );
}
