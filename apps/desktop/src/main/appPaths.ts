import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { App } from "electron";

const appFolderName = "ReadyMixTalabat";
const databaseFileName = "database.sqlite";
const legacyDatabaseFileName = "ready_mix.sqlite";
const lockFileName = ".device.lock";
const migrationMarkerFileName = ".database-migrated";
const require = createRequire(import.meta.url);

export const productionDatabaseDir = "D:\\ReadyMixData";

export interface DatabaseLocation {
  databasePath: string;
  databaseExistedAtStartup: boolean;
  legacyDatabaseCopied: boolean;
}

export function getUserDataPath(electronApp?: Pick<App, "getPath">): string {
  const runtimeApp = electronApp ?? (require("electron") as { app: Pick<App, "getPath"> }).app;
  return runtimeApp.getPath("userData");
}

export function getDatabasePath(userDataPath = getUserDataPath()): string {
  return join(userDataPath, databaseFileName);
}

export function getLegacyDatabasePath(userDataPath = getUserDataPath()): string {
  return join(userDataPath, legacyDatabaseFileName);
}

export function getProgramDataLockPath(): string {
  const programData = process.env.ProgramData || "C:\\ProgramData";
  return join(programData, appFolderName, lockFileName);
}

export function getFallbackLockPath(userDataPath = getUserDataPath()): string {
  return join(userDataPath, lockFileName);
}

function copyDatabase(sourcePath: string, destinationPath: string): void {
  mkdirSync(dirname(destinationPath), { recursive: true });
  copyFileSync(sourcePath, destinationPath);
  for (const suffix of ["-wal", "-shm"]) {
    const sidecar = `${sourcePath}${suffix}`;
    if (existsSync(sidecar)) {
      copyFileSync(sidecar, `${destinationPath}${suffix}`);
    }
  }
}

export function createSafetyBackup(dbPath: string): string | null {
  try {
    if (!existsSync(dbPath)) return null;
    const stats = statSync(dbPath);
    if (stats.size === 0) return null;

    const dir = dirname(dbPath);
    const backupDir = join(dir, "safety_backups");
    mkdirSync(backupDir, { recursive: true });
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const target = join(backupDir, `database_safety_${ts}.sqlite`);
    copyDatabase(dbPath, target);
    return target;
  } catch (err) {
    console.warn("Could not create pre-update safety backup:", err);
    return null;
  }
}

function prepareUserDataDatabaseLocation(userDataPath: string): DatabaseLocation {
  mkdirSync(userDataPath, { recursive: true });

  const databasePath = getDatabasePath(userDataPath);
  const legacyDatabasePath = getLegacyDatabasePath(userDataPath);
  const databaseExisted = existsSync(databasePath);
  const legacyDatabaseExisted = existsSync(legacyDatabasePath);

  if (!databaseExisted && legacyDatabaseExisted) {
    copyDatabase(legacyDatabasePath, databasePath);
    createSafetyBackup(databasePath);
    return {
      databasePath,
      databaseExistedAtStartup: true,
      legacyDatabaseCopied: true
    };
  }

  if (databaseExisted) {
    createSafetyBackup(databasePath);
  }

  return {
    databasePath,
    databaseExistedAtStartup: databaseExisted,
    legacyDatabaseCopied: false
  };
}

function markMigrationDone(markerPath: string): void {
  if (!existsSync(markerPath)) {
    writeFileSync(markerPath, new Date().toISOString(), "utf8");
  }
}

function prepareProductionDatabaseLocation(userDataPath: string, productionDir: string): DatabaseLocation {
  let activeProductionDir = productionDir;
  try {
    mkdirSync(activeProductionDir, { recursive: true });
  } catch {
    // If the default D:\ReadyMixData failed (e.g. machine has no D: drive), fallback to C:\ReadyMixData
    if (productionDir === productionDatabaseDir) {
      try {
        const cDriveProduction = "C:\\ReadyMixData";
        mkdirSync(cDriveProduction, { recursive: true });
        activeProductionDir = cDriveProduction;
      } catch {
        return prepareUserDataDatabaseLocation(userDataPath);
      }
    } else {
      return prepareUserDataDatabaseLocation(userDataPath);
    }
  }

  const markerPath = join(userDataPath, migrationMarkerFileName);
  const databasePath = join(activeProductionDir, databaseFileName);
  if (existsSync(databasePath)) {
    markMigrationDone(markerPath);
    createSafetyBackup(databasePath);
    return { databasePath, databaseExistedAtStartup: true, legacyDatabaseCopied: false };
  }

  if (!existsSync(markerPath)) {
    const previousDatabasePath = getDatabasePath(userDataPath);
    if (existsSync(previousDatabasePath)) {
      copyDatabase(previousDatabasePath, databasePath);
      markMigrationDone(markerPath);
      createSafetyBackup(databasePath);
      return { databasePath, databaseExistedAtStartup: true, legacyDatabaseCopied: false };
    }

    const legacyDatabasePath = getLegacyDatabasePath(userDataPath);
    if (existsSync(legacyDatabasePath)) {
      copyDatabase(legacyDatabasePath, databasePath);
      markMigrationDone(markerPath);
      createSafetyBackup(databasePath);
      return { databasePath, databaseExistedAtStartup: true, legacyDatabaseCopied: true };
    }

    // Only search alternate drive candidates in standard production locations
    if (productionDir === productionDatabaseDir || productionDir === "C:\\ReadyMixData") {
      const alternateDriveDb = activeProductionDir.startsWith("D:")
        ? "C:\\ReadyMixData\\database.sqlite"
        : "D:\\ReadyMixData\\database.sqlite";
      if (existsSync(alternateDriveDb)) {
        copyDatabase(alternateDriveDb, databasePath);
        markMigrationDone(markerPath);
        createSafetyBackup(databasePath);
        return { databasePath, databaseExistedAtStartup: true, legacyDatabaseCopied: false };
      }

      const appData = process.env.APPDATA;
      if (appData) {
        const alternateAppDataCandidates = [
          join(appData, "Talabat Ready Mix", databaseFileName),
          join(appData, "ready-mix-desktop", databaseFileName)
        ];
        for (const cand of alternateAppDataCandidates) {
          if (existsSync(cand)) {
            copyDatabase(cand, databasePath);
            markMigrationDone(markerPath);
            createSafetyBackup(databasePath);
            return { databasePath, databaseExistedAtStartup: true, legacyDatabaseCopied: false };
          }
        }
      }
    }

    markMigrationDone(markerPath);
  }

  return { databasePath, databaseExistedAtStartup: false, legacyDatabaseCopied: false };
}

export function prepareDatabaseLocation(
  userDataPath = getUserDataPath(),
  productionDir?: string
): DatabaseLocation {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl?.startsWith("file:")) {
    const databasePath = databaseUrl.slice("file:".length);
    return {
      databasePath,
      databaseExistedAtStartup: existsSync(databasePath),
      legacyDatabaseCopied: false
    };
  }

  if (productionDir) {
    return prepareProductionDatabaseLocation(userDataPath, productionDir);
  }

  return prepareUserDataDatabaseLocation(userDataPath);
}
