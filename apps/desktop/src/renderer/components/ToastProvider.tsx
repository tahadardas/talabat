import { createContext, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, XCircle, X } from "lucide-react";

export type ToastType = "success" | "warning" | "error";

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast(message: string, type?: ToastType): void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }): JSX.Element {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = (message: string, type: ToastType = "success"): void => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const removeToast = (id: string): void => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 left-5 z-[3000] flex w-full max-w-md flex-col gap-3" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => {
          const typeClasses = {
            success: "bg-green-50 border-green-200 text-green-800",
            warning: "bg-amber-50 border-amber-200 text-amber-800",
            error: "bg-red-50 border-red-200 text-red-800"
          }[toast.type];

          const Icon = {
            success: CheckCircle2,
            warning: AlertTriangle,
            error: XCircle
          }[toast.type];

          return (
            <div
              key={toast.id}
              className={`glass-panel pointer-events-auto flex min-h-14 items-start gap-3 rounded-2xl border p-4 shadow-xl transition-all duration-200 animate-slide-up ${typeClasses}`}
              role={toast.type === "error" ? "alert" : "status"}
            >
              <Icon className="shrink-0 mt-0.5" size={18} />
              <div className="flex-1 text-sm font-bold">{toast.message}</div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
                aria-label="إغلاق الإشعار"
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
