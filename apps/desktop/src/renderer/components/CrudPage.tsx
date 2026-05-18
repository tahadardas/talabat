import { useMemo, useRef, useState, useCallback } from "react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import type { Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ChevronLeft, ChevronRight, Edit, Plus, Power, RefreshCw, Search, Trash, X } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { normalizeArabicSearchText } from "@ready-mix/domain";
import { DataTable } from "./DataTable";
import { Button, Field, Input, Modal, PageTitle, Select } from "./ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";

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

  const saveMutation = useMutation({
    mutationFn: (values: CrudFormValues) =>
      editing
          ? invokeApi<TRecord>(updateChannel, token ?? undefined, { id: editing.id, values })
          : invokeApi<TRecord>(createChannel, token ?? undefined, values),
    onSuccess: async () => {
      setOpen(false);
      setEditing(null);
      form.reset();
      await client.invalidateQueries({ queryKey: [queryKey] });
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const disableMutation = useMutation({
    mutationFn: (id: string) => invokeApi<TRecord>(disableChannel ?? "", token ?? undefined, id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: [queryKey] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => invokeApi<void>(deleteChannel ?? "", token ?? undefined, id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: [queryKey] });
    },
    onError: (err) => {
      alert((err as Error).message);
    }
  });

  const rows = query.data ?? [];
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
      ...columns.map((column) => ({
        header: column.header,
        accessorKey: column.key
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
              <Button type="button" variant="danger" onClick={() => disableMutation.mutate(row.original.id)}>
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
              onClick={() => {
                setEditing(null);
                form.reset();
                setOpen(true);
              }}
            >
              <Plus size={16} />
              إضافة
            </Button>
          ) : null
        }
      />
      <section className="mb-4 rounded-lg border border-line bg-white p-3 shadow-sm">
        <div className="grid grid-cols-[minmax(220px,1fr)_220px_auto_auto] items-end gap-3">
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
          <Button type="button" variant="secondary" loading={query.isFetching} onClick={() => void query.refetch()}>
            <RefreshCw size={16} className={query.isFetching ? "animate-spin" : ""} />
            تحديث
          </Button>
        </div>
        <div className="mt-3 text-xs font-semibold text-slate-500">
          النتائج المعروضة: {filteredRows.length}
        </div>
      </section>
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

      {contextMenuPos && contextMenuRow && (
        <div
          ref={contextMenuRef}
          style={{
            position: "fixed",
            left: `${contextMenuPos.x}px`,
            top: `${contextMenuPos.y}px`,
            zIndex: 9999
          }}
          className="min-w-[180px] rounded-lg border border-slate-200 bg-white/95 p-1.5 shadow-2xl backdrop-blur-md text-right font-medium text-slate-700"
        >
          <button
            type="button"
            className="flex w-full items-center justify-end gap-2 rounded px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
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
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3 px-1">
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
              onClick={() => setCurrentPage((prev) => Math.min(prev + 1, 1))}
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
        </div>
      )}

      {deleteEntity && (
        <Modal
          title="حذف نهائي"
          open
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
                    if (confirm("هل أنت متأكد من الحذف النهائي؟ لا يمكن التراجع عن هذه العملية.")) {
                      deleteMutation.mutate(deleteEntity.record.id);
                      setDeleteEntity(null);
                      setDeleteSafety(null);
                    }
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
      <Modal title={editing ? "تعديل" : "إضافة"} open={open} onClose={() => setOpen(false)}>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={form.handleSubmit((values) => {
            setError(null);
            saveMutation.mutate(values);
          })}
        >
          {fields.map((field) => (
            <Field key={field.name} label={field.label}>
              {field.type === "select" ? (
                <Select {...form.register(field.name)}>
                  <option value="">اختر</option>
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input type={field.type ?? "text"} {...form.register(field.name, { valueAsNumber: field.type === "number" })} />
              )}
            </Field>
          ))}
          {error && <div className="col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <div className="col-span-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              حفظ
            </Button>
          </div>
        </form>
      </Modal>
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
