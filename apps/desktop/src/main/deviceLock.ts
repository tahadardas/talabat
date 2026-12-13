import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { promisify } from "node:util";
import type Database from "better-sqlite3";

const execFileAsync = promisify(execFile);
const lockVersion = 1;
const lockId = "primary";

const ignoredHardwareValues = new Set([
  "TO BE FILLED BY O.E.M",
  "TO BE FILLED BY OEM",
  "DEFAULT STRING",
  "SYSTEM SERIAL NUMBER",
  "UNKNOWN",
  "NONE",
  "NULL",
  "N/A",
  "NA",
  "0",
  "00000000-0000-0000-0000-000000000000"
]);

export interface HardwareInfo {
  motherboardSerial: string | null;
  biosSerial: string | null;
  biosUuid: string | null;
  systemDriveSerial: string | null;
  machineGuid: string | null;
}

export interface DeviceFingerprint {
  motherboardHash: string | null;
  biosHash: string | null;
  driveHash: string | null;
  machineGuidHash: string | null;
  fingerprintHash: string | null;
}

export interface DeviceLockRecord {
  id: string;
  lockVersion: number;
  motherboardHash: string;
  biosHash: string | null;
  driveHash: string;
  machineGuidHash: string | null;
  fingerprintHash: string;
  createdAt: string;
  lastVerifiedAt: string;
  appVersion: string;
}

export interface LockLayerSnapshot {
  file: DeviceLockRecord | null;
  database: DeviceLockRecord | null;
  registry: DeviceLockRecord | null;
}

export interface DeviceLockStorage {
  readFileLock(): Promise<DeviceLockRecord | null>;
  writeFileLock(record: DeviceLockRecord): Promise<void>;
  readDatabaseLock(): Promise<DeviceLockRecord | null>;
  writeDatabaseLock(record: DeviceLockRecord): Promise<void>;
  readRegistryLock(): Promise<DeviceLockRecord | null>;
  writeRegistryLock(record: DeviceLockRecord): Promise<void>;
}

export type DeviceLockFailureCode =
  | "DATABASE_WITHOUT_LOCK"
  | "HARDWARE_UNAVAILABLE"
  | "HARDWARE_MISMATCH"
  | "LOCK_LAYERS_CONFLICT"
  | "LOCK_WRITE_FAILED";

export interface DeviceLockFailure {
  code: DeviceLockFailureCode;
  title: string;
  message: string;
}

export interface DeviceLockVerificationResult {
  ok: boolean;
  created: boolean;
  repairedLayers: string[];
  failure: DeviceLockFailure | null;
  fingerprint: DeviceFingerprint;
  supportInfo: string;
}

export interface VerifyDeviceLockOptions {
  databaseExistedAtStartup: boolean;
  appVersion: string;
  storage: DeviceLockStorage;
  hardwareInfo?: HardwareInfo;
}

export function normalizeHardwareValue(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = value.trim().replace(/\s+/g, " ").toUpperCase();
  if (!normalized || ignoredHardwareValues.has(normalized)) {
    return null;
  }

  return normalized;
}

export function hashValue(value: string | null | undefined): string | null {
  const normalized = normalizeHardwareValue(value);
  return normalized ? createHash("sha256").update(normalized, "utf8").digest("hex") : null;
}

export function buildFingerprint(info: HardwareInfo): DeviceFingerprint {
  const motherboardHash = hashValue(info.motherboardSerial);
  const biosHash = hashValue(info.biosUuid) ?? hashValue(info.biosSerial);
  const driveHash = hashValue(info.systemDriveSerial);
  const machineGuidHash = hashValue(info.machineGuid);
  const fingerprintHash =
    motherboardHash && driveHash
      ? createHash("sha256")
          .update([motherboardHash, biosHash ?? "", driveHash, machineGuidHash ?? ""].join("|"), "utf8")
          .digest("hex")
      : null;

  return {
    motherboardHash,
    biosHash,
    driveHash,
    machineGuidHash,
    fingerprintHash
  };
}

