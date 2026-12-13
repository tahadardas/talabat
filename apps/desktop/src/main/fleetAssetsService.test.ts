import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "@ready-mix/db";
import { AppService } from "./appService";
import { createServiceApiDispatcher } from "./serviceApiHandlers";

describe("fleet assets service", () => {
  let context: DatabaseContext;
  let service: AppService;
  let adminToken: string;
  let vehicleId: string;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    service = new AppService(context, "fleet-test-secret", "fleet-recovery-key");
    adminToken = service.login("admin", "admin123").token;
    vehicleId = randomUUID();
    insertVehicle(context, vehicleId, "501", "دمشق-501");
  });

  afterEach(() => closeDatabaseContext(context));

  it("creates audited maintenance and installed-part records", () => {
    const maintenance = createMaintenance(service, adminToken, vehicleId);
    const part = createPart(service, adminToken, vehicleId, maintenance.id);

    expect(service.fleetMaintenance(adminToken, { vehicleId })).toHaveLength(1);
    expect(service.fleetParts(adminToken, { vehicleId, status: "INSTALLED" })[0]?.id).toBe(part.id);
    expect(context.sqlite.prepare("SELECT action FROM audit_logs WHERE entity_id = ?").get(maintenance.id)).toMatchObject({
      action: "fleet.maintenance.create"
    });
    expect(context.sqlite.prepare("SELECT action FROM audit_logs WHERE entity_id = ?").get(part.id)).toMatchObject({
      action: "fleet.part.install"
    });
  });

  it("saves the daily ledger through the LAN-compatible dispatcher", async () => {
    seedTickets(service, adminToken, vehicleId, "2026-08-15", 75);

    const dispatch = createServiceApiDispatcher(service);
    const response = await dispatch({
      channel: "fleet.fuel.save",
      token: adminToken,
      data: {
        fuelDate: "2026-08-15",
        entries: [fuelEntry(vehicleId, "2026-08-15", { litersFilled: 45, unitPrice: 1.5, notes: "تعبئة نهاية الوردية" })]
      }
    });

    expect(response.ok).toBe(true);
    const ledger = service.fleetFuelLedger(adminToken, "2026-08-15");
    expect(ledger[0]).toMatchObject({ vehicleId, distanceKm: 150, litersFilled: 45, totalCost: 67.5 });
    expect(service.fleetFuelReport(adminToken, { fromDate: "2026-08-01", toDate: "2026-08-31", vehicleType: "" }).totals.litersPer100Km).toBe(30);
  });

  it("updates and voids maintenance and parts while keeping odometer history consistent", () => {
    const maintenance = createMaintenance(service, adminToken, vehicleId);
    const part = createPart(service, adminToken, vehicleId, maintenance.id);

    const updated = service.updateFleetMaintenance(adminToken, maintenance.id, {
      maintenanceType: "REPAIR",
      title: "صيانة محدثة",
      performedAt: "2026-08-16",
      odometerKm: 46_000,
      workshop: "ورشة أخرى",
      invoiceNo: "M-16",
      cost: 300,
      description: "تحديث",
      nextDueDate: "2027-02-16",
      nextDueOdometerKm: 56_000
    });
    expect(updated.cost).toBe(300);
    const syncedReading = context.sqlite
      .prepare("SELECT odometer_km AS km, source FROM vehicle_odometer_readings WHERE entity_type = 'MAINTENANCE' AND entity_id = ? AND status = 'ACTIVE'")
      .get(maintenance.id) as { km: number; source: string };
    expect(syncedReading).toMatchObject({ km: 46_000, source: "MAINTENANCE" });

    const updatedPart = service.updateFleetPart(adminToken, part.id, {
      partName: "مضخة مازوت محدثة",
      installedAt: "2026-08-16",
      installedOdometerKm: 46_000,
      cost: 200,
      warrantyUntil: "2027-08-16",
      maintenanceRecordId: maintenance.id
    });
    expect(updatedPart).toMatchObject({ partName: "مضخة مازوت محدثة", cost: 200 });

    const voidedMaintenance = service.voidFleetMaintenance(adminToken, maintenance.id, { voidReason: "صيانة مكررة" });
    expect(voidedMaintenance.status).toBe("VOIDED");
    const unlinkedPart = service.fleetParts(adminToken, { vehicleId, status: "ALL" }).find((row) => row.id === part.id);
    expect(unlinkedPart?.maintenanceRecordId).toBeNull();
    expect(
      (context.sqlite.prepare("SELECT status FROM vehicle_odometer_readings WHERE entity_type = 'MAINTENANCE' AND entity_id = ?").get(maintenance.id) as { status: string }).status
    ).toBe("VOIDED");

    const voidedPart = service.voidFleetPart(adminToken, part.id, { voidReason: "قطعة خاطئة" });
    expect(voidedPart.status).toBe("VOIDED");
    expect(context.sqlite.prepare("SELECT action FROM audit_logs WHERE entity_id = ? AND action = 'fleet.part.void'").get(part.id)).toBeTruthy();
    expect(context.sqlite.prepare("SELECT action FROM audit_logs WHERE entity_id = ? AND action = 'fleet.maintenance.void'").get(maintenance.id)).toBeTruthy();
  });

  it("validates odometer readings monotonically and voids manual readings", () => {
    const first = service.addFleetOdometer(adminToken, { vehicleId, readingDate: "2026-08-10", odometerKm: 1_000, notes: "" });
    expect(() => service.addFleetOdometer(adminToken, { vehicleId, readingDate: "2026-08-11", odometerKm: 999, notes: "" })).toThrow("أقل من آخر قراءة");
    service.addFleetOdometer(adminToken, { vehicleId, readingDate: "2026-08-11", odometerKm: 1_200, notes: "" });

    expect(service.fleetOdometer(adminToken, { vehicleId })[0]?.odometerKm).toBe(1_200);
    const voided = service.voidFleetOdometer(adminToken, first.id, { voidReason: "قراءة خاطئة" });
    expect(voided.status).toBe("VOIDED");
    expect(service.fleetOdometer(adminToken, { vehicleId })).toHaveLength(1);
    expect(service.fleetOdometer(adminToken, { vehicleId, includeVoided: true })).toHaveLength(2);
  });

  it("stores fuel invoice fields, manual distance, and supports void then reactivation", async () => {
    const dispatch = createServiceApiDispatcher(service);
    await dispatch({
      channel: "fleet.fuel.save",
      token: adminToken,
      data: {
        fuelDate: "2026-08-20",
        entries: [fuelEntry(vehicleId, "2026-08-20", {
          manualDistanceKm: 40,
          litersFilled: 30,
          unitPrice: 1.2,
          station: "محطة الشام",
          supplierName: "مورد المازوت",
          invoiceNo: "INV-77",
          fuelType: "DIESEL",
          fueledByName: "أحمد",
          notes: "وردية صباحية"
        })]
      }
    });

    const row = service.fleetFuelLedger(adminToken, "2026-08-20")[0]!;
    expect(row).toMatchObject({
      distanceKm: 40,
      litersFilled: 30,
      totalCost: 36,
      station: "محطة الشام",
      invoiceNo: "INV-77",
      fueledByName: "أحمد",
      status: "ACTIVE"
    });

    service.voidFleetFuelEntry(adminToken, row.entryId!, { voidReason: "تعبئة مكررة" });
    const voided = service.fleetFuelLedger(adminToken, "2026-08-20")[0]!;
    expect(voided.status).toBe("VOIDED");
    expect(service.fleetFuelReport(adminToken, { fromDate: "2026-08-01", toDate: "2026-08-31", vehicleType: "" }).totals.entryCount).toBe(0);

    await dispatch({
      channel: "fleet.fuel.save",
      token: adminToken,
      data: {
        fuelDate: "2026-08-20",
        entries: [fuelEntry(vehicleId, "2026-08-20", { manualDistanceKm: 45, litersFilled: 28, unitPrice: 1.25, expectedVersion: voided.version ?? 2 })]
      }
    });
    const reactivated = service.fleetFuelLedger(adminToken, "2026-08-20")[0]!;
    expect(reactivated).toMatchObject({ status: "ACTIVE", litersFilled: 28 });
  });

  it("stores attachments for parts and maintenance with ownership checks", () => {
    const maintenance = createMaintenance(service, adminToken, vehicleId);
    const attachment = service.addFleetAttachment(adminToken, {
      vehicleId,
      entityType: "MAINTENANCE",
      entityId: maintenance.id,
      fileName: "invoice.png",
      mimeType: "image/png",
      sizeBytes: 5,
      dataBase64: Buffer.from("hello").toString("base64")
    });
    expect(service.fleetAttachments(adminToken, { entityType: "MAINTENANCE", entityId: maintenance.id })).toHaveLength(1);
    expect(service.fleetAttachment(adminToken, attachment.id)!.dataBase64).toBe(Buffer.from("hello").toString("base64"));

    const otherVehicleId = randomUUID();
    insertVehicle(context, otherVehicleId, "777", "دمشق-777");
    expect(() => service.addFleetAttachment(adminToken, {
      vehicleId: otherVehicleId,
      entityType: "MAINTENANCE",
      entityId: maintenance.id,
      fileName: "wrong.png",
      mimeType: "image/png",
      sizeBytes: 5,
      dataBase64: Buffer.from("hello").toString("base64")
    })).toThrow("نفس سيارة السجل");

    service.deleteFleetAttachment(adminToken, attachment.id);
    expect(service.fleetAttachments(adminToken, { entityType: "MAINTENANCE", entityId: maintenance.id })).toHaveLength(0);
  });

  it("reports due and warranty alerts for owned vehicles", () => {
    const maintenance = service.addFleetMaintenance(adminToken, {
      vehicleId,
      maintenanceType: "PREVENTIVE",
      title: "صيانة قادمة",
      performedAt: isoDate(-10),
      odometerKm: 1_000,
      cost: 100,
      nextDueDate: isoDate(3),
      nextDueOdometerKm: 1_500
    });
    service.addFleetMaintenance(adminToken, {
      vehicleId,
      maintenanceType: "REPAIR",
      title: "صيانة متأخرة",
      performedAt: isoDate(-20),
      odometerKm: 900,
      cost: 50,
      nextDueDate: isoDate(-2)
    });
    service.addFleetMaintenance(adminToken, {
      vehicleId,
      maintenanceType: "INSPECTION",
      title: "فحص بتاريخ قريب",
      performedAt: isoDate(-5),
      odometerKm: 950,
      cost: 0,
      nextDueDate: isoDate(5)
    });
    service.addFleetPart(adminToken, {
      vehicleId,
      maintenanceRecordId: maintenance.id,
      partName: "فلتر",
      installedAt: isoDate(-30),
      installedOdometerKm: 800,
      cost: 40,
      warrantyUntil: isoDate(5)
    });

    const alerts = service.fleetAlerts(adminToken, { withinDays: 30, withinKm: 1_000 });
    expect(alerts.some((alert) => alert.kind === "MAINTENANCE_OVERDUE" && alert.severity === "CRITICAL")).toBe(true);
    expect(alerts.some((alert) => alert.kind === "MAINTENANCE_DUE_DATE" && alert.vehicleId === vehicleId)).toBe(true);
    expect(alerts.some((alert) => alert.kind === "MAINTENANCE_DUE_ODOMETER" && alert.kmRemaining === 500)).toBe(true);
    expect(alerts.some((alert) => alert.kind === "WARRANTY_EXPIRING" && alert.severity === "WARNING")).toBe(true);
  });

  it("builds a monthly cost report from actual fuel, maintenance, and parts costs", () => {
    service.updateFleetSettings(adminToken, { tripDistanceFactor: 2 });
    service.addFleetMaintenance(adminToken, {
      vehicleId,
      maintenanceType: "REPAIR",
      title: "تكلفة صيانة",
      performedAt: "2026-08-15",
      odometerKm: 1_000,
      cost: 100,
      nextDueDate: null
    });
    service.addFleetPart(adminToken, {
      vehicleId,
      partName: "قطعة بتكلفة",
      installedAt: "2026-08-15",
      installedOdometerKm: 1_000,
      cost: 50,
      warrantyUntil: null
    });
    service.saveFleetFuelLedger(adminToken, {
      fuelDate: "2026-08-15",
      entries: [fuelEntry(vehicleId, "2026-08-15", { manualDistanceKm: 50, litersFilled: 20, unitPrice: 1.5 })]
    });

    const report = service.fleetCostReport(adminToken, { fromDate: "2026-08-01", toDate: "2026-08-31", vehicleType: "" });
    expect(report.totals).toMatchObject({
      fuelCost: 30,
      maintenanceCost: 100,
      partsCost: 50,
      totalCost: 180,
      totalDistanceKm: 50,
      litersFilled: 20
    });
    expect(report.byMonth[0]).toMatchObject({ key: "2026-08", fuelCost: 30, maintenanceCost: 100, partsCost: 50, totalCost: 180 });
    expect(service.fleetSettings(adminToken).tripDistanceFactor).toBe(2);
  });

  it("mirrors legacy oil changes as read-only OIL_CHANGE maintenance records", () => {
    const oil = service.addOilChange(adminToken, { vehicleId, changedAt: "2026-08-01", odometerKm: 900, notes: "زيت قديم" });
    const records = service.fleetMaintenance(adminToken, { vehicleId, status: "ALL" });
    const mirror = records.find((record) => record.maintenanceType === "OIL_CHANGE");
    expect(mirror).toMatchObject({ legacySource: "vehicle_oil_changes", legacyId: oil.id });
    expect(() => service.updateFleetMaintenance(adminToken, mirror!.id, {
      maintenanceType: "OIL_CHANGE",
      title: "محاولة تعديل",
      performedAt: "2026-08-01",
      odometerKm: 900,
      cost: 0
    })).toThrow("غيار الزيت القديمة");
  });

  it("does not grant management to a view-only fleet role", () => {
    const roleId = randomUUID();
    const userId = randomUUID();
    const now = new Date().toISOString();
    context.sqlite.prepare("INSERT INTO roles (id, name, description, created_at, updated_at) VALUES (?, 'Fleet Viewer', '', ?, ?)").run(roleId, now, now);
    const permissionId = (context.sqlite.prepare("SELECT id FROM permissions WHERE code = 'fleet.assets.view'").get() as { id: string }).id;
    context.sqlite.prepare("INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)").run(roleId, permissionId);
    context.sqlite
      .prepare(
        "INSERT INTO users (id, username, password_hash, display_name, role_id, is_active, must_change_password, created_at, updated_at) SELECT ?, 'fleet-viewer', password_hash, 'مراقب الأسطول', ?, 1, 0, ?, ? FROM users WHERE username = 'admin'"
      )
      .run(userId, roleId, now, now);
    const viewerToken = service.login("fleet-viewer", "admin123").token;

    expect(service.fleetVehicles(viewerToken)).toHaveLength(1);
    expect(() =>
      service.addFleetMaintenance(viewerToken, {
        vehicleId,
        maintenanceType: "OTHER",
        title: "محاولة غير مصرح بها",
        performedAt: "2026-08-15",
        odometerKm: 0,
        cost: 0
      })
    ).toThrow("ليس لديك الصلاحية المطلوبة");
    expect(() => service.fleetCostReport(viewerToken, { fromDate: "2026-08-01", toDate: "2026-08-31", vehicleType: "" })).toThrow("ليس لديك الصلاحية المطلوبة");
  });
});

