import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, FileClock, Info, MousePointerClick, RefreshCw, Search, ShieldCheck, Trash2, Users } from "lucide-react";
import { normalizeArabicSearchText } from "@ready-mix/domain";
import { FilterPanel } from "../components/FilterPanel";
import { Button, Field, Input, Modal, PageTitle, Select, StatCard } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  deletionFieldLabel,
  formatDeletionDetailValue,
  safeDeletionEntries,
  searchableDeletionDetails
} from "../lib/deletionDetails";

interface DeletionLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  reason: string;
  actorUserId: string | null;
  actorUsername: string;
  actorDisplayName: string;
  createdAt: string;
  hasCompleteSnapshot: boolean;
  snapshotVersion: number | null;
  snapshotSource: "deleted_record" | "audit_history" | "deletion_context" | "none";
  snapshot: Record<string, unknown>;
  context: Record<string, unknown>;
}

interface DeletionContextMenu {
  x: number;
  y: number;
  row: DeletionLogEntry;
}

const entityLabels: Readonly<Record<string, string>> = {
  customers: "زبون",
  projects: "مشروع",
  drivers: "سائق",
  vehicles: "سيارة",
  concrete_grades: "عيار خرسانة",
  mixtures: "خلطة",
  pump_types: "نوع صب",
  delegates: "مندوب / معتمد",
  cast_elements: "عنصر مصبوب",
  orders: "طلبية",
  delivery_tickets: "إيصال",
  leased_out_tickets: "إيصال تأجير",
  users: "مستخدم",
  roles: "دور وصلاحيات"
};

