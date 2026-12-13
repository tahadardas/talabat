import { useMemo, useRef, useState, useCallback } from "react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import type { Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ChevronLeft, ChevronRight, Edit, LoaderCircle, Plus, Power, RefreshCw, Search, Trash, X } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { normalizeArabicSearchText } from "@ready-mix/domain";
import { DataTable } from "./DataTable";
import { FilterPanel } from "./FilterPanel";
import { Button, Field, Input, Modal, PageTitle, Select } from "./ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "./ToastProvider";
import { ConfirmDialog } from "./ConfirmDialog";
import { useDelayedVisibility } from "./NetworkActivityIndicator";
import { apiClient } from "../lib/api";
import { getSharedLanClient } from "../services/lanClient";
import { nextPage } from "../lib/uiLogic";
import { APP_SHORTCUT_EVENT } from "../lib/keyboardShortcuts";

export type DeleteBlocker = { type: string; label: string; count: number; examples: string[] };
export type DeleteSafetyResult = { canDelete: boolean; blockers: DeleteBlocker[] };

export type CrudValue = string | number | boolean | null | undefined;
export type CrudRecord = { id: string; status?: string };
export type CrudFormValues = Record<string, CrudValue>;

export interface CrudField {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "select";
  options?: Array<{ label: string; value: string }>;
  suggestions?: readonly string[];
  placeholder?: string;
  defaultValue?: CrudValue;
}

