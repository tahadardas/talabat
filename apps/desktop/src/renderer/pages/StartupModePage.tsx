import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, Laptop, Loader2, Radar, RefreshCcw, Server, Shield, Wifi, WifiOff } from "lucide-react";
import { Button, Field, Input } from "../components/ui";
import { invokeApi, apiClient } from "../lib/api";
import { getSharedLanClient, NETWORK_ERROR_MESSAGES, type DiscoveredServer } from "../services/lanClient";
import type { RuntimeMode, RuntimeState } from "../lib/types";
import type { ClientLanSettings } from "../../main/runtimeConfig";
import defaultBrandLogoUrl from "../assets/ready-mix-logo.png?inline";
import { isDeviceTrustRevoked, resolveStartupRestoreAction } from "../lib/startupRestore";

export function StartupModePage({ onReady, forceSetup = false }: { onReady(): void; forceSetup?: boolean }): JSX.Element {
  const client = useQueryClient();
  const [port, setPort] = useState(3838);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Client mode connection states
  const [remoteHost, setRemoteHost] = useState("");
  const [remotePort, setRemotePort] = useState(3838);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [selectedMode, setSelectedMode] = useState<RuntimeMode | null>(null);
  const [discoveredServers, setDiscoveredServers] = useState<DiscoveredServer[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [pairingMode, setPairingMode] = useState(false);
  const [pairingCode, setPairingCode] = useState("");
  const [pairingResult, setPairingResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [clientSettings, setClientSettings] = useState<ClientLanSettings | null>(null);
  const [pendingPairing, setPendingPairing] = useState<{ pairingId: string; serverName: string; host: string; port: number } | null>(null);
  const [restoringSavedConnection, setRestoringSavedConnection] = useState(false);
  const [modeChosenInSession, setModeChosenInSession] = useState(false);
  const [windowsNetwork, setWindowsNetwork] = useState<{ isPrivate: boolean; message: string; firewallConfigured: boolean } | null>(null);
  const [fixingWindowsNetwork, setFixingWindowsNetwork] = useState(false);
  const enteredRef = useRef(false);
  const lanClient = getSharedLanClient();

  useEffect(() => {
    if (typeof window !== "undefined" && window.readyMixApi?.lanHttp?.getWindowsProfile) {
      window.readyMixApi.lanHttp.getWindowsProfile().then(setWindowsNetwork).catch(() => {});
    }
  }, []);

  const handleFixWindowsNetwork = async () => {
    if (typeof window !== "undefined" && window.readyMixApi?.lanHttp?.fixWindowsProfile) {
      setFixingWindowsNetwork(true);
      try {
        const res = await window.readyMixApi.lanHttp.fixWindowsProfile(port);
        if (res.success) {
          setWindowsNetwork({ isPrivate: true, message: res.message, firewallConfigured: true });
        } else {
          setError(res.message);
        }
      } catch (e: any) {
        setError(e.message);
      } finally {
        setFixingWindowsNetwork(false);
      }
    }
  };

  const finishStartup = useCallback((): void => {
    if (enteredRef.current) return;
    enteredRef.current = true;
    onReady();
  }, [onReady]);

  const runtime = useQuery({
    queryKey: ["runtime-state"],
    queryFn: () => invokeApi<RuntimeState>("runtime.getConfig")
  });

  useEffect(() => {
    const serverPort = runtime.data?.config.serverPort;
    if (serverPort) {
      setPort(serverPort);
    }
    if (runtime.data?.config.remoteUrl) {
      try {
        const url = new URL(runtime.data.config.remoteUrl);
        setRemoteHost(url.hostname);
        setRemotePort(Number(url.port) || 3838);
      } catch {
        // ignore
      }
    }
    if (runtime.data?.config.mode) {
      setSelectedMode(runtime.data.config.mode);
      apiClient.setMode(runtime.data.config.mode, runtime.data.config.remoteUrl);
    }
  }, [runtime.data?.config]);

  // Load client settings when user switches tab
  useEffect(() => {
    if (selectedMode === "CLIENT" && !clientSettings) {
      void invokeApi<ClientLanSettings>("runtime.getClientSettings")
        .then((settings) => {
          setClientSettings(settings);
          if (settings.serverHost) {
            setRemoteHost(settings.serverHost);
            setRemotePort(settings.serverPort);
          }
        })
        .catch(() => {});
    }
  }, [selectedMode, clientSettings]);

  useEffect(() => {
    if (selectedMode === "CLIENT" && clientSettings && !clientSettings.deviceToken) {
      void discoverServers({ silent: true });
    }
  }, [clientSettings?.deviceToken, selectedMode]);

  useEffect(() => {
    const config = runtime.data?.config;
    if (!config || pairingMode || forceSetup || modeChosenInSession) return;

    const action = resolveStartupRestoreAction(config, clientSettings);
    if (action === "ENTER_LOCAL" || action === "ENTER_SERVER") {
      finishStartup();
      return;
    }
    if (action !== "RESTORE_CLIENT" || !clientSettings) return;

    const url = `http://${clientSettings.serverHost}:${clientSettings.serverPort}`;
    apiClient.setMode("CLIENT", url);
    lanClient.updateSettings({
      serverHost: clientSettings.serverHost,
      serverPort: clientSettings.serverPort,
      serverId: clientSettings.serverId,
      serverName: clientSettings.serverName,
      deviceId: clientSettings.deviceId,
      deviceToken: clientSettings.deviceToken,
      protocolVersion: clientSettings.protocolVersion
    });
    setRestoringSavedConnection(true);
    setError(null);
    void lanClient.refreshConnectionState().finally(() => setRestoringSavedConnection(false));
  }, [
    clientSettings,
    finishStartup,
    lanClient,
    pairingMode,
    forceSetup,
    modeChosenInSession,
    runtime.data?.config
  ]);

  useEffect(() => {
    if (forceSetup || runtime.data?.config.mode !== "CLIENT" || !clientSettings?.deviceToken) return undefined;

    return lanClient.subscribe((connection) => {
      if (connection.status === "CONNECTED" || connection.status === "MAINTENANCE") {
        setError(null);
        setRestoringSavedConnection(false);
        void invokeApi<ClientLanSettings>("runtime.saveClientSettings", undefined, {
          lastConnectedAt: connection.lastConnectedAt ?? new Date().toISOString()
        });
        finishStartup();
        return;
      }

      if (connection.status === "DEVICE_NOT_PAIRED") {
        setRestoringSavedConnection(false);
        setError(
          isDeviceTrustRevoked(connection.lastError ?? "")
            ? "ألغى السيرفر موثوقية هذا الجهاز أو قام بحظره. يلزم رمز جديد فقط بعد إعادة السماح للجهاز من السيرفر."
            : "لم يعد السيرفر يعتمد هوية هذا الجهاز. يلزم ربطه مرة أخرى من السيرفر."
        );
        return;
      }

      if (connection.status === "RECONNECTING" && connection.lastError) {
        setError("الربط محفوظ والجهاز ما زال موثوقاً، لكن السيرفر غير متاح حالياً. سيعاد الاتصال تلقائياً عند عودة الشبكة.");
      }
    });
  }, [clientSettings?.deviceToken, finishStartup, forceSetup, lanClient, runtime.data?.config.mode]);

  const setMode = useMutation({
    mutationFn: (args: { mode: RuntimeMode; remoteUrl?: string }) =>
      invokeApi<RuntimeState>("runtime.setMode", undefined, {
        mode: args.mode,
        serverPort: port,
        remoteUrl: args.remoteUrl
      }),
    onSuccess: async (data) => {
      setError(null);
      if (data.config) {
        apiClient.setMode(data.config.mode, data.config.remoteUrl);
      }
      await client.invalidateQueries({ queryKey: ["runtime-state"] });
    },
    onError: (mutationError) => setError((mutationError as Error).message)
  });

  const copyUrl = async (): Promise<void> => {
    const url = await invokeApi<string>("runtime.copyConnectionUrl");
    setCopied(Boolean(url));
    window.setTimeout(() => setCopied(false), 1800);
  };

  const testConnection = useCallback(async () => {
    if (!remoteHost.trim()) return;
    setTestingConnection(true);
    setTestResult(null);
    try {
      const health = await lanClient.testConnection(remoteHost.trim(), remotePort, 5000);
      setTestResult({
        ok: true,
        message: `متصل بالسيرفر: ${health.serverName} (الإصدار ${health.appVersion})`
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message: (err as Error).message
      });
    } finally {
      setTestingConnection(false);
    }
  }, [remoteHost, remotePort, lanClient]);

  const discoverServers = useCallback(async (options?: { silent?: boolean }) => {
    setDiscovering(true);
    if (!options?.silent) {
      setError(null);
    }
    try {
      lanClient.updateSettings({
        serverHost: remoteHost || clientSettings?.serverHost || "",
        serverPort: remotePort || clientSettings?.serverPort || 3838
      });
      const servers = await lanClient.discoverServers(["lastKnown", "udp"]);
      setDiscoveredServers(servers);
      if (servers.length === 0 && !options?.silent) {
        setError("لم يتم العثور على سيرفرات في الشبكة. تحقق من إعدادات الشبكة أو أدخل العنوان يدويًا.");
      }
    } catch (err) {
      if (!options?.silent) {
        setError((err as Error).message);
      }
    } finally {
      setDiscovering(false);
    }
  }, [lanClient, remoteHost, remotePort, clientSettings]);

  const requestPairing = async (server: DiscoveredServer) => {
    setPairingResult(null);
    setPairingCode("");
    try {
      const result = await lanClient.requestPairing(server.host, server.port, clientSettings?.deviceName || "جهاز غير مسمى");
      setPendingPairing({ pairingId: result.pairingId, serverName: result.serverName, host: server.host, port: server.port });
      setPairingMode(true);
      setPairingResult({
        ok: true,
        message: `تم طلب الربط مع: ${result.serverName}. أدخل رمز الربط المعروض على السيرفر. الرمز صالح لمدة 5 دقائق.`
      });
    } catch (err) {
      setPairingResult({
        ok: false,
        message: (err as Error).message
      });
    }
  };

  const requestManualPairing = async () => {
    if (!remoteHost.trim()) return;
    setPairingResult(null);
    setPairingCode("");
    try {
      const result = await lanClient.requestPairing(remoteHost.trim(), remotePort, clientSettings?.deviceName || "جهاز غير مسمى");
      setPendingPairing({ pairingId: result.pairingId, serverName: result.serverName, host: remoteHost.trim(), port: remotePort });
      setPairingMode(true);
      setPairingResult({
        ok: true,
        message: `تم طلب الربط مع: ${result.serverName}. أدخل رمز الربط المعروض على السيرفر. الرمز صالح لمدة 5 دقائق.`
      });
    } catch (err) {
      setPairingResult({
        ok: false,
        message: (err as Error).message
      });
    }
  };

  const verifyPairing = async () => {
    if (!pendingPairing || !pairingCode.trim()) return;
    setPairingResult(null);
    try {
      const deviceId = clientSettings?.deviceId || "";
      const result = await lanClient.pairWithServer(
        pendingPairing.host,
        pendingPairing.port,
        pendingPairing.pairingId,
        pairingCode.trim(),
        deviceId,
        clientSettings?.deviceName || "جهاز غير مسمى"
      );

      // Save paired settings
      await invokeApi<ClientLanSettings>("runtime.saveClientSettings", undefined, {
        serverHost: pendingPairing.host,
        serverPort: pendingPairing.port,
        serverId: result.serverId,
        serverName: result.serverName,
        deviceToken: result.deviceToken,
        deviceId: result.deviceId,
        lastConnectedAt: new Date().toISOString()
      });

      // Refresh settings
      const updated = await invokeApi<ClientLanSettings>("runtime.getClientSettings");
      setClientSettings(updated);

      // Configure and verify the trusted transport before leaving pairing.
      lanClient.updateSettings({
        serverHost: updated.serverHost,
        serverPort: updated.serverPort,
        serverId: updated.serverId,
        serverName: updated.serverName,
        deviceId: updated.deviceId,
        deviceToken: updated.deviceToken,
        protocolVersion: updated.protocolVersion
      });
      await lanClient.testAuthenticatedConnection(
        updated.serverHost,
        updated.serverPort,
        updated.deviceToken,
        5000
      );
      const url = `http://${updated.serverHost}:${updated.serverPort}`;
      apiClient.setMode("CLIENT", url);

      setPairingResult({
        ok: true,
        message: `تم ربط الجهاز بالسيرفر: ${result.serverName} بنجاح!`
      });
      setPairingMode(false);
      setPendingPairing(null);
    } catch (err) {
      setPairingResult({
        ok: false,
        message: (err as Error).message
      });
    }
  };

  const handleConnectClient = async () => {
    setError(null);

    if (clientSettings?.deviceToken && clientSettings?.serverHost) {
      try {
        lanClient.updateSettings({
          serverHost: clientSettings.serverHost,
          serverPort: clientSettings.serverPort,
          serverId: clientSettings.serverId,
          serverName: clientSettings.serverName,
          deviceId: clientSettings.deviceId,
          deviceToken: clientSettings.deviceToken,
          protocolVersion: clientSettings.protocolVersion
        });
        await lanClient.testAuthenticatedConnection(
          clientSettings.serverHost,
          clientSettings.serverPort,
          clientSettings.deviceToken,
          5000
        );
        await setMode.mutateAsync({
          mode: "CLIENT",
          remoteUrl: `http://${clientSettings.serverHost}:${clientSettings.serverPort}`
        });
        finishStartup();
      } catch (connectError) {
        setError((connectError as Error).message);
      }
      return;
    }

    setPairingResult({
      ok: false,
      message: "يجب ربط هذا الجهاز بالسيرفر أولاً. اضغط \"ربط بهذا السيرفر\"."
    });
  };

  if (runtime.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6" dir="rtl">
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-bold text-slate-600 shadow-lg">
          <Loader2 size={18} className="animate-spin" />
          جاري تحميل وضع التشغيل…
        </div>
      </main>
    );
  }

  const state = runtime.data;
  const isServerMode = state?.config.mode === "SERVER";
  const isClientMode = state?.config.mode === "CLIENT";

  return (
    <main className="relative flex h-full min-h-0 items-start justify-center overflow-y-auto overflow-x-hidden bg-slate-100 p-5 lg:py-8" dir="rtl">
      <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-300/20 blur-3xl" aria-hidden="true" />
      <section className="relative my-auto w-full max-w-5xl shrink-0 rounded-3xl border border-white/80 bg-white p-6 shadow-[0_30px_100px_-45px_rgba(15,23,42,0.6)]">
        <div className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-5">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-amber-50 ring-1 ring-blue-100">
            <img src={defaultBrandLogoUrl} alt="شعار Talabat Ready Mix" className="h-13 w-13 object-contain" />
          </div>
          <div>
            <div className="text-[11px] font-extrabold tracking-wider text-blue-700">الإعداد الأولي</div>
            <h1 className="text-2xl font-black tracking-tight text-slate-950">اختيار وضع التشغيل</h1>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              اختر طريقة تشغيل النظام للربط بين أجهزة الإنتاج والعملاء على الشبكة المحلية.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            aria-pressed={selectedMode === "SERVER"}
            className={`min-h-44 rounded-2xl border p-5 text-right transition-[transform,border-color,background-color,box-shadow] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              selectedMode === "SERVER"
                ? "border-blue-400 bg-blue-50 shadow-lg shadow-blue-900/10 ring-1 ring-blue-200"
                : "border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50 hover:shadow-md"
            }`}
            onClick={() => {
              setModeChosenInSession(true);
              setSelectedMode("SERVER");
              setMode.mutate({ mode: "SERVER" });
            }}
          >
            <Server className="mb-3 text-blue-700" size={24} />
            <div className="font-black text-slate-900">تشغيل كسيرفر (Server)</div>
            <div className="mt-1 text-xs font-semibold text-slate-600">
              قاعدة SQLite تبقى على هذا الجهاز، مع تشغيل سيرفر الـ LAN لتلقي اتصالات الكلاينت.
            </div>
          </button>

          <button
            type="button"
            aria-pressed={selectedMode === "LOCAL"}
            className={`min-h-44 rounded-2xl border p-5 text-right transition-[transform,border-color,background-color,box-shadow] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              selectedMode === "LOCAL"
                ? "border-blue-400 bg-blue-50 shadow-lg shadow-blue-900/10 ring-1 ring-blue-200"
                : "border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50 hover:shadow-md"
            }`}
            onClick={() => {
              setModeChosenInSession(true);
              setSelectedMode("LOCAL");
              setMode.mutate({ mode: "LOCAL" });
            }}
          >
            <Laptop className="mb-3 text-slate-700" size={24} />
            <div className="font-black text-slate-900">تشغيل محلي مستقل (Local)</div>
            <div className="mt-1 text-xs font-semibold text-slate-600">
              يعمل بقاعدة بيانات محلية خاصة بالجهاز الحالي دون تفعيل الربط الشبكي.
            </div>
          </button>

          <button
            type="button"
            aria-pressed={selectedMode === "CLIENT"}
            className={`min-h-44 rounded-2xl border p-5 text-right transition-[transform,border-color,background-color,box-shadow] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              selectedMode === "CLIENT"
                ? "border-blue-400 bg-blue-50 shadow-lg shadow-blue-900/10 ring-1 ring-blue-200"
                : "border-slate-200 bg-white hover:border-blue-200 hover:bg-slate-50 hover:shadow-md"
            }`}
            onClick={() => {
              setModeChosenInSession(true);
              setSelectedMode("CLIENT");
            }}
          >
            <Wifi className="mb-3 text-emerald-600" size={24} />
            <div className="font-black text-slate-900">تشغيل ككلاينت (Client)</div>
            <div className="mt-1 text-xs font-semibold text-slate-600">
              يتصل بسيرفر محلي آخر عبر الشبكة دون تخزين أي بيانات أو تشغيل SQLite محلياً.
            </div>
          </button>
        </div>

        {windowsNetwork && !windowsNetwork.isPrivate && (
          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Shield className="mt-0.5 shrink-0 text-amber-600" size={20} />
                <div>
                  <div className="text-sm font-black text-amber-950">تنبيه تصنيف الشبكة في Windows (شبكة عامة)</div>
                  <div className="mt-0.5 text-xs font-semibold text-amber-800">
                    الشبكة الحالية مصنفة كشبكة عامة (Public Network) في ويندوز. قد يتعذر اتصال الأجهزة الأخرى بهذا الجهاز أو تظهر رسالة أن الشبكة غير خاصة.
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={fixingWindowsNetwork}
                onClick={handleFixWindowsNetwork}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 disabled:opacity-50"
              >
                {fixingWindowsNetwork ? <Loader2 size={14} className="animate-spin" /> : <Shield size={14} />}
                <span>ضبط الشبكة كخاصة وتكوين جدار الحماية</span>
              </button>
            </div>
          </div>
        )}

        {runtime.data?.config.mode && runtime.data.config.mode !== "UNSET" && (
          <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-black text-blue-800">
                  الوضع الحالي: {runtime.data.config.mode === "SERVER" ? "سيرفر" : runtime.data.config.mode === "CLIENT" ? "كلاينت" : "محلي"}
                </div>
                <div className="mt-1 text-xs font-semibold text-blue-700">
                  {runtime.data.config.mode === "SERVER" && `السيرفر: ${runtime.data.config.serverName || "غير مسجل"} • المنفذ: ${runtime.data.config.serverPort}`}
                  {runtime.data.config.mode === "CLIENT" && `السيرفر: ${runtime.data.config.remoteUrl || "غير محدد"}`}
                  {runtime.data.config.mode === "LOCAL" && "تشغيل محلي مستقل"}
                </div>
              </div>
              <Button
                type="button"
                onClick={() => {
                  if (runtime.data.config.mode === "CLIENT") {
                    void handleConnectClient();
                  } else {
                    finishStartup();
                  }
                }}
              >
                متابعة
              </Button>
            </div>
          </div>
        )}

        {selectedMode === "CLIENT" && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/80 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-800">إعدادات الاتصال بالسيرفر الرئيسي</h3>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void discoverServers()}
                disabled={discovering}
              >
                {discovering ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    جاري البحث...
                  </>
                ) : (
                  <>
                    <Radar size={15} />
                    البحث عن سيرفرات
                  </>
                )}
              </Button>
            </div>

            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_100px_auto_auto]">
              <Field label="عنوان السيرفر (IP)">
                <Input
                  type="text"
                  placeholder="مثال: 192.168.1.100"
                  value={remoteHost}
                  onChange={(e) => {
                    setRemoteHost(e.target.value);
                    setTestResult(null);
                  }}
                  className="font-mono text-left"
                  dir="ltr"
                />
              </Field>
              <Field label="المنفذ">
                <Input
                  type="number"
                  min={1024}
                  max={65535}
                  value={remotePort}
                  onChange={(e) => {
                    setRemotePort(Number(e.target.value));
                    setTestResult(null);
                  }}
                  className="font-mono text-left"
                  dir="ltr"
                />
              </Field>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void testConnection()}
                disabled={testingConnection || !remoteHost}
              >
                {testingConnection ? <Loader2 size={15} className="animate-spin" /> : "فحص الاتصال"}
              </Button>
              <Button
                type="button"
                onClick={() => void requestManualPairing()}
                disabled={!remoteHost}
              >
                ربط بهذا العنوان
              </Button>
            </div>

            {discoveredServers.length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="text-xs font-bold text-slate-600">السيرفرات المكتشفة:</div>
                {discoveredServers.map((server) => (
                  <div key={server.serverId} className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 p-3">
                    <div>
                      <div className="text-sm font-black text-slate-800">{server.serverName}</div>
                      <div className="text-xs font-semibold text-slate-600">
                        {server.host}:{server.port} • الإصدار {server.version}
                      </div>
                    </div>
                    <Button type="button" onClick={() => void requestPairing(server)}>
                      ربط بهذا السيرفر
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {testResult && (
              <div className={`mt-3 p-3 rounded-md text-xs font-semibold ${
                testResult.ok ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
              }`}>
                {testResult.message}
              </div>
            )}

            {pairingMode && pendingPairing && (
              <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-black text-blue-800">
                  <Shield size={18} />
                  ربط الجهاز بالسيرفر: {pendingPairing.serverName}
                </div>
                <p className="mb-3 text-xs font-semibold text-blue-700">
                  أدخل رمز الربط الذي يظهر على شاشة السيرفر (مثال: 482-913). الرمز صالح لمدة 5 دقائق.
                </p>
                <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
                  <Field label="رمز الربط">
                    <Input
                      type="text"
                      placeholder="XXX-XXX"
                      value={pairingCode}
                      onChange={(e) => setPairingCode(e.target.value)}
                      className="text-center font-mono text-lg"
                      dir="ltr"
                    />
                  </Field>
                  <Button
                    type="button"
                    onClick={() => void verifyPairing()}
                    disabled={!pairingCode.trim()}
                  >
                    تأكيد الربط
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setPairingMode(false);
                      setPendingPairing(null);
                      setPairingCode("");
                    }}
                  >
                    إلغاء
                  </Button>
                </div>
              </div>
            )}

            {pairingResult && (
              <div className={`mt-3 p-3 rounded-md text-xs font-semibold ${
                pairingResult.ok ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
              }`}>
                {pairingResult.message}
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelectedMode(state?.config.mode || "UNSET")}
              >
                إلغاء
              </Button>
              <Button
                type="button"
                onClick={() => void handleConnectClient()}
                disabled={!remoteHost || setMode.isPending || testingConnection}
              >
                {setMode.isPending ? "جاري الحفظ..." : "حفظ والاتصال"}
              </Button>
            </div>
          </div>
        )}

        {selectedMode !== "CLIENT" && (
          <div className="mt-4 grid grid-cols-1 items-end gap-3 md:grid-cols-[220px_1fr]">
            <Field label="منفذ السيرفر (Server Port)">
              <Input
                type="number"
                min={1024}
                max={65535}
                value={port}
                onChange={(event) => setPort(Number(event.target.value))}
              />
            </Field>
            <div className="text-xs font-semibold text-slate-500">
              المنفذ الافتراضي 3838، ويمكن تغييره إذا كان مستخدماً من تطبيق آخر على هذا الجهاز.
            </div>
          </div>
        )}

        {isServerMode && state && (
          <section className="mt-5 rounded-lg border border-green-200 bg-green-50 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-black text-green-800">
              <CheckCircle2 size={18} />
              {state.server.message}
            </div>
            <div className="grid grid-cols-3 gap-3 text-sm">
              <Info label="عنوان IP" value={state.server.ips.length > 0 ? state.server.ips.join(" / ") : "127.0.0.1"} />
              <Info label="المنفذ" value={String(state.server.port)} />
              <Info label="رابط الاتصال" value={state.server.url} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => void copyUrl()}>
                <Copy size={15} />
                {copied ? "تم النسخ" : "نسخ رابط الاتصال"}
              </Button>
              <Button type="button" onClick={finishStartup}>
                متابعة لتسجيل الدخول
              </Button>
            </div>
          </section>
        )}

        {isClientMode && state && selectedMode === "CLIENT" && (
          <section className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-black text-emerald-800">
              <CheckCircle2 size={18} />
              {clientSettings?.serverName || "تم التوصيل بنجاح!"}
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <Info label="عنوان السيرفر المتصل" value={state.config.remoteUrl} />
              <Info label="حالة الربط" value={clientSettings?.deviceToken ? "موثوق (معتمد)" : "غير مربوط بعد"} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" onClick={() => void handleConnectClient()}>
                متابعة لتسجيل الدخول
              </Button>
            </div>
          </section>
        )}

        {restoringSavedConnection && (
          <div className="mt-4 flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800" role="status">
            <Loader2 size={16} className="animate-spin" />
            جارٍ استعادة الربط الموثوق المحفوظ تلقائياً…
          </div>
        )}
        {error && <div className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</div>}
      </section>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2">
      <div className="text-[11px] font-bold text-slate-500">{label}</div>
      <div className="mt-1 break-all text-sm font-black text-slate-800">{value}</div>
    </div>
  );
}