export function DeletionLogPage(): JSX.Element {
  const auth = useAuth();
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<DeletionLogEntry | null>(null);
  const [contextMenu, setContextMenu] = useState<DeletionContextMenu | null>(null);

  const logs = useQuery({
    queryKey: ["deletion-logs"],
    queryFn: () => invokeApi<DeletionLogEntry[]>("audit.deletions.list", auth.token ?? undefined)
  });

  const rows = logs.data ?? [];
  const filteredRows = useMemo(() => {
    const normalizedSearch = normalizeArabicSearchText(search);
    return rows.filter((row) => {
      if (entityType && row.entityType !== entityType) return false;
      const businessDate = localDateKey(row.createdAt);
      if (fromDate && businessDate < fromDate) return false;
      if (toDate && businessDate > toDate) return false;
      if (!normalizedSearch) return true;
      return normalizeArabicSearchText([
        row.entityLabel,
        row.reason,
        row.actorDisplayName,
        row.actorUsername,
        entityLabels[row.entityType] ?? row.entityType,
        row.entityId,
        searchableDeletionDetails(row.snapshot)
      ].join(" ")).includes(normalizedSearch);
    });
  }, [entityType, fromDate, rows, search, toDate]);

  const today = localDateKey(new Date());
  const uniqueActors = new Set(filteredRows.map((row) => row.actorUserId ?? row.actorUsername)).size;
  const availableTypes = [...new Set(rows.map((row) => row.entityType))].sort();

  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = (): void => setContextMenu(null);
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [contextMenu]);

  return (
    <section className="space-y-5" dir="rtl">
      <PageTitle
        title="سجل المحذوفات"
        actions={
          <Button type="button" variant="secondary" loading={logs.isFetching} onClick={() => void logs.refetch()}>
            <RefreshCw size={15} className={logs.isFetching ? "animate-spin" : ""} />
            تحديث
          </Button>
        }
      />

      <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-900">
        <div className="flex items-center gap-2 font-black"><ShieldCheck size={18} /> سجل تدقيق للقراءة فقط</div>
        <p className="mt-1 text-xs leading-6 text-blue-800">يعرض عمليات الحذف النهائي مع نسخة البيانات المحذوفة. اضغط بالزر الأيمن على أي سطر لعرض كل التفاصيل؛ ولا يمكن تعديل هذا السجل من الواجهة.</p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <StatCard title="العمليات الظاهرة" value={filteredRows.length} />
        <StatCard title="المستخدمون المنفذون" value={uniqueActors} />
        <StatCard title="محذوفات اليوم" value={filteredRows.filter((row) => localDateKey(row.createdAt) === today).length} />
      </div>

      <FilterPanel
        className="section-panel"
        filtersActive={Boolean(search || entityType || fromDate || toDate)}
        summary={
          <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-extrabold text-blue-700">{filteredRows.length} عملية</span>
        }
      >
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(260px,1fr)_220px_180px_180px_auto]">
          <Field label="بحث في السجل">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} className="pr-9" placeholder="الاسم، السبب، المستخدم أو المعرف" />
            </div>
          </Field>
          <Field label="نوع السجل">
            <Select value={entityType} onChange={(event) => setEntityType(event.target.value)}>
              <option value="">كل الأنواع</option>
              {availableTypes.map((type) => <option key={type} value={type}>{entityLabels[type] ?? type}</option>)}
            </Select>
          </Field>
          <Field label="من تاريخ"><Input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></Field>
          <Field label="إلى تاريخ"><Input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></Field>
          <Button type="button" variant="secondary" disabled={!search && !entityType && !fromDate && !toDate} onClick={() => { setSearch(""); setEntityType(""); setFromDate(""); setToDate(""); }}>مسح</Button>
        </div>
      </FilterPanel>

      {logs.isPending ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm font-bold text-slate-500">جاري تحميل سجل المحذوفات…</div>
      ) : logs.isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center text-sm font-bold text-red-700">{(logs.error as Error).message || "تعذر تحميل سجل المحذوفات."}</div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Trash2 className="mx-auto text-slate-300" size={38} />
          <div className="mt-3 font-black text-slate-700">لا توجد عمليات حذف مطابقة</div>
          <div className="mt-1 text-xs font-semibold text-slate-500">ستظهر عمليات الحذف هنا فور تنفيذها.</div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1160px] text-right text-sm">
              <thead className="bg-slate-50 text-xs font-black text-slate-600">
                <tr>
                  <th className="px-4 py-3">التاريخ والوقت</th>
                  <th className="px-4 py-3">نوع المحذوف</th>
                  <th className="px-4 py-3">السجل</th>
                  <th className="px-4 py-3">المستخدم</th>
                  <th className="px-4 py-3">سبب الحذف</th>
                  <th className="px-4 py-3">التفاصيل</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    key={row.id}
                    className="cursor-context-menu border-t border-slate-100 align-top transition hover:bg-blue-50/60"
                    title="اضغط بالزر الأيمن لعرض التفاصيل الكاملة"
                    onDoubleClick={() => setSelectedEntry(row)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setContextMenu({
                        x: Math.max(8, Math.min(event.clientX, window.innerWidth - 235)),
                        y: Math.max(8, Math.min(event.clientY, window.innerHeight - 90)),
                        row
                      });
                    }}
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-slate-700"><FileClock className="ml-2 inline text-slate-400" size={15} />{formatAuditDate(row.createdAt)}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-black text-red-700">{entityLabels[row.entityType] ?? row.entityType}</span></td>
                    <td className="px-4 py-3"><div className="font-black text-slate-900">{row.entityLabel}</div><div className="mt-1 max-w-56 truncate font-mono text-[10px] text-slate-400" title={row.entityId}>{row.entityId}</div></td>
                    <td className="px-4 py-3"><div className="flex items-center gap-2 font-black text-slate-800"><Users size={15} className="text-blue-600" />{row.actorDisplayName}</div><div className="mt-1 text-xs font-semibold text-slate-500">{row.actorUsername}</div></td>
                    <td className="max-w-md px-4 py-3 font-semibold leading-6 text-slate-700">{row.reason}</td>
                    <td className="px-4 py-3">
                      <Button type="button" variant="ghost" className="min-h-8 px-2 text-xs" onClick={() => setSelectedEntry(row)}>
                        <Eye size={15} /> عرض
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {contextMenu && (
        <div
          className="fixed z-[9999] min-w-[220px] rounded-xl border border-slate-200 bg-white p-1.5 text-right shadow-2xl"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          role="menu"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center justify-end gap-2 rounded-lg px-3 py-2.5 text-sm font-black text-slate-800 hover:bg-blue-50 hover:text-blue-800"
            onClick={() => {
              setSelectedEntry(contextMenu.row);
              setContextMenu(null);
            }}
          >
            <span>عرض التفاصيل الكاملة</span><Eye size={16} />
          </button>
        </div>
      )}

      <Modal
        title={selectedEntry ? `تفاصيل ${entityLabels[selectedEntry.entityType] ?? selectedEntry.entityType}: ${selectedEntry.entityLabel}` : "تفاصيل المحذوف"}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        wide
      >
        {selectedEntry && <DeletionDetails entry={selectedEntry} />}
      </Modal>
    </section>
  );
}

