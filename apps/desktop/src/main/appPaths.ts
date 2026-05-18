import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { App } from "electron";

const appFolderName = "ReadyMixTalabat";
const databaseFileName = "database.sqlite";
const legacyDatabaseFileName = "ready_mix.sqlite";
const lockFileName = ".device.lock";
const require = createRequire(import.meta.url);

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

export function prepareDatabaseLocation(userDataPath = getUserDataPath()): DatabaseLocation {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl?.startsWith("file:")) {
    const databasePath = databaseUrl.slice("file:".length);
    return {
      databasePath,
      databaseExistedAtStartup: existsSync(databasePath),
      legacyDatabaseCopied: false
    };
  }

  mkdirSync(userDataPath, { recursive: true });

  const databasePath = getDatabasePath(userDataPath);
  const legacyDatabasePath = getLegacyDatabasePath(userDataPath);
  const databaseExisted = existsSync(databasePath);
  const legacyDatabaseExisted = existsSync(legacyDatabasePath);

  if (!databaseExisted && legacyDatabaseExisted) {
    copyFileSync(legacyDatabasePath, databasePath);
    return {
      databasePath,
      databaseExistedAtStartup: true,
      legacyDatabaseCopied: true
    };
  }

  return {
    databasePath,
    databaseExistedAtStartup: databaseExisted,
    legacyDatabaseCopied: false
  };
}
