import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getDatabasePath, prepareDatabaseLocation } from "./appPaths";

let tempRoots: string[] = [];

describe("installer database paths", () => {
  afterEach(() => {
    for (const root of tempRoots) {
      rmSync(root, { recursive: true, force: true });
    }
    tempRoots = [];
  });
  it("treats a missing database and missing lock state as a new install candidate", () => {
    const userDataPath = createTempRoot();

    const location = prepareDatabaseLocation(userDataPath);

    expect(location.databasePath).toBe(getDatabasePath(userDataPath));
    expect(location.databaseExistedAtStartup).toBe(false);
    expect(location.legacyDatabaseCopied).toBe(false);
  });

  it("does not overwrite database.sqlite, settings, or backups during reinstall", () => {
    const userDataPath = createTempRoot();
    const databasePath = getDatabasePath(userDataPath);
    const settingsPath = join(userDataPath, "settings.json");
    const backupsPath = join(userDataPath, "backups");
    mkdirSync(backupsPath, { recursive: true });
    writeFileSync(databasePath, "existing-user-database", "utf8");
    writeFileSync(settingsPath, "existing-settings", "utf8");
    writeFileSync(join(backupsPath, "backup.sqlite"), "existing-backup", "utf8");

    const location = prepareDatabaseLocation(userDataPath);

    expect(location.databaseExistedAtStartup).toBe(true);
    expect(readFileSync(databasePath, "utf8")).toBe("existing-user-database");
    expect(readFileSync(settingsPath, "utf8")).toBe("existing-settings");
    expect(readFileSync(join(backupsPath, "backup.sqlite"), "utf8")).toBe("existing-backup");
  });

  it("copies a legacy ready_mix.sqlite once without deleting the legacy database", () => {
    const userDataPath = createTempRoot();
    const legacyPath = join(userDataPath, "ready_mix.sqlite");
    writeFileSync(legacyPath, "legacy-data", "utf8");

    const location = prepareDatabaseLocation(userDataPath);

    expect(location.databaseExistedAtStartup).toBe(true);
    expect(location.legacyDatabaseCopied).toBe(true);
    expect(readFileSync(location.databasePath, "utf8")).toBe("legacy-data");
    expect(existsSync(legacyPath)).toBe(true);
  });

  it("uses the production directory and migrates the AppData database once without deleting the source", () => {
    const userDataPath = createTempRoot();
    const productionDir = join(createTempRoot(), "ReadyMixData");
    const previousDatabasePath = getDatabasePath(userDataPath);
    writeFileSync(previousDatabasePath, "prod-user-database", "utf8");
    writeFileSync(`${previousDatabasePath}-wal`, "pending-wal", "utf8");

    const location = prepareDatabaseLocation(userDataPath, productionDir);

    expect(location.databasePath).toBe(join(productionDir, "database.sqlite"));
    expect(location.databaseExistedAtStartup).toBe(true);
    expect(location.legacyDatabaseCopied).toBe(false);
    expect(readFileSync(location.databasePath, "utf8")).toBe("prod-user-database");
    expect(readFileSync(`${location.databasePath}-wal`, "utf8")).toBe("pending-wal");
    expect(existsSync(previousDatabasePath)).toBe(true);
  });

  it("keeps an existing production database untouched when the AppData database also exists", () => {
    const userDataPath = createTempRoot();
    const productionDir = createTempRoot();
    const productionDatabasePath = join(productionDir, "database.sqlite");
    writeFileSync(productionDatabasePath, "production-database", "utf8");
    writeFileSync(getDatabasePath(userDataPath), "stale-appdata-database", "utf8");

    const location = prepareDatabaseLocation(userDataPath, productionDir);

    expect(location.databasePath).toBe(productionDatabasePath);
    expect(location.databaseExistedAtStartup).toBe(true);
    expect(readFileSync(productionDatabasePath, "utf8")).toBe("production-database");
  });

  it("creates a fresh production database when both locations are empty", () => {
    const userDataPath = createTempRoot();
    const productionDir = join(createTempRoot(), "ReadyMixData");

    const location = prepareDatabaseLocation(userDataPath, productionDir);

    expect(location.databasePath).toBe(join(productionDir, "database.sqlite"));
    expect(location.databaseExistedAtStartup).toBe(false);
    expect(existsSync(productionDir)).toBe(true);
  });

  it("does not resurrect the AppData database after the production database is deleted", () => {
    const userDataPath = createTempRoot();
    const productionDir = join(createTempRoot(), "ReadyMixData");
    writeFileSync(getDatabasePath(userDataPath), "old-appdata-database", "utf8");

    const first = prepareDatabaseLocation(userDataPath, productionDir);
    expect(first.databaseExistedAtStartup).toBe(true);
    rmSync(first.databasePath);

    const second = prepareDatabaseLocation(userDataPath, productionDir);

    expect(second.databasePath).toBe(join(productionDir, "database.sqlite"));
    expect(second.databaseExistedAtStartup).toBe(false);
    expect(existsSync(second.databasePath)).toBe(false);
  });

  it("does not re-run migration when only the production database exists and the AppData copy remains", () => {
    const userDataPath = createTempRoot();
    const productionDir = join(createTempRoot(), "ReadyMixData");
    mkdirSync(productionDir, { recursive: true });
    const productionDatabasePath = join(productionDir, "database.sqlite");
    writeFileSync(productionDatabasePath, "live-database", "utf8");
    writeFileSync(getDatabasePath(userDataPath), "old-appdata-database", "utf8");

    const location = prepareDatabaseLocation(userDataPath, productionDir);

    expect(location.databaseExistedAtStartup).toBe(true);
    expect(readFileSync(productionDatabasePath, "utf8")).toBe("live-database");
    expect(existsSync(join(userDataPath, ".database-migrated"))).toBe(true);
  });

  it("falls back to the user data path when the production directory cannot be created", () => {
    const userDataPath = createTempRoot();
    const blockedDirFile = join(createTempRoot(), "blocked-file");
    writeFileSync(blockedDirFile, "not-a-directory", "utf8");

    const location = prepareDatabaseLocation(userDataPath, join(blockedDirFile, "ReadyMixData"));

    expect(location.databasePath).toBe(getDatabasePath(userDataPath));
    expect(location.databaseExistedAtStartup).toBe(false);
  });

  it("migrates the legacy ready_mix.sqlite into the production directory when no other database exists", () => {
    const userDataPath = createTempRoot();
    const productionDir = join(createTempRoot(), "ReadyMixData");
    const legacyPath = join(userDataPath, "ready_mix.sqlite");
    writeFileSync(legacyPath, "legacy-data", "utf8");

    const location = prepareDatabaseLocation(userDataPath, productionDir);

    expect(location.databasePath).toBe(join(productionDir, "database.sqlite"));
    expect(location.databaseExistedAtStartup).toBe(true);
    expect(location.legacyDatabaseCopied).toBe(true);
    expect(readFileSync(location.databasePath, "utf8")).toBe("legacy-data");
    expect(existsSync(legacyPath)).toBe(true);
  });
});

function createTempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "ready-mix-paths-"));
  tempRoots.push(root);
  return root;
}
