import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildFleetFuelComparison } from "@ready-mix/domain";
import { closeDatabaseContext, createDatabaseContext, type DatabaseContext } from "../src/database";
import { CatalogRepository, FleetAssetsRepository } from "../src/repositories";
import { seedDatabase } from "../src/seed/seed";

describe("fleet assets repository", () => {
  let context: DatabaseContext;
  let repository: FleetAssetsRepository;
  let actorId: string;
  let ownedVehicleId: string;
  let rentedVehicleId: string;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    repository = new FleetAssetsRepository(context.db, context.sqlite);
    actorId = (context.sqlite.prepare("SELECT id FROM users WHERE username = 'admin'").get() as { id: string }).id;
    ownedVehicleId = randomUUID();
    rentedVehicleId = randomUUID();
    const now = new Date().toISOString();
    context.sqlite
      .prepare(
        "INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?)"
      )
      .run(ownedVehicleId, "101", "أ-101", "MIXER", "owned", now, now);
    context.sqlite
      .prepare(
        "INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?)"
      )
      .run(rentedVehicleId, "901", "م-901", "MIXER", "rented", now, now);
  });

  afterEach(() => closeDatabaseContext(context));

  it("stores installed parts and preserves their removal history", () => {
    const part = repository.createPart(
      {
        vehicleId: ownedVehicleId,
        partName: "بطارية 180 أمبير",
        category: "كهرباء",
        partNumber: "BAT-180",
        serialNumber: "SER-001",
        manufacturer: "ACME",
        installedAt: "2026-08-15",
        installedOdometerKm: 120000,
        cost: 350,
        supplier: "مورد قطع",
        warrantyUntil: "2027-08-15",
        maintenanceRecordId: null,
        notes: "تركيب جديد"
      },
      actorId
    );

    expect(repository.listParts(ownedVehicleId, "INSTALLED")).toHaveLength(1);
    repository.removePart(
      part.id,
      { removedAt: "2026-12-01", removedOdometerKm: 130000, removalReason: "انتهاء العمر" },
      actorId
    );
    expect(repository.listParts(ownedVehicleId, "INSTALLED")).toHaveLength(0);
    expect(repository.listParts(ownedVehicleId, "REMOVED")[0]?.removalReason).toBe("انتهاء العمر");
  });

  it("stores general maintenance and rejects rented vehicles at the database boundary", () => {
    const maintenance = repository.createMaintenance(
      {
        vehicleId: ownedVehicleId,
        maintenanceType: "PREVENTIVE",
        title: "تبديل فلاتر",
        performedAt: "2026-08-15",
        odometerKm: 120000,
        workshop: "ورشة الشركة",
        invoiceNo: "INV-1",
        cost: 100,
        description: "فلتر هواء وفلتر مازوت",
        nextDueDate: "2026-11-15",
        nextDueOdometerKm: 125000
      },
      actorId
    );
    expect(repository.listMaintenance(ownedVehicleId)[0]?.id).toBe(maintenance.id);

    expect(() =>
      context.sqlite
        .prepare(
          `INSERT INTO vehicle_maintenance_records (
            id, vehicle_id, maintenance_type, title, performed_at, odometer_km, cost, created_at, updated_at
          ) VALUES (?, ?, 'REPAIR', 'إصلاح', '2026-08-15', 0, 0, ?, ?)`
        )
        .run(randomUUID(), rentedVehicleId, new Date().toISOString(), new Date().toISOString())
    ).toThrow(/company-owned/);
  });

  it("upserts the daily fleet ledger and produces a comparable report", () => {
    insertDailyTrips(context, ownedVehicleId, "2026-08-15", [50, 50]);
    repository.saveFuelLedger(
      [fuelEntry(ownedVehicleId, "2026-08-15", 35, 2, 0, "تعبئة صباحية")],
      actorId
    );
    repository.saveFuelLedger(
      [fuelEntry(ownedVehicleId, "2026-08-15", 36, 2, 1, "تصحيح نهاية اليوم")],
      actorId
    );

    insertDailyTrips(context, ownedVehicleId, "2026-08-15", [20], 3);

    const ledger = repository.listFuelLedger("2026-08-15");
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ distanceKm: 120, litersFilled: 36, totalCost: 72, version: 2 });

    expect(() =>
      repository.saveFuelLedger(
        [{ ...fuelEntry(ownedVehicleId, "2026-08-15", 37, 2, 1, "نسخة قديمة") }],
        actorId
      )
    ).toThrow(/جهاز آخر/);

    insertDailyTrips(context, ownedVehicleId, "2026-08-15", [30], 4);
    expect(repository.listFuelLedger("2026-08-15")[0]?.distanceKm).toBe(150);

    const vehicles = repository.listOwnedVehicles();
    const entries = repository.fuelEntriesForReport({ fromDate: "2026-08-01", toDate: "2026-08-31", vehicleType: "" });
    const report = buildFleetFuelComparison(vehicles, entries);
    expect(report.totals).toMatchObject({ totalDistanceKm: 150, totalLiters: 36, totalCost: 72, litersPer100Km: 24 });

    const deleteSafety = new CatalogRepository(context.db).getDeleteBlockers("vehicle", ownedVehicleId);
    expect(deleteSafety.canDelete).toBe(false);
    expect(deleteSafety.blockers.map((blocker) => blocker.type)).toContain("vehicle_daily_fuel_entries");
    expect(() => context.sqlite.prepare("UPDATE vehicles SET ownership = 'rented' WHERE id = ?").run(ownedVehicleId)).toThrow(
      /fleet history/
    );
  });

  it("enforces unique daily rows and non-negative fuel values in SQLite", () => {
    const now = new Date().toISOString();
    expect(() =>
      context.sqlite
        .prepare(
          `INSERT INTO vehicle_daily_fuel_entries (
            id, vehicle_id, fuel_date, distance_km, liters_filled, unit_price, total_cost, notes,
            version, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, '2026-08-15', -1, 20, 2, 40, '', 1, ?, ?, ?, ?)`
        )
        .run(randomUUID(), ownedVehicleId, actorId, actorId, now, now)
    ).toThrow();
  });
});

