import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CatalogRepository,
  closeDatabaseContext,
  createDatabaseContext,
  OrderRepository,
  type DatabaseContext
} from "../src";

const now = "2026-05-18T08:00:00.000Z";

const ids = {
  customer: "customer-1",
  project: "project-1",
  driver: "driver-1",
  vehicle: "vehicle-1",
  grade: "grade-1",
  mixture: "mixture-1",
  pumpType: "pump-type-1",
  unusedPumpType: "pump-type-unused",
  delegate: "delegate-1",
  unusedDelegate: "delegate-unused",
  castElement: "cast-element-1",
  unusedCastElement: "cast-element-unused",
  order: "order-1",
  ticket: "ticket-1",
  cementMovement: "cement-movement-1"
};

describe("safe delete rules", () => {
  let context: DatabaseContext;
  let catalog: CatalogRepository;
  let orders: OrderRepository;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    catalog = new CatalogRepository(context.db);
    orders = new OrderRepository(context.db, context.sqlite);
    insertCatalogFixtures(context);
  });

  afterEach(() => {
    closeDatabaseContext(context);
  });

  it("deletes a DRAFT order without delivery tickets", () => {
    insertOrder(context, { postingStatus: "DRAFT" });

    orders.deleteOrder(ids.order);

    const row = context.sqlite.prepare("SELECT id FROM orders WHERE id = ?").get(ids.order);
    expect(row).toBeUndefined();
  });

  it("deletes an UNPOSTED order while preserving and detaching cement movements", () => {
    insertOrder(context, { postingStatus: "UNPOSTED" });
    insertCementMovement(context);

    const detachedCount = orders.deleteOrder(ids.order);

    const order = context.sqlite.prepare("SELECT id FROM orders WHERE id = ?").get(ids.order);
    const movement = context.sqlite
      .prepare("SELECT order_id AS orderId, notes FROM cement_stock_movements WHERE id = ?")
      .get(ids.cementMovement) as { orderId: string | null; notes: string } | undefined;

    expect(detachedCount).toBe(1);
    expect(order).toBeUndefined();
    expect(movement?.orderId).toBeNull();
    expect(movement?.notes).toContain("طلبية محذوفة رقم 15");
  });

  it("blocks deleting a POSTED order", () => {
    insertOrder(context, { postingStatus: "POSTED" });

    expect(() => orders.deleteOrder(ids.order)).toThrow(
      "لا يمكن حذف طلبية مرحلة. قم بإلغاء الترحيل أولاً إذا كان لديك صلاحية."
    );
  });

  it("blocks deleting a DRAFT order that has delivery tickets", () => {
    insertOrder(context, { postingStatus: "DRAFT" });
    insertTicket(context);

    expect(() => orders.deleteOrder(ids.order)).toThrow(
      "لا يمكن حذف الطلبية لأنها تحتوي على إيصالات. احذف الإيصالات أولاً إذا كانت غير مرحلة ومسموح حذفها."
    );
  });

  it("blocks deleting a customer that has an order", () => {
    insertOrder(context, { postingStatus: "DRAFT" });

    expect(() => catalog.deleteCustomer(ids.customer)).toThrow("لا يمكن حذف الزبون");
  });

  it("blocks deleting a driver that has a delivery ticket", () => {
    insertOrder(context, { postingStatus: "DRAFT" });
    insertTicket(context);

    expect(() => catalog.deleteDriver(ids.driver)).toThrow("لا يمكن حذف السائق");
  });

  it("blocks deleting a vehicle that has a delivery ticket", () => {
    insertOrder(context, { postingStatus: "DRAFT" });
    insertTicket(context);

    expect(() => catalog.deleteVehicle(ids.vehicle)).toThrow("لا يمكن حذف السيارة");
  });

  it("persists and updates the vehicle model without affecting existing vehicle identity", () => {
    catalog.updateVehicle(ids.vehicle, { modelName: "مرسيدس بنز أكتروس" });

    const vehicle = catalog.listVehicles().find((row) => row.id === ids.vehicle);
    expect(vehicle).toMatchObject({
      vehicleNo: "V-1",
      plateNo: "123456",
      modelName: "مرسيدس بنز أكتروس",
      searchModelName: "مرسيدس بنز اكتروس"
    });
  });

  it("blocks deleting a concrete grade linked to an order", () => {
    insertOrder(context, { postingStatus: "DRAFT" });

    expect(() => catalog.deleteConcreteGrade(ids.grade)).toThrow("لا يمكن حذف العيار");
  });

  it("blocks deleting a mixture linked to an order", () => {
    insertOrder(context, { concreteGradeId: null, mixtureId: ids.mixture, postingStatus: "DRAFT" });

    expect(() => catalog.deleteMixture(ids.mixture)).toThrow("لا يمكن حذف الخلطة");
  });

  it("removes default driver references before deleting an unused driver", () => {
    catalog.deleteDriver(ids.driver);

    const vehicle = context.sqlite
      .prepare("SELECT default_driver_id AS defaultDriverId FROM vehicles WHERE id = ?")
      .get(ids.vehicle) as { defaultDriverId: string | null };
    expect(vehicle.defaultDriverId).toBeNull();
  });

  it("blocks deleting a pump type referenced by an order and deletes an unused pump type", () => {
    insertOrder(context, { postingStatus: "DRAFT", includeExtendedCatalog: true });
    expect(() => catalog.deletePumpType(ids.pumpType)).toThrow("لا يمكن حذف نوع الصب");

    catalog.deletePumpType(ids.unusedPumpType);
    expect(context.sqlite.prepare("SELECT id FROM pump_types WHERE id = ?").get(ids.unusedPumpType)).toBeUndefined();
  });

  it("blocks deleting a delegate referenced by an order and deletes an unused delegate", () => {
    insertOrder(context, { postingStatus: "DRAFT", includeExtendedCatalog: true });
    expect(() => catalog.deleteDelegate(ids.delegate)).toThrow("لا يمكن حذف المندوب");

    catalog.deleteDelegate(ids.unusedDelegate);
    expect(context.sqlite.prepare("SELECT id FROM delegates WHERE id = ?").get(ids.unusedDelegate)).toBeUndefined();
  });

  it("blocks deleting a cast element referenced by an order and deletes an unused cast element", () => {
    insertOrder(context, { postingStatus: "DRAFT", includeExtendedCatalog: true });
    expect(() => catalog.deleteCastElement(ids.castElement)).toThrow("لا يمكن حذف العنصر المصبوب");

    catalog.deleteCastElement(ids.unusedCastElement);
    expect(context.sqlite.prepare("SELECT id FROM cast_elements WHERE id = ?").get(ids.unusedCastElement)).toBeUndefined();
  });

  it("does not expose operational cascade delete methods", () => {
    const repositoryApi = catalog as unknown as Record<string, unknown>;

    expect(repositoryApi.cascadeDeleteCustomer).toBeUndefined();
    expect(repositoryApi.cascadeDeleteProject).toBeUndefined();
    expect(repositoryApi.cascadeDeleteDriver).toBeUndefined();
    expect(repositoryApi.cascadeDeleteVehicle).toBeUndefined();
    expect(repositoryApi.cascadeDeleteConcreteGrade).toBeUndefined();
    expect(repositoryApi.cascadeDeleteMixture).toBeUndefined();
  });
});

