import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./auth";

export const backupSettings = sqliteTable("backup_settings", {
  id: text("id").primaryKey(),
  backupDir: text("backup_dir").notNull(),
  autoBackupOnClose: integer("auto_backup_on_close", { mode: "boolean" }).notNull().default(true),
  retentionDays: integer("retention_days").notNull().default(30),
  scheduledBackupEnabled: integer("scheduled_backup_enabled", { mode: "boolean" }).notNull().default(true),
  scheduledBackupIntervalHours: integer("scheduled_backup_interval_hours").notNull().default(24),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull()
});

export const backupLogs = sqliteTable("backup_logs", {
  id: text("id").primaryKey(),
  backupType: text("backup_type").notNull(), // 'AUTO' | 'MANUAL' | 'PRE_RESTORE'
  status: text("status").notNull(), // 'SUCCESS' | 'FAILED'
  filePath: text("file_path").notNull(),
  fileSizeBytes: integer("file_size_bytes"),
  checksumSha256: text("checksum_sha256"),
  startedAt: text("started_at").notNull(),
  completedAt: text("completed_at"),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  errorMessage: text("error_message")
});

export const systemErrorLogs = sqliteTable("system_error_logs", {
  id: text("id").primaryKey(),
  errorCode: text("error_code").notNull(),
  errorMessage: text("error_message").notNull(),
  stackTrace: text("stack_trace"),
  module: text("module").notNull(), // 'MAIN' | 'RENDERER' | 'DATABASE' etc
  page: text("page"),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  severity: text("severity").notNull(), // 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL'
  metadataJson: text("metadata_json").notNull().default("{}"),
  occurredAt: text("occurred_at").notNull(),
  resolvedAt: text("resolved_at"),
  resolvedBy: text("resolved_by").references(() => users.id, { onDelete: "set null" }),
  resolutionNotes: text("resolution_notes")
});

export const systemHealthChecks = sqliteTable("system_health_checks", {
  id: text("id").primaryKey(),
  checkType: text("check_type").notNull(),
  status: text("status").notNull(), // 'SUCCESS' | 'WARNING' | 'FAILED'
  message: text("message").notNull(),
  detailsJson: text("details_json").notNull().default("{}"),
  checkedAt: text("checked_at").notNull()
});

export type BackupSettings = typeof backupSettings.$inferSelect;
export type BackupLog = typeof backupLogs.$inferSelect;
export type SystemErrorLog = typeof systemErrorLogs.$inferSelect;
export type SystemHealthCheck = typeof systemHealthChecks.$inferSelect;
