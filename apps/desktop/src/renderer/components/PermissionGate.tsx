import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";
import type { PermissionCode } from "@ready-mix/domain";
import { ShieldAlert } from "lucide-react";

export function PermissionGate({
  permission,
  fallback = null,
  showBlockedScreen = false,
  children
}: {
  permission: PermissionCode;
  fallback?: ReactNode;
  showBlockedScreen?: boolean;
  children: ReactNode;
}): JSX.Element | null {
  const auth = useAuth();
  
  if (!auth.has(permission)) {
    if (showBlockedScreen) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] bg-white rounded-2xl border border-line p-8 text-center animate-fade-in">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-500 mb-4 shadow-sm">
            <ShieldAlert size={28} />
          </div>
          <h2 className="text-lg font-black text-slate-900 mb-2">ليست لديك صلاحية الوصول لهذه الصفحة</h2>
          <p className="max-w-md text-xs font-semibold leading-relaxed text-slate-500">
            يرجى مراجعة مسؤول النظام لمنحك صلاحية التشغيل الكافية (`{permission}`) للوصول إلى هذا القسم.
          </p>
        </div>
      );
    }
    return fallback as JSX.Element | null;
  }
  
  return <>{children}</>;
}