const hardwareInfoCommand = [
  "$ErrorActionPreference = 'SilentlyContinue'",
  "$board = (Get-CimInstance Win32_BaseBoard | Select-Object -First 1 -ExpandProperty SerialNumber)",
  "$bios = (Get-CimInstance Win32_BIOS | Select-Object -First 1 -ExpandProperty SerialNumber)",
  "$uuid = (Get-CimInstance Win32_ComputerSystemProduct | Select-Object -First 1 -ExpandProperty UUID)",
  "$drive = $env:SystemDrive",
  "$volume = (Get-CimInstance Win32_LogicalDisk -Filter \"DeviceID='$drive'\" | Select-Object -First 1 -ExpandProperty VolumeSerialNumber)",
  "$machineGuid = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography' -Name MachineGuid).MachineGuid",
  "[pscustomobject]@{ motherboardSerial = $board; biosSerial = $bios; biosUuid = $uuid; systemDriveSerial = $volume; machineGuid = $machineGuid } | ConvertTo-Json -Compress"
].join("; ");

export async function getCurrentHardwareInfo(): Promise<HardwareInfo> {
  const payload = await readPowerShellJson(hardwareInfoCommand);
  if (payload) {
    const readValue = (key: string): string | null => {
      const raw = payload[key];
      return typeof raw === "string" ? normalizeHardwareValue(raw) : null;
    };
    return {
      motherboardSerial: readValue("motherboardSerial"),
      biosSerial: readValue("biosSerial"),
      biosUuid: readValue("biosUuid"),
      systemDriveSerial: readValue("systemDriveSerial"),
      machineGuid: readValue("machineGuid")
    };
  }

  const [motherboardSerial, biosSerial, biosUuid, systemDriveSerial, machineGuid] = await Promise.all([
    readPowerShellValue("(Get-CimInstance Win32_BaseBoard | Select-Object -First 1 -ExpandProperty SerialNumber)"),
    readPowerShellValue("(Get-CimInstance Win32_BIOS | Select-Object -First 1 -ExpandProperty SerialNumber)"),
    readPowerShellValue("(Get-CimInstance Win32_ComputerSystemProduct | Select-Object -First 1 -ExpandProperty UUID)"),
    readPowerShellValue("$drive=$env:SystemDrive; (Get-CimInstance Win32_LogicalDisk -Filter \"DeviceID='$drive'\" | Select-Object -First 1 -ExpandProperty VolumeSerialNumber)"),
    readPowerShellValue("(Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography' -Name MachineGuid).MachineGuid")
  ]);

  return {
    motherboardSerial,
    biosSerial,
    biosUuid,
    systemDriveSerial,
    machineGuid
  };
}

