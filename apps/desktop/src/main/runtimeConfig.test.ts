import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeConfigStore, defaultServerName } from "./runtimeConfig";

describe("RuntimeConfigStore server identity", () => {
  let tempDir: string;
  let store: RuntimeConfigStore;

  beforeEach(() => {
    tempDir = join(tmpdir(), "runtime-config-test-" + Date.now());
    mkdirSync(tempDir, { recursive: true });
    store = new RuntimeConfigStore(tempDir);
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("generates a serverId on first load", () => {
    const _ = store.getConfig();
    const config = store.getConfig();
    expect(config.serverId).not.toBe("");
    expect(config.serverId).not.toBe("unknown-server");
    expect(config.serverId).toHaveLength(32);
  });

  it("defaults the server name to the machine hostname on first load", () => {
    const config = store.getConfig();
    expect(config.serverName).toBe(defaultServerName());
    expect(config.serverName.trim()).not.toBe("");
  });

  it("replaces an empty stored server name with the machine hostname and persists it", () => {
    const initial = store.getConfig();
    const configPath = join(tempDir, "runtime-config.json");
    writeFileSync(configPath, JSON.stringify({ ...initial, serverName: "   " }), "utf8");

    const repaired = store.getConfig();
    const persisted = JSON.parse(readFileSync(configPath, "utf8")) as { serverName: string };
    expect(repaired.serverName).toBe(defaultServerName());
    expect(persisted.serverName).toBe(repaired.serverName);
  });

  it("keeps a custom server name across restarts", () => {
    store.getConfig();
    store.saveConfig({ serverName: "سيرفر الخلاطة المركزي" });

    expect(new RuntimeConfigStore(tempDir).getConfig().serverName).toBe("سيرفر الخلاطة المركزي");
  });

  it("persists the client device identity on the first load", () => {
    const first = store.getConfig();
    const restartedStore = new RuntimeConfigStore(tempDir);
    const restarted = restartedStore.getConfig();

    expect(first.client.deviceId).toHaveLength(32);
    expect(restarted.client.deviceId).toBe(first.client.deviceId);
  });

  it("persists client mode and trusted-server credentials across restarts", () => {
    const initial = store.getConfig();
    store.saveConfig({
      mode: "CLIENT",
      remoteUrl: "http://192.168.1.15:3838",
      client: {
        ...initial.client,
        serverHost: "192.168.1.15",
        serverPort: 3838,
        serverId: "production-server",
        serverName: "السيرفر الرئيسي",
        deviceToken: "trusted-device-token",
        lastConnectedAt: "2026-08-16T10:00:00.000Z"
      }
    });

    const restarted = new RuntimeConfigStore(tempDir).getConfig();
    expect(restarted.mode).toBe("CLIENT");
    expect(restarted.remoteUrl).toBe("http://192.168.1.15:3838");
    expect(restarted.client).toMatchObject({
      deviceId: initial.client.deviceId,
      serverId: "production-server",
      serverHost: "192.168.1.15",
      deviceToken: "trusted-device-token"
    });
  });

  it("repairs and persists an old config that has no client device id", () => {
    const initial = store.getConfig();
    const configPath = join(tempDir, "runtime-config.json");
    const legacy = { ...initial, client: { ...initial.client, deviceId: "" } };
    writeFileSync(configPath, JSON.stringify(legacy), "utf8");

    const repaired = store.getConfig();
    const persisted = JSON.parse(readFileSync(configPath, "utf8")) as { client: { deviceId: string } };
    expect(repaired.client.deviceId).toHaveLength(32);
    expect(persisted.client.deviceId).toBe(repaired.client.deviceId);
  });

  it("upgrades a legacy config with no client section in one load", () => {
    const initial = store.getConfig();
    const configPath = join(tempDir, "runtime-config.json");
    const { client: _client, ...legacy } = initial;
    writeFileSync(configPath, JSON.stringify(legacy), "utf8");

    const upgraded = store.getConfig();
    const persisted = JSON.parse(readFileSync(configPath, "utf8")) as { client: { deviceId: string } };
    expect(upgraded.client.deviceId).toHaveLength(32);
    expect(persisted.client.deviceId).toBe(upgraded.client.deviceId);
  });

  it("persists serverId in runtime-config.json", () => {
    const _ = store.getConfig();
    const config1 = store.getConfig();
    const store2 = new RuntimeConfigStore(tempDir);
    const config2 = store2.getConfig();
    expect(config2.serverId).toBe(config1.serverId);
    expect(config1.serverId).not.toBe("");
  });

  it("never returns unknown-server when configured with a real serverId", () => {
    const _ = store.getConfig();
    const config = store.getConfig();
    store.saveConfig({ ...config, serverId: "my-real-server-id", serverName: "Production" });
    const updated = store.getConfig();
    expect(updated.serverId).toBe("my-real-server-id");
    expect(updated.serverId).not.toBe("unknown-server");
  });

  it("preserves an existing serverId across multiple getConfig calls", () => {
    const _ = store.getConfig();
    const config1 = store.getConfig();
    const config2 = store.getConfig();
    const config3 = store.getConfig();
    expect(config1.serverId).toBe(config2.serverId);
    expect(config2.serverId).toBe(config3.serverId);
  });

  it("generates a unique serverId for different stores", () => {
    const _ = store.getConfig();
    const config1 = store.getConfig();
    const config2 = store.getConfig();
    const tempDir2 = join(tmpdir(), "runtime-config-test2-" + Date.now());
    mkdirSync(tempDir2, { recursive: true });
    const store2 = new RuntimeConfigStore(tempDir2);
    const _2 = store2.getConfig();
    const config3 = store2.getConfig();
    expect(config1.serverId).not.toBe("");
    expect(config3.serverId).not.toBe("");
    expect(config1.serverId).not.toBe(config3.serverId);
    rmSync(tempDir2, { recursive: true, force: true });
  });
});
