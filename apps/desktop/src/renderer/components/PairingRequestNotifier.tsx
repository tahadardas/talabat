import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link2, X } from "lucide-react";
import { useAuth } from "../lib/auth";
import type { PairingRequestNotification } from "../../preload";

const autoDismissMs = 30_000;

export function PairingRequestNotifier({ onOpenNetwork }: { onOpenNetwork: () => void }): JSX.Element | null {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const [request, setRequest] = useState<PairingRequestNotification | null>(null);
  const canManage = Boolean(auth.token && auth.has("devices.manage"));

  useEffect(() => {
    if (!canManage) return;
    return window.readyMixApi.pairing.onRequested((incoming) => {
      setRequest(incoming);
      void queryClient.invalidateQueries({ queryKey: ["pending-pairings"] });
    });
  }, [canManage, queryClient]);

  useEffect(() => {
    if (!request) return;
    const timer = window.setTimeout(() => setRequest(null), autoDismissMs);
    return () => window.clearTimeout(timer);
  }, [request]);

  if (!canManage || !request) {
    return null;
  }

  const source = request.requestedIp ? `من ${request.requestedIp}` : "من جهاز على الشبكة";

  return (
    <div
      role="status"
      aria-live="polite"
      dir="rtl"
      className="fixed left-1/2 top-5 z-[3000] w-[min(26rem,calc(100vw-2.5rem))] -translate-x-1/2 rounded-2xl border border-blue-200 bg-white p-4 text-right shadow-xl shadow-slate-900/15 animate-slide-up"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700">
          <Link2 size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-black text-slate-900">طلب ربط جهاز جديد</div>
          <p className="mt-1 text-xs font-semibold leading-5 text-slate-600">
            الجهاز «{request.deviceName}» {source} يطلب الانضمام إلى الشبكة. افتح إعدادات الشبكة لاعتماد رمز الربط.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRequest(null);
                onOpenNetwork();
              }}
              className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-black text-white transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              فتح إعدادات الشبكة
            </button>
            <button
              type="button"
              onClick={() => setRequest(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              لاحقاً
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRequest(null)}
          aria-label="إغلاق الإشعار"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
