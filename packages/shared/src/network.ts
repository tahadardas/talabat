export const APP_VERSION = "1.0.0";
export const PROTOCOL_VERSION = 1;
export const MINIMUM_CLIENT_VERSION = "1.0.0";
export const SERVICE_NAME = "talabat";
export const SERVICE_DNS_NAME = "_talabat._tcp.local";
export const DISCOVERY_PORT = 4000;
export const DISCOVERY_MULTICAST_GROUP = "239.255.80.80";
export const DISCOVERY_REQUEST_MARKER = "TALABAT_DISCOVER_V1";
export const DISCOVERY_RESPONSE_MARKER = "TALABAT_ANNOUNCE_V1";
export const PAIRING_CODE_TTL_MS = 5 * 60 * 1000;
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_SERVER_PORT = 3838;

export interface LanServerAnnouncement {
  service: string;
  serverName: string;
  serverId: string;
  host: string;
  port: number;
  version: string;
  protocolVersion: number;
  minimumClientVersion: string;
  maintenanceMode: boolean;
}

export interface LanPairingRequest {
  pairingId: string;
  serverId: string;
  serverName: string;
  requestedAt: string;
  expiresAt: string;
  deviceName: string;
}

export interface LanDeviceView {
  deviceId: string;
  deviceName: string;
  lastIp: string | null;
  lastConnectedAt: string | null;
  status: "TRUSTED" | "BLOCKED" | "UNTRUSTED";
  lastUserId: string | null;
  lastUsername: string | null;
  clientVersion: string | null;
  protocolVersion: number | null;
  trustedAt: string | null;
}

export interface LanMaintenanceState {
  maintenanceMode: boolean;
  reason: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface LanConnectionState {
  mode: "LOCAL" | "SERVER" | "CLIENT" | "UNSET";
  status:
    | "DISCONNECTED"
    | "CONNECTING"
    | "CONNECTED"
    | "RECONNECTING"
    | "SLOW"
    | "MAINTENANCE"
    | "VERSION_INCOMPATIBLE"
    | "DEVICE_NOT_PAIRED";
  serverId: string | null;
  serverName: string | null;
  serverHost: string | null;
  serverPort: number | null;
  deviceId: string | null;
  deviceName: string | null;
  protocolVersion: number | null;
  minimumClientVersion: string | null;
  lastConnectedAt: string | null;
  lastError: string | null;
  latencyMs: number | null;
  serverVersion: string | null;
}

export interface LanPeerIdentity {
  deviceId: string;
  deviceName: string;
  deviceToken: string;
  serverId: string;
  serverName: string;
  protocolVersion: number;
}

export interface LanClientSettings {
  serverHost: string;
  serverPort: number;
  serverId: string;
  serverName: string;
  deviceId: string;
  deviceName: string;
  deviceToken: string;
  lastConnectedAt: string | null;
  protocolVersion: number;
}

export function isProtocolCompatible(protocolVersion: unknown): boolean {
  return protocolVersion === PROTOCOL_VERSION;
}

export function isClientVersionSupported(clientVersion: unknown, minimumClientVersion: unknown): boolean {
  if (typeof clientVersion !== "string" || typeof minimumClientVersion !== "string") {
    return false;
  }
  return compareVersions(clientVersion, minimumClientVersion) >= 0;
}

export function compareVersions(a: string, b: string): number {
  const normalize = (value: string): number[] =>
    value
      .split(".")
      .map((part) => {
        const match = part.match(/\d+/);
        return match ? Number.parseInt(match[0], 10) : 0;
      });
  const left = normalize(a);
  const right = normalize(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

export function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function generateDeviceId(): string {
  const digits = "0123456789abcdef";
  let result = "";
  for (let i = 0; i < 32; i++) {
    result += digits[Math.floor(Math.random() * digits.length)];
  }
  return result;
}

export function getDefaultClientSettings(): LanClientSettings {
  return {
    serverHost: "",
    serverPort: DEFAULT_SERVER_PORT,
    serverId: "",
    serverName: "",
    deviceId: generateDeviceId(),
    deviceName: "جهاز غير مسمى",
    deviceToken: "",
    lastConnectedAt: null,
    protocolVersion: PROTOCOL_VERSION
  };
}

export function toLanEnvironment(settings: LanClientSettings): Record<string, string> {
  return {
    mode: "CLIENT",
    serverHost: settings.serverHost,
    serverPort: String(settings.serverPort),
    serverId: settings.serverId,
    serverName: settings.serverName,
    deviceId: settings.deviceId,
    deviceName: settings.deviceName,
    lastConnectedAt: settings.lastConnectedAt ?? "",
    protocolVersion: String(settings.protocolVersion)
  };
}