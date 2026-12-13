CREATE TABLE IF NOT EXISTS lan_devices (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  server_id TEXT NOT NULL,
  device_name TEXT NOT NULL,
  device_token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'TRUSTED',
  last_ip TEXT,
  last_connected_at TEXT,
  last_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  client_version TEXT,
  protocol_version INTEGER,
  trusted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS lan_devices_device_server_unique ON lan_devices(device_id, server_id);
CREATE INDEX IF NOT EXISTS lan_devices_status_idx ON lan_devices(status);

CREATE TABLE IF NOT EXISTS pairing_codes (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  device_name TEXT NOT NULL,
  client_version TEXT,
  protocol_version INTEGER,
  requested_ip TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS pairing_codes_status_idx ON pairing_codes(status);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  id TEXT PRIMARY KEY,
  request_key TEXT NOT NULL,
  channel TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idempotency_request_key_unique ON idempotency_keys(request_key);

ALTER TABLE customers ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE projects ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE drivers ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE vehicles ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE orders ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE delivery_tickets ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
