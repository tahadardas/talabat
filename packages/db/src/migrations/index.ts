import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type Database from "better-sqlite3";

const migrationDirectory = dirname(fileURLToPath(import.meta.url));

export function runMigrations(sqlite: Database.Database): void {
  sqlite.exec("PRAGMA foreign_keys = OFF;");
  sqlite.exec(
    "CREATE TABLE IF NOT EXISTS __migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL);"
  );

  const migrationSource = findMigrationDirectory();
  const files = migrationSource ? readdirSync(migrationSource).filter((file) => file.endsWith(".sql")).sort() : [];

  const applied = new Set(
    sqlite
      .prepare("SELECT name FROM __migrations")
      .all()
      .map((row) => (row as { name: string }).name)
  );

  const insertMigration = sqlite.prepare("INSERT INTO __migrations (name, applied_at) VALUES (?, ?)");

  for (const file of files) {
    if (applied.has(file)) {
      continue;
    }

    const migrationSql = readFileSync(join(migrationSource ?? migrationDirectory, file), "utf8");
    const appliedAt = new Date().toISOString();
    sqlite.transaction(() => {
      sqlite.exec(migrationSql);
      insertMigration.run(file, appliedAt);
    })();
  }

  sqlite.exec("PRAGMA foreign_keys = ON;");
}

function findMigrationDirectory(): string | null {
  const candidates = [
    migrationDirectory,
    join(migrationDirectory, "migrations"),
    resolve(process.cwd(), "packages/db/src/migrations"),
    resolve(process.cwd(), "../../packages/db/src/migrations"),
    resolve(process.cwd(), "../packages/db/src/migrations"),
    resolve(process.cwd(), "src/migrations")
  ];

  return candidates.find((candidate) => existsSync(candidate) && readdirSync(candidate).some((file) => file.endsWith(".sql"))) ?? null;
}
