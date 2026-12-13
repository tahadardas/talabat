import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, Edit, Plus, RefreshCw, Search, X } from "lucide-react";
import { normalizeArabicSearchText } from "@ready-mix/domain";
import { DataTable } from "../components/DataTable";
import { FilterPanel } from "../components/FilterPanel";
import { Button, Field, Input, Modal, PageTitle, Select, StatCard, Textarea } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { CementMovement, CementPurchase } from "../lib/types";

const today = new Date().toISOString().slice(0, 10);

const movementTypeLabels: Record<string, string> = {
  PURCHASE: "شراء",
  ORDER_POSTING: "ترحيل طلبية",
  ORDER_UNPOSTING: "إلغاء ترحيل",
  ADJUSTMENT: "تسوية",
  LEGACY_IMPORT: "استيراد قديم"
};

export function CementStockPage(): JSX.Element {
  const auth = useAuth();
  const client = useQueryClient();
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<CementPurchase | null>(null);
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchaseFromDate, setPurchaseFromDate] = useState("");
  const [purchaseToDate, setPurchaseToDate] = useState("");
  const [purchasePage, setPurchasePage] = useState(1);

  const [movementSearch, setMovementSearch] = useState("");
  const [movementFromDate, setMovementFromDate] = useState("");
  const [movementToDate, setMovementToDate] = useState("");
  const [movementDirection, setMovementDirection] = useState("");
  const [movementType, setMovementType] = useState("");
  const [movementPage, setMovementPage] = useState(1);

  const pageSize = 10;

  const movements = useQuery({
    queryKey: ["cement-movements"],
    queryFn: () => invokeApi<CementMovement[]>("cement.movements", auth.token ?? undefined)
  });

  const purchases = useQuery({
    queryKey: ["cement-purchases"],
    queryFn: () => invokeApi<CementPurchase[]>("cement.purchases", auth.token ?? undefined),
    enabled: auth.has("cement.view")
  });

  const balance = useQuery({
    queryKey: ["cement-balance"],
    queryFn: () => invokeApi<number>("cement.balance", auth.token ?? undefined),
    enabled: auth.has("cement.view_balance")
  });

  const invalidateCement = async (): Promise<void> => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["cement-movements"] }),
      client.invalidateQueries({ queryKey: ["cement-balance"] }),
      client.invalidateQueries({ queryKey: ["cement-purchases"] })
    ]);
  };

  const purchaseMutation = useMutation({
    mutationFn: (data: Record<string, string | number>) => invokeApi("cement.purchase", auth.token ?? undefined, { ...data, unitPrice: 0 }),
    onSuccess: async () => {
      setPurchaseOpen(false);
      await invalidateCement();
    }
  });

  const updatePurchaseMutation = useMutation({
    mutationFn: (data: { id: string; values: Record<string, string | number> }) =>
      invokeApi("cement.update", auth.token ?? undefined, { id: data.id, values: { ...data.values, unitPrice: 0 } }),
    onSuccess: async () => {
      setEditingPurchase(null);
      await invalidateCement();
    }
  });

  const adjustmentMutation = useMutation({
    mutationFn: (data: Record<string, string | number>) => invokeApi("cement.adjust", auth.token ?? undefined, data),
    onSuccess: async () => {
      setAdjustOpen(false);
      await invalidateCement();
    }
  });

  const filteredMovements = useMemo(() => {
    const normalizedSearch = normalizeArabicSearchText(movementSearch);
    return (movements.data ?? []).filter((movement) => {
      if (movementFromDate && movement.occurredAt < movementFromDate) return false;
      if (movementToDate && movement.occurredAt > movementToDate) return false;
      if (movementDirection && movement.direction !== movementDirection) return false;
      if (movementType && movement.movementType !== movementType) return false;
      if (!normalizedSearch) return true;
      return normalizeArabicSearchText(
        [movement.occurredAt, movement.direction, movement.movementType, movement.quantityKg, movement.notes].join(" ")
      ).includes(normalizedSearch);
    });
  }, [movementDirection, movementFromDate, movementSearch, movementToDate, movementType, movements.data]);

  const filteredPurchases = useMemo(() => {
    const normalizedSearch = normalizeArabicSearchText(purchaseSearch);
    return (purchases.data ?? []).filter((purchase) => {
      if (purchaseFromDate && purchase.purchaseDate < purchaseFromDate) return false;
      if (purchaseToDate && purchase.purchaseDate > purchaseToDate) return false;
      if (!normalizedSearch) return true;
      return normalizeArabicSearchText(
        [purchase.purchaseDate, purchase.supplierName, purchase.quantityKg, purchase.notes].join(" ")
      ).includes(normalizedSearch);
    });
  }, [purchaseFromDate, purchaseSearch, purchaseToDate, purchases.data]);

  const totalPurchases = filteredPurchases.length;
  const totalPurchasePages = Math.ceil(totalPurchases / pageSize) || 1;
  const paginatedPurchases = useMemo(() => {
    const startIndex = (purchasePage - 1) * pageSize;
    return filteredPurchases.slice(startIndex, startIndex + pageSize);
  }, [filteredPurchases, purchasePage, pageSize]);

  const totalMovements = filteredMovements.length;
  const totalMovementPages = Math.ceil(totalMovements / pageSize) || 1;
  const paginatedMovements = useMemo(() => {
    const startIndex = (movementPage - 1) * pageSize;
    return filteredMovements.slice(startIndex, startIndex + pageSize);
  }, [filteredMovements, movementPage, pageSize]);

  const clearMovementFilters = (): void => {
    setMovementSearch("");
    setMovementFromDate("");
    setMovementToDate("");
    setMovementDirection("");
    setMovementType("");
    setMovementPage(1);
  };

  const clearPurchaseFilters = (): void => {
    setPurchaseSearch("");
    setPurchaseFromDate("");
    setPurchaseToDate("");
    setPurchasePage(1);
  };

  const movementColumns: Array<ColumnDef<CementMovement>> = [
    { header: "التاريخ", accessorKey: "occurredAt" },
    { header: "الاتجاه", accessorKey: "direction", cell: ({ row }) => (row.original.direction === "IN" ? "وارد" : "صادر") },
    { header: "النوع", accessorKey: "movementType", cell: ({ row }) => movementTypeLabels[row.original.movementType] ?? row.original.movementType },
    { header: "الكمية كغ", accessorKey: "quantityKg" },
    { header: "ملاحظات", accessorKey: "notes" }
  ];

  const purchaseColumns: Array<ColumnDef<CementPurchase>> = [
    { header: "التاريخ", accessorKey: "purchaseDate" },
    { header: "المورد", accessorKey: "supplierName" },
    { header: "الكمية كغ", accessorKey: "quantityKg" },
    { header: "ملاحظات", accessorKey: "notes" },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        auth.has("cement.purchase") ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setEditingPurchase(row.original)}
          >
            <Edit size={14} />
            تعديل
          </Button>
        ) : null
    }
  ];

  return (
    <section>
      <PageTitle
        title="رصيد وحركات الإسمنت"
        actions={
          <>
            {auth.has("cement.purchase") && (
              <Button type="button" onClick={() => setPurchaseOpen(true)}>
                <Plus size={16} />
                شراء إسمنت
              </Button>
            )}
            {auth.has("cement.adjust") && (
              <Button type="button" variant="secondary" onClick={() => setAdjustOpen(true)}>
                تسوية
              </Button>
            )}
          </>
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="رصيد الإسمنت كغ" value={balance.data ?? 0} />
      </div>

      <section className="mb-4 rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">فواتير مشتريات الإسمنت</h2>
          <Button type="button" variant="secondary" loading={purchases.isFetching} onClick={() => void purchases.refetch()}>
            <RefreshCw size={16} className={purchases.isFetching ? "animate-spin" : ""} />
            تحديث
          </Button>
        </div>
        <FilterPanel
          className="mb-3 rounded-lg border border-line bg-slate-50/60"
          filtersActive={Boolean(purchaseSearch || purchaseFromDate || purchaseToDate)}
          summary={<span className="text-xs font-semibold text-slate-500">النتائج: {filteredPurchases.length}</span>}
        >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_180px_auto]">
          <Field label="بحث">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={purchaseSearch}
                onChange={(event) => {
                  setPurchaseSearch(event.target.value);
                  setPurchasePage(1);
                }}
                className="pr-9"
                placeholder="المورد، التاريخ، الملاحظات"
              />
            </div>
          </Field>
          <Field label="من تاريخ">
            <Input type="date" value={purchaseFromDate} onChange={(event) => { setPurchaseFromDate(event.target.value); setPurchasePage(1); }} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={purchaseToDate} onChange={(event) => { setPurchaseToDate(event.target.value); setPurchasePage(1); }} />
          </Field>
          <Button
            type="button"
            variant="secondary"
            onClick={clearPurchaseFilters}
            disabled={!purchaseSearch && !purchaseFromDate && !purchaseToDate}
          >
            <X size={16} />
            مسح
          </Button>
        </div>
        </FilterPanel>
        <DataTable
          data={paginatedPurchases}
          columns={purchaseColumns}
          onRowDoubleClick={(row) => {
            if (auth.has("cement.purchase")) {
              setEditingPurchase(row);
            }
          }}
        />
        {totalPurchasePages > 1 && (
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 px-1">
            <div className="text-xs text-slate-500 font-semibold">
              عرض {Math.min((purchasePage - 1) * pageSize + 1, totalPurchases)} - {Math.min(purchasePage * pageSize, totalPurchases)} من {totalPurchases} فواتير
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2.5 text-xs font-semibold"
                disabled={purchasePage === 1}
                onClick={() => setPurchasePage(1)}
              >
                الأول
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2 text-xs font-semibold flex items-center gap-1"
                disabled={purchasePage === 1}
                onClick={() => setPurchasePage((prev) => Math.max(prev - 1, 1))}
              >
                <ChevronRight size={14} />
                السابق
              </Button>
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 min-w-[70px] text-center">
                {purchasePage} / {totalPurchasePages}
              </span>
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2 text-xs font-semibold flex items-center gap-1"
                disabled={purchasePage === totalPurchasePages}
                onClick={() => setPurchasePage((prev) => Math.min(prev + 1, totalPurchasePages))}
              >
                التالي
                <ChevronLeft size={14} />
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2.5 text-xs font-semibold"
                disabled={purchasePage === totalPurchasePages}
                onClick={() => setPurchasePage(totalPurchasePages)}
              >
                الأخير
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">حركات الإسمنت</h2>
          <Button type="button" variant="secondary" loading={movements.isFetching} onClick={() => void movements.refetch()}>
            <RefreshCw size={16} className={movements.isFetching ? "animate-spin" : ""} />
            تحديث
          </Button>
        </div>
        <FilterPanel
          className="mb-3 rounded-lg border border-line bg-slate-50/60"
          filtersActive={Boolean(movementSearch || movementFromDate || movementToDate || movementDirection || movementType)}
          summary={<span className="text-xs font-semibold text-slate-500">النتائج: {filteredMovements.length}</span>}
        >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-[minmax(220px,1fr)_160px_160px_150px_190px_auto]">
          <Field label="بحث">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={movementSearch}
                onChange={(event) => {
                  setMovementSearch(event.target.value);
                  setMovementPage(1);
                }}
                className="pr-9"
                placeholder="النوع، الاتجاه، الملاحظات"
              />
            </div>
          </Field>
          <Field label="من تاريخ">
            <Input type="date" value={movementFromDate} onChange={(event) => { setMovementFromDate(event.target.value); setMovementPage(1); }} />
          </Field>
          <Field label="إلى تاريخ">
            <Input type="date" value={movementToDate} onChange={(event) => { setMovementToDate(event.target.value); setMovementPage(1); }} />
          </Field>
          <Field label="الاتجاه">
            <Select value={movementDirection} onChange={(event) => { setMovementDirection(event.target.value); setMovementPage(1); }}>
              <option value="">الكل</option>
              <option value="IN">وارد</option>
              <option value="OUT">صادر</option>
            </Select>
          </Field>
          <Field label="نوع الحركة">
            <Select value={movementType} onChange={(event) => { setMovementType(event.target.value); setMovementPage(1); }}>
              <option value="">كل الأنواع</option>
              <option value="PURCHASE">شراء</option>
              <option value="ORDER_POSTING">ترحيل طلبية</option>
              <option value="ORDER_UNPOSTING">إلغاء ترحيل</option>
              <option value="ADJUSTMENT">تسوية</option>
              <option value="LEGACY_IMPORT">استيراد قديم</option>
            </Select>
          </Field>
          <Button
            type="button"
            variant="secondary"
            onClick={clearMovementFilters}
            disabled={!movementSearch && !movementFromDate && !movementToDate && !movementDirection && !movementType}
          >
            <X size={16} />
            مسح
          </Button>
        </div>
        </FilterPanel>
        <DataTable data={paginatedMovements} columns={movementColumns} />
        {totalMovementPages > 1 && (
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 px-1">
            <div className="text-xs text-slate-500 font-semibold">
              عرض {Math.min((movementPage - 1) * pageSize + 1, totalMovements)} - {Math.min(movementPage * pageSize, totalMovements)} من {totalMovements} حركات
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2.5 text-xs font-semibold"
                disabled={movementPage === 1}
                onClick={() => setMovementPage(1)}
              >
                الأول
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2 text-xs font-semibold flex items-center gap-1"
                disabled={movementPage === 1}
                onClick={() => setMovementPage((prev) => Math.max(prev - 1, 1))}
              >
                <ChevronRight size={14} />
                السابق
              </Button>
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 min-w-[70px] text-center">
                {movementPage} / {totalMovementPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2 text-xs font-semibold flex items-center gap-1"
                disabled={movementPage === totalMovementPages}
                onClick={() => setMovementPage((prev) => Math.min(prev + 1, totalMovementPages))}
              >
                التالي
                <ChevronLeft size={14} />
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-8 px-2.5 text-xs font-semibold"
                disabled={movementPage === totalMovementPages}
                onClick={() => setMovementPage(totalMovementPages)}
              >
                الأخير
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Create Purchase Modal */}
      <SimpleFormModal
        title="شراء إسمنت"
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        fields={[
          { name: "supplierName", label: "المورد", type: "text", defaultValue: "" },
          { name: "purchaseDate", label: "التاريخ", type: "date", defaultValue: today },
          { name: "quantityKg", label: "الكمية كغ", type: "number", defaultValue: 1 },
          { name: "notes", label: "ملاحظات", type: "textarea", defaultValue: "" }
        ]}
        onSubmit={(values) => purchaseMutation.mutate(values)}
      />

      {/* Edit Purchase Modal */}
      {editingPurchase && (
        <SimpleFormModal
          title="تعديل فاتورة الإسمنت"
          open={Boolean(editingPurchase)}
          onClose={() => setEditingPurchase(null)}
          fields={[
            { name: "supplierName", label: "المورد", type: "text", defaultValue: editingPurchase.supplierName },
            { name: "purchaseDate", label: "التاريخ", type: "date", defaultValue: editingPurchase.purchaseDate },
            { name: "quantityKg", label: "الكمية كغ", type: "number", defaultValue: editingPurchase.quantityKg },
            { name: "notes", label: "ملاحظات", type: "textarea", defaultValue: editingPurchase.notes }
          ]}
          onSubmit={(values) => updatePurchaseMutation.mutate({ id: editingPurchase.id, values })}
        />
      )}

      {/* Adjustment Modal */}
      <SimpleFormModal
        title="تسوية إسمنت"
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        fields={[
          { name: "direction", label: "الاتجاه", type: "select", defaultValue: "IN", options: ["IN", "OUT"] },
          { name: "quantityKg", label: "الكمية كغ", type: "number", defaultValue: 1 },
          { name: "notes", label: "ملاحظات", type: "textarea", defaultValue: "" }
        ]}
        onSubmit={(values) => adjustmentMutation.mutate(values)}
      />
    </section>
  );
}

interface SimpleField {
  name: string;
  label: string;
  type: "text" | "date" | "number" | "textarea" | "select";
  defaultValue: string | number;
  options?: string[];
}

function SimpleFormModal({
  title,
  open,
  onClose,
  fields,
  onSubmit
}: {
  title: string;
  open: boolean;
  onClose(): void;
  fields: SimpleField[];
  onSubmit(values: Record<string, string | number>): void;
}): JSX.Element {
  const [values, setValues] = useState<Record<string, string | number>>(
    Object.fromEntries(fields.map((field) => [field.name, field.defaultValue]))
  );

  return (
    <Modal title={title} open={open} onClose={onClose}>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(values);
        }}
      >
        {fields.map((field) => (
          <Field key={field.name} label={field.label}>
            {field.type === "textarea" ? (
              <Textarea value={String(values[field.name] ?? "")} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })} />
            ) : field.type === "select" ? (
              <Select value={String(values[field.name] ?? "")} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}>
                {field.options?.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                type={field.type}
                value={values[field.name] ?? ""}
                onChange={(event) =>
                  setValues({ ...values, [field.name]: field.type === "number" ? Number(event.target.value) : event.target.value })
                }
              />
            )}
          </Field>
        ))}
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit">حفظ</Button>
        </div>
      </form>
    </Modal>
  );
}