export function CrudPage<TRecord extends CrudRecord>({
  title,
  queryKey,
  listChannel,
  createChannel,
  updateChannel,
  disableChannel,
  deleteChannel,
  schema,
  fields,
  columns,
  canCreate,
  canEdit,
  canDisable,
  canDelete
}: {
  title: string;
  queryKey: string;
  listChannel: string;
  createChannel: string;
  updateChannel: string;
  disableChannel?: string;
  deleteChannel?: string;
  schema: unknown;
  fields: CrudField[];
  columns: Array<{ key: keyof TRecord & string; header: string }>;
  canCreate: boolean;
  canEdit: boolean;
  canDisable?: boolean;
  canDelete?: boolean;
}): JSX.Element {
  const { token } = useAuth();
  const client = useQueryClient();
  const { showToast } = useToast();
  const [editing, setEditing] = useState<TRecord | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [contextMenuRow, setContextMenuRow] = useState<TRecord | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [deleteEntity, setDeleteEntity] = useState<{ type: string; record: TRecord } | null>(null);
  const [deleteSafety, setDeleteSafety] = useState<DeleteSafetyResult | null>(null);
  const [deleteSafetyLoading, setDeleteSafetyLoading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [disableTarget, setDisableTarget] = useState<TRecord | null>(null);
  const pageSize = 10;

  const handleContextMenu = useCallback((row: TRecord, event: React.MouseEvent) => {
    event.preventDefault();
    setContextMenuRow(row);
    setContextMenuPos({ x: event.clientX, y: event.clientY });
  }, []);

  const closeContextMenu = useCallback(() => {
    setContextMenuRow(null);
    setContextMenuPos(null);
  }, []);

  const mapChannelToEntityType = (channel?: string): string => {
    if (!channel) return "";
    if (channel.startsWith("customers")) return "customer";
    if (channel.startsWith("projects")) return "project";
    if (channel.startsWith("drivers")) return "driver";
    if (channel.startsWith("vehicles")) return "vehicle";
    if (channel.startsWith("grades")) return "grade";
    if (channel.startsWith("mixtures")) return "mixture";
    if (channel.startsWith("pump_types")) return "pump_type";
    if (channel.startsWith("delegates")) return "delegate";
    if (channel.startsWith("cast_elements")) return "cast_element";
    return "";
  };

  const handleDeleteContextMenu = useCallback((row?: TRecord) => {
    if (!row) return;
    closeContextMenu();
    const type = mapChannelToEntityType(deleteChannel);
    setDeleteEntity({ type, record: row });
    setDeleteSafetyLoading(true);
    setDeleteSafety(null);
    invokeApi<DeleteSafetyResult>("entities.deleteBlockers", token ?? undefined, { entityType: type, id: row.id })
      .then((result) => setDeleteSafety(result))
      .catch(() => {
        setDeleteSafety({
          canDelete: false,
          blockers: [
            {
              type: "unknown_error",
              label: "تعذر فحص الارتباطات",
              count: 1,
              examples: ["تعذر فحص الارتباطات قبل الحذف. أعد المحاولة."]
            }
          ]
        });
      })
      .finally(() => setDeleteSafetyLoading(false));
  }, [deleteChannel, token, closeContextMenu]);

  useEffect(() => {
    if (!contextMenuPos) return;
    const handler = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        closeContextMenu();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [contextMenuPos, closeContextMenu]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (val: string) => {
    setStatusFilter(val);
    setCurrentPage(1);
  };

  const query = useQuery({
    queryKey: [queryKey],
    queryFn: () => invokeApi<TRecord[]>(listChannel, token ?? undefined)
  });

  const crudResolver = zodResolver as unknown as (schema: unknown) => Resolver<CrudFormValues>;
  const form = useForm<CrudFormValues>({
    resolver: crudResolver(schema),
    defaultValues: Object.fromEntries(fields.map((field) => [field.name, field.defaultValue ?? ""]))
  });

  const openCreateRecord = useCallback((): void => {
    setEditing(null);
    setError(null);
    form.reset();
    setOpen(true);
  }, [form]);

  useEffect(() => {
    if (!canCreate) return undefined;
    const handleCreateShortcut = (): void => openCreateRecord();
    window.addEventListener(APP_SHORTCUT_EVENT, handleCreateShortcut);
    return () => window.removeEventListener(APP_SHORTCUT_EVENT, handleCreateShortcut);
  }, [canCreate, openCreateRecord]);

  const saveMutation = useMutation({
    mutationFn: (values: CrudFormValues) =>
      editing
          ? invokeApi<TRecord>(updateChannel, token ?? undefined, { id: editing.id, values })
          : invokeApi<TRecord>(createChannel, token ?? undefined, values),
    onSuccess: async () => {
      setOpen(false);
      const wasEditing = !!editing;
      setEditing(null);
      form.reset();
      await client.invalidateQueries({ queryKey: [queryKey] });
      showToast(wasEditing ? "تم تعديل السجل بنجاح" : "تم إضافة السجل بنجاح", "success");
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const disableMutation = useMutation({
    mutationFn: (id: string) => invokeApi<TRecord>(disableChannel ?? "", token ?? undefined, id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: [queryKey] });
      showToast("تم تعطيل السجل بنجاح", "success");
    },
    onError: (err) => {
      showToast((err as Error).message, "error");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (request: { id: string; reason: string }) => invokeApi<void>(deleteChannel ?? "", token ?? undefined, request),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: [queryKey] });
      showToast("تم حذف السجل بنجاح", "success");
    },
    onError: (err) => {
      showToast((err as Error).message, "error");
    }
  });

  const rows = query.data ?? [];
  const showInitialLoading = useDelayedVisibility(query.isPending && query.data === undefined);
  const isClientNetworkFailure =
    apiClient.getMode() === "CLIENT" &&
    (getSharedLanClient().getStatus() === "DISCONNECTED" || getSharedLanClient().getStatus() === "RECONNECTING");
  const statusOptions = useMemo(
    () =>
      Array.from(new Set(rows.map((row) => row.status).filter((status): status is string => Boolean(status))))
        .sort()
        .map((status) => ({ value: status, label: translateStatus(status) })),
    [rows]
  );
  const filteredRows = useMemo(() => {
    const normalizedSearch = normalizeArabicSearchText(search);
    return rows.filter((row) => {
      const matchesStatus = !statusFilter || row.status === statusFilter;
      if (!matchesStatus) {
        return false;
      }
      if (!normalizedSearch) {
        return true;
      }

      return columns.some((column) => normalizeArabicSearchText(String(row[column.key] ?? "")).includes(normalizedSearch));
    });
  }, [columns, rows, search, statusFilter]);

  const totalRows = filteredRows.length;
  const totalPages = Math.ceil(totalRows / pageSize) || 1;

  const paginatedRows = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredRows.slice(startIndex, startIndex + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const tableColumns = useMemo<Array<ColumnDef<TRecord>>>(
    () => [
      ...columns.map((column): ColumnDef<TRecord> => ({
        header: column.header,
        accessorKey: column.key,
        ...(column.key === "status"
          ? { cell: ({ row }) => translateStatus(row.original.status ?? "") }
          : {})
      })),
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            {canEdit && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditing(row.original);
                  form.reset(row.original as unknown as CrudFormValues);
                  setOpen(true);
                }}
              >
                <Edit size={15} />
                تعديل
              </Button>
            )}
            {disableChannel && canDisable && row.original.status !== "DISABLED" && (
              <Button type="button" variant="danger" onClick={() => setDisableTarget(row.original)}>
                <Power size={15} />
                تعطيل
              </Button>
            )}
          </div>
        )
      }
    ],
    [canDisable, canEdit, columns, disableChannel, disableMutation, form]
  );

  const recordLabel = (record: TRecord): string => {
    const value = record as Record<string, unknown>;
    return String(value.name ?? value.customerName ?? value.vehicleNo ?? value.label ?? record.id);
  };

  const blockerTotal = (result: DeleteSafetyResult | null): number =>
    result ? result.blockers.reduce((sum, blocker) => sum + blocker.count, 0) : 0;

  return (
    <section>
      <PageTitle
        title={title}
        actions={
          canCreate ? (
            <Button
              type="button"
              onClick={openCreateRecord}
            >
              <Plus size={16} />
              إضافة
            </Button>
          ) : null
        }
      />
      <FilterPanel
        className="section-panel mb-5"
        hint="اعثر على السجل بسرعة أو صفِّ النتائج حسب الحالة"
        filtersActive={Boolean(search || statusFilter)}
        summary={
          <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700">
            {filteredRows.length} نتيجة
          </span>
        }
        actions={
          <Button type="button" variant="secondary" loading={query.isFetching} onClick={() => void query.refetch()}>
            <RefreshCw size={16} className={query.isFetching ? "animate-spin" : ""} />
            تحديث
          </Button>
        }
      >
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(240px,1fr)_220px_auto]">
          <Field label="بحث">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => handleSearchChange(event.target.value)}
                className="pr-9"
                placeholder="ابحث في الجدول"
              />
            </div>
          </Field>
          <Field label="الحالة">
            <Select value={statusFilter} onChange={(event) => handleStatusFilterChange(event.target.value)} disabled={statusOptions.length === 0}>
              <option value="">كل الحالات</option>
              {statusOptions.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              handleSearchChange("");
              handleStatusFilterChange("");
            }}
            disabled={!search && !statusFilter}
          >
            <X size={16} />
            مسح
          </Button>
        </div>
      </FilterPanel>
      {query.isPending && query.data === undefined ? (
        showInitialLoading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 rounded-lg border border-line bg-white text-sm font-bold text-slate-600" role="status">
            <LoaderCircle size={18} className="animate-spin text-blue-600" />
            جاري تحميل البيانات من السيرفر...
          </div>
        ) : (
          <div className="min-h-48 rounded-lg border border-line bg-white" aria-hidden="true" />
        )
      ) : query.isError && query.data === undefined ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-5 text-center text-sm text-red-800">
          <p className="font-bold">
            {isClientNetworkFailure
              ? "تعذر جلب البيانات لأن الاتصال بالسيرفر غير متاح."
              : (query.error as Error).message || "تعذر جلب البيانات."}
          </p>
          <Button type="button" variant="secondary" className="mt-3" onClick={() => void query.refetch()}>
            <RefreshCw size={15} />
            إعادة المحاولة
          </Button>
        </div>
      ) : (
        <>
          {query.isFetching && query.data !== undefined && (
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-blue-600" role="status">
              <LoaderCircle size={13} className="animate-spin" />
              جاري تحديث البيانات...
            </div>
          )}
          {query.isError && query.data !== undefined && (
            <div className="mb-2 flex items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
              <span>تعذر تحديث البيانات؛ تم الإبقاء على آخر بيانات ناجحة.</span>
              <Button type="button" variant="secondary" onClick={() => void query.refetch()}>إعادة المحاولة</Button>
            </div>
          )}
          <DataTable
            data={paginatedRows}
            columns={tableColumns}
            onRowDoubleClick={(row) => {
              if (canEdit) {
                setEditing(row);
                form.reset(row as unknown as CrudFormValues);
                setOpen(true);
              }
            }}
            onRowContextMenu={canDelete && deleteChannel ? handleContextMenu : undefined}
          />
        </>
      )}

      {contextMenuPos && contextMenuRow && (
        <div
          ref={contextMenuRef}
          style={{
            position: "fixed",
            left: `${contextMenuPos.x}px`,
            top: `${contextMenuPos.y}px`,
            zIndex: 9999
          }}
          className="min-w-[190px] rounded-xl border border-slate-200 bg-white/95 p-1.5 text-right font-medium text-slate-700 shadow-2xl backdrop-blur-md"
          role="menu"
        >
          <button
            type="button"
            className="flex min-h-10 w-full items-center justify-end gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
            role="menuitem"
            onClick={() => {
              closeContextMenu();
              handleDeleteContextMenu(contextMenuRow);
            }}
          >
            <span>حذف نهائي</span>
            <Trash size={14} className="text-red-500" />
          </button>
        </div>
      )}
      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm" aria-label="صفحات النتائج">
          <div className="text-xs text-slate-500 font-semibold">
            عرض {Math.min((currentPage - 1) * pageSize + 1, totalRows)} - {Math.min(currentPage * pageSize, totalRows)} من {totalRows} عناصر
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              className="h-8 px-2.5 text-xs font-semibold"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(1)}
            >
              الأول
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-8 px-2 text-xs font-semibold flex items-center gap-1"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
            >
              <ChevronRight size={14} />
              السابق
            </Button>
            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 min-w-[70px] text-center">
              {currentPage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              className="h-8 px-2 text-xs font-semibold flex items-center gap-1"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((previous) => nextPage(previous, totalPages))}
            >
              التالي
              <ChevronLeft size={14} />
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-8 px-2.5 text-xs font-semibold"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(totalPages)}
            >
              الأخير
            </Button>
          </div>
        </nav>
      )}

      {deleteEntity && (
        <Modal
          title="حذف نهائي"
          open={!confirmDeleteOpen}
          onClose={() => {
            setDeleteEntity(null);
            setDeleteSafety(null);
            setDeleteSafetyLoading(false);
          }}
        >
          {deleteSafetyLoading ? (
            <div className="flex items-center justify-center py-8 text-sm text-slate-500">جاري فحص الارتباطات…</div>
          ) : deleteSafety?.canDelete ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                لا توجد ارتباطات تمنع حذف "{recordLabel(deleteEntity.record)}". يمكن حذف السجل نهائياً.
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => { setDeleteEntity(null); setDeleteSafety(null); }}>
                  إلغاء
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    setDeleteReason("");
                    setConfirmDeleteOpen(true);
                  }}
                >
                  <Trash size={14} />
                  حذف نهائي
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
                <div className="mb-1 flex items-center gap-2">
                  <AlertTriangle size={16} />
                  لا يمكن حذف هذا السجل بسبب وجود ارتباطات.
                </div>
                <div className="text-xs font-medium text-red-700/90">
                  عالج العناصر المرتبطة أولاً من صفحاتها المختصة، ثم أعد المحاولة.
                </div>
              </div>
              <p className="text-sm text-slate-600">
                السجل "{recordLabel(deleteEntity.record)}" مرتبط بـ <span className="font-bold text-red-600">{blockerTotal(deleteSafety)}</span> عنصر.
              </p>
              {(deleteSafety?.blockers ?? []).map((blocker) => (
                <div key={blocker.type} className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-700">
                    <AlertTriangle size={13} />
                    {blocker.label} ({blocker.count})
                  </div>
                  <ul className="space-y-0.5">
                    {blocker.examples.map((example) => (
                      <li key={example} className="text-xs text-slate-600 truncate" title={example}>
                        · {example}
                      </li>
                    ))}
                    {blocker.count > blocker.examples.length && (
                      <li className="text-xs text-slate-400">… و {blocker.count - blocker.examples.length} عناصر أخرى</li>
                    )}
                  </ul>
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" onClick={() => { setDeleteEntity(null); setDeleteSafety(null); }}>
                  إغلاق
                </Button>
              </div>
            </div>
          )}
        </Modal>
      )}
      <Modal title={editing ? `تعديل — ${title}` : `إضافة — ${title}`} open={open} onClose={() => setOpen(false)}>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={form.handleSubmit((values) => {
            setError(null);
            saveMutation.mutate(values);
          })}
        >
          {fields.map((field, index) => {
            const fieldError = form.formState.errors[field.name]?.message;
            const suggestionListId = `crud-${queryKey}-${field.name}-suggestions`.replace(/[^a-zA-Z0-9_-]/g, "-");
            return (
              <Field key={field.name} label={field.label}>
                {field.type === "select" ? (
                  <Select {...form.register(field.name)} aria-invalid={Boolean(fieldError)} autoFocus={index === 0}>
                    <option value="">اختر</option>
                    {field.options?.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Input
                    type={field.type ?? "text"}
                    list={field.suggestions?.length ? suggestionListId : undefined}
                    placeholder={field.placeholder}
                    {...form.register(field.name, { valueAsNumber: field.type === "number" })}
                    aria-invalid={Boolean(fieldError)}
                    autoFocus={index === 0}
                  />
                )}
                {field.suggestions?.length ? (
                  <datalist id={suggestionListId}>
                    {field.suggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}
                  </datalist>
                ) : null}
                {fieldError && <span className="mt-1.5 block text-xs font-bold text-red-600">{String(fieldError)}</span>}
              </Field>
            );
          })}
          {error && <div className="col-span-full rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700" role="alert">{error}</div>}
          <div className="col-span-full flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" loading={saveMutation.isPending} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "جاري الحفظ..." : "حفظ"}
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={disableTarget !== null}
        title="تأكيد التعطيل"
        message={`هل تريد تعطيل "${disableTarget ? recordLabel(disableTarget) : "السجل"}"؟`}
        confirmLabel="نعم، عطّل"
        dangerous
        onConfirm={() => {
          if (disableTarget) disableMutation.mutate(disableTarget.id);
          setDisableTarget(null);
        }}
        onCancel={() => setDisableTarget(null)}
      />
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="تأكيد الحذف النهائي"
        message={`هل أنت متأكد من حذف "${deleteEntity ? recordLabel(deleteEntity.record) : "السجل"}" نهائيًا؟ لا يمكن التراجع عن هذه العملية.`}
        confirmLabel="نعم، احذف نهائياً"
        cancelLabel="إلغاء"
        dangerous
        reasonRequired
        reason={deleteReason}
        onReasonChange={setDeleteReason}
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteEntity) {
            deleteMutation.mutate({ id: deleteEntity.record.id, reason: deleteReason });
            setDeleteEntity(null);
            setDeleteSafety(null);
          }
          setDeleteReason("");
          setConfirmDeleteOpen(false);
        }}
        onCancel={() => {
          setDeleteReason("");
          setConfirmDeleteOpen(false);
        }}
      />
    </section>
  );
}

function translateStatus(status: string): string {
  const labels: Record<string, string> = {
    ACTIVE: "فعال",
    DISABLED: "معطل",
    CANCELLED: "ملغى",
    DRAFT: "غير مرحل",
    POSTED: "مرحل",
    UNPOSTED: "مفتوح بعد إلغاء الترحيل",
    CLOSED: "مغلق"
  };
  return labels[status] ?? status;
}