export async function verifyDeviceLock(options: VerifyDeviceLockOptions): Promise<DeviceLockVerificationResult> {
  const hardwareInfo = options.hardwareInfo ?? (await getCurrentHardwareInfo());
  const fingerprint = buildFingerprint(hardwareInfo);
  const supportBase = {
    appVersion: options.appVersion,
    fingerprint,
    checkedAt: new Date().toISOString()
  };

  if (!fingerprint.motherboardHash || !fingerprint.driveHash || !fingerprint.fingerprintHash) {
    return failureResult("HARDWARE_UNAVAILABLE", fingerprint, supportBase, "تعذر قراءة بصمة اللوحة الأم أو الهارد الأساسي.");
  }

  const layers = await readLockLayers(options.storage);
  const presentRecords = [layers.file, layers.database, layers.registry].filter((record): record is DeviceLockRecord => Boolean(record));

  if (presentRecords.length === 0) {
    if (options.databaseExistedAtStartup) {
      return failureResult(
        "DATABASE_WITHOUT_LOCK",
        fingerprint,
        supportBase,
        "تم العثور على قاعدة بيانات موجودة بدون ملفات قفل صالحة. لا يمكن تشغيل البرنامج لحماية البيانات ومنع النقل غير المصرح."
      );
    }

    try {
      const record = createInitialLock(fingerprint, options.appVersion);
      await writeLockLayers(options.storage, record);
      return successResult(true, ["file", "database", "registry"], fingerprint, supportBase);
    } catch {
      return failureResult("LOCK_WRITE_FAILED", fingerprint, supportBase, "تعذر إنشاء قفل الجهاز الأولي.");
    }
  }

  const reference = presentRecords[0];
  if (!reference || presentRecords.some((record) => !recordsEquivalent(reference, record))) {
    return failureResult("LOCK_LAYERS_CONFLICT", fingerprint, supportBase, "تم اكتشاف تعارض بين طبقات قفل الجهاز.");
  }

  if (!fingerprintMatchesRecord(reference, fingerprint)) {
    return failureResult(
      "HARDWARE_MISMATCH",
      fingerprint,
      supportBase,
      "تم اكتشاف أن هذه النسخة نُقلت إلى جهاز آخر أو تم تغيير اللوحة الأم أو الهارد الأساسي. هذه النسخة مرتبطة بالجهاز الذي تم تشغيلها عليه أول مرة."
    );
  }

  const repairedLayers = await repairMissingLockLayers(options.storage, layers, reference, options.appVersion);
  return successResult(false, repairedLayers, fingerprint, supportBase);
}

export async function readLockLayers(storage: DeviceLockStorage): Promise<LockLayerSnapshot> {
  const [file, database, registry] = await Promise.all([
    storage.readFileLock(),
    storage.readDatabaseLock(),
    storage.readRegistryLock()
  ]);
  return { file, database, registry };
}

export async function writeLockLayers(storage: DeviceLockStorage, record: DeviceLockRecord): Promise<void> {
  await Promise.all([storage.writeFileLock(record), storage.writeDatabaseLock(record), storage.writeRegistryLock(record)]);
}

export async function repairMissingLockLayers(
  storage: DeviceLockStorage,
  layers: LockLayerSnapshot,
  reference: DeviceLockRecord,
  appVersion: string
): Promise<string[]> {
  const repaired: string[] = [];
  const updated = { ...reference, lastVerifiedAt: new Date().toISOString(), appVersion };

  if (!layers.file) {
    await storage.writeFileLock(updated);
    repaired.push("file");
  }
  if (!layers.database) {
    await storage.writeDatabaseLock(updated);
    repaired.push("database");
  }
  if (!layers.registry) {
    await storage.writeRegistryLock(updated);
    repaired.push("registry");
  }

  return repaired;
}

export function createInitialLock(fingerprint: DeviceFingerprint, appVersion: string): DeviceLockRecord {
  if (!fingerprint.motherboardHash || !fingerprint.driveHash || !fingerprint.fingerprintHash) {
    throw new Error("Critical hardware fingerprint is missing.");
  }

  const now = new Date().toISOString();
  return {
    id: lockId,
    lockVersion,
    motherboardHash: fingerprint.motherboardHash,
    biosHash: fingerprint.biosHash,
    driveHash: fingerprint.driveHash,
    machineGuidHash: fingerprint.machineGuidHash,
    fingerprintHash: fingerprint.fingerprintHash,
    createdAt: now,
    lastVerifiedAt: now,
    appVersion
  };
}

export function createNodeDeviceLockStorage(options: {
  sqlite: Database.Database;
  programDataLockPath: string;
  fallbackLockPath: string;
}): DeviceLockStorage {
  return {
    async readFileLock() {
      const primary = readJsonLockFile(options.programDataLockPath);
      if (primary) {
        return primary;
      }
      return readJsonLockFile(options.fallbackLockPath);
    },
    async writeFileLock(record) {
      try {
        writeJsonLockFile(options.programDataLockPath, record, true);
      } catch {
        writeJsonLockFile(options.fallbackLockPath, record, false);
      }
    },
    async readDatabaseLock() {
      return readDatabaseLock(options.sqlite);
    },
    async writeDatabaseLock(record) {
      writeDatabaseLock(options.sqlite, record);
    },
    async readRegistryLock() {
      return readRegistryLock();
    },
    async writeRegistryLock(record) {
      await writeRegistryLock(record);
    }
  };
}

