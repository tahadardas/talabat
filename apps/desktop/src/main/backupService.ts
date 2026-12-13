import { app } from "electron";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import Database from "better-sqlite3";
import { eq, desc, and, like } from "drizzle-orm";
import type { DatabaseContext } from "@ready-mix/db";
import { backupSettings, backupLogs } from "@ready-mix/db";
import { encryptBackup, decryptBackup } from "./ipc";

export interface BackupVerificationResult {
  ok: boolean;
  filePath: string;
  checksumMatched: boolean | null;
  integrityOk: boolean;
  tableCount: number;
  error?: string;
}

export class BackupService {
  private static getBackupDefaultDir(): string {
    const dir = join(app.getPath("userData"), "backups");
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  public static async getSettings(context: DatabaseContext) {
    let settings = await context.db.select().from(backupSettings).where(eq(backupSettings.id, "default")).get();
    if (!settings) {
      const defaultDir = this.getBackupDefaultDir();
      const now = new Date().toISOString();
      const newSettings = {
        id: "default",
        backupDir: defaultDir,
        autoBackupOnClose: true,
        retentionDays: 30,
        scheduledBackupEnabled: true,
        scheduledBackupIntervalHours: 24,
        createdAt: now,
        updatedAt: now
      };
      await context.db.insert(backupSettings).values(newSettings);
      settings = newSettings;
    }
    return settings;
  }

  public static async saveSettings(
    context: DatabaseContext,
    input: {
      backupDir: string;
      autoBackupOnClose: boolean;
      retentionDays: number;
      scheduledBackupEnabled?: boolean;
      scheduledBackupIntervalHours?: number;
    }
  ) {
    const now = new Date().toISOString();
    const settings = await this.getSettings(context);
    await context.db
      .update(backupSettings)
      .set({
        backupDir: input.backupDir,
        autoBackupOnClose: input.autoBackupOnClose,
        retentionDays: input.retentionDays,
        scheduledBackupEnabled: input.scheduledBackupEnabled ?? settings.scheduledBackupEnabled,
        scheduledBackupIntervalHours: Math.min(
          Math.max(Math.trunc(input.scheduledBackupIntervalHours ?? settings.scheduledBackupIntervalHours), 1),
          168
        ),
        updatedAt: now
      })
      .where(eq(backupSettings.id, "default"));
    return { success: true };
  }

  public static async createBackup(
    context: DatabaseContext,
    databasePath: string,
    type: "AUTO" | "MANUAL" | "PRE_RESTORE",
    userId?: string,
    customPassword?: string
  ): Promise<{ success: boolean; filePath: string; fileSizeBytes?: number; checksum?: string; error?: string }> {
    const startedAt = new Date().toISOString();
    const logId = `bak_${randomBytes(8).toString("hex")}`;
    const settings = await this.getSettings(context);
    const backupDir = settings.backupDir;

    if (!existsSync(backupDir)) {
      mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = startedAt.slice(0, 19).replace(/[:T]/g, "_");
    const filename = `backup_${type.toLowerCase()}_${timestamp}.rmbak`;
    const destPath = join(backupDir, filename);

    // Initial insert of PENDING or STARTED status log
    await context.db.insert(backupLogs).values({
      id: logId,
      backupType: type,
      status: "FAILED", // default to failure, will update to SUCCESS on success
      filePath: destPath,
      startedAt,
      createdBy: userId || null
    });

    try {
      // WAL Checkpoint to flush SQLite WAL journal file
      try {
        context.sqlite.pragma("wal_checkpoint(TRUNCATE)");
      } catch (e) {
        console.error("WAL checkpoint failed", e);
      }

      // Read database file and encrypt it
      const dbBuffer = readFileSync(databasePath);
      const encryptedBuffer = encryptBackup(dbBuffer, customPassword);

      // Compute SHA-256 of encrypted file
      const checksum = createHash("sha256").update(encryptedBuffer).digest("hex");

      // Write encrypted backup file to disk
      writeFileSync(destPath, encryptedBuffer);
      const completedAt = new Date().toISOString();
      const stats = statSync(destPath);

      // Update backup logs to SUCCESS
      await context.db
        .update(backupLogs)
        .set({
          status: "SUCCESS",
          fileSizeBytes: stats.size,
          checksumSha256: checksum,
          completedAt
        })
        .where(eq(backupLogs.id, logId));

      return {
        success: true,
        filePath: destPath,
        fileSizeBytes: stats.size,
        checksum
      };
    } catch (err) {
      const errorMsg = (err as Error).message;
      console.error("Backup failed:", err);
      await context.db
        .update(backupLogs)
        .set({
          status: "FAILED",
          errorMessage: errorMsg,
          completedAt: new Date().toISOString()
        })
        .where(eq(backupLogs.id, logId));

      return {
        success: false,
        filePath: destPath,
        error: errorMsg
      };
    }
  }

  public static async runAutoBackupOnClose(
    context: DatabaseContext,
    databasePath: string,
    password?: string
  ): Promise<void> {
    try {
      const settings = await this.getSettings(context);
      if (!settings.autoBackupOnClose) return;

      const todayPrefix = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
      // Check if there is already a successful AUTO backup today
      const existing = await context.db
        .select()
        .from(backupLogs)
        .where(
          and(
            eq(backupLogs.backupType, "AUTO"),
            eq(backupLogs.status, "SUCCESS"),
            like(backupLogs.startedAt, `${todayPrefix}%`)
          )
        )
        .get();

      if (existing) {
        console.log("Auto backup already completed successfully for today.");
        return;
      }

      console.log("Triggering scheduled auto backup on close...");
      const result = await this.createBackup(context, databasePath, "AUTO", undefined, password);
      if (result.success) {
        console.log(`Auto backup completed successfully at ${result.filePath}`);
        await this.purgeOldBackups(context, settings.retentionDays, settings.backupDir);
      } else {
        console.error("Auto backup failed:", result.error);
      }
    } catch (error) {
      console.error("Failed running auto backup on app close:", error);
    }
  }

  public static async getLatestSuccessfulAutoBackup(context: DatabaseContext) {
    return await context.db
      .select()
      .from(backupLogs)
      .where(and(eq(backupLogs.backupType, "AUTO"), eq(backupLogs.status, "SUCCESS")))
      .orderBy(desc(backupLogs.startedAt))
      .get();
  }

  public static verifyBackupFile(
    filePath: string,
    password?: string,
    expectedChecksum?: string | null
  ): BackupVerificationResult {
    let tempPath = "";
    let checksumMatched: boolean | null = null;
    try {
      const backupBuffer = readFileSync(filePath);
      if (expectedChecksum) {
        checksumMatched = createHash("sha256").update(backupBuffer).digest("hex") === expectedChecksum;
      }
      const decrypted = decryptBackup(backupBuffer, password);
      if (decrypted.subarray(0, 16).toString("utf8") !== "SQLite format 3\u0000") {
        return {
          ok: false,
          filePath,
          checksumMatched,
          integrityOk: false,
          tableCount: 0,
          error: "الملف المفكوك ليس قاعدة بيانات SQLite صالحة."
        };
      }

      tempPath = join(tmpdir(), `rm-verify-${randomBytes(6).toString("hex")}.sqlite`);
      writeFileSync(tempPath, decrypted);
      const db = new Database(tempPath, { readonly: true, fileMustExist: true });
      try {
        const integrity = String(db.pragma("integrity_check", { simple: true }));
        const tableCount = Number(
          (
            db
              .prepare(
                "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
              )
              .get() as { count: number }
          ).count
        );
        const integrityOk = integrity.toLowerCase() === "ok";
        const ok = integrityOk && checksumMatched !== false;
        return {
          ok,
          filePath,
          checksumMatched,
          integrityOk,
          tableCount,
          error: integrityOk
            ? checksumMatched === false
              ? "بصمة الملف (SHA-256) لا تطابق السجل."
              : undefined
            : `integrity_check: ${integrity}`
        };
      } finally {
        db.close();
      }
    } catch (error) {
      return {
        ok: false,
        filePath,
        checksumMatched,
        integrityOk: false,
        tableCount: 0,
        error: (error as Error).message
      };
    } finally {
      if (tempPath && existsSync(tempPath)) {
        try {
          unlinkSync(tempPath);
        } catch (cleanupError) {
          console.error("Failed to remove verification temp file", cleanupError);
        }
      }
    }
  }

  public static async purgeOldBackups(context: DatabaseContext, retentionDays: number, backupDir: string) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
      const cutoffStr = cutoffDate.toISOString();

      // Find logs to delete in DB
      const oldLogs = await context.db
        .select()
        .from(backupLogs)
        .where(
          and(
            eq(backupLogs.status, "SUCCESS"),
            eq(backupLogs.backupType, "AUTO")
            // Drizzle has raw string comparison or custom queries
          )
        )
        .all();

      for (const log of oldLogs) {
        if (log.startedAt < cutoffStr) {
          if (existsSync(log.filePath)) {
            try {
              unlinkSync(log.filePath);
              console.log(`Purged old backup file: ${log.filePath}`);
            } catch (fileErr) {
              console.error(`Failed to delete old backup file ${log.filePath}`, fileErr);
            }
          }
          await context.db.delete(backupLogs).where(eq(backupLogs.id, log.id));
        }
      }
    } catch (err) {
      console.error("Error purging old backups:", err);
    }
  }
}
