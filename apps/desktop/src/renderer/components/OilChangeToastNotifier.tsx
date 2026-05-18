import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Droplet } from "lucide-react";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { OilReportRow } from "../lib/types";

const toastDurationMs = 2000;
const refetchIntervalMs = 5 * 60 * 1000;
const dueStatuses = new Set(["DUE", "OVERDUE"]);

export function OilChangeToastNotifier(): JSX.Element | null {
  const auth = useAuth();
  const notifiedKeyRef = useRef("");
  const [visibleRows, setVisibleRows] = useState<OilReportRow[]>([]);

  const report = useQuery({
    queryKey: ["oil-report"],
    queryFn: () => invokeApi<OilReportRow[]>("maintenance.oilReport", auth.token ?? undefined),
    enabled: Boolean(auth.token && auth.has("maintenance.reports")),
    staleTime: 60 * 1000,
    refetchInterval: refetchIntervalMs,
    refetchIntervalInBackground: false
  });

  const dueRows = useMemo(
    () => (report.data ?? []).filter((row) => dueStatuses.has(row.status)),
    [report.data]
  );

  useEffect(() => {
    if (dueRows.length === 0) {
      setVisibleRows([]);
      notifiedKeyRef.current = "";
      return;
    }

    const notificationKey = dueRows
      .map((row) => `${row.vehicleId}:${row.status}:${Math.round(row.distanceSinceLastOilChangeKm)}`)
      .sort()
      .join("|");

    if (notificationKey === notifiedKeyRef.current) {
      return;
    }

    notifiedKeyRef.current = notificationKey;
    setVisibleRows(dueRows);

    const timer = window.setTimeout(() => {
      setVisibleRows([]);
    }, toastDurationMs);

    return () => window.clearTimeout(timer);
  }, [dueRows]);

  if (visibleRows.length === 0) {
    return null;
  }

  const previewVehicles = visibleRows
    .slice(0, 2)
    .map((row) => row.vehicleNo)
    .join("، ");
  const extraCount = visibleRows.length > 2 ? ` +${visibleRows.length - 2}` : "";
  const vehicleLabel = visibleRows.length === 1 ? "سيارة" : "سيارات";

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-5 z-50 w-[min(22rem,calc(100vw-2.5rem))] rounded-lg border border-amber-200 bg-white px-4 py-3 text-right shadow-xl shadow-slate-900/10 animate-slide-up"
      dir="rtl"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
          <Droplet size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900">
            <Bell size={15} />
            تنبيه تغيير الزيت
          </div>
          <p className="mt-1 text-xs font-semibold leading-5 text-slate-600">
            {visibleRows.length} {vehicleLabel} بحاجة لتغيير زيت: {previewVehicles}
            {extraCount}
          </p>
        </div>
      </div>
    </div>
  );
}