function insertVehicle(context: DatabaseContext, id: string, vehicleNo: string, plateNo: string): void {
  const now = new Date().toISOString();
  context.sqlite
    .prepare(
      "INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, status, created_at, updated_at) VALUES (?, ?, ?, 'MIXER', 'owned', 'ACTIVE', ?, ?)"
    )
    .run(id, vehicleNo, plateNo, now, now);
}

function createMaintenance(service: AppService, token: string, vehicleId: string): { id: string } {
  return service.addFleetMaintenance(token, {
    vehicleId,
    maintenanceType: "REPAIR",
    title: "صيانة مضخة المازوت",
    performedAt: "2026-08-15",
    odometerKm: 45_000,
    workshop: "ورشة الشركة",
    invoiceNo: "M-15",
    cost: 250,
    description: "تبديل القطعة التالفة",
    nextDueDate: "2027-02-15",
    nextDueOdometerKm: 55_000
  });
}

function createPart(service: AppService, token: string, vehicleId: string, maintenanceRecordId: string): { id: string } {
  return service.addFleetPart(token, {
    vehicleId,
    maintenanceRecordId,
    partName: "مضخة مازوت",
    category: "محرك",
    partNumber: "FP-100",
    serialNumber: "FP-SERIAL-501",
    manufacturer: "Bosch",
    installedAt: "2026-08-15",
    installedOdometerKm: 45_000,
    cost: 180,
    supplier: "مورد معتمد",
    warrantyUntil: "2027-08-15",
    notes: "قطعة أصلية"
  });
}

