import { afterAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { decideScheduledBackup } from "./backupScheduler";
import { BackupService } from "./backupService";
import { encryptBackup } from "./ipc";

describe("Scheduled backup policy", () => {
  const base = {
    mode: "SERVER" as const,
    enabled: true,
    intervalHours: 24,
    lastSuccessAt: "2026-10-28T10:00:00.000Z",
    now: Date.parse("2026-10-29T10:00:00.000Z")
  };

  it("skips client devices entirely", () => {
    expect(decideScheduledBackup({ ...base, mode: "CLIENT" })).toEqual({
      shouldRun: false,
      reason: "CLIENT_MODE"
    });
  });

  it("skips devices without a resolved mode", () => {
    expect(decideScheduledBackup({ ...base, mode: "UNSET" }).reason).toBe("NO_MODE");
  });

  it("skips when the schedule is disabled", () => {
    expect(decideScheduledBackup({ ...base, enabled: false }).reason).toBe("DISABLED");
  });

  it("runs when no backup exists yet", () => {
    expect(decideScheduledBackup({ ...base, lastSuccessAt: null })).toEqual({
      shouldRun: true,
      reason: "NEVER_RUN"
    });
  });

  it("waits until the interval elapses", () => {
    expect(decideScheduledBackup({ ...base, now: Date.parse("2026-10-29T09:59:59.000Z") }).reason).toBe(
      "NOT_DUE"
    );
  });

  it("runs exactly at the interval boundary", () => {
    expect(decideScheduledBackup(base)).toEqual({ shouldRun: true, reason: "DUE" });
  });

  it("runs when the last timestamp is unreadable", () => {
    expect(decideScheduledBackup({ ...base, lastSuccessAt: "not-a-date" }).shouldRun).toBe(true);
  });

  it("also schedules on single-machine installs", () => {
    expect(decideScheduledBackup({ ...base, mode: "LOCAL" }).shouldRun).toBe(true);
  });
});

describe("Backup restore verification", () => {
  const workDir = mkdtempSync(join(tmpdir(), "rm-verify-test-"));

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  function createEncryptedBackup(): { backupPath: string; checksum: string } {
    const suffix = randomBytes(4).toString("hex");
    const dbPath = join(workDir, `source-${suffix}.sqlite`);
    const db = new Database(dbPath);
    db.exec(
      "CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL); INSERT INTO users (id, name) VALUES ('1', 'taha');"
    );
    db.close();

    const encrypted = encryptBackup(readFileSync(dbPath), "recovery-key-123");
    const backupPath = join(workDir, `backup_auto_${suffix}.rmbak`);
    writeFileSync(backupPath, encrypted);
    return { backupPath, checksum: createHash("sha256").update(encrypted).digest("hex") };
  }

  it("decrypts, opens the database and passes integrity_check", () => {
    const { backupPath, checksum } = createEncryptedBackup();
    const result = BackupService.verifyBackupFile(backupPath, "recovery-key-123", checksum);

    expect(result.ok).toBe(true);
    expect(result.integrityOk).toBe(true);
    expect(result.checksumMatched).toBe(true);
    expect(result.tableCount).toBe(1);
  });

  it("fails verification with a wrong password", () => {
    const { backupPath } = createEncryptedBackup();
    const result = BackupService.verifyBackupFile(backupPath, "wrong-password");

    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("fails verification when the checksum does not match", () => {
    const { backupPath } = createEncryptedBackup();
    const result = BackupService.verifyBackupFile(backupPath, "recovery-key-123", "deadbeef");

    expect(result.ok).toBe(false);
    expect(result.checksumMatched).toBe(false);
  });
});
