import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, Laptop, Server, WifiOff } from "lucide-react";
import { Button, Field, Input } from "../components/ui";
import { invokeApi } from "../lib/api";
import type { RuntimeMode, RuntimeState } from "../lib/types";

export function StartupModePage({ onReady }: { onReady(): void }): JSX.Element {
  const client = useQueryClient();
  const [port, setPort] = useState(3838);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const runtime = useQuery({
    queryKey: ["runtime-state"],
    queryFn: () => invokeApi<RuntimeState>("runtime.getConfig")
  });

  useEffect(() => {
    const serverPort = runtime.data?.config.serverPort;
    if (serverPort) {
      setPort(serverPort);
    }
  }, [runtime.data?.config.serverPort]);

  useEffect(() => {
    if (runtime.data?.config.mode === "LOCAL") {
      onReady();
    }
  }, [onReady, runtime.data?.config.mode]);

  const setMode = useMutation({
    mutationFn: (mode: RuntimeMode) =>
      invokeApi<RuntimeState>("runtime.setMode", undefined, {
        mode,
        serverPort: port
      }),
    onSuccess: async () => {
      setError(null);
      await client.invalidateQueries({ queryKey: ["runtime-state"] });
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const copyUrl = async (): Promise<void> => {
    const url = await invokeApi<string>("runtime.copyConnectionUrl");
    setCopied(Boolean(url));
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (runtime.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6" dir="rtl">
        <div className="rounded-lg border border-line bg-white px-5 py-4 text-sm font-bold text-slate-600 shadow-sm">
          جاري تحميل وضع التشغيل…
        </div>
      </main>
    );
  }

  const state = runtime.data;
  const isServerMode = state?.config.mode === "SERVER";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6" dir="rtl">
      <section className="w-full max-w-4xl rounded-lg border border-line bg-white p-6 shadow-xl">
        <div className="mb-5">
          <h1 className="text-xl font-black text-ink">اختيار وضع التشغيل</h1>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            لا تستخدم مشاركة ملف SQLite عبر الشبكة. الكلاينت لاحقاً سيتصل عبر HTTP API فقط.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-right transition hover:border-blue-300 hover:bg-blue-100"
            onClick={() => setMode.mutate("SERVER")}
          >
            <Server className="mb-3 text-blue-700" size={24} />
            <div className="font-black text-slate-900">تشغيل كسيرفر</div>
            <div className="mt-1 text-xs font-semibold text-slate-600">قاعدة SQLite تبقى على هذا الجهاز فقط، مع API داخلي للشبكة.</div>
          </button>
          <button
            type="button"
            className="rounded-lg border border-slate-200 bg-white p-4 text-right transition hover:bg-slate-50"
            onClick={() => setMode.mutate("LOCAL")}
          >
            <Laptop className="mb-3 text-slate-700" size={24} />
            <div className="font-black text-slate-900">تشغيل محلي مستقل</div>
            <div className="mt-1 text-xs font-semibold text-slate-600">يعمل كما كان سابقاً بقاعدة محلية على هذا الجهاز.</div>
          </button>
          <button
            type="button"
            className="cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 p-4 text-right opacity-70"
            disabled
          >
            <WifiOff className="mb-3 text-slate-500" size={24} />
            <div className="font-black text-slate-700">تشغيل ككلاينت</div>
            <div className="mt-1 text-xs font-semibold text-slate-500">سيتم ربطه في Phase 3 عبر عنوان السيرفر، بدون قاعدة تشغيل محلية.</div>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-[220px_1fr] items-end gap-3">
          <Field label="منفذ السيرفر">
            <Input
              type="number"
              min={1024}
              max={65535}
              value={port}
              onChange={(event) => setPort(Number(event.target.value))}
            />
          </Field>
          <div className="text-xs font-semibold text-slate-500">
            المنفذ الافتراضي 3838، ويمكن تغييره إذا كان مستخدماً على الجهاز.
          </div>
        </div>

        {isServerMode && state && (
          <section className="mt-5 rounded-lg border border-green-200 bg-green-50 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-black text-green-800">
              <CheckCircle2 size={18} />
              {state.server.message}
            </div>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <Info label="IP" value={state.server.ips.length > 0 ? state.server.ips.join(" / ") : "127.0.0.1"} />
              <Info label="Port" value={String(state.server.port)} />
              <Info label="Link" value={state.server.url} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => void copyUrl()}>
                <Copy size={15} />
                {copied ? "تم النسخ" : "نسخ رابط الاتصال"}
              </Button>
              <Button type="button" onClick={onReady}>
                متابعة لتسجيل الدخول
              </Button>
            </div>
          </section>
        )}

        {error && <div className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</div>}
      </section>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-md border border-green-200 bg-white px-3 py-2">
      <div className="text-[11px] font-bold text-green-700">{label}</div>
      <div className="mt-1 break-all text-sm font-black text-slate-800">{value}</div>
    </div>
  );
}
