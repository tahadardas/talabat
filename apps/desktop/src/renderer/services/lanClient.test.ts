import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  PROTOCOL_VERSION,
  generateDeviceId,
  generateRequestId,
  getDefaultClientSettings,
  isClientVersionSupported,
  isProtocolCompatible,
  compareVersions
} from "@ready-mix/shared";
import { RemoteHttpApiClient } from "../lib/apiClient";
import { LanClient, NETWORK_ERROR_MESSAGES, SLOW_REQUEST_THRESHOLD_MS } from "./lanClient";

function createMockResponse(data: unknown, options: { ok?: boolean; status?: number } = {}): Response & { clone: () => Response } {
  const response = {
    ok: options.ok ?? true,
    status: options.status ?? 200,
    json: async () => data,
    clone() {
      return response as Response & { clone: () => Response };
    }
  };
  return response as Response & { clone: () => Response };
}

describe("LAN Client", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe("Version compatibility", () => {
    it("isProtocolCompatible returns true for matching protocol version", () => {
      expect(isProtocolCompatible(PROTOCOL_VERSION)).toBe(true);
    });

    it("isProtocolCompatible returns false for mismatched protocol version", () => {
      expect(isProtocolCompatible(PROTOCOL_VERSION + 1)).toBe(false);
    });

    it("isClientVersionSupported returns true for newer client", () => {
      expect(isClientVersionSupported("1.0.1", "1.0.0")).toBe(true);
    });

    it("isClientVersionSupported returns false for older client", () => {
      expect(isClientVersionSupported("0.9.0", "1.0.0")).toBe(false);
    });

    it("compareVersions handles versions correctly", () => {
      expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
      expect(compareVersions("1.0.1", "1.0.0")).toBeGreaterThan(0);
      expect(compareVersions("0.9.0", "1.0.0")).toBeLessThan(0);
    });
  });

  describe("Pairing", () => {
    it("PAIRING_INVALID maps to Arabic error message", () => {
      expect(NETWORK_ERROR_MESSAGES.PAIRING_INVALID).toBe("رمز الربط غير صحيح أو منتهي الصلاحية.");
    });

    it("DEVICE_NOT_TRUSTED maps to Arabic error message", () => {
      expect(NETWORK_ERROR_MESSAGES.DEVICE_NOT_TRUSTED).toBe("الجهاز غير موثوق. يرجى إعادة ربطه بالسيرفر.");
    });
  });

  describe("Discovery - Last Known Server", () => {
    it("successfully connects to last known server when available", async () => {
      const client = new LanClient({
        ...getDefaultClientSettings(),
        serverHost: "192.168.1.25",
        serverPort: 3838,
        deviceToken: "valid-token",
        serverId: "server-123",
        serverName: "Test Server"
      });

      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        createMockResponse({
          service: "talabat",
          serverName: "Test Server",
          serverId: "server-123",
          host: "192.168.1.25",
          port: 3838,
          version: "1.0.0",
          protocolVersion: PROTOCOL_VERSION,
          minimumClientVersion: "1.0.0",
          maintenanceMode: false,
          appName: "ReadyMixTalabat",
          apiVersion: "1.0.0"
        })
      );

      const servers = await client.discoverServers(["lastKnown"]);
      expect(servers).toHaveLength(1);
      const server = servers[0];
      expect(server).toBeDefined();
      expect(server!.serverId).toBe("server-123");
      expect(server!.host).toBe("192.168.1.25");
    });

    it("falls through to empty when last known server fails", async () => {
      const client = new LanClient({
        ...getDefaultClientSettings(),
        serverHost: "192.168.1.99",
        serverPort: 3838
      });

      (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Network unreachable"));

      const servers = await client.discoverServers(["lastKnown"]);
      expect(servers).toHaveLength(0);
    });
  });

  describe("Manual IP connection test", () => {
    it("fails with clear Arabic message for wrong IP", async () => {
      const client = new LanClient(getDefaultClientSettings());
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new TypeError("fetch failed"));

      await expect(client.testConnection("192.168.1.99", 3838, 1000)).rejects.toThrow(
        NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE
      );
    });

    it("rejects version incompatible server", async () => {
      const client = new LanClient(getDefaultClientSettings());
      const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>;
      mockFetch.mockResolvedValueOnce(
        createMockResponse({
          protocolVersion: PROTOCOL_VERSION + 1,
          minimumClientVersion: "1.0.0",
          version: "2.0.0"
        })
      );

      await expect(
        client.testConnection("192.168.1.25", 3838, 1000)
      ).rejects.toThrow(NETWORK_ERROR_MESSAGES.VERSION_INCOMPATIBLE);
    });
  });

  describe("Auth", () => {
    it("establishes the trusted connection before the first login request", async () => {
      const client = new LanClient(getDefaultClientSettings());
      (globalThis.fetch as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce(
          createMockResponse({
            ok: true,
            data: {
              reachable: true,
              trusted: true,
              maintenanceMode: false,
              serverId: "server-123",
              serverName: "Test Server",
              appVersion: "1.0.0",
              protocolVersion: PROTOCOL_VERSION,
              minimumClientVersion: "1.0.0",
              serverTime: new Date().toISOString()
            }
          })
        )
        .mockResolvedValueOnce(
        createMockResponse({
          ok: true,
          data: { token: "jwt-token", user: { id: "user-1", username: "admin" } }
        })
        );

      const result = await client.login("192.168.1.25", 3838, "device-token", "device-1", "admin", "admin123");
      expect(result.token).toBe("jwt-token");
      expect(result.user).toEqual({ id: "user-1", username: "admin" });
      expect(client.getStatus()).toBe("CONNECTED");

      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
      expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![0]).toContain("/api/client/health");
      const fetchCall = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[1];
      expect(fetchCall).toBeDefined();
      const body = fetchCall![1].body as string;
      expect(body).toContain("device-token");
      expect(fetchCall![0]).toContain("/api/invoke");
    });
  });

  describe("Invoke safety", () => {
    it("blocks invoke when trusted-server settings are incomplete", async () => {
      const client = new LanClient({
        ...getDefaultClientSettings(),
        serverHost: "192.168.1.25",
        serverPort: 3838
      });

      await expect(
        client.invoke("orders.create", "auth-token", {})
      ).rejects.toThrow(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
    });

    it("handles DEVICE_NOT_TRUSTED error and sets status", async () => {
      const client = new LanClient({
        ...getDefaultClientSettings(),
        serverHost: "192.168.1.25",
        serverPort: 3838,
        deviceToken: "bad-token"
      });
      // Manually set status to CONNECTED
      (client as unknown as { status: string }).status = "CONNECTED";

      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        createMockResponse({
          ok: false,
          error: { code: "DEVICE_NOT_TRUSTED", message: "الجهاز غير موثوق" }
        })
      );

      await expect(
        client.invoke("customers.list")
      ).rejects.toThrow(NETWORK_ERROR_MESSAGES.DEVICE_NOT_TRUSTED);

      expect(client.getStatus()).toBe("DEVICE_NOT_PAIRED");
    });

    it("blocks during maintenance mode", async () => {
      const client = new LanClient({
        ...getDefaultClientSettings(),
        serverHost: "192.168.1.25",
        serverPort: 3838,
        deviceToken: "token"
      });
      (client as unknown as { status: string }).status = "CONNECTED";

      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        createMockResponse({
          ok: false,
          error: { code: "MAINTENANCE_MODE", message: "النظام تحت الصيانة مؤقتًا." }
        })
      );

      await expect(
        client.invoke("orders.create", "auth", {})
      ).rejects.toThrow(NETWORK_ERROR_MESSAGES.MAINTENANCE_MODE);

      expect(client.getStatus()).toBe("MAINTENANCE");
    });

    it("marks a successful business request as connected and generates requestId", async () => {
      const client = connectedClient();
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(createMockResponse({ ok: true, data: { id: "row-1" } }));

      await expect(client.invoke("customers.create", "auth", { name: "شركة عربية" })).resolves.toEqual({ id: "row-1" });

      expect(client.getStatus()).toBe("CONNECTED");
      expect(client.getState().latencyMs).not.toBeNull();
      const body = JSON.parse((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![1].body as string) as Record<string, unknown>;
      expect(body.requestId).toEqual(expect.any(String));
      expect(body.data).toEqual({ name: "شركة عربية" });
      expect(body.data).not.toHaveProperty("requestId");
    });

    it("marks a slow successful request without treating the server as disconnected", async () => {
      const client = connectedClient();
      const nowSpy = vi.spyOn(performance, "now")
        .mockReturnValueOnce(100)
        .mockReturnValueOnce(100 + SLOW_REQUEST_THRESHOLD_MS + 25);
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(createMockResponse({ ok: true, data: [] }));

      await client.invoke("customers.list", "auth");

      expect(client.getStatus()).toBe("SLOW");
      expect(client.getState().latencyMs).toBe(SLOW_REQUEST_THRESHOLD_MS + 25);

      nowSpy.mockReset().mockReturnValueOnce(200).mockReturnValueOnce(240);
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(createMockResponse({ ok: true, data: [] }));
      await client.invoke("customers.list", "auth");
      expect(client.getStatus()).toBe("CONNECTED");
    });

    it("moves to reconnecting when a real business request loses the network", async () => {
      const client = connectedClient();
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new TypeError("fetch failed"));

      await expect(client.invoke("customers.list", "auth")).rejects.toThrow(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);

      expect(client.getStatus()).toBe("RECONNECTING");
      expect(client.getState().lastError).toBe(NETWORK_ERROR_MESSAGES.NETWORK_UNREACHABLE);
      client.resetConnection();
    });

    it.each([
      { status: 400, code: "INVALID_PAYLOAD" },
      { status: 403, code: "PERMISSION_DENIED" },
      { status: 409, code: "CONFLICT" }
    ])("keeps the server connected for HTTP $status business errors", async ({ status, code }) => {
      const client = connectedClient();
      (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        createMockResponse({ ok: false, error: { code, message: "خطأ أعمال" } }, { ok: false, status })
      );

      await expect(client.invoke("customers.update", "auth", {})).rejects.toThrow();

      expect(client.getStatus()).toBe("CONNECTED");
    });

    it("routes the remote API adapter through LanClient.invoke", async () => {
      const invokeSpy = vi.spyOn(LanClient.prototype, "invoke").mockResolvedValueOnce({ id: "customer-1" });
      const adapter = new RemoteHttpApiClient("http://192.168.1.25:3838");

      await expect(adapter.invoke("customers.create", "auth", { name: "زبون" })).resolves.toEqual({ id: "customer-1" });

      expect(invokeSpy).toHaveBeenCalledWith("customers.create", "auth", { name: "زبون" }, undefined);
    });

    describe("Sleep & Wake Recovery", () => {
      it("handles system wake by moving to RECONNECTING and resetting reconnect attempts", () => {
        const client = connectedClient();
        (client as any).reconnectAttempts = 5;

        client.handleSystemWake("powerMonitor");

        expect(client.getStatus()).toBe("RECONNECTING");
        expect((client as any).reconnectAttempts).toBe(0);
        expect(client.getState().lastError).toBeNull();
        client.destroy();
      });

      it("handles network online event by triggering immediate refresh", () => {
        const client = connectedClient();
        const refreshSpy = vi.spyOn(client, "refreshConnectionState").mockResolvedValue(client.getState());

        client.handleNetworkOnline();

        expect(refreshSpy).toHaveBeenCalled();
        client.destroy();
      });

      it("handles system suspend by stopping reconnect timers", () => {
        const client = connectedClient();
        const stopSpy = vi.spyOn(client, "stopReconnect");

        client.handleSystemSuspend();

        expect(stopSpy).toHaveBeenCalled();
        client.destroy();
      });
    });
  });
});

describe("Idempotency", () => {
  it("generateRequestId produces unique ids", () => {
    const id1 = generateRequestId();
    const id2 = generateRequestId();
    expect(id1).not.toBe(id2);
  });

  it("generateDeviceId produces 32-char hex string", () => {
    const deviceId = generateDeviceId();
    expect(deviceId).toHaveLength(32);
    expect(deviceId).toMatch(/^[0-9a-f]+$/);
  });
});

function connectedClient(): LanClient {
  const client = new LanClient({
    ...getDefaultClientSettings(),
    serverHost: "192.168.1.25",
    serverPort: 3838,
    deviceToken: "device-token",
    deviceId: "device-1"
  });
  (client as unknown as { status: string }).status = "CONNECTED";
  return client;
}
