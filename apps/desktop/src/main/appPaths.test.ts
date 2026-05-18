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
});

function createTempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "ready-mix-paths-"));
  tempRoots.push(root);
  return root;
}
