import { useId, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Filter } from "lucide-react";
import { cn } from "../lib/cn";

interface FilterPanelProps {
  children: ReactNode;
  actions?: ReactNode;
  summary?: ReactNode;
  title?: string;
  hint?: string;
  filtersActive?: boolean;
  defaultOpen?: boolean;
  className?: string;
  bodyClassName?: string;
}

export function FilterPanel({
  children,
  actions,
  summary,
  title = "البحث والتصفية",
  hint,
  filtersActive = false,
  defaultOpen = false,
  className,
  bodyClassName
}: FilterPanelProps): JSX.Element {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <section className={cn("overflow-hidden", className ?? "section-panel")}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={contentId}
          className="group inline-flex min-h-8 cursor-pointer select-none items-center gap-2 rounded-lg px-1 text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Filter size={16} className="text-accent" />
          <span className="text-sm font-black text-slate-800">{title}</span>
          {filtersActive && !open && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700">
              فلتر مفعّل
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">
            <span className="text-slate-500 group-hover:text-blue-700">{open ? "إخفاء" : "إظهار"}</span>
            {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          {summary}
          {actions}
        </div>
      </div>
      {open && (
        <div id={contentId} className={cn("border-t border-slate-200/80 px-4 pb-4 pt-3", bodyClassName)}>
          {hint && <p className="mb-3 text-xs font-semibold text-slate-500">{hint}</p>}
          {children}
        </div>
      )}
    </section>
  );
}
