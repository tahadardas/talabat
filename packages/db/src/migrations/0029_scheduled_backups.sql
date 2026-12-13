ALTER TABLE backup_settings ADD COLUMN scheduled_backup_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE backup_settings ADD COLUMN scheduled_backup_interval_hours INTEGER NOT NULL DEFAULT 24;
