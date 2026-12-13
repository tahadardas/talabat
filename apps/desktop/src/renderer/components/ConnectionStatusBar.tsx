import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, LoaderCircle, RefreshCcw, ShieldAlert, WifiOff, Wrench } from "lucide-react";
import { getSharedLanClient, type ConnectionState } from "../services/lanClient";
import { apiClient } from "../lib/api";

export function ConnectionStatusBar(): JSX.Element | null {
  const [state, setState] = useState<ConnectionState>(() => getSharedLanClient().getState());
  const isClient = apiClient.getMode() === "CLIENT";

  useEffect(() => {
    if (!isClient) return;

    const client = getSharedLanClient();
    const unsubscribe = client.subscribe(setState);
    const interval = window.setInterval(() => {
      void client.refreshConnectionState();
    }, 10000);

    return () => {
      unsubscribe();
      window.clearInterval(interval);
    };
  }, [isClient]);

  if (!isClient) {
    return null;
  }

  const serverName = state.server?.serverName || state.settings.serverName || "السيرفر الرئيسي";
  const latency = state.latencyMs === null ? "" : ` — استجابة ${state.latencyMs}ms`;

  if (state.status === "CONNECTED") {
    return (
      <div className="flex items-center justify-center gap-2 border-b border-emerald-200 bg-emerald-50 px-4 py-1.5 text-center text-[11px] font-bold text-emerald-800" dir="rtl">
        <CheckCircle2 size={14} />
        <span>السيرفر متصل ويعمل — {serverName}{latency}</span>
      </div>
    );
  }

  if (state.status === "CONNECTING") {
    return (
      <div className="flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-[11px] font-bold text-amber-800" dir="rtl">
        <LoaderCircle size={14} className="animate-spin" />
        <span>جاري الاتصال بالسيرفر...</span>
      </div>
    );
  }

  if (state.status === "SLOW") {
    return (
      <div className="flex items-center justify-center gap-2 border-b border-orange-200 bg-orange-50 px-4 py-1.5 text-center text-[11px] font-bold text-orange-800" dir="rtl">
        <LoaderCircle size={14} className="animate-spin" />
        <span>السيرفر متصل لكن الاستجابة بطيئة — جاري جلب البيانات...{latency}</span>
      </div>
    );
  }

  if (state.status === "DISCONNECTED") {
    return (
      <div className="bg-red-600 px-4 py-2 text-center text-xs font-black text-white shadow-md flex items-center justify-center gap-3" dir="rtl">
        <WifiOff size={16} className="animate-bounce" />
        <span>
          السيرفر غير متاح حالياً. تم إيقاف عمليات الحفظ حتى عودة الاتصال.
          {state.lastConnectedAt ? ` (آخر اتصال ناجح: ${new Date(state.lastConnectedAt).toLocaleTimeString("ar-SY-u-nu-latn")})` : ""}
        </span>
        <button
          onClick={() => void getSharedLanClient().refreshConnectionState()}
          className="rounded bg-white px-2.5 py-1 text-[11px] font-black text-red-700 shadow-sm transition hover:bg-red-50 active:scale-95"
        >
          إعادة المحاولة الآن
        </button>
      </div>
    );
  }

  if (state.status === "RECONNECTING") {
    return (
      <div className="bg-amber-500 px-4 py-2 text-center text-xs font-black text-white shadow-md flex items-center justify-center gap-3" dir="rtl">
        <RefreshCcw size={16} className="animate-spin" />
        <span>جاري استعادة الاتصال بالسيرفر تلقائياً...</span>
        <button
          onClick={() => void getSharedLanClient().refreshConnectionState()}
          className="rounded bg-white px-2.5 py-1 text-[11px] font-black text-amber-800 shadow-sm transition hover:bg-amber-50 active:scale-95"
        >
          إعادة المحاولة الآن
        </button>
      </div>
    );
  }

  if (state.status === "MAINTENANCE") {
    return (
      <div className="bg-amber-600 px-4 py-2 text-center text-xs font-black text-white shadow-md flex items-center justify-center gap-2" dir="rtl">
        <Wrench size={16} />
        <span>النظام تحت الصيانة مؤقتًا. جميع عمليات الإضافة والتعديل متوقفة.</span>
      </div>
    );
  }

  if (state.status === "VERSION_INCOMPATIBLE") {
    return (
      <div className="bg-red-700 px-4 py-2 text-center text-xs font-black text-white shadow-md flex items-center justify-center gap-2" dir="rtl">
        <AlertTriangle size={16} />
        <span>نسخة الكلاينت غير متوافقة مع السيرفر. يرجى تحديث البرنامج.</span>
      </div>
    );
  }

  if (state.status === "DEVICE_NOT_PAIRED") {
    return (
      <div className="bg-red-800 px-4 py-2 text-center text-xs font-black text-white shadow-md flex items-center justify-center gap-2" dir="rtl">
        <ShieldAlert size={16} />
        <span>الجهاز غير موثوق. يرجى إعادة ربطه بالسيرفر من شاشة الإعدادات.</span>
      </div>
    );
  }

  return null;
}
