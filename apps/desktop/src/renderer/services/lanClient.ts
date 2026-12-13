import {
  APP_VERSION,
  PROTOCOL_VERSION,
  SERVICE_NAME,
  DISCOVERY_PORT,
  DISCOVERY_REQUEST_MARKER,
  generateRequestId,
  getDefaultClientSettings,
  isClientVersionSupported,
  isProtocolCompatible,
  type LanClientSettings,
  type LanServerAnnouncement
} from "@ready-mix/shared";

// --- Centralized error messages ---
export const NETWORK_ERROR_MESSAGES: Record<string, string> & {
  readonly NETWORK_UNREACHABLE: string;
  readonly SESSION_EXPIRED: string;
  readonly PERMISSION_DENIED: string;
  readonly MAINTENANCE_MODE: string;
  readonly VERSION_INCOMPATIBLE: string;
  readonly CONFLICT: string;
  readonly SLOW_CONNECTION: string;
  readonly DEVICE_NOT_TRUSTED: string;
  readonly DEVICE_BLOCKED: string;
  readonly PAIRING_INVALID: string;
  readonly TOO_MANY_REQUESTS: string;
  readonly INVALID_LOGIN: string;
  readonly FORBIDDEN_CHANNEL: string;
  readonly UNKNOWN_CHANNEL: string;
  readonly DEFAULT: string;
} = {
  NETWORK_UNREACHABLE: "فشل الاتصال بالسيرفر. تحقق من الشبكة.",
  SESSION_EXPIRED: "انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى.",
  PERMISSION_DENIED: "ليس لديك صلاحية لتنفيذ هذه العملية.",
  MAINTENANCE_MODE: "النظام تحت الصيانة مؤقتًا.",
  VERSION_INCOMPATIBLE: "نسخة الكلاينت غير متوافقة مع السيرفر. يرجى تحديث البرنامج.",
  CONFLICT: "تم تعديل هذا السجل من جهاز آخر. يرجى تحديث البيانات قبل الحفظ.",
  SLOW_CONNECTION: "الاتصال بطيء. قد تستغرق العملية وقتًا أطول.",
  DEVICE_NOT_TRUSTED: "الجهاز غير موثوق. يرجى إعادة ربطه بالسيرفر.",
  DEVICE_BLOCKED: "تم حظر هذا الجهاز من قبل مدير النظام.",
  PAIRING_INVALID: "رمز الربط غير صحيح أو منتهي الصلاحية.",
  TOO_MANY_REQUESTS: "تم تجاوز الحد المسموح به من الطلبات. يرجى الانتظار دقيقة.",
  INVALID_LOGIN: "اسم المستخدم أو كلمة المرور غير صحيحة.",
  FORBIDDEN_CHANNEL: "غير مسموح بتنفيذ هذه العملية الحساسة عبر الشبكة.",
  UNKNOWN_CHANNEL: "قناة API غير مدعومة على سيرفر الشبكة الداخلية.",
  DEFAULT: "حدث خطأ غير متوقع في الاتصال بالسيرفر."
} as const;

