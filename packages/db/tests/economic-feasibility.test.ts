import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, ReportRepository, type DatabaseContext } from "../src";

const now = "2026-05-18T08:00:00.000Z";

describe("economic feasibility report", () => {
  let context: DatabaseContext;
  let reports: ReportRepository;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    reports = new ReportRepository(context.sqlite);
    insertFixtures(context);
  });

  afterEach(() => {
    closeDatabaseContext(context);
  });

  it("prices each grade using the configured 50kg grade step and includes aggregate cost", () => {
    const result = reports.economicFeasibility({
      fromDate: "2026-05-18",
      toDate: "2026-05-18",
      cementKgPrice: 0.1,
      dieselLiterPrice: 0,
      averageSellingPriceGrade300: 60,
      gradePriceStepPer50Kg: 5,
      aggregateM3PerConcreteM3: 1.2,
      aggregateM3Price: 10,
      maintenanceCostFromTo: 0,
      laborCost: 0,
      electricityCost: 0,
      otherOverheads: 0,
      vehicleFuelRateLiterPerKm: 0,
      plantDieselLiterPerM3: 0,
      pumpDieselLiterPerM3: 0
    });

    const grade250 = result.byMaterial.find((row) => row.materialName === "250");
    const grade350 = result.byMaterial.find((row) => row.materialName === "350");

    expect(grade250?.sellingPricePerM3).toBe(55);
    expect(grade350?.sellingPricePerM3).toBe(65);
    expect(result.totals.totalM3).toBe(20);
    expect(result.totals.estimatedRevenue).toBe(1200);
    expect(result.totals.totalCementKg).toBe(6000);
    expect(result.totals.cementCost).toBe(600);
    expect(result.totals.totalAggregateM3).toBe(24);
    expect(result.totals.aggregateCost).toBe(240);
    expect(result.totals.totalCost).toBe(840);
    expect(result.totals.costPerM3).toBe(42);
    expect(result.totals.profitPerM3).toBe(18);
  });
});

function insertFixtures(context: DatabaseContext): void {
  context.sqlite
    .prepare(
      `
      INSERT INTO customers (id, name, phone, address, tax_number, status, created_at, updated_at)
      VALUES ('customer-1', 'زبون تجريبي', '', '', '', 'ACTIVE', ?, ?)
    `
    )
    .run(now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO projects (id, customer_id, name, area, address, status, created_at, updated_at)
      VALUES ('project-1', 'customer-1', 'مشروع تجريبي', 'عدرا', '', 'ACTIVE', ?, ?)
    `
    )
    .run(now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO drivers (id, name, phone, license_no, status, created_at, updated_at)
      VALUES ('driver-1', 'سائق تجريبي', '', '', 'ACTIVE', ?, ?)
    `
    )
    .run(now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, status, created_at, updated_at)
      VALUES ('vehicle-1', 'V-1', '123456', 'MIXER', 'owned', 'ACTIVE', ?, ?)
    `
    )
    .run(now, now);

  for (const grade of [250, 350]) {
    context.sqlite
      .prepare(
        `
        INSERT INTO concrete_grades (id, name, cement_kg_per_m3, status, created_at, updated_at)
        VALUES (?, ?, ?, 'ACTIVE', ?, ?)
      `
      )
      .run(`grade-${grade}`, String(grade), grade, now, now);
  }

  insertOrderWithTicket(context, "order-250", 250, 1);
  insertOrderWithTicket(context, "order-350", 350, 2);
}

function insertOrderWithTicket(context: DatabaseContext, orderId: string, grade: number, numberSuffix: number): void {
  context.sqlite
    .prepare(
      `
      INSERT INTO orders (
        id,
        order_no,
        order_date,
        customer_id,
        project_id,
        concrete_grade_id,
        requested_quantity_m3,
        distance_km,
        pump_type,
        posting_status,
        created_at,
        updated_at
      )
      VALUES (?, ?, '2026-05-18', 'customer-1', 'project-1', ?, 10, 5, 'صب عادي', 'POSTED', ?, ?)
    `
    )
    .run(orderId, 100 + numberSuffix, `grade-${grade}`, now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO delivery_tickets (
        id,
        ticket_no,
        order_id,
        ticket_date,
        departure_time,
        vehicle_id,
        driver_id,
        delivered_quantity_m3,
        ticket_distance_snapshot_km,
        status,
        print_status,
        print_count,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, '2026-05-18', '08:00', 'vehicle-1', 'driver-1', 10, 5, 'ACTIVE', 'NOT_PRINTED', 0, ?, ?)
    `
    )
    .run(`ticket-${grade}`, 200 + numberSuffix, orderId, now, now);
}