function insertCatalogFixtures(context: DatabaseContext): void {
  context.sqlite
    .prepare(
      `
      INSERT INTO customers (id, name, phone, address, tax_number, status, created_at, updated_at)
      VALUES (?, 'زبون تجريبي', '', '', '', 'ACTIVE', ?, ?)
    `
    )
    .run(ids.customer, now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO projects (id, customer_id, name, area, address, status, created_at, updated_at)
      VALUES (?, ?, 'مشروع تجريبي', 'عدرا', '', 'ACTIVE', ?, ?)
    `
    )
    .run(ids.project, ids.customer, now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO drivers (id, name, phone, license_no, status, created_at, updated_at)
      VALUES (?, 'سائق تجريبي', '', '', 'ACTIVE', ?, ?)
    `
    )
    .run(ids.driver, now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, default_driver_id, status, created_at, updated_at)
      VALUES (?, 'V-1', '123456', 'MIXER', 'owned', ?, 'ACTIVE', ?, ?)
    `
    )
    .run(ids.vehicle, ids.driver, now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO concrete_grades (id, name, cement_kg_per_m3, status, created_at, updated_at)
      VALUES (?, '300', 300, 'ACTIVE', ?, ?)
    `
    )
    .run(ids.grade, now, now);

  context.sqlite
    .prepare(
      `
      INSERT INTO mixtures (id, name, cement_kg_per_m3, status, created_at, updated_at)
      VALUES (?, 'خلطة خاصة', 320, 'ACTIVE', ?, ?)
    `
    )
    .run(ids.mixture, now, now);

  for (const [id, name] of [[ids.pumpType, "مضخة مستخدمة"], [ids.unusedPumpType, "مضخة غير مستخدمة"]]) {
    context.sqlite.prepare("INSERT INTO pump_types (id, name, status, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ?)").run(id, name, now, now);
  }
  for (const [id, name] of [[ids.delegate, "مندوب مستخدم"], [ids.unusedDelegate, "مندوب غير مستخدم"]]) {
    context.sqlite.prepare("INSERT INTO delegates (id, name, phone, status, created_at, updated_at) VALUES (?, ?, '', 'ACTIVE', ?, ?)").run(id, name, now, now);
  }
  for (const [id, name] of [[ids.castElement, "عنصر مستخدم"], [ids.unusedCastElement, "عنصر غير مستخدم"]]) {
    context.sqlite.prepare("INSERT INTO cast_elements (id, name, status, created_at, updated_at) VALUES (?, ?, 'ACTIVE', ?, ?)").run(id, name, now, now);
  }
}

