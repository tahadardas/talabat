import { useEffect, useState } from "react";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { apiClient } from "../lib/api";

export const NETWORK_LOADING_DELAY_MS = 350;

export function useDelayedVisibility(active: boolean, delayMs = NETWORK_LOADING_DELAY_MS): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }

    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);

  return visible;
}

export function NetworkActivityIndicator(): JSX.Element | null {
  const fetchingCount = useIsFetching();
  const mutatingCount = useIsMutating();
  const visible = useDelayedVisibility(fetchingCount > 0 || mutatingCount > 0);

  if (apiClient.getMode() !== "CLIENT" || !visible) {
    return null;
  }

  return (
    <div className="flex h-7 shrink-0 items-center justify-center gap-2 border-b border-blue-100 bg-blue-50 px-4 text-[11px] font-bold text-blue-700" dir="rtl" role="status">
      <LoaderCircle size={13} className="animate-spin" />
      <span>{mutatingCount > 0 ? "جاري حفظ التغييرات على السيرفر..." : "جاري جلب البيانات من السيرفر..."}</span>
    </div>
  );
}
