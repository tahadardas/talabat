import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabaseContext, createDatabaseContext, seedDatabase, type DatabaseContext } from "@ready-mix/db";
import { formatTime12h, todayIsoDate } from "@ready-mix/shared";
import { AppService } from "./appService";

describe("AppService production authorization policies", () => {
  let context: DatabaseContext;
  let service: AppService;
  let adminToken: string;
  let managerToken: string;
  let adminUserId: string;
  let managerRoleId: string;
  let fixture: ReturnType<typeof insertOperationalFixtures>;

  beforeEach(() => {
    context = createDatabaseContext(":memory:");
    seedDatabase(context, { includeConcreteGradeDefaults: false });
    service = new AppService(context, "test-jwt-secret", "test-recovery-key");
    const adminLogin = service.login("admin", "admin123");
    adminToken = adminLogin.token;
    adminUserId = adminLogin.user.id;
    managerRoleId = (context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Manager'").get() as { id: string }).id;
    service.createUser(adminToken, {
      username: "manager",
      password: "manager123",
      displayName: "مدير التشغيل",
      roleId: managerRoleId
    });
    managerToken = service.login("manager", "manager123").token;
    fixture = insertOperationalFixtures(context);
  }, 60_000);

  afterEach(() => closeDatabaseContext(context), 30_000);

  it("shows receipt times on a 12-hour clock", () => {
    expect(["00:05", "08:30", "12:00", "14:52", "23:59"].map(formatTime12h)).toEqual(["12:05 ص", "8:30 ص", "12:00 م", "2:52 م", "11:59 م"]);
  });

  it("checks print permission before printing and marks only real reprints", () => {
    const order = createOrder(service, adminToken, fixture, todayIsoDate());
    const ticket = createTicket(service, adminToken, fixture, order.id, todayIsoDate());
    const viewerRole = context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Viewer'").get() as { id: string };
    service.createUser(adminToken, { username: "viewer-print", password: "viewer123", displayName: "مشاهد", roleId: viewerRole.id });
    const viewerToken = service.login("viewer-print", "viewer123").token;

    expect(() => service.preparePrintTicket(viewerToken, ticket.id)).toThrow();

    const first = service.preparePrintTicket(adminToken, ticket.id).html;
    expect(first).toContain("عدد مرات الطباعة: 1 ");
    expect(first).not.toContain("إعادة طباعة");
    expect(first).toContain("<td>8:30 ص</td>");
    service.confirmTicketPrinted(adminToken, ticket.id);

    const second = service.preparePrintTicket(adminToken, ticket.id).html;
    expect(second).toContain("عدد مرات الطباعة: 2 ");
    expect(second).toContain("إعادة طباعة");
  });

  it("allows only Admin to hard-delete unreferenced master data", () => {
    const grade = service.createConcreteGrade(managerToken, { name: "عيار إداري", cementKgPerM3: 355 });

    expect(() => service.deleteConcreteGrade(managerToken, grade.id, "تنظيف سجل اختباري")).toThrow("هذه العملية متاحة لمدير النظام فقط");
    expect(() => service.deleteConcreteGrade(adminToken, grade.id, "تنظيف سجل اختباري")).not.toThrow();
  });

  it("requires a deletion reason and exposes an immutable deletion audit view", () => {
    const customer = service.createCustomer(adminToken, {
      name: "زبون للحذف الاختباري",
      phone: "",
      address: ""
    });

    expect(() => service.deleteCustomer(adminToken, customer.id, " ")).toThrow("سبب الحذف مطلوب");
    expect(service.listCustomers(adminToken).some((row) => row.id === customer.id)).toBe(true);

    service.deleteCustomer(adminToken, customer.id, "سجل مكرر أُدخل أثناء الاختبار");
    expect(service.listCustomers(adminToken).some((row) => row.id === customer.id)).toBe(false);

    const deletion = service.listDeletionLogs(adminToken).find((row) => row.entityId === customer.id);
    expect(deletion).toMatchObject({
      action: "customers.delete",
      entityType: "customers",
      entityLabel: "زبون للحذف الاختباري",
      reason: "سجل مكرر أُدخل أثناء الاختبار",
      actorUserId: adminUserId,
      actorUsername: "admin",
      hasCompleteSnapshot: true,
      snapshotVersion: 1,
      snapshot: {
        id: customer.id,
        name: "زبون للحذف الاختباري"
      }
    });
    expect(deletion?.createdAt).toEqual(expect.any(String));
    expect(() => context.sqlite.prepare("UPDATE audit_logs SET action = 'tampered' WHERE id = ?").run(deletion?.id)).toThrow("AUDIT_LOG_IMMUTABLE");
    expect(() => context.sqlite.prepare("DELETE FROM audit_logs WHERE id = ?").run(deletion?.id)).toThrow("AUDIT_LOG_IMMUTABLE");
    expect(service.listDeletionLogs(adminToken).find((row) => row.id === deletion?.id)?.action).toBe("customers.delete");
  });

  it("preserves complete order and ticket snapshots before deletion", () => {
    const order = createOrder(service, adminToken, fixture, todayIsoDate());
    const ticket = createTicket(service, adminToken, fixture, order.id, todayIsoDate());

    expect(service.deleteTicket(adminToken, ticket.id, "إيصال تجريبي مكرر")).toBe(true);
    const ticketDeletion = service.listDeletionLogs(adminToken).find((row) => row.entityId === ticket.id);
    expect(ticketDeletion).toMatchObject({
      entityType: "delivery_tickets",
      hasCompleteSnapshot: true,
      snapshotVersion: 1,
      snapshot: {
        ticket: {
          id: ticket.id,
          orderId: order.id,
          ticketNo: ticket.ticketNo,
          ticketDate: todayIsoDate(),
          vehicleNo: "V-POLICY",
          plateNo: "123-TEST",
          driverName: "سائق سياسات",
          deliveredQuantityM3: 5,
          ticketDistanceSnapshotKm: 8
        },
        order: {
          id: order.id,
          orderNo: order.orderNo,
          orderDate: todayIsoDate(),
          requestedQuantityM3: 20,
          distanceKm: 8
        },
        customerName: "زبون سياسات",
        projectName: "مشروع سياسات",
        concreteGradeName: "330"
      }
    });

    expect(service.deleteOrder(adminToken, order.id, "طلبية تجريبية مكررة")).toBe(true);
    const orderDeletion = service.listDeletionLogs(adminToken).find((row) => row.entityId === order.id);
    expect(orderDeletion).toMatchObject({
      entityType: "orders",
      hasCompleteSnapshot: true,
      snapshotVersion: 1,
      snapshot: {
        order: {
          id: order.id,
          orderNo: order.orderNo,
          orderDate: todayIsoDate(),
          customerId: fixture.customerId,
          projectId: fixture.projectId,
          requestedQuantityM3: 20,
          distanceKm: 8
        },
        customerName: "زبون سياسات",
        projectName: "مشروع سياسات",
        concreteGrade: {
          id: fixture.gradeId,
          name: "330",
          cementKgPerM3: 330
        }
      }
    });
  });

  it("keeps legacy deletion logs readable and marks their snapshot as limited", () => {
    const legacyEntityId = randomUUID();
    context.sqlite.prepare(`
      INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at)
      VALUES (?, ?, 'orders.delete', 'orders', ?, ?, ?)
    `).run(
      randomUUID(),
      adminUserId,
      legacyEntityId,
      JSON.stringify({ orderNo: 77, entityLabel: "الطلبية رقم 77", deletionReason: "حذف قديم" }),
      new Date().toISOString()
    );

    const legacyDeletion = service.listDeletionLogs(adminToken).find((row) => row.entityId === legacyEntityId);
    expect(legacyDeletion).toMatchObject({
      entityLabel: "الطلبية رقم 77",
      reason: "حذف قديم",
      hasCompleteSnapshot: false,
      snapshotVersion: null,
      snapshotSource: "deletion_context",
      snapshot: { orderNo: 77 },
      context: {}
    });
  });

  it("reconstructs legacy deletion snapshots from the entity's earlier audit history", () => {
    const legacyUserId = randomUUID();
    const adminRoleId = (context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Admin'").get() as { id: string }).id;
    const deletedAt = new Date();
    const createdAt = new Date(deletedAt.getTime() - 3_600_000).toISOString();
    const updatedAt = new Date(deletedAt.getTime() - 1_800_000).toISOString();

    context.sqlite.prepare(
      "INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at) VALUES (?, ?, 'users.create', 'users', ?, ?, ?)"
    ).run(randomUUID(), adminUserId, legacyUserId, JSON.stringify({ username: "legacy-taha", roleId: adminRoleId }), createdAt);
    context.sqlite.prepare(
      "INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at) VALUES (?, ?, 'users.update', 'users', ?, ?, ?)"
    ).run(randomUUID(), adminUserId, legacyUserId, JSON.stringify({ username: "legacy-taha", displayName: "طه القديم", roleId: managerRoleId, isActive: true }), updatedAt);
    context.sqlite.prepare(
      "INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at) VALUES (?, ?, 'users.delete', 'users', ?, ?, ?)"
    ).run(randomUUID(), adminUserId, legacyUserId, JSON.stringify({ username: "legacy-taha" }), deletedAt.toISOString());

    const recovered = service.listDeletionLogs(adminToken).find((entry) => entry.entityId === legacyUserId);
    expect(recovered).toMatchObject({
      hasCompleteSnapshot: false,
      snapshotSource: "audit_history",
      snapshot: {
        username: "legacy-taha",
        displayName: "طه القديم",
        roleId: managerRoleId,
        roleName: "Manager",
        isActive: true
      }
    });
    expect(JSON.stringify(recovered?.snapshot)).not.toMatch(/password/i);
  });

  it("never exposes passwordHash from users.list", () => {
    const users = service.listUsers(adminToken);

    expect(users.length).toBeGreaterThan(0);
    expect(users.every((user) => !Object.prototype.hasOwnProperty.call(user, "passwordHash"))).toBe(true);
  });

  it("enforces safe user deletion rules", () => {
    const safeUser = service.createUser(adminToken, {
      username: "safe-user",
      password: "safe-user-123",
      displayName: "مستخدم غير مرتبط",
      roleId: managerRoleId
    });
    expect(() => service.deleteUser(managerToken, safeUser.id, "حساب اختباري زائد")).toThrow("هذه العملية متاحة لمدير النظام فقط");
    expect(() => service.deleteUser(adminToken, safeUser.id, "حساب اختباري زائد")).not.toThrow();
    const deletedUserAudit = service.listDeletionLogs(adminToken).find((row) => row.entityId === safeUser.id);
    expect(deletedUserAudit?.snapshot).toMatchObject({ username: "safe-user", displayName: "مستخدم غير مرتبط" });
    expect(JSON.stringify(deletedUserAudit?.snapshot)).not.toContain("passwordHash");
    expect(JSON.stringify(deletedUserAudit?.snapshot)).not.toContain("safe-user-123");

    const referencedUser = service.createUser(adminToken, {
      username: "history-user",
      password: "history-user-123",
      displayName: "مستخدم تاريخي",
      roleId: managerRoleId
    });
    context.sqlite
      .prepare("INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at) VALUES (?, ?, 'test', 'orders', ?, '{}', ?)")
      .run(randomUUID(), referencedUser.id, fixture.customerId, new Date().toISOString());
    expect(() => service.deleteUser(adminToken, referencedUser.id, "حساب قديم")).toThrow("مرتبط بسجلات تاريخية");
  });

  it("protects the current user and the last active Admin", () => {
    expect(() => service.deleteUser(adminToken, adminUserId, "اختبار الحماية")).toThrow("آخر مدير نظام فعال");

    const adminRoleId = (context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Admin'").get() as { id: string }).id;
    service.createUser(adminToken, {
      username: "admin-two",
      password: "admin-two-123",
      displayName: "مدير ثانٍ",
      roleId: adminRoleId
    });
    expect(() => service.deleteUser(adminToken, adminUserId, "اختبار الحماية")).toThrow("المستخدم الذي تعمل من خلاله");
  });

  it("lets Admin edit user identity, role, activation and password with audit logging", () => {
    const viewerRoleId = (context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Viewer'").get() as { id: string }).id;
    const user = service.createUser(adminToken, {
      username: "editable-user",
      password: "initial-pass-123",
      displayName: "مستخدم قابل للتعديل",
      roleId: managerRoleId
    });

    const disabled = service.updateUser(adminToken, user.id, {
      username: "edited-user",
      displayName: "المستخدم المعدّل",
      roleId: viewerRoleId,
      isActive: false,
      newPassword: "updated-pass-123"
    });
    expect(disabled).toMatchObject({ username: "edited-user", displayName: "المستخدم المعدّل", roleId: viewerRoleId, isActive: false });
    expect(() => service.login("edited-user", "updated-pass-123")).toThrow("اسم المستخدم أو كلمة المرور غير صحيحة");

    service.updateUser(adminToken, user.id, {
      username: "edited-user",
      displayName: "المستخدم المعدّل",
      roleId: viewerRoleId,
      isActive: true
    });
    expect(service.login("edited-user", "updated-pass-123").user.roleName).toBe("Viewer");
    expect(context.sqlite.prepare("SELECT action FROM audit_logs WHERE entity_id = ? AND action = 'users.update' LIMIT 1").get(user.id)).toMatchObject({ action: "users.update" });
  }, 30_000);

  it("requires the current password when a user changes their own password", () => {
    expect(() => service.changePassword(adminToken, { newPassword: "new-admin-pass-123" })).toThrow("كلمة المرور الحالية غير صحيحة");
    expect(() =>
      service.changePassword(adminToken, { currentPassword: "wrong-password", newPassword: "new-admin-pass-123" })
    ).toThrow("كلمة المرور الحالية غير صحيحة");

    const updated = service.changePassword(adminToken, { currentPassword: "admin123", newPassword: "new-admin-pass-123" });
    expect(updated.mustChangePassword).toBe(false);
    expect(service.login("admin", "new-admin-pass-123").token).toEqual(expect.any(String));
  }, 30_000);

  it("stops forcing a password change after the first successful change", () => {
    expect(service.login("admin", "admin123").user.mustChangePassword).toBe(true);

    service.changePassword(adminToken, { currentPassword: "admin123", newPassword: "first-change-123" });
    const relogin = service.login("admin", "first-change-123");

    expect(relogin.user.mustChangePassword).toBe(false);
    expect(service.login("admin", "first-change-123").user.mustChangePassword).toBe(false);
    expect(() =>
      service.changePassword(relogin.token, { currentPassword: "first-change-123", newPassword: "first-change-123" })
    ).toThrow("تختلف عن كلمة المرور الحالية");
    expect(() =>
      service.changePassword(relogin.token, { currentPassword: "first-change-123", newPassword: "admin123" })
    ).toThrow("كلمة المرور الافتراضية");
  }, 30_000);

  it("keeps interface visibility independent and applies role changes to active client tokens", () => {
    const role = service.createRole(adminToken, { name: "واجهة تشغيل محدودة", description: "اختبار صلاحيات الواجهات" });
    service.setRolePermissions(adminToken, role.id, ["ui.orders", "orders.view"]);
    const user = service.createUser(adminToken, {
      username: "limited-ui",
      password: "limited-ui-123",
      displayName: "واجهة محدودة",
      roleId: role.id
    });
    const login = service.login("limited-ui", "limited-ui-123");
    expect(login.user.permissions).toEqual(expect.arrayContaining(["ui.orders", "orders.view"]));
    expect(login.user.permissions).not.toContain("ui.customers");

    service.setRolePermissions(adminToken, role.id, ["ui.customers", "orders.view"]);
    expect(service.currentUser(login.token).permissions).toEqual(expect.arrayContaining(["ui.customers", "orders.view"]));
    expect(service.currentUser(login.token).permissions).not.toContain("ui.orders");
    expect(() => service.setRolePermissions(managerToken, role.id, ["ui.dashboard"])).toThrow("مدير النظام فقط");

    const adminRoleId = (context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Admin'").get() as { id: string }).id;
    expect(() => service.setRolePermissions(adminToken, adminRoleId, ["ui.dashboard"])).toThrow("صلاحيات دور مدير النظام محمية");
    expect(service.listUsers(adminToken).find((item) => item.id === user.id)?.roleName).toBe("واجهة تشغيل محدودة");
  });

  it("deletes only safe custom roles", () => {
    const unusedRoleId = insertRole(context, "Unused Custom Role");
    const permissionId = (context.sqlite.prepare("SELECT id FROM permissions LIMIT 1").get() as { id: string }).id;
    context.sqlite.prepare("INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)").run(unusedRoleId, permissionId);
    expect(() => service.deleteRole(adminToken, unusedRoleId, "دور اختباري زائد")).not.toThrow();
    expect(context.sqlite.prepare("SELECT 1 FROM role_permissions WHERE role_id = ?").get(unusedRoleId)).toBeUndefined();

    const usedRoleId = insertRole(context, "Used Custom Role");
    service.createUser(adminToken, {
      username: "role-user",
      password: "role-user-123",
      displayName: "مستخدم دور",
      roleId: usedRoleId
    });
    expect(() => service.deleteRole(adminToken, usedRoleId, "دور لم يعد مستخدماً")).toThrow("مرتبط بمستخدمين");

    const adminRoleId = (context.sqlite.prepare("SELECT id FROM roles WHERE name = 'Admin'").get() as { id: string }).id;
    expect(() => service.deleteRole(adminToken, adminRoleId, "اختبار الحماية")).toThrow("لا يمكن حذف دور مدير النظام");
  });

  it("allows non-admin deletion only for today's unblocked orders", () => {
    const todayOrder = createOrder(service, managerToken, fixture, todayIsoDate());
    expect(service.deleteOrder(managerToken, todayOrder.id, "طلبية مدخلة بالخطأ")).toBe(true);

    const futureOrder = createOrder(service, managerToken, fixture, shiftDate(todayIsoDate(), 1));
    expect(() => service.deleteOrder(managerToken, futureOrder.id, "طلبية غير صحيحة")).toThrow("ليست من طلبيات اليوم");

    const historicalOrder = createOrder(service, adminToken, fixture, shiftDate(todayIsoDate(), -1));
    expect(() => service.deleteOrder(managerToken, historicalOrder.id, "طلبية غير صحيحة")).toThrow("ليست من طلبيات اليوم");
    expect(service.deleteOrder(adminToken, historicalOrder.id, "تصحيح سجل تاريخي")).toBe(true);
  });

  it("locks historical orders and prevents backdating for non-admin users", () => {
    const yesterday = shiftDate(todayIsoDate(), -1);
    expect(() => createOrder(service, managerToken, fixture, yesterday)).toThrow("تاريخ سابق");

    const historicalOrder = createOrder(service, adminToken, fixture, yesterday);
    expect(() => service.updateOrder(managerToken, historicalOrder.id, { requestedQuantityM3: 25 })).toThrow("للقراءة فقط");
    expect(() => service.postOrder(managerToken, historicalOrder.id)).toThrow("للقراءة فقط");
    expect(() => service.unpostOrder(managerToken, historicalOrder.id, "سبب واضح")).toThrow("للقراءة فقط");

    const todayOrder = createOrder(service, managerToken, fixture, todayIsoDate());
    expect(() => service.updateOrder(managerToken, todayOrder.id, { orderDate: yesterday })).toThrow("تاريخ الطلبية إلى تاريخ سابق");
  });

  it("locks historical tickets and allows deletion of today's ticket with permission", () => {
    const yesterday = shiftDate(todayIsoDate(), -1);
    const historicalOrder = createOrder(service, adminToken, fixture, yesterday);
    const historicalTicket = createTicket(service, adminToken, fixture, historicalOrder.id, yesterday);

    expect(() => service.updateTicket(managerToken, historicalTicket.id, { deliveredQuantityM3: 7 })).toThrow("للقراءة فقط");
    expect(() => service.cancelTicket(managerToken, historicalTicket.id)).toThrow("للقراءة فقط");
    expect(() => service.deleteTicket(managerToken, historicalTicket.id, "إيصال مدخل خطأ")).toThrow("ليس من إيصالات اليوم");

    const todayOrder = createOrder(service, managerToken, fixture, todayIsoDate());
    expect(() => createTicket(service, managerToken, fixture, todayOrder.id, yesterday)).toThrow("تاريخ سابق");
    const todayTicket = createTicket(service, managerToken, fixture, todayOrder.id, todayIsoDate());
    expect(() => service.updateTicket(managerToken, todayTicket.id, { ticketDate: yesterday })).toThrow("تاريخ الإيصال إلى تاريخ سابق");
    expect(service.deleteTicket(managerToken, todayTicket.id, "إيصال مكرر")).toBe(true);
  });

  it("keeps business-integrity blockers even for Admin temporal overrides", () => {
    const order = createOrder(service, adminToken, fixture, shiftDate(todayIsoDate(), -1));
    createTicket(service, adminToken, fixture, order.id, shiftDate(todayIsoDate(), -1));
    service.postOrder(adminToken, order.id);

    expect(() => service.deleteOrder(adminToken, order.id, "اختبار منع الحذف")).toThrow("طلبية مرحلة");
  });

  it("protects leased-out operations with edit permission, validation, audit, and date rules", () => {
    const viewOnlyRoleId = insertRole(context, "Vehicle Viewer");
    const vehiclesViewPermissionId = (context.sqlite
      .prepare("SELECT id FROM permissions WHERE code = 'vehicles.view'")
      .get() as { id: string }).id;
    context.sqlite.prepare("INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)").run(viewOnlyRoleId, vehiclesViewPermissionId);
    service.createUser(adminToken, {
      username: "vehicle-viewer",
      password: "vehicle-viewer-123",
      displayName: "مراقب الآليات",
      roleId: viewOnlyRoleId
    });
    const viewOnlyToken = service.login("vehicle-viewer", "vehicle-viewer-123").token;
    const input = {
      ticketDate: todayIsoDate(),
      vehicleId: fixture.vehicleId,
      customerName: "مجبل النور",
      deliveredQuantityM3: 0,
      fuelConsumedLiters: 3,
      notes: "تشغيل مضخة"
    };

    expect(() => service.createLeasedOutTicket(viewOnlyToken, input)).toThrow("ليس لديك الصلاحية المطلوبة");
    const ticket = service.createLeasedOutTicket(managerToken, input);
    expect(context.sqlite.prepare("SELECT action FROM audit_logs WHERE entity_id = ?").get(ticket.id)).toMatchObject({ action: "leased_out.create" });
    expect(service.deleteLeasedOutTicket(managerToken, ticket.id, "إيصال تأجير مكرر")).toBe(true);

    const historical = service.createLeasedOutTicket(adminToken, { ...input, ticketDate: shiftDate(todayIsoDate(), -1) });
    expect(() => service.deleteLeasedOutTicket(managerToken, historical.id, "إيصال غير صحيح")).toThrow("ليس من إيصالات اليوم");
    expect(service.deleteLeasedOutTicket(adminToken, historical.id, "تصحيح سجل تاريخي")).toBe(true);
  });

  it("uses authoritative vehicle ownership and preserves the rental owner snapshot in reports", () => {
    context.sqlite
      .prepare("UPDATE vehicles SET ownership = 'rented', rental_owner_name = 'مالك السيارة الأصلي' WHERE id = ?")
      .run(fixture.vehicleId);
    const order = createOrder(service, managerToken, fixture, todayIsoDate());
    const ticket = service.createTicket(managerToken, {
      orderId: order.id,
      ticketDate: todayIsoDate(),
      departureTime: "09:00",
      vehicleId: fixture.vehicleId,
      vehicleOwnership: "owned",
      driverId: fixture.driverId,
      deliveredQuantityM3: 7
    });
    expect(ticket.vehicleOwnership).toBe("rented");

    context.sqlite.prepare("UPDATE vehicles SET rental_owner_name = 'مالك جديد' WHERE id = ?").run(fixture.vehicleId);
    const report = service.rentalReport(managerToken, { fromDate: todayIsoDate(), toDate: todayIsoDate() });
    expect(report.vehicles).toHaveLength(1);
    expect(report.vehicles[0]?.rentalOwnerName).toBe("مالك السيارة الأصلي");
  });
});

function insertOperationalFixtures(context: DatabaseContext): {
  customerId: string;
  projectId: string;
  gradeId: string;
  driverId: string;
  vehicleId: string;
} {
  const now = new Date().toISOString();
  const customerId = randomUUID();
  const projectId = randomUUID();
  const gradeId = randomUUID();
  const driverId = randomUUID();
  const vehicleId = randomUUID();
  context.sqlite.prepare("INSERT INTO customers (id, name, status, created_at, updated_at) VALUES (?, 'زبون سياسات', 'ACTIVE', ?, ?)").run(customerId, now, now);
  context.sqlite.prepare("INSERT INTO projects (id, customer_id, name, status, created_at, updated_at) VALUES (?, ?, 'مشروع سياسات', 'ACTIVE', ?, ?)").run(projectId, customerId, now, now);
  context.sqlite.prepare("INSERT INTO concrete_grades (id, name, cement_kg_per_m3, status, created_at, updated_at) VALUES (?, '330', 330, 'ACTIVE', ?, ?)").run(gradeId, now, now);
  context.sqlite.prepare("INSERT INTO drivers (id, name, status, created_at, updated_at) VALUES (?, 'سائق سياسات', 'ACTIVE', ?, ?)").run(driverId, now, now);
  context.sqlite.prepare("INSERT INTO vehicles (id, vehicle_no, plate_no, type, ownership, status, created_at, updated_at) VALUES (?, 'V-POLICY', '123-TEST', 'MIXER', 'owned', 'ACTIVE', ?, ?)").run(vehicleId, now, now);
  return { customerId, projectId, gradeId, driverId, vehicleId };
}

function createOrder(service: AppService, token: string, fixture: ReturnType<typeof insertOperationalFixtures>, orderDate: string) {
  return service.createOrder(token, {
    orderDate,
    customerId: fixture.customerId,
    projectId: fixture.projectId,
    concreteGradeId: fixture.gradeId,
    mixtureId: null,
    requestedQuantityM3: 20,
    distanceKm: 8,
    pumpType: "صب عادي",
    pumpTypeId: null,
    delegateId: null,
    castElementId: null,
    pumpOwnership: "owned"
  });
}

function createTicket(
  service: AppService,
  token: string,
  fixture: ReturnType<typeof insertOperationalFixtures>,
  orderId: string,
  ticketDate: string
) {
  return service.createTicket(token, {
    orderId,
    ticketDate,
    departureTime: "08:30",
    vehicleId: fixture.vehicleId,
    vehicleOwnership: "owned",
    driverId: fixture.driverId,
    deliveredQuantityM3: 5
  });
}

function insertRole(context: DatabaseContext, name: string): string {
  const id = randomUUID();
  const now = new Date().toISOString();
  context.sqlite.prepare("INSERT INTO roles (id, name, description, created_at, updated_at) VALUES (?, ?, '', ?, ?)").run(id, name, now, now);
  return id;
}

function shiftDate(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