export interface ApiEnvelope<T = unknown> {
  token?: string;
  deviceToken?: string;
  data?: T;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export const SLOW_REQUEST_THRESHOLD_MS = 800;
export const REMOTE_REQUEST_TIMEOUT_MS = 15000;

export interface LanClientOptions {
  deviceName: string;
}

export interface ServerHealthInfo {
  service: string;
  serverName: string;
  serverId: string;
  host: string;
  port: number;
  appVersion: string;
  protocolVersion: number;
  minimumClientVersion: string;
  maintenanceMode: boolean;
  appName: string;
  apiVersion: string;
}

export interface DiscoveredServer extends LanServerAnnouncement {
  lastSeenAt: number;
}

export type ConnectionStatus =
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING"
  | "SLOW"
  | "MAINTENANCE"
  | "VERSION_INCOMPATIBLE"
  | "DEVICE_NOT_PAIRED";

export interface ConnectionState {
  status: ConnectionStatus;
  server: DiscoveredServer | null;
  settings: LanClientSettings;
  lastConnectedAt: string | null;
  lastError: string | null;
  latencyMs: number | null;
}

type ConnectionStateListener = (state: ConnectionState) => void;

class LanResponseError extends Error {
  public constructor(
    message: string,
    public readonly code: string
  ) {
    super(message);
    this.name = "LanResponseError";
  }
}


/**
 * Universal LAN request helper.
 * When running in Electron with IPC lanHttp, delegates to the main process worker pool
 * to completely bypass Chromium Private Network Access (PNA) sandboxing and run multi-threaded.
 * Falls back to standard fetch in testing or headless environments.
 */
async function lanRequest<T = any>(
  url: string,
  options: { method?: "GET" | "POST"; body?: any; timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  if (typeof window !== "undefined" && window.readyMixApi?.lanHttp?.request) {
    const res = await window.readyMixApi.lanHttp.request<T>(url, options);
    if (!res.ok && res.status === 0) {
      throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    }
    return res;
  }

  // Standard fetch for tests or browser environments
  const res = await fetch(url, {
    method: options.method || "GET",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal
  });

  let parsed: any;
  try {
    parsed = await res.json();
  } catch {
    parsed = await res.text();
  }
  return {
    ok: res.ok,
    status: res.status,
    data: parsed
  };
}

export class LanClient {
  private settings: LanClientSettings;
  private server: DiscoveredServer | null = null;
  private status: ConnectionStatus = "DISCONNECTED";
  private lastConnectedAt: string | null = null;
  private lastError: string | null = null;
  private latencyMs: number | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private isReconnecting = false;
  private isWakingUp = false;
  private wakeRecoveryPromise: Promise<void> | null = null;
  private heartbeatInterval: ReturnType<typeof setInterval> | null = null;
  private unsubscribePowerChange: (() => void) | null = null;
  private connectPromise: Promise<void> | null = null;
  private readonly listeners = new Set<ConnectionStateListener>();

  public constructor(initialSettings: LanClientSettings) {
    this.settings = { ...initialSettings };
    this.initPowerAndHeartbeatListeners();
  }

  private initPowerAndHeartbeatListeners(): void {
    if (typeof window === "undefined") return;

    if (window.readyMixApi?.system?.onPowerChange) {
      this.unsubscribePowerChange = window.readyMixApi.system.onPowerChange((event) => {
        if (event === "suspend") {
          this.handleSystemSuspend();
        } else if (event === "resume") {
          this.handleSystemWake("powerMonitor");
        }
      });
    }

    const onOnline = () => this.handleNetworkOnline();
    const onOffline = () => this.handleNetworkOffline();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // Heartbeat sleep detection for all environments
    if (typeof process === "undefined" || process.env?.NODE_ENV !== "test") {
      let lastHeartbeat = Date.now();
      this.heartbeatInterval = setInterval(() => {
        const now = Date.now();
        const diff = now - lastHeartbeat;
        lastHeartbeat = now;
        if (diff > 4000) {
          this.handleSystemWake("heartbeat");
        }
      }, 1000);
    }
  }

  public handleSystemSuspend(): void {
    this.stopReconnect();
  }

  public handleSystemWake(source = "unknown"): void {
    if (!this.settings.serverHost) return;

    this.stopReconnect();
    this.reconnectAttempts = 0;
    this.isWakingUp = true;
    this.lastError = null;
    this.status = "RECONNECTING";
    this.notifyStateChanged();

    this.triggerWakeRecovery();
  }

  public triggerWakeRecovery(): void {
    if (this.wakeRecoveryPromise) return;

    this.wakeRecoveryPromise = (async () => {
      try {
        // Grace period for network interface initialization
        await new Promise((r) => setTimeout(r, 1200));

        // Attempt reconnection up to 3 times with progressive backoff
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await this.refreshConnectionState();
            if (this.status === "CONNECTED" || this.status === "MAINTENANCE") {
              return;
            }
          } catch {
            await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          }
        }

        // If direct IP fails, attempt discovery in case the server's IP changed on DHCP wake-up
        if (this.settings.serverId || this.settings.serverName) {
          try {
            const discovered = await this.discoverServers(["lastKnown", "udp"]);
            const match = discovered.find(
              (s) =>
                (this.settings.serverId && s.serverId === this.settings.serverId) ||
                (this.settings.serverName && s.serverName === this.settings.serverName)
            );
            if (match && (match.host !== this.settings.serverHost || match.port !== this.settings.serverPort)) {
              this.updateSettings({ serverHost: match.host, serverPort: match.port });
              await this.refreshConnectionState();
            }
          } catch {}
        }
      } finally {
        this.isWakingUp = false;
        this.wakeRecoveryPromise = null;
        if (this.status !== "CONNECTED" && this.status !== "MAINTENANCE") {
          this.scheduleReconnect();
        }
      }
    })();
  }

