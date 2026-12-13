import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Ban, CheckCircle2, Copy, Edit2, Power, RefreshCw, Shield, Trash2, Wifi } from "lucide-react";
import { useState, useEffect } from "react";
import type { LanDeviceView, LanMaintenanceState, LanPairingRequest } from "@ready-mix/shared";
import { APP_VERSION, PROTOCOL_VERSION } from "@ready-mix/shared";
import { Button, Field, Input } from "../components/ui";
import { invokeApi } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { RuntimeState } from "../lib/types";

export function NetworkSettingsPage(): JSX.Element {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = auth.has("devices.manage");
  const [maintenanceReason, setMaintenanceReason] = useState("");
  const [serverName, setServerName] = useState("");
  const [copiedReport, setCopiedReport] = useState(false);
  const [testingLatency, setTestingLatency] = useState(false);
  const [latencyResult, setLatencyResult] = useState<number | null>(null);
  const [windowsProfile, setWindowsProfile] = useState<{ isPrivate: boolean; profiles: any[]; firewallConfigured: boolean; message: string } | null>(null);
  const [fixingWindowsProfile, setFixingWindowsProfile] = useState(false);
  const [fixMessage, setFixMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.readyMixApi?.lanHttp?.getWindowsProfile) {
      window.readyMixApi.lanHttp.getWindowsProfile().then(setWindowsProfile).catch(() => {});
    }
  }, []);

  const handleFixWindowsProfile = async () => {
    if (typeof window !== "undefined" && window.readyMixApi?.lanHttp?.fixWindowsProfile) {
      setFixingWindowsProfile(true);
      setFixMessage(null);
      try {
        const res = await window.readyMixApi.lanHttp.fixWindowsProfile(runtimeState.data?.config.serverPort || 3838);
        setFixMessage(res.message);
        const updated = await window.readyMixApi.lanHttp.getWindowsProfile();
        setWindowsProfile(updated);
      } catch (err: any) {
        setFixMessage(err.message);
      } finally {
        setFixingWindowsProfile(false);
      }
    }
  };


  const runtimeState = useQuery({ queryKey: ["runtime-state"], queryFn: () => invokeApi<RuntimeState>("runtime.getConfig") });
  const networkState = useQuery({ queryKey: ["network-state"], queryFn: () => invokeApi<Record<string, any>>("runtime.getNetworkState") });

  const devices = useQuery({
    queryKey: ["lan-devices"],
    queryFn: () => invokeApi<LanDeviceView[]>("lan.devices.list", auth.token ?? undefined),
    enabled: isAdmin,
    refetchInterval: 3000,
    refetchIntervalInBackground: true
  });

  const maintenance = useQuery({
    queryKey: ["maintenance-mode"],
    queryFn: () => invokeApi<LanMaintenanceState>("lan.maintenance.get", auth.token ?? undefined),
    enabled: isAdmin
  });

  const pendingPairings = useQuery({
    queryKey: ["pending-pairings"],
    queryFn: () => invokeApi<Array<{
      pairingId: string;
      code: string;
      deviceName: string;
      expiresAt: string;
      clientVersion: string | null;
      protocolVersion: number | null;
    }>>("runtime.listPendingPairings"),
    enabled: isAdmin,
    refetchInterval: 1000,
    refetchIntervalInBackground: true
  });

  const blockDevice = useMutation({
    mutationFn: (deviceId: string) => invokeApi("lan.devices.block", auth.token ?? undefined, deviceId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["lan-devices"] })
  });

  const untrustDevice = useMutation({
    mutationFn: (deviceId: string) => invokeApi("lan.devices.untrust", auth.token ?? undefined, deviceId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["lan-devices"] })
  });

  const cancelPairing = useMutation({
    mutationFn: (pairingId: string) => invokeApi("lan.pairings.cancel", auth.token ?? undefined, pairingId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pending-pairings"] })
  });

  const setMaintenance = useMutation({
    mutationFn: (args: { maintenanceMode: boolean; reason?: string }) =>
      invokeApi<LanMaintenanceState>("lan.maintenance.set", auth.token ?? undefined, args),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["maintenance-mode"] })
  });

  const saveServerSettings = useMutation({
    mutationFn: (args: { serverName: string }) =>
      invokeApi("runtime.saveServerSettings", undefined, args),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["runtime-state"] });
      queryClient.invalidateQueries({ queryKey: ["network-state"] });
    }
  });

  const runLatencyTest = async () => {
    setTestingLatency(true);
    const start = Date.now();
    try {
      await invokeApi("runtime.serverStatus");
      setLatencyResult(Date.now() - start);
    } catch {
      setLatencyResult(null);
    } finally {
      setTestingLatency(false);
    }
  };

  const copyDiagnosticReport = () => {
    const data = networkState.data || {};
    const clientConf = data.client || {};
    const report = [
      `Mode: ${data.mode || runtimeState.data?.config.mode || "UNKNOWN"}`,
      `Device: ${clientConf.deviceName || "جهاز محلي"}`,
      `Device ID: ${clientConf.deviceId || "N/A"}`,
      `Server: ${data.serverName || runtimeState.data?.config.serverName || "Main Server"}`,
      `Server ID: ${data.serverId || runtimeState.data?.config.serverId || "N/A"}`,
      `Server Port: ${data.serverStatus?.port || runtimeState.data?.config.serverPort || 3838}`,
      `Auth Status: ${auth.token ? "OK" : "NO_TOKEN"}`,
      `Latency: ${latencyResult !== null ? `${latencyResult}ms` : "Not measured"}`,
      `App Version: ${APP_VERSION}`,
      `Protocol Version: ${PROTOCOL_VERSION}`,
      `Last Connected: ${clientConf.lastConnectedAt || new Date().toISOString()}`,
      "Recovery Key: protected by Windows (DPAPI) — reveal it inside the app"
    ].join("\n");

    navigator.clipboard.writeText(report);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2000);
  };

  const [recoveryKeyInput, setRecoveryKeyInput] = useState("");
  const [recoveryKeyStatus, setRecoveryKeyStatus] = useState<string | null>(null);
  const [revealedRecoveryKey, setRevealedRecoveryKey] = useState<string | null>(null);

  const revealRecoveryKey = () => {
    invokeApi<{ recoveryKey: string }>("runtime.revealRecoveryKey", auth.token ?? undefined)
      .then((result) => setRevealedRecoveryKey(result.recoveryKey))
      .catch((revealError) => setRecoveryKeyStatus((revealError as Error).message));
  };

  const saveRecoveryKey = () => {
    if (!recoveryKeyInput.trim()) return;
    invokeApi("runtime.saveRecoveryKey", auth.token ?? undefined, { recoveryKey: recoveryKeyInput.trim() })
      .then(() => {
        setRecoveryKeyStatus("تم حفظ مفتاح الاسترجاع بنجاح.");
        setRecoveryKeyInput("");
        setRevealedRecoveryKey(null);
        setTimeout(() => setRecoveryKeyStatus(null), 3000);
        queryClient.invalidateQueries({ queryKey: ["runtime-state"] });
      })
      .catch((saveError) => setRecoveryKeyStatus(`فشل حفظ مفتاح الاسترجاع: ${(saveError as Error).message}`));
  };

  const regenerateRecoveryKey = () => {
    // This key protects backups and password recovery, so use a secure source.
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const newKey = Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) => alphabet[byte % alphabet.length]).join("");
    setRecoveryKeyInput(newKey);
    setRecoveryKeyStatus(null);
  };

  const netData = networkState.data || {};
  const currentMode = netData.mode || runtimeState.data?.config.mode || "غير محدد";

  return (
    <div className="space-y-6" dir="rtl">
      {/* Network Overview */}
      <div className="rounded-lg border border-line bg-white p-4">
        <h2 className="mb-4 text-lg font-black">إعدادات الشبكة والسيرفر</h2>

        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-500">وضع التشغيل الحالي</div>
            <div className="mt-1 text-sm font-black text-slate-800">
              {({ LOCAL: "محلي مستقل", SERVER: "سيرفر", CLIENT: "كلاينت", UNSET: "غير محدد" } as Record<string, string>)[currentMode] ?? currentMode}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-500">معرف السيرفر (Server ID)</div>
            <div className="mt-1 text-sm font-black font-mono text-slate-800">
              {netData.serverId || runtimeState.data?.config.serverId || "-"}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-500">إصدار البروتوكول (Protocol)</div>
            <div className="mt-1 text-sm font-black text-slate-800">v{PROTOCOL_VERSION}</div>
          </div>
        </div>

        <div className="mt-4 flex items-end gap-3">
          <Field label="اسم السيرفر المعروض للأجهزة المتصلة">
            <Input
              value={serverName || runtimeState.data?.config.serverName || ""}
              onChange={(e) => setServerName(e.target.value)}
              placeholder="مثال: سيرفر الخرسانة الرئيسي"
            />
          </Field>
          <Button
            type="button"
            variant="secondary"
            onClick={() => saveServerSettings.mutate({ serverName })}
            disabled={!serverName || saveServerSettings.isPending}
          >
            {saveServerSettings.isPending ? "جاري الحفظ..." : "حفظ اسم السيرفر"}
          </Button>
        </div>
      </div>

      {/* Network Diagnostics */}
      <div className="rounded-lg border border-line bg-white p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-black flex items-center gap-2">
            <Activity size={20} className="text-blue-600" />
            فحص وتشخيص الشبكة (Diagnostics)
          </h2>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => void runLatencyTest()} disabled={testingLatency}>
              <RefreshCw size={15} className={testingLatency ? "animate-spin" : ""} />
              اختبار زمن الاستجابة
            </Button>
            <Button type="button" variant="secondary" onClick={copyDiagnosticReport}>
              <Copy size={15} />
              {copiedReport ? "تم نسخ التقرير!" : "نسخ تقرير التشخيص"}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
            <span className="font-bold text-slate-500">اسم الجهاز الحالي:</span>
            <div className="font-black text-slate-800 text-sm mt-1">{netData.client?.deviceName || "جهاز محلي"}</div>
          </div>
          <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
            <span className="font-bold text-slate-500">معرف الجهاز (Device ID):</span>
            <div className="font-mono text-slate-800 text-xs mt-1 truncate">{netData.client?.deviceId || "-"}</div>
          </div>
          <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
            <span className="font-bold text-slate-500">زمن الاستجابة (Latency):</span>
            <div className="font-black text-emerald-600 text-sm mt-1">
              {latencyResult !== null ? `${latencyResult} ms` : "غير مفحوص"}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
            <span className="font-bold text-slate-500">حالة الجلسة (Auth):</span>
            <div className="font-black text-blue-600 text-sm mt-1">{auth.token ? "جلسة صالحة (Token OK)" : "غير مسجل الدخول"}</div>
          </div>
        </div>

        
      {/* Windows Network Profile & Firewall */}
      <div className="rounded-lg border border-line bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-black flex items-center gap-2">
            <Shield size={20} className={windowsProfile?.isPrivate ? "text-emerald-600" : "text-amber-500"} />
            حالة شبكة ويندوز وجدار الحماية (Windows Network & Firewall)
          </h2>
          <Button
            type="button"
            variant="secondary"
            onClick={handleFixWindowsProfile}
            disabled={fixingWindowsProfile}
          >
            {fixingWindowsProfile ? <RefreshCw size={15} className="animate-spin" /> : <Shield size={15} />}
            ضبط الشبكة كخاصة وتكوين جدار الحماية
          </Button>
        </div>

        <div className="text-xs font-semibold text-slate-600 mb-4">
          لكي تتمكن أجهزة الكلاينت من الاتصال بالسيرفر، يجب أن تكون الشبكة مصنفة كشبكة خاصة (Private) في ويندوز مع فتح المنفذ في جدار الحماية.
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
            <span className="font-bold text-slate-500">نوع الشبكة في Windows:</span>
            <div className={`font-black text-sm mt-1 ${windowsProfile?.isPrivate ? "text-emerald-600" : "text-amber-600"}`}>
              {windowsProfile ? (windowsProfile.isPrivate ? "شبكة خاصة (Private) ✔" : "شبكة عامة (Public) ⚠️") : "جاري الفحص..."}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
            <span className="font-bold text-slate-500">قواعد جدار الحماية (TCP 3838):</span>
            <div className={`font-black text-sm mt-1 ${windowsProfile?.firewallConfigured ? "text-emerald-600" : "text-slate-600"}`}>
              {windowsProfile?.firewallConfigured ? "مفعل ومسموح به ✔" : "غير مفعل أو افتراضي"}
            </div>
          </div>
          <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
            <span className="font-bold text-slate-500">الحالة التشغيلية:</span>
            <div className="font-bold text-slate-800 text-xs mt-1 truncate">
              {windowsProfile?.message || "جاهز للاتصال"}
            </div>
          </div>
        </div>

        {fixMessage && (
          <div className="mt-3 text-xs font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded p-2">
            {fixMessage}
          </div>
        )}
      </div>

      {/* Password Recovery Key */}
        <div className="rounded-lg border border-line bg-white p-4">
          <h2 className="mb-4 text-lg font-black">مفتاح استرجاع كلمة المرور</h2>
          <div className="text-xs font-semibold text-slate-500 mb-3">
            المفتاح محفوظ على هذا الجهاز مشفراً بمفتاح ويندوز (DPAPI) ولا يظهر نصاً داخل ملفات البرنامج.
            إذا نسيت كلمة المرور، استخدم مفتاح الاسترجاع من شاشة تسجيل الدخول بعد إظهاره هنا.
          </div>
          <div className="flex items-end gap-3">
            <Field label="مفتاح الاسترجاع الحالي">
              <Input
                value={revealedRecoveryKey || "••••••••••••"}
                readOnly
                className="font-mono text-left"
                dir="ltr"
              />
            </Field>
            <Button
              type="button"
              variant="secondary"
              onClick={revealedRecoveryKey ? () => setRevealedRecoveryKey(null) : revealRecoveryKey}
            >
              {revealedRecoveryKey ? "إخفاء" : "إظهار المفتاح"}
            </Button>
            <Button type="button" variant="secondary" onClick={regenerateRecoveryKey}>
              توليد جديد
            </Button>
            <Button type="button" onClick={saveRecoveryKey} disabled={!recoveryKeyInput.trim()}>
              حفظ المفتاح
            </Button>
          </div>
          {recoveryKeyStatus && (
            <div className={`mt-2 text-xs font-semibold ${recoveryKeyStatus.includes("نجاح") ? "text-green-700" : "text-red-700"}`}>
              {recoveryKeyStatus}
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <>
          {/* Maintenance Mode */}
          <div className="rounded-lg border border-line bg-white p-4">
            <h2 className="mb-4 text-lg font-black">وضع الصيانة للسيرفر (Maintenance Mode)</h2>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-black">
                  {maintenance.data?.maintenanceMode ? "النظام في وضع الصيانة الآن" : "النظام يعمل بشكل طبيعي"}
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-500">
                  {maintenance.data?.maintenanceMode && maintenance.data.reason
                    ? `سبب الصيانة: ${maintenance.data.reason}`
                    : "عند تفعيل وضع الصيانة، تمنع عمليات الحفظ والتعديل من الأجهزة الكلاينت مع السماح للقراءة فقط."}
                </div>
              </div>
              <Button
                type="button"
                variant={maintenance.data?.maintenanceMode ? "danger" : "primary"}
                onClick={() =>
                  setMaintenance.mutate({
                    maintenanceMode: !maintenance.data?.maintenanceMode,
                    reason: maintenanceReason || undefined
                  })
                }
              >
                {maintenance.data?.maintenanceMode ? <Power size={15} /> : <Shield size={15} />}
                {maintenance.data?.maintenanceMode ? "إيقاف وضع الصيانة" : "تفعيل وضع الصيانة"}
              </Button>
            </div>
            {!maintenance.data?.maintenanceMode && (
              <div className="mt-3">
                <Field label="سبب الصيانة المعروض للعملاء (اختياري)">
                  <Input value={maintenanceReason} onChange={(e) => setMaintenanceReason(e.target.value)} placeholder="مثال: صيانة دورية لقاعدة البيانات" />
                </Field>
              </div>
            )}
          </div>

          {/* Pending Pairings */}
          {pendingPairings.data && pendingPairings.data.length > 0 && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
              <h2 className="mb-3 text-md font-black text-blue-900">طلبات الربط المعلقة (Pending Pairings)</h2>
              <div className="space-y-2">
                {pendingPairings.data.map((pairing) => (
                  <div key={pairing.pairingId} className="flex items-center justify-between rounded-md border border-blue-200 bg-white p-3">
                    <div>
                      <div className="text-sm font-black text-slate-900">{pairing.deviceName}</div>
                      <div className="text-xs text-slate-500">ID: {pairing.pairingId} • تنتهي: {pairing.expiresAt}</div>
                      {"code" in pairing && pairing.code && (
                        <div className="mt-1 text-lg font-mono font-black text-blue-700 tracking-widest">
                          رمز الربط: {pairing.code}
                        </div>
                      )}
                    </div>
                    <Button type="button" variant="secondary" onClick={() => cancelPairing.mutate(pairing.pairingId)}>
                      إلغاء الطلب
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Device Management */}
          <div className="rounded-lg border border-line bg-white p-4">
            <h2 className="mb-4 text-lg font-black">إدارة الأجهزة المتصلة والموثوقة (Device Management)</h2>
            {devices.isLoading && <div className="text-sm font-semibold text-slate-500">جاري تحميل قائمة الأجهزة...</div>}
            {devices.data?.length === 0 && (
              <div className="text-sm font-semibold text-slate-500">لا توجد أجهزة موثوقة مرابطة بالسيرفر بعد.</div>
            )}
            <div className="space-y-2">
              {devices.data?.map((device) => (
                <div key={device.deviceId} className="flex items-center justify-between rounded-md border border-slate-200 p-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Wifi size={15} className="text-emerald-600" />
                      <span className="text-sm font-black text-slate-900">{device.deviceName}</span>
                      {device.status === "TRUSTED" && <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">موثوق</span>}
                      {device.status === "BLOCKED" && <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800">محظور</span>}
                      {device.status === "UNTRUSTED" && <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">غير موثوق</span>}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      ID: <span className="font-mono">{device.deviceId.slice(0, 12)}...</span> • آخر IP: {device.lastIp || "-"} • آخر اتصال: {device.lastConnectedAt || "-"}
                    </div>
                    {device.lastUsername && <div className="text-xs font-bold text-slate-700">آخر مستخدم: {device.lastUsername}</div>}
                  </div>
                  <div className="flex gap-2">
                    {device.status === "TRUSTED" && (
                      <Button type="button" variant="danger" onClick={() => blockDevice.mutate(device.deviceId)}>
                        <Ban size={14} />
                        حظر
                      </Button>
                    )}
                    {device.status === "TRUSTED" && (
                      <Button type="button" variant="secondary" onClick={() => untrustDevice.mutate(device.deviceId)}>
                        <Trash2 size={14} />
                        إلغاء الثقة
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
