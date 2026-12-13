import { type ReactNode } from "react";
import { Inbox } from "lucide-react";

export function EmptyState({
  title,
  description,
  icon,
  action
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}): JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-gradient-to-b from-white to-slate-50/70 p-10 text-center animate-fade-in">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-500 ring-1 ring-blue-100">
        {icon ?? <Inbox size={28} />}
      </div>
      <h3 className="mb-1 text-base font-black text-slate-950">{title}</h3>
      {description && (
        <p className="max-w-xs text-xs font-semibold leading-relaxed text-slate-500 mb-6">
          {description}
        </p>
      )}
      {action && <div className="animate-fade-in">{action}</div>}
    </div>
  );
}
