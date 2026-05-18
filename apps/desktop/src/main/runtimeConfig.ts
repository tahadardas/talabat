import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type RuntimeMode = "UNSET" | "LOCAL" | "SERVER" | "CLIENT";

export interface RuntimeConfig {
  mode: RuntimeMode;
  serverPort: number;
  remoteUrl: string;
}

const defaultRuntimeConfig: RuntimeConfig = {
  mode: "UNSET",
  serverPort: 3838,
  remoteUrl: ""
};

export class RuntimeConfigStore {
  private readonly filePath: string;

  public constructor(userDataPath: string) {
    this.filePath = join(userDataPath, "runtime-config.json");
  }

  public getConfig(): RuntimeConfig {
    if (!existsSync(this.filePath)) {
      return { ...defaultRuntimeConfig };
    }

    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<RuntimeConfig>;
      return {
        mode: this.normalizeMode(parsed.mode),
        serverPort: this.normalizePort(parsed.serverPort),
        remoteUrl: typeof parsed.remoteUrl === "string" ? parsed.remoteUrl : ""
      };
    } catch {
      return { ...defaultRuntimeConfig };
    }
  }

  public saveConfig(config: Partial<RuntimeConfig>): RuntimeConfig {
    const current = this.getConfig();
    const next: RuntimeConfig = {
      mode: this.normalizeMode(config.mode ?? current.mode),
      serverPort: this.normalizePort(config.serverPort ?? current.serverPort),
      remoteUrl: typeof config.remoteUrl === "string" ? config.remoteUrl.trim() : current.remoteUrl
    };

    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify(next, null, 2), "utf8");
    return next;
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
}
