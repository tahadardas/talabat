import { AlertTriangle, X } from "lucide-react";

export function ErrorBanner({
  message,
  onClose
}: {
  message: string;
  onClose?(): void;
}): JSX.Element | null {
  if (!message) return null;

  return (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800 shadow-sm animate-fade-in" role="alert">
      <AlertTriangle className="shrink-0 mt-0.5" size={18} />
      <div className="flex-1 text-sm font-bold leading-relaxed">{message}</div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          aria-label="إغلاق التنبيه"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
