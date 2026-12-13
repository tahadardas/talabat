import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, type DatabaseContext } from "../src";

describe("rental data integrity and report query plans", () => {
  let context: DatabaseContext;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
  });

  afterEach(() => closeDatabaseContext(context));

  it("enforces non-negative leased-out quantities at the database boundary", () => {
    const now = "2026-08-15T08:00:00.000Z";
    context.sqlite
      .prepare("INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, status, created_at, updated_at) VALUES ('vehicle-1', 'V-1', '123', 'MIXER', 'owned', 'ACTIVE', ?, ?)")
      .run(now, now);

    expect(() => context.sqlite.prepare(`
      INSERT INTO leased_out_tickets (
        id, ticket_no, ticket_date, vehicle_id, customer_name,
        delivered_quantity_m3, fuel_consumed_liters, notes, created_at, updated_at
      ) VALUES ('lease-1', 1, '2026-08-15', 'vehicle-1', 'مجبل اختبار', -1, 0, '', ?, ?)
    `).run(now, now)).toThrow("Invalid leased-out ticket values");
  });

  it("uses date-oriented indexes for high-volume rental reports", () => {
    expect(queryPlan("SELECT id FROM leased_out_tickets WHERE ticket_date >= ? AND ticket_date <= ?", "2026-08-01", "2026-08-15"))
      .toContain("leased_out_tickets_ticket_date_idx");
    expect(queryPlan("SELECT id FROM delivery_tickets WHERE ticket_date >= ? AND ticket_date <= ? AND status = 'ACTIVE'", "2026-08-01", "2026-08-15"))
      .toMatch(/delivery_tickets_(date_status|status_ticket_date)_idx/);
    expect(queryPlan("SELECT id FROM orders WHERE pump_ownership = 'rented' AND order_date >= ? AND order_date <= ?", "2026-08-01", "2026-08-15"))
      .toContain("orders_pump_ownership_date_idx");
  });

  function queryPlan(sql: string, ...params: string[]): string {
    return context.sqlite
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .all(...params)
      .map((row) => (row as { detail: string }).detail)
      .join(" | ");
  }
});

describe("leased-out legacy migration", () => {
  it("preserves existing tickets while converting customer ids to names", () => {
    const sqlite = new Database(":memory:");
    try {
      sqlite.exec(`
        PRAGMA foreign_keys = ON;
        CREATE TABLE users (id TEXT PRIMARY KEY);
        CREATE TABLE vehicles (id TEXT PRIMARY KEY);
        CREATE TABLE customers (id TEXT PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE leased_out_tickets (
          id TEXT PRIMARY KEY NOT NULL,
          ticket_no INTEGER NOT NULL,
          ticket_date TEXT NOT NULL,
          vehicle_id TEXT NOT NULL,
          customer_id TEXT NOT NULL,
          delivered_quantity_m3 REAL NOT NULL DEFAULT 0.0,
          fuel_consumed_liters REAL NOT NULL DEFAULT 0.0,
          notes TEXT NOT NULL DEFAULT '',
          created_by TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO vehicles (id) VALUES ('vehicle-1');
        INSERT INTO customers (id, name) VALUES ('customer-1', 'شركة مستأجرة');
        INSERT INTO leased_out_tickets (
          id, ticket_no, ticket_date, vehicle_id, customer_id,
          delivered_quantity_m3, fuel_consumed_liters, notes, created_at, updated_at
        ) VALUES (
          'lease-legacy', 17, '2026-08-15', 'vehicle-1', 'customer-1',
          11.5, 4.25, 'بيانات قديمة', '2026-08-15T08:00:00.000Z', '2026-08-15T08:00:00.000Z'
        );
      `);

      const migrationSql = readFileSync(
        new URL("../src/migrations/0015_alter_leased_out_customer.sql", import.meta.url),
        "utf8"
      );
      sqlite.exec(migrationSql);

      const migrated = sqlite.prepare(`
        SELECT ticket_no, customer_name, delivered_quantity_m3, fuel_consumed_liters, notes
        FROM leased_out_tickets
        WHERE id = 'lease-legacy'
      `).get();
      expect(migrated).toEqual({
        ticket_no: 17,
        customer_name: "شركة مستأجرة",
        delivered_quantity_m3: 11.5,
        fuel_consumed_liters: 4.25,
        notes: "بيانات قديمة"
      });
    } finally {
      sqlite.close();
    }
  });
});