function seedTickets(service: AppService, token: string, vehicleId: string, ticketDate: string, distanceKm: number): void {
  const customer = service.createCustomer(token, { name: "زبون مسافة تلقائية", phone: "", address: "" });
  const project = service.createProject(token, { customerId: customer.id, name: "مشروع مسافة تلقائية", area: "", address: "" });
  const grade = service.createConcreteGrade(token, { name: "350", cementKgPerM3: 350 });
  const driver = service.createDriver(token, { name: "سائق المسافة", phone: "" });
  const order = service.createOrder(token, {
    orderDate: ticketDate,
    customerId: customer.id,
    projectId: project.id,
    concreteGradeId: grade.id,
    mixtureId: null,
    requestedQuantityM3: 20,
    distanceKm,
    pumpType: "صب عادي",
    pumpTypeId: null,
    delegateId: null,
    castElementId: null,
    pumpOwnership: "owned"
  });
  for (const departureTime of ["08:00", "10:00"]) {
    service.createTicket(token, {
      orderId: order.id,
      ticketDate,
      departureTime,
      vehicleId,
      vehicleOwnership: "owned",
      driverId: driver.id,
      deliveredQuantityM3: 5
    });
  }
}

function fuelEntry(
  vehicleId: string,
  fuelDate: string,
  overrides: Partial<{
    manualDistanceKm: number;
    litersFilled: number;
    unitPrice: number;
    station: string;
    supplierName: string;
    invoiceNo: string;
    fuelType: string;
    fueledByName: string;
    expectedVersion: number;
    notes: string;
  }> = {}
): Record<string, unknown> {
  return {
    vehicleId,
    fuelDate,
    manualDistanceKm: 0,
    litersFilled: 0,
    unitPrice: 0,
    station: "",
    supplierName: "",
    invoiceNo: "",
    fuelType: "DIESEL",
    fueledByName: "",
    expectedVersion: 0,
    notes: "",
    ...overrides
  };
}

function isoDate(offsetDays: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}
