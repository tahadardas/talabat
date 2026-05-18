import { describe, expect, it } from "vitest";
import {
  createInitialLock,
  buildFingerprint,
  normalizeHardwareValue,
  verifyDeviceLock,
  type DeviceLockRecord,
  type DeviceLockStorage,
  type HardwareInfo
} from "./deviceLock";

const hardwareA: HardwareInfo = {
  motherboardSerial: "board-a",
  biosSerial: "bios-a",
  biosUuid: "uuid-a",
  systemDriveSerial: "drive-a",
  machineGuid: "machine-a"
};

const hardwareDifferentMotherboard: HardwareInfo = {
  ...hardwareA,
  motherboardSerial: "board-b"
};

const hardwareDifferentDrive: HardwareInfo = {
  ...hardwareA,
  systemDriveSerial: "drive-b"
};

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

describe("device lock", () => {
  it("creates a new lock on a fresh install without database or lock layers", async () => {
    const storage = new MemoryLockStorage();

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: false,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(true);
    expect(result.created).toBe(true);
    expect(storage.file).not.toBeNull();
    expect(storage.database).not.toBeNull();
    expect(storage.registry).not.toBeNull();
  });

  it("opens on the same hardware with a valid lock", async () => {
    const storage = await createLockedStorage(hardwareA);

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.1",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(true);
    expect(result.created).toBe(false);
  });

  it("does not replace an existing database lock during reinstall on the same hardware", async () => {
    const storage = await createLockedStorage(hardwareA);
    const originalCreatedAt = storage.database?.createdAt;

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.2",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(true);
    expect(storage.database?.createdAt).toBe(originalCreatedAt);
  });

  it("locks when the motherboard changes", async () => {
    const storage = await createLockedStorage(hardwareA);

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareDifferentMotherboard
    });

    expect(result.ok).toBe(false);
    expect(result.failure?.code).toBe("HARDWARE_MISMATCH");
  });

  it("locks when the system drive changes", async () => {
    const storage = await createLockedStorage(hardwareA);

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareDifferentDrive
    });

    expect(result.ok).toBe(false);
    expect(result.failure?.code).toBe("HARDWARE_MISMATCH");
  });

  it("repairs the hidden file layer when only device.lock is deleted", async () => {
    const storage = await createLockedStorage(hardwareA);
    storage.file = null;

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(true);
    expect(result.repairedLayers).toContain("file");
    expect(storage.file).not.toBeNull();
  });

  it("repairs the registry layer when only registry lock is deleted", async () => {
    const storage = await createLockedStorage(hardwareA);
    storage.registry = null;

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(true);
    expect(result.repairedLayers).toContain("registry");
    expect(storage.registry).not.toBeNull();
  });

  it("repairs the database layer when only app_device_lock is deleted", async () => {
    const storage = await createLockedStorage(hardwareA);
    storage.database = null;

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(true);
    expect(result.repairedLayers).toContain("database");
    expect(storage.database).not.toBeNull();
  });

  it("locks when all lock layers are missing but a database already exists", async () => {
    const storage = new MemoryLockStorage();

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(false);
    expect(result.failure?.code).toBe("DATABASE_WITHOUT_LOCK");
  });

  it("locks when lock layers contradict each other", async () => {
    const storage = await createLockedStorage(hardwareA);
    storage.registry = createInitialLock(buildFingerprint(hardwareDifferentDrive), "1.0.0");

    const result = await verifyDeviceLock({
      databaseExistedAtStartup: true,
      appVersion: "1.0.0",
      storage,
      hardwareInfo: hardwareA
    });

    expect(result.ok).toBe(false);
    expect(result.failure?.code).toBe("LOCK_LAYERS_CONFLICT");
  });

  it("normalizes and ignores generic hardware values", () => {
    expect(normalizeHardwareValue("  to be filled by o.e.m  ")).toBeNull();
    expect(normalizeHardwareValue(" board  serial ")).toBe("BOARD SERIAL");
  });
});

async function createLockedStorage(hardwareInfo: HardwareInfo): Promise<MemoryLockStorage> {
  const storage = new MemoryLockStorage();
  const result = await verifyDeviceLock({
    databaseExistedAtStartup: false,
    appVersion: "1.0.0",
    storage,
    hardwareInfo
  });
  expect(result.ok).toBe(true);
  return storage;
}