function recordsEquivalent(left: DeviceLockRecord, right: DeviceLockRecord): boolean {
  return (
    left.lockVersion === right.lockVersion &&
    left.motherboardHash === right.motherboardHash &&
    left.biosHash === right.biosHash &&
    left.driveHash === right.driveHash &&
    left.machineGuidHash === right.machineGuidHash &&
    left.fingerprintHash === right.fingerprintHash
  );
}

function fingerprintMatchesRecord(record: DeviceLockRecord, fingerprint: DeviceFingerprint): boolean {
  return (
    record.motherboardHash === fingerprint.motherboardHash &&
    record.driveHash === fingerprint.driveHash &&
    record.fingerprintHash === fingerprint.fingerprintHash
  );
}

function successResult(
  created: boolean,
  repairedLayers: string[],
  fingerprint: DeviceFingerprint,
  supportBase: object
): DeviceLockVerificationResult {
  return {
    ok: true,
    created,
    repairedLayers,
    failure: null,
    fingerprint,
    supportInfo: JSON.stringify({ ...supportBase, ok: true, created, repairedLayers }, null, 2)
  };
}

function failureResult(
  code: DeviceLockFailureCode,
  fingerprint: DeviceFingerprint,
  supportBase: object,
  message: string
): DeviceLockVerificationResult {
  return {
    ok: false,
    created: false,
    repairedLayers: [],
    failure: {
      code,
      title: "تم قفل البرنامج",
      message
    },
    fingerprint,
    supportInfo: JSON.stringify({ ...supportBase, ok: false, code }, null, 2)
  };
}

async function readPowerShellValue(command: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], {
      windowsHide: true,
      timeout: 8000
    });
    return normalizeHardwareValue(stdout);
  } catch {
    return null;
  }
}

async function readPowerShellJson(command: string): Promise<Record<string, unknown> | null> {
  try {
    const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], {
      windowsHide: true,
      timeout: 15000,
      maxBuffer: 1024 * 1024
    });
    const trimmed = stdout.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readJsonLockFile(filePath: string): DeviceLockRecord | null {
  if (!existsSync(filePath)) {
    return null;
  }

  try {
    return parseLockRecord(JSON.parse(readFileSync(filePath, "utf8")));
  } catch {
    return null;
  }
}

function writeJsonLockFile(filePath: string, record: DeviceLockRecord, hideFile: boolean): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(record, null, 2), "utf8");
  if (hideFile && process.platform === "win32") {
    void execFileAsync("attrib.exe", ["+h", filePath], { windowsHide: true }).catch(() => undefined);
  }
}

function readDatabaseLock(sqlite: Database.Database): DeviceLockRecord | null {
  try {
    const row = sqlite.prepare("SELECT * FROM app_device_lock WHERE id = ?").get(lockId);
    return parseLockRecord(row);
  } catch {
    return null;
  }
}

function writeDatabaseLock(sqlite: Database.Database, record: DeviceLockRecord): void {
  sqlite
    .prepare(
      `
      INSERT INTO app_device_lock (
        id,
        lock_version,
        motherboard_hash,
        bios_hash,
        drive_hash,
        machine_guid_hash,
        fingerprint_hash,
        created_at,
        last_verified_at,
        app_version
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        lock_version = excluded.lock_version,
        motherboard_hash = excluded.motherboard_hash,
        bios_hash = excluded.bios_hash,
        drive_hash = excluded.drive_hash,
        machine_guid_hash = excluded.machine_guid_hash,
        fingerprint_hash = excluded.fingerprint_hash,
        last_verified_at = excluded.last_verified_at,
        app_version = excluded.app_version
    `
    )
    .run(
      record.id,
      record.lockVersion,
      record.motherboardHash,
      record.biosHash,
      record.driveHash,
      record.machineGuidHash,
      record.fingerprintHash,
      record.createdAt,
      record.lastVerifiedAt,
      record.appVersion
    );
}

