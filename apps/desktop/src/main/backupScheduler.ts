import type { DatabaseContext } from "@ready-mix/db";
import { BackupService } from "./backupService";
import type { RuntimeMode } from "./runtimeConfig";

const CHECK_INTERVAL_MS = 15 * 60 * 1000;

export type ScheduledBackupReason =
  | "DUE"
  | "NEVER_RUN"
  | "NOT_DUE"
  | "DISABLED"
  | "CLIENT_MODE"
  | "NO_MODE";

export interface ScheduledBackupDecisionInput {
  mode: RuntimeMode;
  enabled: boolean;
  intervalHours: number;
  lastSuccessAt: string | null;
  now?: number;
}

export function decideScheduledBackup(input: ScheduledBackupDecisionInput): {
  shouldRun: boolean;
  reason: ScheduledBackupReason;
} {
  if (input.mode === "CLIENT") {
    return { shouldRun: false, reason: "CLIENT_MODE" };
  }
  if (input.mode !== "SERVER" && input.mode !== "LOCAL") {
    return { shouldRun: false, reason: "NO_MODE" };
  }
  if (!input.enabled) {
    return { shouldRun: false, reason: "DISABLED" };
  }
  if (!input.lastSuccessAt) {
    return { shouldRun: true, reason: "NEVER_RUN" };
  }

  const lastRunAt = Date.parse(input.lastSuccessAt);
  const now = input.now ?? Date.now();
  const intervalMs = Math.max(1, Math.trunc(input.intervalHours)) * 60 * 60 * 1000;

  if (Number.isNaN(lastRunAt) || now - lastRunAt >= intervalMs) {
    return { shouldRun: true, reason: "DUE" };
  }
  return { shouldRun: false, reason: "NOT_DUE" };
}

export interface BackupSchedulerOptions {
  getMode: () => RuntimeMode;
  getContext: () => DatabaseContext | null;
  getDatabasePath: () => string;
  getPassword: () => string;
}

export class BackupScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private stopped = false;

  public constructor(private readonly options: BackupSchedulerOptions) {}

  public start(): void {
    if (this.timer) return;
    this.stopped = false;
    this.timer = setInterval(() => void this.tick(), CHECK_INTERVAL_MS);
    this.timer.unref?.();
    void this.tick();
  }

  public stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick(): Promise<void> {
    if (this.running || this.stopped) return;
    const context = this.options.getContext();
    if (!context) return;

    this.running = true;
    try {
      const settings = await BackupService.getSettings(context);
      const lastBackup = await BackupService.getLatestSuccessfulAutoBackup(context);
      const decision = decideScheduledBackup({
        mode: this.options.getMode(),
        enabled: settings.scheduledBackupEnabled,
        intervalHours: settings.scheduledBackupIntervalHours,
        lastSuccessAt: lastBackup?.startedAt ?? null
      });
      if (!decision.shouldRun) return;

      const password = this.options.getPassword();
      console.log(`Running scheduled backup (${decision.reason})...`);
      const result = await BackupService.createBackup(
        context,
        this.options.getDatabasePath(),
        "AUTO",
        undefined,
        password || undefined
      );
      if (!result.success) {
        console.error("Scheduled backup failed:", result.error);
        return;
      }

      await BackupService.purgeOldBackups(context, settings.retentionDays, settings.backupDir);

      const verification = BackupService.verifyBackupFile(
        result.filePath,
        password || undefined,
        result.checksum ?? null
      );
      if (verification.ok) {
        console.log(
          `Scheduled backup verified: ${result.filePath} (${verification.tableCount} tables, checksum ${verification.checksumMatched ? "matched" : "unchecked"})`
        );
      } else {
        console.error(`Scheduled backup verification failed: ${verification.error ?? "unknown error"}`);
      }
    } catch (error) {
      console.error("Scheduled backup run failed:", error);
    } finally {
      this.running = false;
    }
  }
}
