import type { ReactNode } from "react";
import type { StatusStyle } from "../lib/statusStyles";

export function StatusBadge({
  style,
  icon,
  size = "md",
  variant = "subtle"
}: {
  style: StatusStyle;
  icon?: ReactNode;
  size?: "sm" | "md";
  variant?: "subtle" | "solid";
}): JSX.Element {
  const sizeClasses = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";
  
  if (variant === "solid") {
    const solidBg = style.bgClass.replace("-50", "-600").replace("-100", "-700");
    return (
      <span className={`inline-flex items-center gap-1 font-bold rounded-full text-white ${solidBg} ${sizeClasses}`}>
        {icon}
        <span>{style.label}</span>
      </span>
    );
  }
  
  return (
    <span className={`inline-flex items-center gap-1 font-semibold rounded-md border ${style.bgClass} ${style.textClass} ${style.borderClass} ${sizeClasses}`}>
      {icon}
      <span>{style.label}</span>
    </span>
  );
}