function insertOrder(
  context: DatabaseContext,
  overrides: {
    postingStatus?: "DRAFT" | "POSTED" | "UNPOSTED";
    concreteGradeId?: string | null;
    mixtureId?: string | null;
    includeExtendedCatalog?: boolean;
  } = {}
): void {
  const concreteGradeId = overrides.concreteGradeId === undefined ? ids.grade : overrides.concreteGradeId;
  const mixtureId = overrides.mixtureId === undefined ? null : overrides.mixtureId;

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
        mixture_id,
        requested_quantity_m3,
        distance_km,
        pump_type,
        pump_type_id,
        delegate_id,
        cast_element_id,
        posting_status,
        created_at,
        updated_at
      )
      VALUES (?, 15, '2026-05-18', ?, ?, ?, ?, 20, 8, 'صب عادي', ?, ?, ?, ?, ?, ?)
    `
    )
    .run(
      ids.order,
      ids.customer,
      ids.project,
      concreteGradeId,
      mixtureId,
      overrides.includeExtendedCatalog ? ids.pumpType : null,
      overrides.includeExtendedCatalog ? ids.delegate : null,
      overrides.includeExtendedCatalog ? ids.castElement : null,
      overrides.postingStatus ?? "DRAFT",
      now,
      now
    );
}

function insertTicket(context: DatabaseContext): void {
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
      VALUES (?, 20, ?, '2026-05-18', '08:00', ?, ?, 10, 8, 'ACTIVE', 'NOT_PRINTED', 0, ?, ?)
    `
    )
    .run(ids.ticket, ids.order, ids.vehicle, ids.driver, now, now);
}

function insertCementMovement(context: DatabaseContext): void {
  context.sqlite
    .prepare(
      `
      INSERT INTO cement_stock_movements (
        id,
        occurred_at,
        direction,
        movement_type,
        quantity_kg,
        order_id,
        notes,
        affects_balance,
        created_at
      )
      VALUES (?, '2026-05-18', 'OUT', 'ORDER_POSTING', 6000, ?, 'حركة ترحيل طلبية', 1, ?)
    `
    )
    .run(ids.cementMovement, ids.order, now);
}
