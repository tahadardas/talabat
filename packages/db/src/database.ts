import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { runMigrations } from "./migrations";

export type AppDatabase = BetterSQLite3Database<typeof schema>;

export interface DatabaseContext {
  sqlite: Database.Database;
  db: AppDatabase;
}

export function createDatabaseContext(databasePath: string): DatabaseContext {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const sqlite = new Database(databasePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("cache_size = -16000");
  sqlite.pragma("temp_store = MEMORY");
  sqlite.pragma("mmap_size = 268435456");
  runMigrations(sqlite);

  const context = {
    sqlite,
    db: drizzle(sqlite, { schema })
  };

  ensureLanTables(context);

  return context;
}

export function closeDatabaseContext(context: DatabaseContext): void {
  context.sqlite.close();
}

function ensureLanTables(context: DatabaseContext): void {
  const sqlite = context.sqlite;
  const hasTable = (name: string): boolean => {
    const row = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name) as { name: string } | undefined;
    return Boolean(row);
  };

  if (!hasTable("pairing_codes")) {
    sqlite.exec(`
      CREATE TABLE pairing_codes (
        id TEXT PRIMARY KEY,
        code_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING',
        device_name TEXT NOT NULL,
        client_version TEXT,
        protocol_version INTEGER,
        requested_ip TEXT,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        verified_at TEXT
      );
      CREATE INDEX IF NOT EXISTS pairing_codes_status_idx ON pairing_codes(status);
    `);
  }

  if (!hasTable("system_settings")) {
    sqlite.exec(`
      CREATE TABLE system_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT REFERENCES users(id) ON DELETE SET NULL
      );
    `);
  }

  if (!hasTable("idempotency_keys")) {
    sqlite.exec(`
      CREATE TABLE idempotency_keys (
        id TEXT PRIMARY KEY,
        request_key TEXT NOT NULL,
        channel TEXT NOT NULL,
        actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        result_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idempotency_request_key_unique ON idempotency_keys(request_key);
    `);
  }

  if (hasTable("lan_devices")) {
    const columns = sqlite.prepare("PRAGMA table_info(lan_devices)").all() as Array<{ name: string }>;
    const hasStatus = columns.some((col) => col.name === "status");
    if (!hasStatus) {
      sqlite.exec(`
        ALTER TABLE lan_devices ADD COLUMN status TEXT NOT NULL DEFAULT 'UNTRUSTED';
        UPDATE lan_devices SET status = 'BLOCKED' WHERE is_blocked = 1;
        UPDATE lan_devices SET status = 'TRUSTED' WHERE is_trusted = 1 AND status != 'BLOCKED';
      `);
    }
    const hasUpdatedAt = columns.some((col) => col.name === "updated_at");
    if (!hasUpdatedAt) {
      sqlite.exec("ALTER TABLE lan_devices ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
    }
  }

  if (hasTable("pairing_codes")) {
    const columns = sqlite.prepare("PRAGMA table_info(pairing_codes)").all() as Array<{ name: string }>;
    const hasUpdatedAt = columns.some((col) => col.name === "updated_at");
    if (!hasUpdatedAt) {
      sqlite.exec("ALTER TABLE pairing_codes ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
    }
  }
}