function DeletionDetails({ entry }: { entry: DeletionLogEntry }): JSX.Element {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <AuditSummary label="نوع المحذوف" value={entityLabels[entry.entityType] ?? entry.entityType} />
        <AuditSummary label="تاريخ وساعة الحذف" value={formatAuditDate(entry.createdAt)} />
        <AuditSummary label="المستخدم المنفذ" value={`${entry.actorDisplayName} (${entry.actorUsername})`} />
        <AuditSummary label="معرّف السجل" value={entry.entityId} mono />
      </div>

      <section className="rounded-2xl border border-red-200 bg-red-50 p-4">
        <div className="text-xs font-black text-red-700">سبب الحذف المسجل</div>
        <div className="mt-2 text-sm font-bold leading-7 text-red-950">{entry.reason}</div>
      </section>

      {entry.snapshotSource === "audit_history" && (
        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm font-bold leading-6 text-sky-900">
          <Info className="mt-0.5 shrink-0" size={18} />
          هذا حذف قديم لم تُحفظ فيه لقطة كاملة. جُمعت البيانات أدناه من عمليات الإنشاء والتعديل السابقة لنفس السجل داخل سجل التدقيق، وقد تكون ناقصة. الحذوفات الجديدة تحفظ جميع بيانات السجل قبل حذفه.
        </div>
      )}

      {(entry.snapshotSource === "deletion_context" || entry.snapshotSource === "none") && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold leading-6 text-amber-900">
          <Info className="mt-0.5 shrink-0" size={18} />
          هذا حذف قديم سبق نظام اللقطة الكاملة؛ المعروض أدناه هو كل ما كان محفوظاً وقتها. الحذوفات الجديدة تحفظ جميع بيانات السجل قبل حذفه.
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-black text-slate-950">
              {entry.snapshotSource === "audit_history" ? "بيانات السجل قبل الحذف (مستعادة)" : "نسخة البيانات قبل الحذف"}
            </h3>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              {entry.snapshotSource === "deleted_record"
                ? "لقطة كاملة للقراءة فقط محفوظة داخل سجل التدقيق."
                : entry.snapshotSource === "audit_history"
                  ? "بيانات مجمّعة من سجل التدقيق للقراءة فقط."
                  : "كل ما كان محفوظاً عن هذا الحذف القديم."}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-black ${
            entry.snapshotSource === "deleted_record"
              ? "bg-emerald-100 text-emerald-800"
              : entry.snapshotSource === "audit_history"
                ? "bg-sky-100 text-sky-800"
                : "bg-amber-100 text-amber-800"
          }`}>
            {entry.snapshotSource === "deleted_record"
              ? `لقطة كاملة v${entry.snapshotVersion ?? 1}`
              : entry.snapshotSource === "audit_history"
                ? "مستعادة من سجل التدقيق"
                : "بيانات قديمة محدودة"}
          </span>
        </div>
        <SnapshotObject value={entry.snapshot} />
      </section>

      {safeDeletionEntries(entry.context).length > 0 && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
          <h3 className="mb-3 font-black text-blue-950">سياق رقابي إضافي</h3>
          <SnapshotObject value={entry.context} />
        </section>
      )}

      <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-xs font-bold text-slate-600">
        <MousePointerClick size={16} /> يمكن فتح هذه النافذة أيضاً بالنقر المزدوج على السطر أو من زر «عرض».
      </div>
    </div>
  );
}

function SnapshotObject({ value, depth = 0 }: { value: Record<string, unknown>; depth?: number }): JSX.Element {
  const entries = safeDeletionEntries(value);
  if (entries.length === 0) {
    return <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm font-bold text-slate-500">لا توجد حقول إضافية محفوظة.</div>;
  }
  return (
    <div className={depth === 0 ? "grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" : "grid grid-cols-1 gap-2 md:grid-cols-2"}>
      {entries.map(([key, child]) => {
        if (Array.isArray(child)) {
          return (
            <div key={key} className="col-span-full rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 text-xs font-black text-slate-600">{deletionFieldLabel(key)}</div>
              {child.length === 0 ? <div className="text-sm font-semibold text-slate-500">لا يوجد</div> : child.map((item, index) => (
                <div key={index} className="mb-2 rounded-lg border border-slate-200 bg-white p-3 last:mb-0">
                  {isRecord(item) ? <SnapshotObject value={item} depth={depth + 1} /> : <span className="text-sm font-bold">{formatDeletionDetailValue(item)}</span>}
                </div>
              ))}
            </div>
          );
        }
        if (isRecord(child)) {
          return (
            <div key={key} className="col-span-full rounded-xl border border-blue-100 bg-blue-50/40 p-3">
              <div className="mb-3 text-sm font-black text-blue-900">{deletionFieldLabel(key)}</div>
              <SnapshotObject value={child} depth={depth + 1} />
            </div>
          );
        }
        return (
          <div key={key} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
            <div className="text-[11px] font-black text-slate-500">{deletionFieldLabel(key)}</div>
            <div className="mt-1 break-words text-sm font-bold text-slate-900">{formatDeletionDetailValue(child)}</div>
          </div>
        );
      })}
    </div>
  );
}

function AuditSummary({ label, value, mono = false }: { label: string; value: string; mono?: boolean }): JSX.Element {
  return <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3"><div className="text-[11px] font-black text-slate-500">{label}</div><div className={`mt-1 break-words text-sm font-black text-slate-900 ${mono ? "font-mono text-xs" : ""}`}>{value}</div></div>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function formatAuditDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ar-SY-u-nu-latn", { dateStyle: "medium", timeStyle: "medium" }).format(date);
}

function localDateKey(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return typeof value === "string" ? value.slice(0, 10) : "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
