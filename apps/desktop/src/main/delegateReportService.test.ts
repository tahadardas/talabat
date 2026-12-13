import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "@ready-mix/db";
import { AppService } from "./appService";

describe("delegate production report", () => {
  let context: DatabaseContext;
  let service: AppService;
  let adminToken: string;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    service = new AppService(context, "delegate-report-secret", "delegate-report-recovery");
    adminToken = service.login("admin", "admin123").token;
  });

  afterEach(() => closeDatabaseContext(context));

  it("groups posted active quantities for every delegate and material with optional commission", () => {
    const first = insertDelegateReportOrder(context, {
      orderNo: 1,
      ticketNo: 1,
      delegateName: "المندوب أحمد",
      gradeName: "300",
      quantityM3: 7
    });
    insertDelegateReportOrder(context, {
      orderNo: 2,
      ticketNo: 2,
      delegateId: first.delegateId,
      delegateName: "المندوب أحمد",
      gradeName: "350",
      quantityM3: 5
    });
    insertDelegateReportOrder(context, {
      orderNo: 3,
      ticketNo: 3,
      delegateName: "المندوب سامر",
      gradeName: "300",
      quantityM3: 4
    });
    insertDelegateReportOrder(context, {
      orderNo: 4,
      ticketNo: 4,
      delegateId: first.delegateId,
      delegateName: "المندوب أحمد",
      gradeName: "300",
      quantityM3: 100,
      postingStatus: "DRAFT"
    });
    insertDelegateReportOrder(context, {
      orderNo: 5,
      ticketNo: 5,
      delegateId: first.delegateId,
      delegateName: "المندوب أحمد",
      gradeName: "300",
      quantityM3: 100,
      ticketStatus: "CANCELLED"
    });

    const withoutCommission = service.delegateReport(adminToken, {
      fromDate: "2026-08-01",
      toDate: "2026-08-31"
    });
    expect(withoutCommission.totals).toMatchObject({ delegateCount: 2, totalOrderCount: 3, totalTicketCount: 3, totalDeliveredQuantityM3: 16, totalCommission: null });
    expect(withoutCommission.byDelegate.find((row) => row.delegateName === "المندوب أحمد")).toMatchObject({ totalDeliveredQuantityM3: 12, commissionAmount: null });
    expect(withoutCommission.byDelegateMaterial).toEqual(expect.arrayContaining([
      expect.objectContaining({ delegateName: "المندوب أحمد", materialName: "300", totalDeliveredQuantityM3: 7 }),
      expect.objectContaining({ delegateName: "المندوب أحمد", materialName: "350", totalDeliveredQuantityM3: 5 })
    ]));

    const withCommission = service.delegateReport(adminToken, {
      fromDate: "2026-08-01",
      toDate: "2026-08-31",
      commissionPerM3: 2.5
    });
    expect(withCommission.commissionPerM3).toBe(2.5);
    expect(withCommission.totals.totalCommission).toBe(40);
    expect(withCommission.byDelegate.find((row) => row.delegateName === "المندوب أحمد")?.commissionAmount).toBe(30);
  });
});

function insertDelegateReportOrder(
  context: DatabaseContext,
  input: {
    orderNo: number;
    ticketNo: number;
    delegateId?: string;
    delegateName: string;
    gradeName: string;
    quantityM3: number;
    postingStatus?: "DRAFT" | "POSTED";
    ticketStatus?: "ACTIVE" | "CANCELLED";
  }
): { delegateId: string } {
  const now = new Date().toISOString();
  const delegateId = input.delegateId ?? randomUUID();
  if (!input.delegateId) {
    context.sqlite.prepare("INSERT INTO delegates (id, name, status, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ?)").run(delegateId, input.delegateName, now, now);
  }
  const customerId = randomUUID();
  const projectId = randomUUID();
  const proposedGradeId = randomUUID();
  const vehicleId = randomUUID();
  const driverId = randomUUID();
  const orderId = randomUUID();
  context.sqlite.prepare("INSERT INTO customers (id, name, status, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ?)").run(customerId, `زبون ${input.orderNo}`, now, now);
  context.sqlite.prepare("INSERT INTO projects (id, customer_id, name, status, created_at, updated_at) VALUES (?, ?, ?, 'ACTIVE', ?, ?)").run(projectId, customerId, `مشروع ${input.orderNo}`, now, now);
  context.sqlite.prepare("INSERT OR IGNORE INTO concrete_grades (id, name, cement_kg_per_m3, status, created_at, updated_at) VALUES (?, ?, 300, 'ACTIVE', ?, ?)").run(proposedGradeId, input.gradeName, now, now);
  const gradeId = (context.sqlite.prepare("SELECT id FROM concrete_grades WHERE name = ?").get(input.gradeName) as { id: string }).id;
  context.sqlite.prepare("INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, status, created_at, updated_at) VALUES (?, ?, ?, 'MIXER', 'owned', 'ACTIVE', ?, ?)").run(vehicleId, `V-${input.orderNo}`, `P-${input.orderNo}`, now, now);
  context.sqlite.prepare("INSERT INTO drivers (id, name, status, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ?)").run(driverId, `سائق ${input.orderNo}`, now, now);
  context.sqlite.prepare(
    "INSERT INTO orders (id, order_no, order_date, customer_id, project_id, concrete_grade_id, requested_quantity_m3, distance_km, delegate_id, posting_status, created_at, updated_at) VALUES (?, ?, '2026-08-15', ?, ?, ?, ?, 10, ?, ?, ?, ?)"
  ).run(orderId, input.orderNo, customerId, projectId, gradeId, input.quantityM3, delegateId, input.postingStatus ?? "POSTED", now, now);
  context.sqlite.prepare(
    "INSERT INTO delivery_tickets (id, ticket_no, order_id, ticket_date, departure_time, vehicle_id, driver_id, delivered_quantity_m3, ticket_distance_snapshot_km, status, created_at, updated_at) VALUES (?, ?, ?, '2026-08-15', '08:00', ?, ?, ?, 10, ?, ?, ?)"
  ).run(randomUUID(), input.ticketNo, orderId, vehicleId, driverId, input.quantityM3, input.ticketStatus ?? "ACTIVE", now, now);
  return { delegateId };
}
