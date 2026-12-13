import { useEffect, useId, useReducer, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type LabelHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { X, Loader2 } from "lucide-react";
import { cn } from "../lib/cn";
import { modalStack } from "../lib/modalStack";

const focusableSelector = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])"
].join(",");

let previousBodyOverflow = "";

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
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-extrabold transition-[transform,box-shadow,background-color,border-color,color] duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none",
        variant === "primary" && "bg-accent text-white shadow-sm shadow-blue-900/15 hover:bg-blue-700 hover:shadow-md",
        variant === "secondary" && "border border-slate-300 bg-white text-slate-800 shadow-sm hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-800",
        variant === "danger" && "bg-red-600 text-white shadow-sm shadow-red-900/15 hover:bg-red-700 hover:shadow-md",
        variant === "ghost" && "text-slate-700 hover:bg-slate-100 hover:text-slate-950",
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
        "min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow,background-color]",
        "placeholder:text-slate-400 hover:border-slate-400 focus:border-accent focus:ring-2 focus:ring-blue-100 aria-[invalid=true]:border-red-500 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500",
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
        "min-h-28 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] placeholder:text-slate-400 hover:border-slate-400 focus:border-accent focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100",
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
        "min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow] hover:border-slate-400 focus:border-accent focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100",
        props.className
      )}
    />
  );
}

export function Label(props: LabelHTMLAttributes<HTMLLabelElement>): JSX.Element {
  return <label {...props} className={cn("mb-1.5 block text-xs font-extrabold text-slate-700", props.className)} />;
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
  const dialogId = useId();
  const titleId = `${dialogId}-title`;
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [, refreshLayer] = useReducer((value: number) => value + 1, 0);

  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const unsubscribe = modalStack.subscribe(refreshLayer);
    const unregister = modalStack.register(dialogId);

    if (modalStack.size === 1) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const root = document.getElementById("root");
      if (root) root.inert = true;
    }

    const focusFrame = window.requestAnimationFrame(() => {
      if (!modalStack.isTop(dialogId)) return;
      const target = dialogRef.current?.querySelector<HTMLElement>("[autofocus], input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), button:not([disabled])");
      (target ?? dialogRef.current)?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (!modalStack.isTop(dialogId)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector))
        .filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown, true);
      unregister();
      unsubscribe();
      if (modalStack.size === 0) {
        document.body.style.overflow = previousBodyOverflow;
        const root = document.getElementById("root");
        if (root) root.inert = false;
      }
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
    };
  }, [dialogId, open]);

  if (!open) {
    return null;
  }

  const isTop = modalStack.isTop(dialogId);
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center bg-slate-950/50 p-5 backdrop-blur-[2px] animate-fade-in"
      style={{ zIndex: modalStack.layer(dialogId) }}
      aria-hidden={isTop ? undefined : true}
      inert={isTop ? undefined : true}
    >
      <section 
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "flex w-full flex-col overflow-hidden rounded-2xl border border-white/70 bg-white shadow-[0_24px_80px_-24px_rgba(15,23,42,0.5)] animate-slide-up",
          wide ? "w-[95vw] max-w-6xl max-h-[92vh]" : "max-h-[90vh] max-w-2xl"
        )}
      >
        <header className="flex min-h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6 py-3.5">
          <div>
            <div className="mb-1 h-1 w-9 rounded-full bg-accent" />
            <h2 id={titleId} className="text-lg font-black tracking-tight text-slate-950">{title}</h2>
          </div>
          <button className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={onClose} type="button" aria-label="إغلاق">
            <X size={20} />
          </button>
        </header>
        <div className={cn("flex-1 overflow-auto bg-slate-50/35 p-6", wide ? "max-h-[calc(92vh-64px)]" : "max-h-[78vh]")}>
          {children}
        </div>
      </section>
    </div>,
    document.body
  );
}

export function StatCard({ title, value }: { title: string; value: string | number }): JSX.Element {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-[transform,box-shadow,border-color] hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-950/5">
      <div className="absolute inset-y-0 right-0 w-1 bg-gradient-to-b from-blue-500 to-cyan-400" />
      <div className="mb-2 text-xs font-black tracking-wide text-slate-500 transition-colors group-hover:text-accent">{title}</div>
      <div className="text-2xl font-black tabular-nums tracking-tight text-slate-950 2xl:text-3xl">
        {typeof value === "number" ? value.toLocaleString("en-US", { maximumFractionDigits: 2 }) : value}
      </div>
    </div>
  );
}

export function PageTitle({ title, actions }: { title: string; actions?: ReactNode }): JSX.Element {
  return (
    <div className="mb-5 flex min-h-11 items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="h-7 w-1.5 rounded-full bg-gradient-to-b from-blue-600 to-cyan-400" aria-hidden="true" />
        <h1 className="text-xl font-black tracking-tight text-slate-950">{title}</h1>
      </div>
      <div className="flex items-center gap-2">{actions}</div>
    </div>
  );
}
