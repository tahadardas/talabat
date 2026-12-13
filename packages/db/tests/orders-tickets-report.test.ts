import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "../src";
import { ReportRepository } from "../src/repositories/reportRepository";

describe("orders and delivery-ticket reports", () => {
  let context: DatabaseContext;
  let reports: ReportRepository;

  const now = "2026-01-10T08:00:00.000Z";

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    reports = new ReportRepository(context.sqlite);

    context.sqlite
      .prepare(
        "INSERT INTO customers (id, name, created_at, updated_at) VALUES ('customer-1', 'شركة اختبار', ?, ?)"
      )
      .run(now, now);
    context.sqlite
      .prepare(
        "INSERT INTO projects (id, customer_id, name, area, created_at, updated_at) VALUES ('project-1', 'customer-1', 'مشروع اختبار', 'عدرا', ?, ?)"
      )
      .run(now, now);
    context.sqlite
      .prepare(
        "INSERT INTO concrete_grades (id, name, cement_kg_per_m3, created_at, updated_at) VALUES ('grade-350', '350', 350, ?, ?)"
      )
      .run(now, now);
    context.sqlite
      .prepare("INSERT INTO drivers (id, name, created_at, updated_at) VALUES ('driver-1', 'سائق اختبار', ?, ?)")
      .run(now, now);
    context.sqlite
      .prepare(
        "INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, created_at, updated_at) VALUES ('vehicle-101', '101', '600111', 'MIXER', 'owned', ?, ?)"
      )
      .run(now, now);

    insertOrder(context, {
      orderNo: 2276,
      orderDate: "2024-06-15",
      ticketNos: [91001, 91002],
      status: "POSTED",
      quantities: [6, 7],
      activeStatuses: ["ACTIVE", "ACTIVE"],
      cementKg: 4550
    });
    insertOrder(context, {
      orderNo: 3001,
      orderDate: "2024-06-16",
      ticketNos: [91003],
      status: "UNPOSTED",
      quantities: [8],
      activeStatuses: ["ACTIVE"],
      cementKg: 0
    });
    insertOrder(context, {
      orderNo: 5000,
      orderDate: "2025-01-05",
      ticketNos: [91004],
      status: "POSTED",
      quantities: [5],
      activeStatuses: ["CANCELLED"],
      cementKg: 0
    });
  });

  afterEach(() => closeDatabaseContext(context));

  it("finds old orders by partial number and paginates them", () => {
    const first = reports.ordersReport({ orderNo: "227" }, 1, 0);
    expect(first.totalCount).toBe(1);
    expect(first.rows.map((row) => row.orderNo)).toEqual([2276]);
    expect(first.rows[0]!.activeTicketCount).toBe(2);
    expect(first.rows[0]!.deliveredQuantityM3).toBe(13);

    const all = reports.ordersReport({}, 2, 0);
    expect(all.totalCount).toBe(3);
    expect(all.rows.map((row) => row.orderNo)).toEqual([5000, 3001]);
    const secondPage = reports.ordersReport({}, 2, 2);
    expect(secondPage.rows.map((row) => row.orderNo)).toEqual([2276]);
  });

  it("filters orders by date range and status and totals cement postings", () => {
    const page = reports.ordersReport({ fromDate: "2024-06-15", toDate: "2024-06-15", postingStatus: "POSTED" }, 50, 0);
    expect(page.totalCount).toBe(1);

    const totals = reports.ordersReportTotals({ fromDate: "2024-06-01", toDate: "2024-06-30" });
    expect(totals).toEqual({ orderCount: 2, ticketCount: 3, deliveredQuantityM3: 21, cementConsumptionKg: 4550 });
  });

  it("filters unposted orders and lists them for bulk posting", () => {
    const page = reports.ordersReport({ postingStatus: "NOT_POSTED" }, 50, 0);
    expect(page.totalCount).toBe(1);
    expect(page.rows.map((row) => row.orderNo)).toEqual([3001]);

    expect(reports.unpostedOrdersReport({})).toEqual([{ id: "order-3001", orderNo: 3001 }]);
    expect(reports.unpostedOrdersReport({ postingStatus: "POSTED" })).toEqual([]);
    expect(reports.unpostedOrdersReport({ fromDate: "2024-06-16", toDate: "2024-06-16" })).toEqual([
      { id: "order-3001", orderNo: 3001 }
    ]);
  });

  it("searches receipts by order number, vehicle and status with active-only totals", () => {
    const byOrder = reports.ticketsReport({ orderNo: "2276" }, 50, 0);
    expect(byOrder.totalCount).toBe(2);
    expect(byOrder.rows.map((row) => row.ticketNo)).toEqual([91002, 91001]);
    expect(byOrder.rows[0]!.vehicleNo).toBe("101");

    const byVehicle = reports.ticketsReport({ vehicleId: "vehicle-101", ticketStatus: "CANCELLED" }, 50, 0);
    expect(byVehicle.totalCount).toBe(1);
    expect(byVehicle.rows[0]!.ticketNo).toBe(91004);

    const totals = reports.ticketsReportTotals({});
    expect(totals).toEqual({
      ticketCount: 4,
      activeTicketCount: 3,
      cancelledTicketCount: 1,
      deliveredQuantityM3: 21,
      totalDistanceKm: 51
    });
  });

  it("calculates accurate cement consumption without doubling on unpost and repost", () => {
    // Add extra movements to order 2276 simulating unposting and reposting
    context.sqlite
      .prepare(
        `INSERT INTO cement_stock_movements (id, occurred_at, direction, movement_type, quantity_kg, order_id, notes, affects_balance, created_at)
         VALUES ('cement-unpost-2276', '2024-06-15', 'IN', 'ORDER_UNPOSTING', 4550, 'order-2276', 'إلغاء ترحيل', 1, ?)`
      )
      .run(now);
    context.sqlite
      .prepare(
        `INSERT INTO cement_stock_movements (id, occurred_at, direction, movement_type, quantity_kg, order_id, notes, affects_balance, created_at)
         VALUES ('cement-repost-2276', '2024-06-15', 'OUT', 'ORDER_POSTING', 4550, 'order-2276', 'إعادة ترحيل', 1, ?)`
      )
      .run(now);

    // 1. Accountant report must calculate deliveredQuantityM3 * cementKgPerM3 = 13 * 350 = 4550, NOT 4550+4550 = 9100
    const accountantRows = reports.accountantOrders({ fromDate: "2024-06-15", toDate: "2024-06-15" });
    const order2276 = accountantRows.find((r) => r.orderNo === 2276);
    expect(order2276).toBeDefined();
    expect(order2276?.deliveredQuantityM3).toBe(13);
    expect(order2276?.cementConsumptionKg).toBe(4550);

    // 2. Orders report totals must be 4550, NOT 9100
    const totals = reports.ordersReportTotals({ fromDate: "2024-06-15", toDate: "2024-06-15" });
    expect(totals.cementConsumptionKg).toBe(4550);
  });

  function insertOrder(
    database: DatabaseContext,
    input: {
      orderNo: number;
      orderDate: string;
      ticketNos: number[];
      status: string;
      quantities: number[];
      activeStatuses: string[];
      cementKg: number;
    }
  ): void {
    const orderId = `order-${input.orderNo}`;
    database.sqlite
      .prepare(
        `INSERT INTO orders (id, order_no, order_date, customer_id, project_id, concrete_grade_id, requested_quantity_m3, distance_km, pump_type, posting_status, created_at, updated_at)
         VALUES (?, ?, ?, 'customer-1', 'project-1', 'grade-350', ?, 17, 'مضخة', ?, ?, ?)`
      )
      .run(orderId, input.orderNo, input.orderDate, input.quantities.reduce((sum, value) => sum + value, 0), input.status, now, now);

    input.ticketNos.forEach((ticketNo, index) => {
      database.sqlite
        .prepare(
          `INSERT INTO delivery_tickets (id, ticket_no, order_id, ticket_date, departure_time, vehicle_id, driver_id, delivered_quantity_m3, ticket_distance_snapshot_km, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, '09:30', 'vehicle-101', 'driver-1', ?, 17, ?, ?, ?)`
        )
        .run(`ticket-${ticketNo}`, ticketNo, orderId, input.orderDate, input.quantities[index], input.activeStatuses[index], now, now);
    });

    if (input.cementKg > 0) {
      database.sqlite
        .prepare(
          `INSERT INTO cement_stock_movements (id, occurred_at, direction, movement_type, quantity_kg, order_id, notes, affects_balance, created_at)
           VALUES (?, ?, 'OUT', 'ORDER_POSTING', ?, ?, 'ترحيل طلبية', 1, ?)`
        )
        .run(`cement-${input.orderNo}`, input.orderDate, input.cementKg, orderId, now);
    }
  }
});
