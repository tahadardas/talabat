CREATE TABLE IF NOT EXISTS app_device_lock (
  id TEXT PRIMARY KEY,
  lock_version INTEGER NOT NULL,
  motherboard_hash TEXT NOT NULL,
  bios_hash TEXT,
  drive_hash TEXT NOT NULL,
  machine_guid_hash TEXT,
  fingerprint_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_verified_at TEXT NOT NULL,
  app_version TEXT NOT NULL
);

