import { and, desc, eq, isNull, lte, or } from "drizzle-orm";
import { IDEMPOTENCY_TTL_MS, PAIRING_CODE_TTL_MS } from "@ready-mix/shared";
import type { AppDatabase } from "../database";
import {
  idempotencyKeys,
  lanDevices,
  pairingCodes,
  systemSettings,
  users,
  type IdempotencyKey,
  type LanDevice,
  type PairingCode,
  type SystemSetting
} from "../schema";
import { createId, timestamps, updatedAt } from "./helpers";

export interface CreatePairingInput {
  id?: string;
  codeHash: string;
  deviceName: string;
  clientVersion?: string;
  protocolVersion?: number;
  requestedIp?: string;
  ttlMs?: number;
}

export interface RegisterTrustedDeviceInput {
  deviceId: string;
  serverId: string;
  deviceName: string;
  deviceTokenHash: string;
  clientVersion?: string;
  protocolVersion?: number;
  requestedIp?: string;
}

export interface LanDeviceWithUser extends LanDevice {
  lastUsername: string | null;
}

export type LanDeviceStatus = "TRUSTED" | "BLOCKED" | "UNTRUSTED";

export class NetworkRepository {
  public constructor(private readonly db: AppDatabase) {}

  public requestPairing(input: CreatePairingInput): PairingCode {
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + (input.ttlMs ?? PAIRING_CODE_TTL_MS)).toISOString();
    const id = input.id ?? createId();
    const row: PairingCode = {
      id,
      codeHash: input.codeHash,
      status: "PENDING",
      deviceName: input.deviceName,
      clientVersion: input.clientVersion ?? null,
      protocolVersion: input.protocolVersion ?? null,
      requestedIp: input.requestedIp ?? null,
      createdAt: now,
      updatedAt: now,
      expiresAt,
      verifiedAt: null
    };
    this.db.insert(pairingCodes).values(row).run();
    return row;
  }

  public getActivePairingById(pairingId: string): PairingCode | undefined {
    const row = this.db.select().from(pairingCodes).where(eq(pairingCodes.id, pairingId)).get();
    if (!row) {
      return undefined;
    }
    if (row.status !== "PENDING") {
      return undefined;
    }
    if (row.expiresAt <= new Date().toISOString()) {
      this.db.update(pairingCodes).set({ status: "EXPIRED", updatedAt: updatedAt() }).where(eq(pairingCodes.id, pairingId)).run();
      return undefined;
    }
    return row;
  }

  public markPairingVerified(pairingId: string): void {
    this.db
      .update(pairingCodes)
      .set({ status: "VERIFIED", verifiedAt: new Date().toISOString(), updatedAt: updatedAt() })
      .where(eq(pairingCodes.id, pairingId))
      .run();
  }

  public revokePairing(pairingId: string): void {
    this.db
      .update(pairingCodes)
      .set({ status: "REVOKED", updatedAt: updatedAt() })
      .where(eq(pairingCodes.id, pairingId))
      .run();
  }

  public expireStalePairings(): void {
    this.db
      .update(pairingCodes)
      .set({ status: "EXPIRED", updatedAt: updatedAt() })
      .where(and(eq(pairingCodes.status, "PENDING"), lte(pairingCodes.expiresAt, new Date().toISOString())))
      .run();
  }

  public listPendingPairings(): PairingCode[] {
    this.expireStalePairings();
    return this.db
      .select()
      .from(pairingCodes)
      .where(eq(pairingCodes.status, "PENDING"))
      .orderBy(desc(pairingCodes.createdAt))
      .limit(20)
      .all();
  }

  public registerTrustedDevice(input: RegisterTrustedDeviceInput): LanDevice {
    const existing = this.db
      .select()
      .from(lanDevices)
      .where(and(eq(lanDevices.deviceId, input.deviceId), eq(lanDevices.serverId, input.serverId)))
      .get();

    if (existing) {
      this.db
        .update(lanDevices)
        .set({
          deviceName: input.deviceName,
          deviceTokenHash: input.deviceTokenHash,
          status: "TRUSTED",
          clientVersion: input.clientVersion ?? existing.clientVersion,
          protocolVersion: input.protocolVersion ?? existing.protocolVersion,
          lastIp: input.requestedIp ?? existing.lastIp,
          trustedAt: new Date().toISOString(),
          updatedAt: updatedAt()
        })
        .where(eq(lanDevices.id, existing.id))
        .run();
      return this.db.select().from(lanDevices).where(eq(lanDevices.id, existing.id)).get() as LanDevice;
    }

    const row: LanDevice = {
      id: createId(),
      deviceId: input.deviceId,
      serverId: input.serverId,
      deviceName: input.deviceName,
      deviceTokenHash: input.deviceTokenHash,
      status: "TRUSTED",
      lastIp: input.requestedIp ?? null,
      lastConnectedAt: null,
      lastUserId: null,
      clientVersion: input.clientVersion ?? null,
      protocolVersion: input.protocolVersion ?? null,
      trustedAt: new Date().toISOString(),
      ...timestamps()
    };
    this.db.insert(lanDevices).values(row).run();
    return row;
  }

  public findTrustedDeviceByTokenHash(tokenHash: string): LanDevice | undefined {
    return this.db.select().from(lanDevices).where(eq(lanDevices.deviceTokenHash, tokenHash)).get();
  }

  public listDevices(): LanDeviceWithUser[] {
    return this.db
      .select({
        id: lanDevices.id,
        deviceId: lanDevices.deviceId,
        serverId: lanDevices.serverId,
        deviceName: lanDevices.deviceName,
        deviceTokenHash: lanDevices.deviceTokenHash,
        status: lanDevices.status,
        lastIp: lanDevices.lastIp,
        lastConnectedAt: lanDevices.lastConnectedAt,
        lastUserId: lanDevices.lastUserId,
        lastUsername: users.username,
        clientVersion: lanDevices.clientVersion,
        protocolVersion: lanDevices.protocolVersion,
        trustedAt: lanDevices.trustedAt,
        createdAt: lanDevices.createdAt,
        updatedAt: lanDevices.updatedAt
      })
      .from(lanDevices)
      .leftJoin(users, eq(lanDevices.lastUserId, users.id))
      .orderBy(desc(lanDevices.trustedAt))
      .all();
  }

  public updateDeviceStatus(deviceId: string, status: LanDeviceStatus): void {
    this.db
      .update(lanDevices)
      .set({ status, updatedAt: updatedAt() })
      .where(eq(lanDevices.deviceId, deviceId))
      .run();
  }

  public renameDevice(deviceId: string, deviceName: string): void {
    this.db
      .update(lanDevices)
      .set({ deviceName, updatedAt: updatedAt() })
      .where(eq(lanDevices.deviceId, deviceId))
      .run();
  }

  public disconnectDevice(deviceId: string): void {
    this.db
      .update(lanDevices)
      .set({ lastConnectedAt: null, lastUserId: null, updatedAt: updatedAt() })
      .where(eq(lanDevices.deviceId, deviceId))
      .run();
  }

  public recordDeviceActivity(
    deviceId: string,
    ip: string,
    userId: string | null,
    clientVersion: string | null,
    protocolVersion: number | null
  ): void {
    this.db
      .update(lanDevices)
      .set({
        lastIp: ip,
        lastConnectedAt: new Date().toISOString(),
        lastUserId: userId,
        clientVersion: clientVersion ?? undefined,
        protocolVersion: protocolVersion ?? undefined,
        updatedAt: updatedAt()
      })
      .where(eq(lanDevices.deviceId, deviceId))
      .run();
  }

  public getSetting(key: string): SystemSetting | undefined {
    return this.db.select().from(systemSettings).where(eq(systemSettings.key, key)).get();
  }

  public setSetting(key: string, value: string, updatedBy: string | null): void {
    const existing = this.getSetting(key);
    const now = updatedAt();
    if (existing) {
      this.db
        .update(systemSettings)
        .set({ value, updatedAt: now, updatedBy })
        .where(eq(systemSettings.key, key))
        .run();
      return;
    }
    this.db.insert(systemSettings).values({ key, value, updatedAt: now, updatedBy }).run();
  }

  public saveIdempotencyResult(requestKey: string, channel: string, actorUserId: string | null, result: unknown): void {
    const now = new Date();
    const resultJson = JSON.stringify(result);
    const existing = this.db.select().from(idempotencyKeys).where(eq(idempotencyKeys.requestKey, requestKey)).get();
    if (existing) {
      this.db
        .update(idempotencyKeys)
        .set({ channel, actorUserId, resultJson, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS).toISOString() })
        .where(eq(idempotencyKeys.requestKey, requestKey))
        .run();
    } else {
      const row: IdempotencyKey = {
        id: createId(),
        requestKey,
        channel,
        actorUserId,
        resultJson,
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS).toISOString()
      };
      this.db.insert(idempotencyKeys).values(row).run();
    }
  }

  public getIdempotencyResult(requestKey: string): IdempotencyKey | undefined {
    const row = this.db.select().from(idempotencyKeys).where(eq(idempotencyKeys.requestKey, requestKey)).get();
    if (!row) {
      return undefined;
    }
    if (row.expiresAt <= new Date().toISOString()) {
      this.db.delete(idempotencyKeys).where(eq(idempotencyKeys.id, row.id)).run();
      return undefined;
    }
    return row;
  }

  public cleanupIdempotencyKeys(): void {
    this.db.delete(idempotencyKeys).where(lte(idempotencyKeys.expiresAt, new Date().toISOString())).run();
  }

  public disconnectDeviceByTokenHash(tokenHash: string): void {
    this.db
      .update(lanDevices)
      .set({ lastConnectedAt: null, lastUserId: null, updatedAt: updatedAt() })
      .where(eq(lanDevices.deviceTokenHash, tokenHash))
      .run();
  }
}
