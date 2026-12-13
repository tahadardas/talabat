import { AlertOctagon, CircleHelp } from "lucide-react";
import { Button, Field, Modal, Textarea } from "./ui";

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "نعم، استمرار",
  cancelLabel = "إلغاء",
  onConfirm,
  onCancel,
  loading = false,
  dangerous = false,
  reasonRequired = false,
  reason = "",
  onReasonChange
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm(): void;
  onCancel(): void;
  loading?: boolean;
  dangerous?: boolean;
  reasonRequired?: boolean;
  reason?: string;
  onReasonChange?(value: string): void;
}): JSX.Element | null {
  const reasonInvalid = reasonRequired && reason.trim().length < 3;
  return (
    <Modal title={title} open={open} onClose={onCancel}>
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${dangerous ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-700"}`}>
            {dangerous ? <AlertOctagon size={22} /> : <CircleHelp size={22} />}
          </div>
          <p className="pt-1 text-sm font-semibold leading-7 text-slate-700">{message}</p>
        </div>
        {reasonRequired && (
          <Field label="سبب الحذف (إلزامي)">
            <Textarea
              autoFocus
              value={reason}
              maxLength={500}
              placeholder="اكتب سبباً واضحاً للحذف ليظهر في سجل المحذوفات"
              onChange={(event) => onReasonChange?.(event.target.value)}
              aria-invalid={reasonInvalid}
            />
            <span className={`mt-1.5 block text-xs font-bold ${reasonInvalid ? "text-red-600" : "text-slate-400"}`}>
              الحد الأدنى 3 أحرف — {reason.trim().length}/500
            </span>
          </Field>
        )}
        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={dangerous ? "danger" : "primary"}
            disabled={loading || reasonInvalid}
            loading={loading}
            onClick={onConfirm}
          >
            <span>{confirmLabel}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
