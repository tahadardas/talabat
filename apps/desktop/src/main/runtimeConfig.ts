import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";

export type RuntimeMode = "UNSET" | "LOCAL" | "SERVER" | "CLIENT";

export interface ClientLanSettings {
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

export interface RuntimeConfig {
  mode: RuntimeMode;
  serverPort: number;
  remoteUrl: string;
  jwtSecret: string;
  allowedIps: string[];
  corsOrigin: string;
  serverId: string;
  serverName: string;
  client: ClientLanSettings;
  recoveryKey: string;
}

const defaultClientSettings: ClientLanSettings = {
  serverHost: "",
  serverPort: 3838,
  serverId: "",
  serverName: "",
  deviceId: "",
  deviceName: "جهاز غير مسمى",
  deviceToken: "",
  lastConnectedAt: null,
  protocolVersion: 1
};

export function defaultServerName(): string {
  const name = hostname().trim();
  return (name || "سيرفر الشبكة").slice(0, 80);
}

const defaultRuntimeConfig: RuntimeConfig = {
  mode: "UNSET",
  serverPort: 3838,
  remoteUrl: "",
  jwtSecret: "",
  allowedIps: [],
  corsOrigin: "*",
  serverId: "",
  serverName: defaultServerName(),
  client: { ...defaultClientSettings },
  recoveryKey: ""
};

export class RuntimeConfigStore {
  private readonly filePath: string;

  public constructor(userDataPath: string) {
    this.filePath = join(userDataPath, "runtime-config.json");
  }

  public getConfig(): RuntimeConfig {
    if (!existsSync(this.filePath)) {
      const initialConfig = this.createInitialConfig();
      this.writeConfig(initialConfig);
      return initialConfig;
    }

    try {
      const content = readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(content) as Partial<RuntimeConfig>;
      let updated = false;
      let jwtSecret = parsed.jwtSecret;
      if (!jwtSecret) {
        jwtSecret = randomBytes(32).toString("hex");
        updated = true;
      }
      const recoveryKey = typeof parsed.recoveryKey === "string" ? parsed.recoveryKey : "";
      let serverId = parsed.serverId;
      if (!serverId) {
        serverId = randomBytes(16).toString("hex");
        updated = true;
      }
      let serverName = typeof parsed.serverName === "string" ? parsed.serverName.trim() : "";
      if (!serverName) {
        serverName = defaultServerName();
        updated = true;
      }

      const normalizedClient = this.normalizeClientSettings(parsed.client);
      if (JSON.stringify(normalizedClient) !== JSON.stringify(parsed.client)) {
        updated = true;
      }

      const config: RuntimeConfig = {
        mode: this.normalizeMode(parsed.mode),
        serverPort: this.normalizePort(parsed.serverPort),
        remoteUrl: typeof parsed.remoteUrl === "string" ? parsed.remoteUrl : "",
        jwtSecret,
        allowedIps: Array.isArray(parsed.allowedIps) ? parsed.allowedIps : [],
        corsOrigin: typeof parsed.corsOrigin === "string" ? parsed.corsOrigin : "*",
        serverId,
        serverName,
        client: normalizedClient,
        recoveryKey
      };

      if (updated) {
        this.writeConfig(config);
      }
      return config;
    } catch {
      const initialConfig = this.createInitialConfig();
      this.writeConfig(initialConfig);
      return initialConfig;
    }
  }

  public saveConfig(config: Partial<RuntimeConfig>): RuntimeConfig {
    const current = this.getConfig();
    const next: RuntimeConfig = {
      mode: this.normalizeMode(config.mode ?? current.mode),
      serverPort: this.normalizePort(config.serverPort ?? current.serverPort),
      remoteUrl: typeof config.remoteUrl === "string" ? config.remoteUrl.trim() : current.remoteUrl,
      jwtSecret: config.jwtSecret ?? current.jwtSecret,
      allowedIps: config.allowedIps ?? current.allowedIps,
      corsOrigin: config.corsOrigin ?? current.corsOrigin,
      serverId: typeof config.serverId === "string" ? config.serverId : current.serverId,
      serverName:
        typeof config.serverName === "string" && config.serverName.trim()
          ? config.serverName.trim()
          : current.serverName || defaultServerName(),
      client: config.client ?? current.client,
      recoveryKey: typeof config.recoveryKey === "string" ? config.recoveryKey : current.recoveryKey
    };

    this.writeConfig(next);
    return next;
  }

  private createInitialConfig(): RuntimeConfig {
    return {
      ...defaultRuntimeConfig,
      jwtSecret: randomBytes(32).toString("hex"),
      serverId: randomBytes(16).toString("hex"),
      client: {
        ...defaultClientSettings,
        deviceId: randomBytes(16).toString("hex")
      }
    };
  }

  private writeConfig(config: RuntimeConfig): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(config, null, 2), "utf8");
  }

  private normalizeMode(mode: unknown): RuntimeMode {
    if (mode === "LOCAL" || mode === "SERVER" || mode === "CLIENT" || mode === "UNSET") {
      return mode;
    }
    return "UNSET";
  }

  private normalizePort(port: unknown): number {
    const numericPort = Number(port);
    if (Number.isInteger(numericPort) && numericPort >= 1024 && numericPort <= 65535) {
      return numericPort;
    }
    return defaultRuntimeConfig.serverPort;
  }

  private normalizeClientSettings(client: Partial<ClientLanSettings> | undefined): ClientLanSettings {
    if (!client || typeof client !== "object") {
      return { ...defaultClientSettings, deviceId: randomBytes(16).toString("hex") };
    }
    // Ensure stable deviceId
    let deviceId = typeof client.deviceId === "string" && client.deviceId ? client.deviceId : "";
    if (!deviceId) {
      deviceId = randomBytes(16).toString("hex");
    }
    return {
      serverHost: typeof client.serverHost === "string" ? client.serverHost : "",
      serverPort: this.normalizePort(client.serverPort),
      serverId: typeof client.serverId === "string" ? client.serverId : "",
      serverName: typeof client.serverName === "string" ? client.serverName : "",
      deviceId,
      deviceName: typeof client.deviceName === "string" ? client.deviceName : "جهاز غير مسمى",
      deviceToken: typeof client.deviceToken === "string" ? client.deviceToken : "",
      lastConnectedAt: typeof client.lastConnectedAt === "string" ? client.lastConnectedAt : null,
      protocolVersion: typeof client.protocolVersion === "number" ? client.protocolVersion : 1
    };
  }
}
