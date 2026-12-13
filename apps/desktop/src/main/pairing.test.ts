import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppService, type PairingRequestNotification } from "./appService";
import { createDatabaseContext, closeDatabaseContext, seedDatabase, type DatabaseContext } from "@ready-mix/db";

describe("Pairing Integration", () => {
  let context: DatabaseContext;
  let service: AppService;
  let adminToken: string;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    service = new AppService(context, "test-jwt-secret", "test-recovery-key", { serverId: "test-server-123", serverName: "Test Server" });
    const loginResult = service.login("admin", "admin123");
    adminToken = loginResult.token;
  });

  afterEach(() => {
    closeDatabaseContext(context);
  });

  describe("requestPairing", () => {
    it("returns pairingId and does NOT expose the pairing code", () => {
      const result = service.requestPairing({ deviceName: "Test Device" });
      expect(result.pairingId).toBeDefined();
      expect(result.pairingId).toHaveLength(24);
      expect(result).not.toHaveProperty("code");
      expect(result.serverName).toBe("Test Server");
      expect(result.deviceName).toBe("Test Device");
      expect(result.expiresAt).toBeDefined();
    });

    it("stores pairingId as the single source of truth in DB and activePairingCodes", () => {
      const result = service.requestPairing({ deviceName: "Device A" });
      const pairingId = result.pairingId;

      const pendingPairings = service.listPendingPairings(adminToken);
      expect(pendingPairings).toHaveLength(1);
      expect(pendingPairings[0]!.pairingId).toBe(pairingId);

      const localPairings = service.listPendingPairingsLocal();
      expect(localPairings).toHaveLength(1);
      expect(localPairings[0]!.pairingId).toBe(pairingId);
      expect(localPairings[0]!.code).toBeDefined();
    });

    it("notifies subscribers about new pairing requests and stops after unsubscribe", () => {
      const received: PairingRequestNotification[] = [];
      const unsubscribe = service.subscribePairingRequests((request) => received.push(request));

      const result = service.requestPairing({
        deviceName: "New Client Device",
        clientVersion: "1.0.0",
        requestedIp: "192.168.1.40"
      });
      unsubscribe();
      service.requestPairing({ deviceName: "Ignored Device" });

      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({
        pairingId: result.pairingId,
        deviceName: "New Client Device",
        requestedIp: "192.168.1.40",
        clientVersion: "1.0.0"
      });
      expect(received[0]!.expiresAt).toBe(result.expiresAt);
    });
  });

  describe("verifyPairing", () => {
    it("rejects verifyPairing with wrong code", async () => {
      const { pairingId } = service.requestPairing({ deviceName: "Test Device" });
      try {
        service.verifyPairing({ pairingId, code: "000-000", deviceId: "dev-1", deviceName: "Device" });
        expect(true).toBe(false);
      } catch (error) {
        expect((error as Error).message).toBe("رمز الربط غير صحيح أو منتهي الصلاحية.");
      }
    });

    it("accepts verifyPairing with correct code and returns deviceToken", () => {
      const { pairingId } = service.requestPairing({ deviceName: "Test Device" });
      const localPairings = service.listPendingPairingsLocal();
      const code = localPairings[0]!.code;

      const result = service.verifyPairing({ pairingId, code, deviceId: "device-abc", deviceName: "Client Device" });
      expect(result.deviceToken).toBeDefined();
      expect(result.deviceToken).toHaveLength(64);
      expect(result.deviceId).toBe("device-abc");
      expect(result.serverId).toBe("test-server-123");
      expect(result.protocolVersion).toBeDefined();
      expect(result.minimumClientVersion).toBeDefined();
    });

    it("removes pairing from activePairingCodes after successful verification", () => {
      const { pairingId } = service.requestPairing({ deviceName: "Test Device" });
      const localPairings = service.listPendingPairingsLocal();
      const code = localPairings[0]!.code;

      service.verifyPairing({ pairingId, code, deviceId: "device-abc", deviceName: "Client Device" });

      const pendingPairings = service.listPendingPairings(adminToken);
      expect(pendingPairings).toHaveLength(0);

      const localPairingsAfter = service.listPendingPairingsLocal();
      expect(localPairingsAfter).toHaveLength(0);
    });
  });

  describe("expired pairing code", () => {
    it("rejects verifyPairing for expired pairing code", async () => {
      const { pairingId } = service.requestPairing({ deviceName: "Test Device" });
      const localPairings = service.listPendingPairingsLocal();
      const code = localPairings[0]!.code;

      context.sqlite.prepare("UPDATE pairing_codes SET expires_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), pairingId);

      try {
        service.verifyPairing({ pairingId, code, deviceId: "device-abc", deviceName: "Client Device" });
        expect(true).toBe(false);
      } catch (error) {
        expect((error as Error).message).toBe("رمز الربط غير صحيح أو منتهي الصلاحية.");
      }
    });
  });

  describe("hardening", () => {
    it("drops a pairing code after five wrong attempts", () => {
      const { pairingId } = service.requestPairing({ deviceName: "Test Device" });
      const code = service.listPendingPairingsLocal()[0]!.code;
      for (let attempt = 0; attempt < 5; attempt++) {
        expect(() => service.verifyPairing({ pairingId, code: "wrong", deviceId: "d", deviceName: "D" })).toThrow();
      }
      expect(() => service.verifyPairing({ pairingId, code, deviceId: "d", deviceName: "D" })).toThrow();
    });

    it("lets admins restore backups and blocks a viewer", () => {
      const viewerRole = service.listRoles(adminToken).find((role) => role.name === "Viewer")!;
      service.createUser(adminToken, { username: "viewer1", password: "Viewer#2026", displayName: "Viewer", roleId: viewerRole.id });
      const viewerToken = service.login("viewer1", "Viewer#2026").token;

      expect(() => service.assertAnyPermission(adminToken, "server.restore")).not.toThrow();
      expect(() => service.assertAnyPermission(viewerToken, "server.restore")).toThrow();
      expect(() => service.assertAnyPermission(viewerToken)).toThrow();
    });
  });

  describe("listPendingPairingsLocal vs listPendingPairings", () => {
    it("listPendingPairingsLocal returns codes but listPendingPairings does not", () => {
      service.requestPairing({ deviceName: "Device A" });
      service.requestPairing({ deviceName: "Device B" });

      const localPairings = service.listPendingPairingsLocal();
      expect(localPairings).toHaveLength(2);
      expect(localPairings.every((p) => p.code)).toBe(true);

      const pendingPairings = service.listPendingPairings(adminToken);
      expect(pendingPairings).toHaveLength(2);
      expect(pendingPairings.every((p) => !("code" in p))).toBe(true);
    });
  });
});