function fuelEntry(
  vehicleId: string,
  fuelDate: string,
  litersFilled: number,
  unitPrice: number,
  expectedVersion: number,
  notes: string
) {
  return {
    vehicleId,
    fuelDate,
    manualDistanceKm: 0,
    litersFilled,
    unitPrice,
    station: "",
    supplierName: "",
    invoiceNo: "",
    fuelType: "DIESEL" as const,
    fueledByName: "",
    expectedVersion,
    notes
  };
}

function insertDailyTrips(
  context: DatabaseContext,
  vehicleId: string,
  ticketDate: string,
  distances: number[],
  ticketNumberStart = 1
): void {
  const now = new Date().toISOString();
  const customerId = randomUUID();
  const projectId = randomUUID();
  const driverId = randomUUID();
  const orderId = randomUUID();
  context.sqlite.prepare("INSERT INTO customers (id, name, status, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ?)").run(customerId, `زبون ${ticketNumberStart}`, now, now);
  context.sqlite.prepare("INSERT INTO projects (id, customer_id, name, status, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', ?, ?)").run(projectId, customerId, `مشروع ${ticketNumberStart}`, now, now);
  context.sqlite.prepare("INSERT INTO drivers (id, name, status, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ?)").run(driverId, `سائق ${ticketNumberStart}`, now, now);
  context.sqlite.prepare(
    "INSERT INTO orders (id, order_no, order_date, customer_id, project_id, requested_quantity_m3, distance_km, posting_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 20, ?, 'DRAFT', ?, ?)"
  ).run(orderId, ticketNumberStart, ticketDate, customerId, projectId, distances[0] ?? 0, now, now);
  distances.forEach((distance, index) => {
    context.sqlite.prepare(
      "INSERT INTO delivery_tickets (id, ticket_no, order_id, ticket_date, departure_time, vehicle_id, driver_id, delivered_quantity_m3, ticket_distance_snapshot_km, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 5, ?, 'ACTIVE', ?, ?)"
    ).run(randomUUID(), ticketNumberStart + index, orderId, ticketDate, `0${8 + index}:00`, vehicleId, driverId, distance, now, now);
  });
}
