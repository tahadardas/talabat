import { AlertTriangle, Trash2 } from "lucide-react";
import { Button, Field, Modal, Textarea } from "../../components/ui";

export interface DeleteBlocker {
  type: string;
  label: string;
  count: number;
  examples: string[];
}

export interface DeleteSafetyResult {
  canDelete: boolean;
  blockers: DeleteBlocker[];
}

export interface DeleteDialogState {
  type: "order" | "ticket";
  id: string;
  title: string;
  loading: boolean;
  safety: DeleteSafetyResult | null;
  printedWarning?: string;
}

export interface DeleteSafetyDialogProps {
  open: boolean;
  dialogState: DeleteDialogState | null;
  onClose(): void;
  onConfirmDelete(): void;
  deletePending: boolean;
  reason: string;
  onReasonChange(value: string): void;
}

export function DeleteSafetyDialog({
  open,
  dialogState,
  onClose,
  onConfirmDelete,
  deletePending,
  reason,
  onReasonChange
}: DeleteSafetyDialogProps): JSX.Element | null {
  if (!open || !dialogState) return null;

  return (
    <Modal title={dialogState.title} open onClose={onClose}>
      {dialogState.loading ? (
        <div className="py-8 text-center text-sm font-semibold text-slate-500">جاري فحص الارتباطات قبل الحذف…</div>
      ) : dialogState.safety?.canDelete ? (
        <div className="space-y-4">
          {dialogState.printedWarning && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800">
              {dialogState.printedWarning}
            </div>
          )}
          <p className="text-sm font-semibold text-slate-700">
            لا توجد ارتباطات تمنع الحذف. سيتم حذف السجل نهائياً ولا يمكن التراجع عن هذه العملية.
          </p>
          <Field label="سبب الحذف (إلزامي)">
            <Textarea
              autoFocus
              value={reason}
              maxLength={500}
              placeholder="اكتب سبباً واضحاً للحذف ليظهر في سجل المحذوفات"
              onChange={(event) => onReasonChange(event.target.value)}
              aria-invalid={reason.trim().length < 3}
            />
            <span className={`mt-1.5 block text-xs font-bold ${reason.trim().length < 3 ? "text-red-600" : "text-slate-400"}`}>
              الحد الأدنى 3 أحرف — {reason.trim().length}/500
            </span>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deletePending}
              disabled={deletePending || reason.trim().length < 3}
              onClick={onConfirmDelete}
            >
              <Trash2 size={14} />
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
              عالج العناصر المرتبطة أولاً، ثم أعد المحاولة.
            </div>
          </div>
          {(dialogState.safety?.blockers ?? []).map((blocker) => (
            <div key={blocker.type} className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
              <div className="mb-1.5 text-xs font-bold text-amber-700">
                {blocker.label} ({blocker.count})
              </div>
              <ul className="space-y-0.5">
                {blocker.examples.map((example) => (
                  <li key={example} className="truncate text-xs text-slate-600" title={example}>
                    · {example}
                  </li>
                ))}
                {blocker.count > blocker.examples.length && (
                  <li className="text-xs text-slate-400">… و {blocker.count - blocker.examples.length} عناصر أخرى</li>
                )}
              </ul>
            </div>
          ))}
          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              إغلاق
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
