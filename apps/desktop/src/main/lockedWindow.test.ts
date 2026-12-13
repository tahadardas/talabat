import { beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import type { DeviceFingerprint, DeviceLockRecord, DeviceLockStorage } from "./deviceLock";

const handlers = new Map<string, (_event: unknown, payload?: any) => Promise<any> | any>();

vi.mock("electron", () => ({
  app: { quit: vi.fn() },
  BrowserWindow: vi.fn(),
  clipboard: { writeText: vi.fn() },
  ipcMain: {
    handle: vi.fn((channel: string, listener: any) => {
      handlers.set(channel, listener);
    }),
    removeHandler: vi.fn((channel: string) => {
      handlers.delete(channel);
    })
  }
}));

class MemoryLockStorage implements DeviceLockStorage {
  public file: DeviceLockRecord | null = null;
  public database: DeviceLockRecord | null = null;
  public registry: DeviceLockRecord | null = null;

  public async readFileLock(): Promise<DeviceLockRecord | null> {
    return this.file;
  }
  public async writeFileLock(record: DeviceLockRecord): Promise<void> {
    this.file = { ...record };
  }
  public async readDatabaseLock(): Promise<DeviceLockRecord | null> {
    return this.database;
  }
  public async writeDatabaseLock(record: DeviceLockRecord): Promise<void> {
    this.database = { ...record };
  }
  public async readRegistryLock(): Promise<DeviceLockRecord | null> {
    return this.registry;
  }
  public async writeRegistryLock(record: DeviceLockRecord): Promise<void> {
    this.registry = { ...record };
  }
}

const mockFingerprint: DeviceFingerprint = {
  motherboardHash: "mb-hash-123",
  biosHash: "bios-hash-123",
  driveHash: "drive-hash-123",
  machineGuidHash: "guid-hash-123",
  fingerprintHash: "fp-hash-123"
};

describe("lockedWindow deviceLock.unlock handler", () => {
  let db: Database.Database;
  let storage: MemoryLockStorage;

  beforeEach(() => {
    handlers.clear();
    db = new Database(":memory:");
    storage = new MemoryLockStorage();

    db.exec(`
      CREATE TABLE roles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE
      );
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role_id TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
      );
    `);

    const adminRoleId = "role-admin";
    const userRoleId = "role-operator";
    db.prepare("INSERT INTO roles (id, name) VALUES (?, ?)").run(adminRoleId, "Admin");
    db.prepare("INSERT INTO roles (id, name) VALUES (?, ?)").run(userRoleId, "Operator");

    const adminHash = bcrypt.hashSync("SecretAdminPass123", 10);
    const operatorHash = bcrypt.hashSync("OperatorPass123", 10);

    db.prepare(
      "INSERT INTO users (id, username, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, ?)"
    ).run("user-1", "admin", adminHash, adminRoleId, 1);

    db.prepare(
      "INSERT INTO users (id, username, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, ?)"
    ).run("user-2", "operator", operatorHash, userRoleId, 1);
  });

  it("rejects unlock when password is empty", async () => {
    const { registerLockedWindowHandlers } = await import("./lockedWindow");
    registerLockedWindowHandlers({
      sqlite: db,
      storage,
      fingerprint: mockFingerprint,
      appVersion: "1.0.0"
    });

    const unlockHandler = handlers.get("deviceLock.unlock");
    expect(unlockHandler).toBeDefined();

    const res = await unlockHandler!({}, { data: { username: "admin", password: "" } });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("يرجى إدخال كلمة المرور للمدير");
  });

  it("rejects unlock with wrong password", async () => {
    const { registerLockedWindowHandlers } = await import("./lockedWindow");
    registerLockedWindowHandlers({
      sqlite: db,
      storage,
      fingerprint: mockFingerprint,
      appVersion: "1.0.0"
    });

    const unlockHandler = handlers.get("deviceLock.unlock");
    const res = await unlockHandler!({}, { data: { username: "admin", password: "wrongPassword" } });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("غير صحيحة");
  });

  it("rejects unlock when user is not Admin", async () => {
    const { registerLockedWindowHandlers } = await import("./lockedWindow");
    registerLockedWindowHandlers({
      sqlite: db,
      storage,
      fingerprint: mockFingerprint,
      appVersion: "1.0.0"
    });

    const unlockHandler = handlers.get("deviceLock.unlock");
    const res = await unlockHandler!({}, { data: { username: "operator", password: "OperatorPass123" } });
    expect(res.ok).toBe(false);
  });

  it("successfully unlocks with valid admin credentials and writes lock layers", async () => {
    const { registerLockedWindowHandlers } = await import("./lockedWindow");
    let unlockedCalled = false;
    registerLockedWindowHandlers({
      sqlite: db,
      storage,
      fingerprint: mockFingerprint,
      appVersion: "1.0.0",
      onUnlocked: () => {
        unlockedCalled = true;
      }
    });

    const unlockHandler = handlers.get("deviceLock.unlock");
    const res = await unlockHandler!({}, { data: { username: "admin", password: "SecretAdminPass123" } });
    expect(res.ok).toBe(true);

    // Verify lock layers were written to the new hardware
    expect(storage.file).not.toBeNull();
    expect(storage.file?.fingerprintHash).toBe("fp-hash-123");
    expect(storage.database).not.toBeNull();
    expect(storage.database?.motherboardHash).toBe("mb-hash-123");

    // Wait for onUnlocked callback
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(unlockedCalled).toBe(true);
  });

  it("successfully unlocks matching admin password even if username is blank", async () => {
    const { registerLockedWindowHandlers } = await import("./lockedWindow");
    registerLockedWindowHandlers({
      sqlite: db,
      storage,
      fingerprint: mockFingerprint,
      appVersion: "1.0.0"
    });

    const unlockHandler = handlers.get("deviceLock.unlock");
    const res = await unlockHandler!({}, { data: { username: "", password: "SecretAdminPass123" } });
    expect(res.ok).toBe(true);
    expect(storage.file?.fingerprintHash).toBe("fp-hash-123");
  });

  it("allows unlock on empty database with 0 users", async () => {
    const emptyDb = new Database(":memory:");
    emptyDb.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT,
        password_hash TEXT,
        role_id TEXT,
        is_active INTEGER
      );
    `);

    const { registerLockedWindowHandlers } = await import("./lockedWindow");
    registerLockedWindowHandlers({
      sqlite: emptyDb,
      storage,
      fingerprint: mockFingerprint,
      appVersion: "1.0.0"
    });

    const unlockHandler = handlers.get("deviceLock.unlock");
    const res = await unlockHandler!({}, { data: { username: "any", password: "any" } });
    expect(res.ok).toBe(true);
  });
});
