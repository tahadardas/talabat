import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  closeDatabaseContext,
  createDatabaseContext,
  seedDatabase,
  type DatabaseContext
} from "@ready-mix/db";
import { getDefaultClientSettings } from "@ready-mix/shared";
import { LanClient, NETWORK_ERROR_MESSAGES } from "../renderer/services/lanClient";
import { AppService } from "./appService";
import { LanHttpApiServer } from "./lanServer";
import { RuntimeConfigStore } from "./runtimeConfig";

describe("LAN HTTP production flow", () => {
  let context: DatabaseContext;
  let service: AppService;
  let server: LanHttpApiServer;
  let runtimeDirectory: string;
  let port: number;

  beforeEach(async () => {
    runtimeDirectory = mkdtempSync(join(tmpdir(), "readymix-lan-http-"));
    const runtimeStore = new RuntimeConfigStore(runtimeDirectory);
    const config = runtimeStore.saveConfig({
      mode: "SERVER",
      serverId: "integration-server-id",
      serverName: "سيرفر اختبار الشبكة"
    });

    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    service = new AppService(context, config.jwtSecret, "integration-recovery-key", {
      serverId: config.serverId,
      serverName: config.serverName
    });
    server = new LanHttpApiServer(service, runtimeStore);
    port = await reserveAvailablePort();
    await server.start(port);
  });

  afterEach(async () => {
    await server.stop();
    closeDatabaseContext(context);
    rmSync(runtimeDirectory, { recursive: true, force: true });
  });

  it("pairs, authenticates, invokes authenticated API, and reconnects from saved settings", async () => {
    const initialClient = new LanClient({
      ...getDefaultClientSettings(),
      serverHost: "127.0.0.1",
      serverPort: port,
      deviceId: "integration-client-device",
      deviceName: "كلاينت المحاسبة"
    });

    const health = await initialClient.testConnection("127.0.0.1", port);
    expect(health.serverId).toBe("integration-server-id");

    const pairing = await initialClient.requestPairing("127.0.0.1", port, "كلاينت المحاسبة");
    const pending = service.listPendingPairingsLocal();
    expect(pending).toHaveLength(1);
    expect(pending[0]!.pairingId).toBe(pairing.pairingId);

    const identity = await initialClient.pairWithServer(
      "127.0.0.1",
      port,
      pairing.pairingId,
      pending[0]!.code,
      "integration-client-device",
      "كلاينت المحاسبة"
    );

    // This is the production regression: login begins while the newly paired
    // client's in-memory state is still DISCONNECTED.
    expect(initialClient.getStatus()).toBe("DISCONNECTED");
    const login = await initialClient.login(
      "127.0.0.1",
      port,
      identity.deviceToken,
      identity.deviceId,
      "admin",
      "admin123"
    );
    expect(login.token).toEqual(expect.any(String));
    expect(initialClient.getStatus()).toBe("CONNECTED");

    const currentUser = await initialClient.getCurrentUser(login.token) as { username: string };
    expect(currentUser.username).toBe("admin");

    const savedSettings = {
      ...getDefaultClientSettings(),
      serverHost: "127.0.0.1",
      serverPort: port,
      serverId: identity.serverId,
      serverName: identity.serverName,
      deviceId: identity.deviceId,
      deviceName: "كلاينت المحاسبة",
      deviceToken: identity.deviceToken
    };
    const restartedClient = new LanClient(savedSettings);
    const restartedLogin = await restartedClient.login(
      savedSettings.serverHost,
      savedSettings.serverPort,
      savedSettings.deviceToken,
      savedSettings.deviceId,
      "admin",
      "admin123"
    );
    expect(restartedLogin.user).toMatchObject({ username: "admin" });
    expect(restartedClient.getStatus()).toBe("CONNECTED");
  }, 20000);

  it("returns a credential error without misreporting it as a network failure", async () => {
    const client = await createPairedClient(service, port);

    await expect(
      client.login("127.0.0.1", port, client.getSettings().deviceToken, client.getSettings().deviceId, "admin", "wrong-password")
    ).rejects.toThrow(NETWORK_ERROR_MESSAGES.INVALID_LOGIN);
    expect(client.getStatus()).toBe("CONNECTED");
  }, 20000);
});

async function createPairedClient(service: AppService, port: number): Promise<LanClient> {
  const client = new LanClient({
    ...getDefaultClientSettings(),
    serverHost: "127.0.0.1",
    serverPort: port,
    deviceId: "invalid-login-device",
    deviceName: "جهاز اختبار الدخول"
  });
  const pairing = await client.requestPairing("127.0.0.1", port, "جهاز اختبار الدخول");
  const code = service.listPendingPairingsLocal().find((entry) => entry.pairingId === pairing.pairingId)!.code;
  const identity = await client.pairWithServer(
    "127.0.0.1",
    port,
    pairing.pairingId,
    code,
    "invalid-login-device",
    "جهاز اختبار الدخول"
  );
  client.updateSettings({
    deviceId: identity.deviceId,
    deviceToken: identity.deviceToken,
    serverId: identity.serverId,
    serverName: identity.serverName
  });
  return client;
}

async function reserveAvailablePort(): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const socket = createServer();
    socket.once("error", reject);
    socket.listen(0, "127.0.0.1", () => {
      const address = socket.address();
      if (!address || typeof address === "string") {
        socket.close();
        reject(new Error("تعذر حجز منفذ لاختبار الشبكة."));
        return;
      }
      const selectedPort = address.port;
      socket.close((error) => error ? reject(error) : resolve(selectedPort));
    });
  });
}
