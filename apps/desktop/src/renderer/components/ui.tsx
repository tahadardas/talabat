import type { ButtonHTMLAttributes, InputHTMLAttributes, LabelHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { X, Loader2 } from "lucide-react";
import { cn } from "../lib/cn";

export function Button({
  className,
  variant = "primary",
  loading = false,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { 
  variant?: "primary" | "secondary" | "danger" | "ghost";
  loading?: boolean;
}): JSX.Element {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-bold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-accent text-white shadow-md shadow-blue-500/20 hover:bg-[#1d558f] hover:shadow-lg",
        variant === "secondary" && "border border-line bg-white text-ink hover:bg-slate-50",
        variant === "danger" && "bg-red-600 text-white shadow-md shadow-red-500/20 hover:bg-red-700",
        variant === "ghost" && "text-ink hover:bg-slate-100",
        loading && "cursor-wait",
        className
      )}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>): JSX.Element {
  return (
    <input
      {...props}
      className={cn(
        "h-9 w-full rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-blue-100",
        props.className
      )}
    />
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>): JSX.Element {
  return (
    <textarea
      {...props}
      className={cn(
        "min-h-28 w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-blue-100",
        props.className
      )}
    />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>): JSX.Element {
  return (
    <select
      {...props}
      className={cn(
        "h-9 w-full rounded-md border border-line bg-white px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-blue-100",
        props.className
      )}
    />
  );
}

export function Label(props: LabelHTMLAttributes<HTMLLabelElement>): JSX.Element {
  return <label {...props} className={cn("mb-1 block text-xs font-semibold text-slate-600", props.className)} />;
}

export function Field({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <label className="block">
      <Label>{label}</Label>
      {children}
    </label>
  );
}

export function Modal({
  title,
  open,
  onClose,
  children,
  wide = false
}: {
  title: string;
  open: boolean;
  onClose(): void;
  children: ReactNode;
  wide?: boolean;
}): JSX.Element | null {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-5 animate-fade-in">
      <section 
        className={cn(
          "w-full overflow-hidden rounded-xl bg-white shadow-2xl animate-slide-up flex flex-col", 
          wide ? "w-[95vw] max-w-6xl max-h-[90vh]" : "max-h-[88vh] max-w-2xl"
        )}
      >
        <header className="flex items-center justify-between border-b border-line px-6 py-4 bg-slate-50/50 flex-shrink-0">
          <h2 className="text-lg font-black text-ink">{title}</h2>
          <button className="rounded-full p-2 hover:bg-white hover:shadow-sm transition-all" onClick={onClose} type="button" aria-label="إغلاق">
            <X size={20} />
          </button>
        </header>
        <div className={cn("overflow-auto p-6 flex-1", wide ? "max-h-[calc(90vh-68px)]" : "max-h-[76vh]")}>
          {children}
        </div>
      </section>
    </div>
  );
}

export function StatCard({ title, value }: { title: string; value: string | number }): JSX.Element {
  return (
    <div className="rounded-xl border border-line bg-white p-5 shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5 group">
      <div className="text-xs font-black text-slate-500 mb-2 uppercase tracking-wider group-hover:text-accent transition-colors">{title}</div>
      <div className="text-3xl font-black text-ink">{value}</div>
    </div>
  );
}

export function PageTitle({ title, actions }: { title: string; actions?: ReactNode }): JSX.Element {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="text-xl font-bold text-ink">{title}</h1>
      <div className="flex items-center gap-2">{actions}</div>
    </div>
  );
}
