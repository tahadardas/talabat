import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const appDeviceLock = sqliteTable("app_device_lock", {
  id: text("id").primaryKey(),
  lockVersion: integer("lock_version").notNull(),
  motherboardHash: text("motherboard_hash").notNull(),
  biosHash: text("bios_hash"),
  driveHash: text("drive_hash").notNull(),
  machineGuidHash: text("machine_guid_hash"),
  fingerprintHash: text("fingerprint_hash").notNull(),
  createdAt: text("created_at").notNull(),
  lastVerifiedAt: text("last_verified_at").notNull(),
  appVersion: text("app_version").notNull()
});

export type AppDeviceLock = typeof appDeviceLock.$inferSelect;
