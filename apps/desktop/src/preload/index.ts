import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

export interface ApiEnvelope<T = unknown> {
  token?: string;
  data?: T;
  requestId?: string;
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

export interface PairingRequestNotification {
  pairingId: string;
  deviceName: string;
  requestedIp: string | null;
  clientVersion: string | null;
  expiresAt: string;
}

const api = {
  invoke<TOutput, TInput = unknown>(channel: string, envelope: ApiEnvelope<TInput> = {}): Promise<ApiResponse<TOutput>> {
    return ipcRenderer.invoke(channel, envelope) as Promise<ApiResponse<TOutput>>;
  },
  pairing: {
    onRequested(callback: (request: PairingRequestNotification) => void): () => void {
      const listener = (_event: IpcRendererEvent, request: PairingRequestNotification): void => callback(request);
      ipcRenderer.on("pairing.requested", listener);
      return () => {
        ipcRenderer.removeListener("pairing.requested", listener);
      };
    }
  },
  lanDiscover: {
    discover(): Promise<Array<{ service: string; serverName: string; serverId: string; host: string; port: number; version: string; protocolVersion: number; minimumClientVersion: string; maintenanceMode: boolean }>> {
      return ipcRenderer.invoke("lan.discover") as Promise<Array<{ service: string; serverName: string; serverId: string; host: string; port: number; version: string; protocolVersion: number; minimumClientVersion: string; maintenanceMode: boolean }>>;
    }
  },
  system: {
    onPowerChange(callback: (event: "suspend" | "resume") => void): () => void {
      const listener = (_event: IpcRendererEvent, powerEvent: "suspend" | "resume"): void => callback(powerEvent);
      ipcRenderer.on("system.powerChange", listener);
      return () => {
        ipcRenderer.removeListener("system.powerChange", listener);
      };
    }
  },
  // High-performance Native Main-Process Multi-Threaded LAN HTTP Transport
  lanHttp: {
    async request<T = any>(url: string, options?: { method?: string; body?: any; timeoutMs?: number }): Promise<{ ok: boolean; status: number; data: T; error?: string; durationMs: number }> {
      const method = (options?.method || "GET").toUpperCase();
      const channel = method === "POST" ? "lan.httpPost" : "lan.httpGet";
      const payload = method === "POST"
        ? { url, body: options?.body, timeoutMs: options?.timeoutMs }
        : { url, timeoutMs: options?.timeoutMs };
      const res = (await ipcRenderer.invoke(channel, { data: payload })) as ApiResponse<any>;
      if (!res.ok) {
        return { ok: false, status: 0, error: res.error.message, durationMs: 0, data: null as any };
      }
      return res.data;
    },
    async post<TInput = unknown, TOutput = unknown>(url: string, body: TInput, timeoutMs?: number): Promise<TOutput> {
      const res = (await ipcRenderer.invoke("lan.httpPost", { data: { url, body, timeoutMs } })) as ApiResponse<any>;
      if (!res.ok) {
        throw new Error(res.error.message);
      }
      if (!res.data.ok) {
        throw new Error(res.data.error || `HTTP error ${res.data.status}`);
      }
      return res.data.data as TOutput;
    },
    async get<TOutput = unknown>(url: string, timeoutMs?: number): Promise<TOutput> {
      const res = (await ipcRenderer.invoke("lan.httpGet", { data: { url, timeoutMs } })) as ApiResponse<any>;
      if (!res.ok) {
        throw new Error(res.error.message);
      }
      if (!res.data.ok) {
        throw new Error(res.data.error || `HTTP error ${res.data.status}`);
      }
      return res.data.data as TOutput;
    },
    async parallelScan(port?: number): Promise<Array<{ host: string; port: number; serverName: string; serverId: string; version: string; protocolVersion: number }>> {
      const res = (await ipcRenderer.invoke("lan.parallelScan", { data: { port } })) as ApiResponse<any>;
      return res.ok && Array.isArray(res.data) ? res.data : [];
    },
    async getWindowsProfile(): Promise<{ isPrivate: boolean; profiles: any[]; firewallConfigured: boolean; message: string }> {
      const res = (await ipcRenderer.invoke("network.getWindowsProfile", {})) as ApiResponse<any>;
      return res.ok ? res.data : { isPrivate: true, profiles: [], firewallConfigured: true, message: "" };
    },
    async fixWindowsProfile(port?: number): Promise<{ success: boolean; message: string; elevatedRequired?: boolean }> {
      const res = (await ipcRenderer.invoke("network.fixWindowsProfile", { data: { port } })) as ApiResponse<any>;
      return res.ok ? res.data : { success: false, message: res.error.message };
    }
  }
};

contextBridge.exposeInMainWorld("readyMixApi", api);

export type ReadyMixApi = typeof api;