async function readRegistryLock(): Promise<DeviceLockRecord | null> {
  const hklm = await readRegistryValue("HKLM\\Software\\ReadyMixTalabat\\DeviceLock");
  if (hklm) {
    return hklm;
  }
  return readRegistryValue("HKCU\\Software\\ReadyMixTalabat\\DeviceLock");
}

async function writeRegistryLock(record: DeviceLockRecord): Promise<void> {
  try {
    await writeRegistryValue("HKLM\\Software\\ReadyMixTalabat\\DeviceLock", record);
  } catch {
    await writeRegistryValue("HKCU\\Software\\ReadyMixTalabat\\DeviceLock", record);
  }
}

async function readRegistryValue(key: string): Promise<DeviceLockRecord | null> {
  if (process.platform !== "win32") {
    return null;
  }

  try {
    const { stdout } = await execFileAsync("reg.exe", ["query", key, "/v", "LockJson"], { windowsHide: true, timeout: 5000 });
    const line = stdout
      .split(/\r?\n/)
      .map((item) => item.trim())
      .find((item) => item.startsWith("LockJson"));
    const encoded = line?.match(/REG_SZ\s+(.+)$/)?.[1]?.trim();
    if (!encoded) {
      return null;
    }
    return parseLockRecord(JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")));
  } catch {
    return null;
  }
}

async function writeRegistryValue(key: string, record: DeviceLockRecord): Promise<void> {
  if (process.platform !== "win32") {
    return;
  }

  const encoded = Buffer.from(JSON.stringify(record), "utf8").toString("base64url");
  await execFileAsync("reg.exe", ["add", key, "/v", "LockJson", "/t", "REG_SZ", "/d", encoded, "/f"], {
    windowsHide: true,
    timeout: 5000
  });
}

function parseLockRecord(value: unknown): DeviceLockRecord | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Partial<Record<keyof DeviceLockRecord, unknown>> & {
    lock_version?: unknown;
    motherboard_hash?: unknown;
    bios_hash?: unknown;
    drive_hash?: unknown;
    machine_guid_hash?: unknown;
    fingerprint_hash?: unknown;
    created_at?: unknown;
    last_verified_at?: unknown;
    app_version?: unknown;
  };

  const id = pickString(record.id);
  const lockVersionValue = pickNumber(record.lockVersion ?? record.lock_version);
  const motherboardHash = pickString(record.motherboardHash ?? record.motherboard_hash);
  const biosHash = pickNullableString(record.biosHash ?? record.bios_hash);
  const driveHash = pickString(record.driveHash ?? record.drive_hash);
  const machineGuidHash = pickNullableString(record.machineGuidHash ?? record.machine_guid_hash);
  const fingerprintHash = pickString(record.fingerprintHash ?? record.fingerprint_hash);
  const createdAt = pickString(record.createdAt ?? record.created_at);
  const lastVerifiedAt = pickString(record.lastVerifiedAt ?? record.last_verified_at);
  const appVersion = pickString(record.appVersion ?? record.app_version);

  if (!id || !lockVersionValue || !motherboardHash || !driveHash || !fingerprintHash || !createdAt || !lastVerifiedAt || !appVersion) {
    return null;
  }

  return {
    id,
    lockVersion: lockVersionValue,
    motherboardHash,
    biosHash,
    driveHash,
    machineGuidHash,
    fingerprintHash,
    createdAt,
    lastVerifiedAt,
    appVersion
  };
}

function pickString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function pickNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function pickNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
