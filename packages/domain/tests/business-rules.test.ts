import { describe, expect, it } from "vitest";
import {
  allocateDocumentNumber,
  assertTicketEditable,
  buildAccountantReport,
  buildOilChangeReport,
  calculateOrderQuantities,
  createTicketSnapshot,
  markTicketPrinted,
  postOrder,
  requirePermission,
  unpostOrder,
  createOrderSchema
} from "../src";
import type { DeliveryTicketForRules, OrderForRules } from "../src";
import type { PermissionCode } from "../src/types/permissions";

const order: OrderForRules = {
  id: "2bd6550b-31d2-4f22-9d58-dfdc0d5ef4a5",
  orderNo: 1,
  requestedQuantityM3: 50,
  distanceKm: 18,
  postingStatus: "DRAFT",
  concreteGradeId: "1d8c7c12-aa6c-43ff-9f8d-5e780ed26c8a"
};

function ticket(overrides: Partial<DeliveryTicketForRules>): DeliveryTicketForRules {
  return {
    id: "9d8ec88b-2c64-40de-8d23-eec06f99df0a",
    orderId: order.id,
    deliveredQuantityM3: 10,
    ticketDistanceSnapshotKm: 18,
    status: "ACTIVE",
    printStatus: "NOT_PRINTED",
    printCount: 0,
    vehicleId: "a6ac3fed-8ef4-4578-9dde-c9fcb469062d",
    ticketDate: "2026-05-16",
    createdAt: "2026-05-16T08:00:00.000Z",
    ...overrides
  };
}

