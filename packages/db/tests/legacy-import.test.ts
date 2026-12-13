import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabaseContext, closeDatabaseContext, seedDatabase, type DatabaseContext } from "../src";
import { ImportRepository } from "../src/repositories/importRepository";

function baseData(batchId: string, suffix: string) {
  const now = "2026-01-15T08:00:00.000Z";
  return {
    customers: [{ id: `cust-${suffix}`, name: "شركة البناء الحديث" }],
    projects: [{ id: `proj-${suffix}`, customerId: `cust-${suffix}`, name: "مشروع عدرا", area: "عدرا الصناعية" }],
    drivers: [{ id: `drv-${suffix}`, name: "أحمد العلي" }],
    vehicles: [{ id: `veh-${suffix}`, vehicleNo: "٤٥١٢" }],
    grades: [{ id: `grd-${suffix}`, name: "350", cementKgPerM3: 350 }],
    orders: [
      {
        id: `ord-${suffix}`,
        orderNo: 100 + (suffix === "a" ? 0 : 1),
        orderDate: "2025-12-01",
        customerId: `cust-${suffix}`,
        projectId: `proj-${suffix}`,
        concreteGradeId: `grd-${suffix}`,
        requestedQuantityM3: 30,
        distanceKm: 12,
        pumpType: "مضخة",
        postingStatus: "POSTED",
        createdAt: now,
        updatedAt: now,
        legacyOrderId: "L-100",
        legacySource: "IMPORT",
        importBatchId: batchId
      }
    ],
    tickets: [
      {
        id: `tkt-${suffix}`,
        ticketNo: 500 + (suffix === "a" ? 0 : 1),
        orderId: `ord-${suffix}`,
        ticketDate: "2025-12-01",
        departureTime: "08:30",
        vehicleId: `veh-${suffix}`,
        driverId: `drv-${suffix}`,
        deliveredQuantityM3: 8,
        ticketDistanceSnapshotKm: 12,
        status: "ACTIVE",
        printStatus: "PRINTED",
        printCount: 1,
        createdAt: now,
        updatedAt: now,
        legacyTicketNo: `T-500-${suffix}`,
        legacySource: "IMPORT",
        importBatchId: batchId
      }
    ],
    movements: []
  };
}

describe("ImportRepository master data creation", () => {
  let context: DatabaseContext;
  let repo: ImportRepository;

  const createBatch = async () =>
    repo.createBatch({
      batchType: "LEGACY_FILEMAKER",
      status: "PROCESSING",
      isDryRun: false,
      startedBy: "tester",
      startedAt: new Date().toISOString(),
      totalOrders: 1,
      totalTickets: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    repo = new ImportRepository(context.db);
  });

  afterEach(() => {
    closeDatabaseContext(context);
  });

  it("creates the missing driver, vehicle and grade straight from the imported rows", async () => {
    const batchId = await createBatch();
    const summary = await repo.executeImport(batchId, baseData(batchId, "a"));

    expect(summary).toEqual({
      createdCustomers: 1,
      createdProjects: 1,
      createdDrivers: 1,
      createdVehicles: 1,
      createdGrades: 1
    });

    const driver = context.sqlite.prepare("SELECT * FROM drivers").get() as Record<string, unknown>;
    expect(driver.name).toBe("أحمد العلي");
    expect(driver.status).toBe("ACTIVE");
    expect(driver.search_name).toBe("احمد العلي");

    const vehicle = context.sqlite.prepare("SELECT * FROM vehicles").get() as Record<string, unknown>;
    expect(vehicle.vehicle_no).toBe("٤٥١٢");
    expect(vehicle.plate_no).toBe("٤٥١٢");
    expect(vehicle.ownership).toBe("owned");
    expect(vehicle.status).toBe("ACTIVE");
    expect(vehicle.search_vehicle_no).not.toBeNull();

    const grade = context.sqlite.prepare("SELECT * FROM concrete_grades").get() as Record<string, unknown>;
    expect(grade.name).toBe("350");
    expect(grade.cement_kg_per_m3).toBe(350);
    expect(grade.search_name).toBe("350");

    const ticket = context.sqlite.prepare("SELECT * FROM delivery_tickets").get() as Record<string, unknown>;
    expect(ticket.driver_id).toBe(driver.id);
    expect(ticket.vehicle_id).toBe(vehicle.id);
  });

  it("backfills the search fields of records created before the fix", async () => {
    const batchId = await createBatch();
    await repo.executeImport(batchId, baseData(batchId, "a"));

    context.sqlite.prepare("UPDATE drivers SET search_name = NULL").run();
    context.sqlite.prepare("UPDATE vehicles SET search_vehicle_no = NULL").run();

    const secondBatch = await createBatch();
    await repo.executeImport(secondBatch, baseData(secondBatch, "b"));

    const driver = context.sqlite.prepare("SELECT search_name FROM drivers").get() as { search_name: string | null };
    const vehicle = context.sqlite.prepare("SELECT search_vehicle_no FROM vehicles").get() as { search_vehicle_no: string | null };
    expect(driver.search_name).toBe("احمد العلي");
    expect(vehicle.search_vehicle_no).not.toBeNull();
  });

  it("reuses existing records instead of duplicating them on a second import", async () => {
    const firstBatch = await createBatch();
    await repo.executeImport(firstBatch, baseData(firstBatch, "a"));

    const secondBatch = await createBatch();
    const summary = await repo.executeImport(secondBatch, baseData(secondBatch, "b"));

    expect(summary.createdDrivers).toBe(0);
    expect(summary.createdVehicles).toBe(0);
    expect(summary.createdGrades).toBe(0);
    expect(summary.createdCustomers).toBe(0);

    const count = (table: string) =>
      (context.sqlite.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get() as { cnt: number }).cnt;
    expect(count("drivers")).toBe(1);
    expect(count("vehicles")).toBe(1);
    expect(count("concrete_grades")).toBe(1);
    expect(count("customers")).toBe(1);
  });
});