  public handleNetworkOnline(): void {
    this.stopReconnect();
    this.reconnectAttempts = 0;
    void this.refreshConnectionState();
  }

  public handleNetworkOffline(): void {
    this.status = "RECONNECTING";
    this.lastError = NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE;
    this.notifyStateChanged();
  }

  public destroy(): void {
    this.stopReconnect();
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.unsubscribePowerChange) {
      this.unsubscribePowerChange();
      this.unsubscribePowerChange = null;
    }
    this.listeners.clear();
  }

  public getState(): ConnectionState {
    return {
      status: this.status,
      server: this.server,
      settings: { ...this.settings },
      lastConnectedAt: this.lastConnectedAt,
      lastError: this.lastError,
      latencyMs: this.latencyMs
    };
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getSettings(): LanClientSettings {
    return { ...this.settings };
  }

  public getServer(): DiscoveredServer | null {
    return this.server ? { ...this.server } : null;
  }

  public subscribe(listener: ConnectionStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  public updateSettings(settings: Partial<LanClientSettings>): void {
    this.settings = { ...this.settings, ...settings };
    this.notifyStateChanged();
  }

  public resetConnection(): void {
    this.stopReconnect();
    this.status = "DISCONNECTED";
    this.server = null;
    this.lastError = null;
    this.latencyMs = null;
    this.notifyStateChanged();
  }

  public stopReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.isReconnecting = false;
  }

  /**
   * Test connection to a server with health check and compatibility check.
    * Returns the server health info if compatible, throws an error otherwise.
    */
   public async testConnection(host: string, port: number, timeoutMs = 5000): Promise<ServerHealthInfo> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const start = Date.now();

    try {
      const res = await lanRequest<ServerHealthInfo>(`http://${host}:${port}/api/health`, {
        method: "GET",
        signal: controller.signal
      });

      if (!res.ok || !res.data) {
        throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
      }

      const data = res.data;
      this.latencyMs = Date.now() - start;

      if (!isProtocolCompatible(data.protocolVersion)) {
        this.status = "VERSION_INCOMPATIBLE";
        throw new Error(NETWORK_ERROR_MESSAGES.VERSION_INCOMPATIBLE);
      }
      if (!isClientVersionSupported(APP_VERSION, data.minimumClientVersion)) {
        this.status = "VERSION_INCOMPATIBLE";
        throw new Error(NETWORK_ERROR_MESSAGES.VERSION_INCOMPATIBLE);
      }
      return data;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("فشل")) {
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
      }
      if (error instanceof Error && Object.values(NETWORK_ERROR_MESSAGES).includes(error.message)) {
        throw error;
      }
      throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    } finally {
      clearTimeout(timeout);
    }
  }

   public async testAuthenticatedConnection(
    host: string,
    port: number,
    deviceToken: string,
    timeoutMs = 5000
  ): Promise<{ reachable: boolean; trusted: boolean; maintenanceMode: boolean; serverId: string; serverName: string }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await lanRequest<any>(
        `http://${host}:${port}/api/client/health`,
        {
          method: "POST",
          body: {
            deviceToken,
            deviceId: this.settings.deviceId,
            clientVersion: APP_VERSION,
            protocolVersion: PROTOCOL_VERSION
          },
          signal: controller.signal,
          timeoutMs
        }
      );

      if (!res.ok) {
        const errData = res.data as ApiFailure | undefined;
        if (errData?.error?.code === "DEVICE_NOT_TRUSTED") {
          this.status = "DEVICE_NOT_PAIRED";
          throw new Error(NETWORK_ERROR_MESSAGES.DEVICE_NOT_TRUSTED);
        }
        if (errData?.error?.code === "DEVICE_BLOCKED") {
          this.status = "DEVICE_NOT_PAIRED";
          throw new Error(NETWORK_ERROR_MESSAGES.DEVICE_BLOCKED);
        }
        if (errData?.error?.code === "VERSION_INCOMPATIBLE") {
          this.status = "VERSION_INCOMPATIBLE";
          throw new Error(NETWORK_ERROR_MESSAGES.VERSION_INCOMPATIBLE);
        }
        throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
      }

      const data = res.data as { ok: true; data: { reachable: boolean; trusted: boolean; maintenanceMode: boolean; serverId: string; serverName: string; appVersion: string; protocolVersion: number; minimumClientVersion: string; serverTime: string } };
      if (data.data.maintenanceMode) {
        this.status = "MAINTENANCE";
      } else {
        this.status = "CONNECTED";
      }
      this.lastConnectedAt = new Date().toISOString();
      this.lastError = null;
      this.reconnectAttempts = 0;
      this.stopReconnect();
      this.server = {
        service: SERVICE_NAME,
        serverName: data.data.serverName,
        serverId: data.data.serverId,
        host,
        port,
        version: data.data.appVersion,
        protocolVersion: data.data.protocolVersion,
        minimumClientVersion: data.data.minimumClientVersion,
        maintenanceMode: data.data.maintenanceMode,
        lastSeenAt: Date.now()
      };
      this.notifyStateChanged();
      return data.data;
    } catch (error) {
      if (error instanceof Error && Object.values(NETWORK_ERROR_MESSAGES).includes(error.message)) {
        this.lastError = error.message ?? null;
        this.notifyStateChanged();
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        this.lastError = NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE;
        this.notifyStateChanged();
        throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
      }
      this.lastError = NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE;
      this.notifyStateChanged();
      throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Discover servers using the specified method:
   * 1. Last known server
   * 2. UDP broadcast discovery
   * 3. (mDNS would be wired later if needed)
   */
  public async discoverServers(methods: Array<"lastKnown" | "udp" | "mdns"> = ["lastKnown", "udp"]): Promise<DiscoveredServer[]> {
    const results: DiscoveredServer[] = [];

    // 1. Last known server
    if (methods.includes("lastKnown") && this.settings.serverHost && this.settings.serverPort) {
      try {
        const health = await this.testConnection(this.settings.serverHost, this.settings.serverPort, 3000);
        results.push({
          service: SERVICE_NAME,
          serverName: health.serverName,
          serverId: health.serverId,
          host: this.settings.serverHost,
          port: this.settings.serverPort,
          version: health.appVersion,
          protocolVersion: health.protocolVersion,
          minimumClientVersion: health.minimumClientVersion,
          maintenanceMode: health.maintenanceMode,
          lastSeenAt: Date.now()
        });
      } catch {
        // Fall through to UDP discovery
      }
    }

    // 2. UDP broadcast discovery
    if (methods.includes("udp")) {
      try {
        const udpResults = await this.udpDiscover();
        for (const r of udpResults) {
          if (!results.some(existing => existing.host === r.host && existing.port === r.port)) {
            results.push(r);
          }
        }
      } catch {
        // Ignore UDP failures
      }
    }

    // 3. Multi-threaded Parallel Subnet Scan (high-speed fallback across worker threads)
    if (typeof window !== "undefined" && window.readyMixApi?.lanHttp?.parallelScan) {
      try {
        const scanned = await window.readyMixApi.lanHttp.parallelScan(this.settings.serverPort || 3838);
        for (const s of scanned) {
          if (!results.some(r => r.host === s.host && r.port === s.port)) {
            results.push({
              service: SERVICE_NAME,
              serverName: s.serverName,
              serverId: s.serverId,
              host: s.host,
              port: s.port,
              version: s.version,
              protocolVersion: s.protocolVersion,
              minimumClientVersion: "0.1.0",
              maintenanceMode: false,
              lastSeenAt: Date.now()
            });
          }
        }
      } catch {
        // Ignore scan failures
      }
    }

    return results;
  }

  /**
   * UDP broadcast discovery via main process
   */
  private async udpDiscover(timeoutMs = 2500): Promise<DiscoveredServer[]> {
    try {
      const results = await window.readyMixApi.lanDiscover.discover();
      return results.map((r) => ({
        service: r.service,
        serverName: r.serverName,
        serverId: r.serverId,
        host: r.host,
        port: r.port,
        version: r.version,
        protocolVersion: r.protocolVersion,
        minimumClientVersion: r.minimumClientVersion,
        maintenanceMode: r.maintenanceMode,
        lastSeenAt: Date.now()
      }));
    } catch {
      return [];
    }
  }

  /**
   * Request a pairing code from the server
   */
  public async requestPairing(host: string, port: number, deviceName: string): Promise<{ pairingId: string; serverName: string; expiresAt: string }> {
    const res = await lanRequest<{ ok: boolean; data?: { pairingId: string; serverName: string; expiresAt: string }; error?: { code: string; message: string } }>(
      `http://${host}:${port}/api/pair/request`,
      {
        method: "POST",
        body: {
          deviceName,
          clientVersion: APP_VERSION,
          protocolVersion: PROTOCOL_VERSION
        },
        timeoutMs: 8000
      }
    );

    if (!res.ok || !res.data || !res.data.ok || !res.data.data) {
      const err = res.data?.error;
      const code = err?.code ?? "";
      throw new Error(NETWORK_ERROR_MESSAGES[code] ?? err?.message ?? NETWORK_ERROR_MESSAGES.DEFAULT);
    }

    return res.data.data;
  }

  /**
   * Verify pairing code to register this device as trusted
   */
  public async pairWithServer(
    host: string,
    port: number,
    pairingId: string,
    pairingCode: string,
    deviceId: string,
    deviceName: string
  ): Promise<LanPeerIdentityResult> {
    const res = await lanRequest<{ ok: boolean; data?: LanPeerIdentityResult; error?: { code: string; message: string } }>(
      `http://${host}:${port}/api/pair/verify`,
      {
        method: "POST",
        body: {
          pairingId,
          code: pairingCode,
          deviceId,
          deviceName,
          clientVersion: APP_VERSION,
          protocolVersion: PROTOCOL_VERSION
        },
        timeoutMs: 8000
      }
    );

    if (!res.ok || !res.data || !res.data.ok || !res.data.data) {
      const err = res.data?.error;
      const code = err?.code ?? "";
      throw new Error(NETWORK_ERROR_MESSAGES[code] ?? err?.message ?? NETWORK_ERROR_MESSAGES.DEFAULT);
    }

    return res.data.data;
  }

  /**
   * Login against the server, sending device token for device verification
   */
  public async login(host: string, port: number, deviceToken: string, deviceId: string, username: string, password: string): Promise<{ token: string; user: unknown }> {
    this.updateSettings({ serverHost: host, serverPort: port, deviceToken, deviceId });
    return this.invoke<{ token: string; user: unknown }, { username: string; password: string }>(
      "auth.login",
      undefined,
      { username, password }
    );
  }

  /**
   * Invoke a channel on the server (all operations go through the server)
   */
  public async invoke<TOutput = unknown, TInput = unknown>(
    channel: string,
    token?: string,
    data?: TInput,
    requestId?: string
  ): Promise<TOutput> {
    const { serverHost, serverPort, deviceToken } = this.settings;
    if (!serverHost || !serverPort || !deviceToken) {
      this.markNetworkFailure(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
      throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    }

    // If currently recovering from sleep/wake, wait up to 4s for network and server to settle
    if (this.isWakingUp && this.wakeRecoveryPromise) {
      await Promise.race([
        this.wakeRecoveryPromise,
        new Promise((resolve) => setTimeout(resolve, 4000))
      ]);
    }

    let lastError: unknown;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await this.ensureConnected();

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), REMOTE_REQUEST_TIMEOUT_MS);
        const startedAt = performance.now();

        try {
          const res = await lanRequest<ApiResponse<TOutput>>(
            `http://${this.settings.serverHost}:${this.settings.serverPort}/api/invoke`,
            {
              method: "POST",
              body: {
                channel,
                token,
                data,
                requestId: requestId ?? generateRequestId(),
                deviceToken: this.settings.deviceToken,
                deviceId: this.settings.deviceId,
                clientVersion: APP_VERSION,
                protocolVersion: PROTOCOL_VERSION
              },
              signal: controller.signal,
              timeoutMs: REMOTE_REQUEST_TIMEOUT_MS
            }
          );

          const elapsedMs = Math.max(0, Math.round(performance.now() - startedAt));
          const evaluateSlow = channel !== "auth.login";

          if (!res.ok) {
            const failure = res.data && !res.data.ok ? (res.data as ApiFailure) : null;
            const code = failure ? failure.error.code : res.status === 429 ? "TOO_MANY_REQUESTS" : "HTTP_ERROR";
            const serverMessage = failure ? failure.error.message : NETWORK_ERROR_MESSAGES.DEFAULT;
            this.markServerResponse(elapsedMs, code, evaluateSlow);
            throw new LanResponseError(NETWORK_ERROR_MESSAGES[code] ?? serverMessage, code);
          }

          const result = res.data;
          if (!result || !result.ok) {
            const failure = result as ApiFailure | null;
            const code = failure?.error?.code ?? "INVALID_RESPONSE";
            const message = failure?.error?.message ?? NETWORK_ERROR_MESSAGES.DEFAULT;
            this.markServerResponse(elapsedMs, code, evaluateSlow);
            throw new LanResponseError(NETWORK_ERROR_MESSAGES[code] ?? message, code);
          }

          this.markServerResponse(elapsedMs, undefined, evaluateSlow);
          return result.data;
        } finally {
          clearTimeout(timeout);
        }
      } catch (error) {
        lastError = error;

        // Never retry business/application logic errors (validation, auth, business rules)
        if (error instanceof LanResponseError) {
          throw error;
        }

        // Only retry once on transient network glitch or waking from sleep
        if (attempt === 0) {
          const delay = typeof process !== "undefined" && process.env?.NODE_ENV === "test" ? 10 : 800;
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
      }
    }

    if (lastError instanceof LanResponseError) {
      throw lastError;
    }
    if (lastError instanceof Error && lastError.name === "AbortError") {
      this.markNetworkFailure(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
      throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    }
    this.markNetworkFailure(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
  }

  /**
   * Check server health and set connection state
   */
  public async refreshConnectionState(): Promise<ConnectionState> {
    if (!this.settings.serverHost || !this.settings.serverPort) {
      this.status = "DISCONNECTED";
      this.notifyStateChanged();
      return this.getState();
    }

    if (this.status === "DISCONNECTED") {
      this.status = "CONNECTING";
      this.notifyStateChanged();
    }

    try {
      if (this.settings.deviceToken) {
        await this.testAuthenticatedConnection(this.settings.serverHost, this.settings.serverPort, this.settings.deviceToken, 5000);
        return this.getState();
      }

      const health = await this.testConnection(this.settings.serverHost, this.settings.serverPort, 5000);
      this.server = {
        service: health.service,
        serverName: health.serverName,
        serverId: health.serverId,
        host: health.host,
        port: health.port,
        version: health.appVersion,
        protocolVersion: health.protocolVersion,
        minimumClientVersion: health.minimumClientVersion,
        maintenanceMode: health.maintenanceMode,
        lastSeenAt: Date.now()
      };
      if (health.maintenanceMode) {
        this.status = "MAINTENANCE";
      } else {
        this.status = "CONNECTED";
      }
      this.lastConnectedAt = new Date().toISOString();
      this.lastError = null;
      this.reconnectAttempts = 0;
      this.stopReconnect();
      this.notifyStateChanged();
    } catch (error) {
      this.lastError = (error as Error).message ?? null;
      const failureStatus = this.getStatus();
      if (failureStatus === "VERSION_INCOMPATIBLE" || failureStatus === "DEVICE_NOT_PAIRED") {
        this.stopReconnect();
        this.notifyStateChanged();
      } else {
        this.scheduleReconnect();
      }
    }

    return this.getState();
  }

  /**
   * Auto-reconnect with exponential backoff
   */
  private scheduleReconnect(): void {
    if (this.isReconnecting) return;
    this.isReconnecting = true;
    this.status = "RECONNECTING";
    this.notifyStateChanged();

    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = setTimeout(async () => {
      this.isReconnecting = false;
      await this.refreshConnectionState();
    }, delay);
  }

  public async getServerStatus(): Promise<ServerHealthInfo | null> {
    if (!this.settings.serverHost || !this.settings.serverPort) return null;
    try {
      return await this.testConnection(this.settings.serverHost, this.settings.serverPort, 5000);
    } catch {
      return null;
    }
  }

  public async getCurrentUser(token: string): Promise<unknown> {
    if (!this.settings.serverHost || !this.settings.deviceToken) {
      throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    }
    return this.invoke("auth.me", token);
  }

  public async logout(): Promise<void> {
    this.stopReconnect();
    this.status = "DISCONNECTED";
    this.notifyStateChanged();
  }

  /**
   * Establishes the trusted-device session before the first business request.
   * Pairing and app startup can configure the transport while the in-memory
   * connection state is still DISCONNECTED; the first login must not be
   * rejected locally in that short window.
   */
  private async ensureConnected(): Promise<void> {
    if (this.status === "CONNECTED" || this.status === "MAINTENANCE" || this.status === "SLOW") {
      return;
    }

    const { serverHost, serverPort, deviceToken } = this.settings;
    if (!serverHost || !serverPort || !deviceToken) {
      throw new Error(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    }

    if (!this.connectPromise) {
      this.status = "CONNECTING";
      this.lastError = null;
      this.notifyStateChanged();
      this.connectPromise = this.testAuthenticatedConnection(serverHost, serverPort, deviceToken, 5000)
        .then(() => undefined)
        .finally(() => {
          this.connectPromise = null;
        });
    }

    await this.connectPromise;
  }

  private markServerResponse(elapsedMs: number, code?: string, evaluateSlow = true): void {
    this.stopReconnect();
    this.reconnectAttempts = 0;
    this.lastConnectedAt = new Date().toISOString();
    this.lastError = null;
    this.latencyMs = elapsedMs;

    if (code === "DEVICE_NOT_TRUSTED" || code === "DEVICE_BLOCKED") {
      this.status = "DEVICE_NOT_PAIRED";
    } else if (code === "MAINTENANCE_MODE") {
      this.status = "MAINTENANCE";
    } else if (code === "VERSION_INCOMPATIBLE") {
      this.status = "VERSION_INCOMPATIBLE";
    } else {
      this.status = evaluateSlow && elapsedMs >= SLOW_REQUEST_THRESHOLD_MS ? "SLOW" : "CONNECTED";
    }
    this.notifyStateChanged();
  }

  private markNetworkFailure(message: string): void {
    this.lastError = message;
    this.scheduleReconnect();
  }

  private notifyStateChanged(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }
}

export interface LanPeerIdentityResult {
  deviceId: string;
  deviceToken: string;
  serverId: string;
  serverName: string;
  protocolVersion: number;
  minimumClientVersion: string;
}

let sharedLanClient: LanClient | null = null;

export function getSharedLanClient(): LanClient {
  if (!sharedLanClient) {
    sharedLanClient = createLanClient();
  }
  return sharedLanClient;
}

export function resetSharedLanClient(): void {
  sharedLanClient = null;
}

export function createLanClient(initialSettings?: Partial<LanClientSettings>): LanClient {
  const settings = { ...getDefaultClientSettings(), ...initialSettings };
  return new LanClient(settings);
}
