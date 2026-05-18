import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "../src";

describe("installer seed database", () => {
  let context: DatabaseContext;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
  });

  afterEach(() => {
    closeDatabaseContext(context);
  });

  it("creates only the required empty production baseline without operational demo data", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false });

    expect(countRows(context, "users")).toBe(1);
    expect(countRows(context, "roles")).toBeGreaterThan(0);
    expect(countRows(context, "permissions")).toBeGreaterThan(0);
    expect(countRows(context, "company_settings")).toBe(1);
    expect(countRows(context, "document_counters")).toBe(3);
    expect(countRows(context, "print_templates")).toBe(1);

    expect(countRows(context, "orders")).toBe(0);
    expect(countRows(context, "delivery_tickets")).toBe(0);
    expect(countRows(context, "customers")).toBe(0);
    expect(countRows(context, "projects")).toBe(0);
    expect(countRows(context, "vehicles")).toBe(0);
    expect(countRows(context, "drivers")).toBe(0);
    expect(countRows(context, "mixtures")).toBe(0);
    expect(countRows(context, "concrete_grades")).toBe(0);
  });
});

function countRows(context: DatabaseContext, tableName: string): number {
  const row = context.sqlite.prepare(`SELECT COUNT(*) AS count FROM ${tableName}`).get() as { count: number };
  return row.count;
}