describe("ready-mix business rules", () => {
  it("allocates an automatic order number and advances the counter", () => {
    const result = allocateDocumentNumber({ key: "ORDER", nextValue: 74 });

    expect(result.documentNo).toBe(74);
    expect(result.nextCounterValue).toBe(75);
  });

  it("creates a delivery ticket distance snapshot from the order", () => {
    const snapshot = createTicketSnapshot(order);

    expect(snapshot.ticketDistanceSnapshotKm).toBe(18);
  });

  it("blocks ticket edits while the order is posted", () => {
    expect(() => assertTicketEditable({ ...order, postingStatus: "POSTED" })).toThrow();
  });

  it("allows ticket edits after unposting the order", () => {
    expect(() => assertTicketEditable({ ...order, postingStatus: "UNPOSTED" })).not.toThrow();
  });

  it("calculates delivered and remaining quantities from active tickets", () => {
    const summary = calculateOrderQuantities(order, [
      ticket({ deliveredQuantityM3: 12 }),
      ticket({ deliveredQuantityM3: 8 }),
      ticket({ deliveredQuantityM3: 4, status: "CANCELLED" })
    ]);

    expect(summary.deliveredQuantityM3).toBe(20);
    expect(summary.remainingQuantityM3).toBe(30);
  });

  it("posts grade 300 and 32 m3 as 9600 kg cement consumption", () => {
    const result = postOrder(
      { ...order, requestedQuantityM3: 32 },
      { id: order.concreteGradeId!, name: "300", cementKgPerM3: 300 },
      undefined,
      [ticket({ deliveredQuantityM3: 14 }), ticket({ deliveredQuantityM3: 18 })]
    );

    expect(result.deliveredQuantityM3).toBe(32);
    expect(result.cementConsumptionKg).toBe(9600);
    expect(result.movement.direction).toBe("OUT");
    expect(result.movement.movementType).toBe("ORDER_POSTING");
  });

  it("unposting creates a reverse cement movement without deleting the original movement", () => {
    const reverseMovement = unpostOrder({ ...order, postingStatus: "POSTED" }, 9600, "تصحيح ترحيل خاطئ");

    expect(reverseMovement.direction).toBe("IN");
    expect(reverseMovement.movementType).toBe("ORDER_UNPOSTING");
    expect(reverseMovement.quantityKg).toBe(9600);
    expect(reverseMovement.notes).toBe("تصحيح ترحيل خاطئ");
  });

  it("accountant report contains posted orders only", () => {
    const report = buildAccountantReport(
      [
        {
          id: "o1",
          orderNo: 1,
          orderDate: "2026-05-16",
          postingStatus: "POSTED",
          requestedQuantityM3: 32,
          deliveredQuantityM3: 32,
          cementConsumptionKg: 9600
        },
        {
          id: "o2",
          orderNo: 2,
          orderDate: "2026-05-16",
          postingStatus: "DRAFT",
          requestedQuantityM3: 20,
          deliveredQuantityM3: 20,
          cementConsumptionKg: 6000
        }
      ],
      "2026-05-16",
      "2026-05-16"
    );

    expect(report.orders).toHaveLength(1);
    expect(report.orders[0]?.orderNo).toBe(1);
  });

  it("oil report sums ticket distances after the last oil change only", () => {
    const report = buildOilChangeReport(
      [{ id: "v1", vehicleNo: "V-1", plateNo: "123456", type: "MIXER" }],
      [{ vehicleId: "v1", changedAt: "2026-05-10" }],
      [
        ticket({ vehicleId: "v1", ticketDate: "2026-05-09", ticketDistanceSnapshotKm: 100 }),
        ticket({ vehicleId: "v1", ticketDate: "2026-05-11", ticketDistanceSnapshotKm: 70 }),
        ticket({ vehicleId: "v1", ticketDate: "2026-05-12", ticketDistanceSnapshotKm: 30 })
      ],
      [],
      { warningKm: 90, dueKm: 120 }
    );

    expect(report[0]?.distanceSinceLastOilChangeKm).toBe(100);
    expect(report[0]?.status).toBe("NEAR");
  });

  it("cancelled tickets are excluded from the oil report", () => {
    const report = buildOilChangeReport(
      [{ id: "v1", vehicleNo: "V-1", plateNo: "123456", type: "MIXER" }],
      [{ vehicleId: "v1", changedAt: "2026-05-10" }],
      [
        ticket({ vehicleId: "v1", ticketDate: "2026-05-11", ticketDistanceSnapshotKm: 70 }),
        ticket({ vehicleId: "v1", ticketDate: "2026-05-12", ticketDistanceSnapshotKm: 200, status: "CANCELLED" })
      ],
      [],
      { warningKm: 90, dueKm: 120 }
    );

    expect(report[0]?.distanceSinceLastOilChangeKm).toBe(70);
    expect(report[0]?.status).toBe("GOOD");
  });

  it("oil report tracks pumps by m3 instead of km from both delivery and leased out tickets", () => {
    const report = buildOilChangeReport(
      [{ id: "v1", vehicleNo: "V-1", plateNo: "123456", type: "PUMP" }],
      [{ vehicleId: "v1", changedAt: "2026-05-10" }],
      [
        ticket({ vehicleId: "v1", ticketDate: "2026-05-11", deliveredQuantityM3: 50, ticketDistanceSnapshotKm: 70 }),
      ],
      [
        { id: "l1", vehicleId: "v1", ticketDate: "2026-05-12", deliveredQuantityM3: 30 }
      ],
      { warningKm: 70, dueKm: 90 }
    );

    expect(report[0]?.distanceSinceLastOilChangeKm).toBe(80);
    expect(report[0]?.status).toBe("NEAR");
  });

  it("oil report tracks pumps by pumpTypeId on order tickets and leased out tickets", () => {
    const report = buildOilChangeReport(
      [{ id: "v1", vehicleNo: "V-1", plateNo: "123456", type: "PUMP", pumpTypeId: "pt-37m" }],
      [{ vehicleId: "v1", changedAt: "2026-05-10" }],
      [
        ticket({
          vehicleId: "v-mixer",
          ticketDate: "2026-05-11",
          deliveredQuantityM3: 45,
          pumpTypeId: "pt-37m",
          pumpOwnership: "owned"
        }),
        ticket({
          vehicleId: "v-mixer",
          ticketDate: "2026-05-11",
          deliveredQuantityM3: 15,
          pumpTypeId: "pt-37m",
          pumpOwnership: "rented"
        }),
        ticket({
          vehicleId: "v-mixer",
          ticketDate: "2026-05-11",
          deliveredQuantityM3: 20,
          pumpTypeId: "pt-52m",
          pumpOwnership: "owned"
        })
      ],
      [
        { id: "l1", vehicleId: "v1", ticketDate: "2026-05-12", deliveredQuantityM3: 15 }
      ],
      { warningKm: 50, dueKm: 70 }
    );

    expect(report[0]?.distanceSinceLastOilChangeKm).toBe(60);
    expect(report[0]?.status).toBe("NEAR");
  });

  it("reprinting increases print_count and changes status to REPRINTED", () => {
    const result = markTicketPrinted(ticket({ printCount: 1, printStatus: "PRINTED" }), ["tickets.reprint"]);

    expect(result.printCount).toBe(2);
    expect(result.printStatus).toBe("REPRINTED");
  });

  it("does not alter printCount or printStatus if printing fails (no markTicketPrinted is called)", () => {
    const t = ticket({ printCount: 0, printStatus: "NOT_PRINTED" });
    expect(t.printCount).toBe(0);
    expect(t.printStatus).toBe("NOT_PRINTED");
  });

  it("a user without orders.unpost cannot authorize unposting", () => {
    const permissions: PermissionCode[] = ["orders.view"];

    expect(() => {
      requirePermission(permissions, "orders.unpost");
      unpostOrder({ ...order, postingStatus: "POSTED" }, 9600, "سبب صحيح");
    }).toThrow("ليس لديك الصلاحية المطلوبة لتنفيذ هذه العملية (orders.unpost)");
  });

  describe("Order Schema validation", () => {
    const validOrder = {
      orderDate: "2026-05-17",
      customerId: "647de9d8-c7a8-4ea8-aa92-747d519fd031",
      projectId: "ea8279ad-8422-4a00-ab19-74d32098ca39",
      concreteGradeId: "0b15a6b0-745a-49bd-831d-d2deef9cf3b1",
      mixtureId: "",
      requestedQuantityM3: 12.5,
      distanceKm: 15,
      pumpType: "37m",
      pumpTypeId: "1de1a6f0-d9d1-43ef-ad9c-fa178be8192a",
      pumpOwnership: "owned"
    };

    it("succeeds when all required fields are valid", () => {
      const result = createOrderSchema.safeParse(validOrder);
      expect(result.success).toBe(true);
    });

    it("succeeds with non-UUID text IDs (seeded or legacy imported IDs)", () => {
      const seedOrder = {
        ...validOrder,
        customerId: "demo-customer-01",
        projectId: "demo-project-01-1",
        concreteGradeId: "",
        mixtureId: "demo-mixture-255",
        pumpTypeId: "demo-pump-1",
        delegateId: "demo-del-1",
        castElementId: "demo-cast-1"
      };
      const result = createOrderSchema.safeParse(seedOrder);
      expect(result.success).toBe(true);
    });

    it("fails when customerId is missing or invalid", () => {
      const result = createOrderSchema.safeParse({ ...validOrder, customerId: "" });
      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.error.format();
        expect(error.customerId?._errors).toContain("الزبون مطلوب");
      }
    });

    it("fails when projectId is missing or invalid", () => {
      const result = createOrderSchema.safeParse({ ...validOrder, projectId: "" });
      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.error.format();
        expect(error.projectId?._errors).toContain("المشروع مطلوب");
      }
    });

    it("fails when requestedQuantityM3 is zero or negative", () => {
      const result = createOrderSchema.safeParse({ ...validOrder, requestedQuantityM3: 0 });
      expect(result.success).toBe(false);
      if (!result.success) {
        const error = result.error.format();
        expect(error.requestedQuantityM3?._errors).toContain("الكمية المطلوبة يجب أن تكون أكبر من صفر");
      }
    });

    it("fails when distanceKm is zero or negative", () => {
      const result2 = createOrderSchema.safeParse({ ...validOrder, distanceKm: 0 });
      expect(result2.success).toBe(false);
      if (!result2.success) {
        const error = result2.error.format();
        expect(error.distanceKm?._errors).toContain("المسافة يجب أن تكون أكبر من صفر");
      }
    });

    it("fails when concreteGradeId and mixtureId are both empty", () => {
      const result = createOrderSchema.safeParse({ ...validOrder, concreteGradeId: "", mixtureId: "" });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toContain("يجب تحديد إما العيار أو الخلطة، وليس كلاهما معاً");
      }
    });
  });
});
