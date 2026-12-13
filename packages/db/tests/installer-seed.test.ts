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

  it("does not restore a permission removed by an administrator on a later seed", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    const managerRole = context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Manager'").get() as { id: string };
    const permission = context.sqlite.prepare("SELECT id FROM permissions WHERE code = 'orders.delete'").get() as { id: string };

    context.sqlite.prepare("DELETE FROM role_permissions WHERE role_id = ? AND permission_id = ?").run(managerRole.id, permission.id);
    seedDatabase(context, { includeConcreteGradeDefaults: false });

    const row = context.sqlite
      .prepare("SELECT 1 AS found FROM role_permissions WHERE role_id = ? AND permission_id = ?")
      .get(managerRole.id, permission.id);
    expect(row).toBeUndefined();
  });

  it("grants the deletion log interface and audit permission to the Admin role", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    const rows = context.sqlite
      .prepare(`
        SELECT p.code
        FROM role_permissions rp
        JOIN roles r ON r.id = rp.role_id
        JOIN permissions p ON p.id = rp.permission_id
        WHERE r.name = 'Admin' AND p.code IN ('ui.deletion_log', 'audit.deletions.view')
        ORDER BY p.code
      `)
      .all() as Array<{ code: string }>;

    expect(rows.map((row) => row.code)).toEqual(["audit.deletions.view", "ui.deletion_log"]);
  });

  it("grants the delegate report interface to production-report roles", () => {
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    const roles = context.sqlite
      .prepare(`
        SELECT r.name
        FROM role_permissions rp
        JOIN roles r ON r.id = rp.role_id
        JOIN permissions p ON p.id = rp.permission_id
        WHERE p.code = 'ui.delegate_report'
        ORDER BY r.name
      `)
      .all() as Array<{ name: string }>;

    expect(roles.map((row) => row.name)).toEqual(expect.arrayContaining(["Accountant", "Admin", "Manager", "Viewer"]));
  });
});

function countRows(context: DatabaseContext, tableName: string): number {
  const row = context.sqlite.prepare(`SELECT COUNT(*) AS count FROM ${tableName}`).get() as { count: number };
  return row.count;
}
