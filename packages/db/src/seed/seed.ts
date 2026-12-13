import { hashSync } from "bcryptjs";
import { eq } from "drizzle-orm";
import { permissionDescriptions, permissions as permissionCodes, type PermissionCode } from "@ready-mix/domain";
import type { DatabaseContext } from "../database";
import {
  companySettings,
  concreteGrades,
  documentCounters,
  permissions,
  printTemplates,
  printTemplateVersions,
  rolePermissions,
  roles,
  users
} from "../schema";
import { createId, timestamps } from "../repositories/helpers";
import { defaultReceiptCss, defaultReceiptHtml, defaultReceiptTemplateVersionMarker } from "./defaultReceiptTemplate";

export interface SeedDatabaseOptions {
  includeConcreteGradeDefaults?: boolean;
  createDefaultAdmin?: boolean;
}

const rolePermissionMap: Record<string, PermissionCode[]> = {
  Admin: [...permissionCodes],
  Manager: permissionCodes.filter((permission) => permission !== "users.disable"),
  Dispatcher: [
    "ui.dashboard",
    "ui.orders",
    "ui.customers",
    "ui.projects",
    "ui.vehicles",
    "ui.drivers",
    "ui.grades",
    "ui.mixtures",
    "orders.view",
    "orders.create",
    "orders.edit",
    "orders.post",
    "tickets.view",
    "tickets.create",
    "tickets.cancel",
    "tickets.print",
    "vehicles.view",
    "search.global"
  ],
  Accountant: [
    "ui.dashboard",
    "ui.orders",
    "ui.cement",
    "ui.accountant_report",
    "ui.delegate_report",
    "ui.vehicle_report",
    "ui.pump_report",
    "ui.rental_report",
    "ui.cement_report",
    "ui.orders_report",
    "ui.tickets_report",
    "ui.economic_feasibility",
    "ui.fleet_assets",
    "orders.view",
    "cement.view",
    "cement.view_balance",
    "reports.view",
    "reports.print",
    "reports.export_pdf",
    "reports.export_excel",
    "fleet.fuel.view",
    "fleet.reports",
    "fleet.costs.view",
    "search.global"
  ],
  Inventory: [
    "ui.cement",
    "ui.cement_report",
    "ui.economic_feasibility",
    "cement.view",
    "cement.purchase",
    "cement.adjust",
    "cement.view_balance",
    "reports.view",
    "search.global"
  ],
  Maintenance: [
    "ui.vehicles",
    "ui.vehicle_report",
    "ui.maintenance",
    "ui.fleet_assets",
    "vehicles.view",
    "vehicles.reports",
    "maintenance.view",
    "maintenance.create_oil_change",
    "maintenance.reports",
    "fleet.assets.view",
    "fleet.assets.manage",
    "fleet.fuel.view",
    "fleet.fuel.manage",
    "fleet.reports",
    "fleet.costs.view",
    "search.global"
  ],
  Viewer: [
    "ui.dashboard",
    "ui.orders",
    "ui.cement",
    "ui.vehicles",
    "ui.accountant_report",
    "ui.delegate_report",
    "ui.vehicle_report",
    "ui.pump_report",
    "ui.rental_report",
    "ui.cement_report",
    "ui.orders_report",
    "ui.tickets_report",
    "ui.economic_feasibility",
    "ui.maintenance",
    "ui.fleet_assets",
    "orders.view",
    "tickets.view",
    "cement.view",
    "reports.view",
    "vehicles.view",
    "maintenance.view",
    "fleet.assets.view",
    "fleet.fuel.view",
    "search.global"
  ]
};

export function seedDatabase(context: DatabaseContext, options: SeedDatabaseOptions = {}): void {
  const { db } = context;
  const stamp = timestamps();
  const includeConcreteGradeDefaults = options.includeConcreteGradeDefaults ?? true;

  let settings = db.select().from(companySettings).limit(1).get();
  if (!settings) {
    db.insert(companySettings)
      .values({
        id: createId(),
        companyNameAr: "شركة الغضب للبيتون المجبول ومواد البناء",
        companyNameEn: "ALGHADAB L.L.C Ready Concreat - Building Materials",
        logoPath: "",
        phone: "0952544454",
        mobile: "0987080333",
        address: "ريف دمشق - عدرا الصناعية",
        defaultPaperSize: "A4",
        defaultOrientation: "PORTRAIT",
        defaultMarginMm: 0,
        oilChangeWarningKm: 4500,
        oilChangeDueKm: 5000,
        ...stamp
      })
      .run();
  } else {
    const updates: any = {};
    if (!settings.companyNameAr || settings.companyNameAr === "شركة افتراضية") {
      updates.companyNameAr = "شركة الغضب للبيتون المجبول ومواد البناء";
    }
    if (!settings.companyNameEn || settings.companyNameEn === "Default Company") {
      updates.companyNameEn = "ALGHADAB L.L.C Ready Concreat - Building Materials";
    }
    if (!settings.phone) {
      updates.phone = "0952544454";
    }
    if (!settings.mobile) {
      updates.mobile = "0987080333";
    }
    if (!settings.address) {
      updates.address = "ريف دمشق - عدرا الصناعية";
    }
    if (Object.keys(updates).length > 0) {
      db.update(companySettings)
        .set({ ...updates, updatedAt: new Date().toISOString() })
        .where(eq(companySettings.id, settings.id))
        .run();
    }
  }

  const existingPermissions = new Set(db.select({ code: permissions.code }).from(permissions).all().map((row) => row.code));
  for (const code of permissionCodes) {
    if (existingPermissions.has(code)) {
      continue;
    }
    db.insert(permissions)
      .values({
        id: createId(),
        code,
        description: permissionDescriptions[code],
        createdAt: new Date().toISOString()
      })
      .run();
  }

  for (const [roleName, codes] of Object.entries(rolePermissionMap)) {
    let role = db.select().from(roles).where(eq(roles.name, roleName)).get();
    let roleCreated = false;
    if (!role) {
      role = {
        id: createId(),
        name: roleName,
        description: roleName,
        ...timestamps()
      };
      db.insert(roles).values(role).run();
      roleCreated = true;
    }

    if (roleCreated) {
      const permissionRows = db.select().from(permissions).all().filter((permission) => codes.includes(permission.code as PermissionCode));
      if (permissionRows.length > 0) {
        db.insert(rolePermissions).values(permissionRows.map((permission) => ({ roleId: role.id, permissionId: permission.id }))).run();
      }
    }
  }

  const adminRole = db.select().from(roles).where(eq(roles.name, "Admin")).get();
  if (!adminRole) {
    throw new Error("Admin role was not seeded.");
  }

  if (options.createDefaultAdmin !== false) {
    if (!db.select().from(users).where(eq(users.username, "admin")).get()) {
      db.insert(users)
        .values({
          id: createId(),
          username: "admin",
          passwordHash: hashSync("admin123", 12),
          displayName: "مدير النظام",
          roleId: adminRole.id,
          isActive: true,
          mustChangePassword: true,
          ...timestamps()
        })
        .run();
    }
  }

  for (const counterKey of ["ORDER", "TICKET"]) {
    if (!db.select().from(documentCounters).where(eq(documentCounters.counterKey, counterKey)).get()) {
      db.insert(documentCounters)
        .values({
          id: createId(),
          counterKey,
          nextValue: 1,
          ...timestamps()
        })
        .run();
    }
  }

  if (includeConcreteGradeDefaults) {
    for (const grade of [250, 300, 350, 400]) {
      const name = String(grade);
      if (!db.select().from(concreteGrades).where(eq(concreteGrades.name, name)).get()) {
        db.insert(concreteGrades)
          .values({
            id: createId(),
            name,
            cementKgPerM3: grade,
            status: "ACTIVE",
            ...timestamps()
          })
          .run();
      }
    }
  }

  const defaultDeliveryTemplate = db.select().from(printTemplates).where(eq(printTemplates.code, "DEFAULT_DELIVERY_TICKET")).get();
  if (!defaultDeliveryTemplate) {
    const templateId = createId();
    db.insert(printTemplates)
      .values({
        id: templateId,
        code: "DEFAULT_DELIVERY_TICKET",
        name: "قالب إيصال افتراضي",
        documentType: "DELIVERY_TICKET",
        paperSize: "A5",
        orientation: "PORTRAIT",
        marginMm: 0,
        logoHeight: 12,
        isDefault: true,
        status: "ACTIVE",
        ...timestamps()
      })
      .run();

    db.insert(printTemplateVersions)
      .values({
        id: createId(),
        templateId,
        versionNo: 1,
        htmlContent: defaultReceiptHtml,
        cssContent: defaultReceiptCss,
        createdBy: null,
        createdAt: new Date().toISOString()
      })
      .run();
  } else {
    const versions = db
      .select()
      .from(printTemplateVersions)
      .where(eq(printTemplateVersions.templateId, defaultDeliveryTemplate.id))
      .all()
      .sort((a, b) => b.versionNo - a.versionNo);
    const latestVersion = versions[0];
    if (!latestVersion?.htmlContent.includes(defaultReceiptTemplateVersionMarker)) {
      db.insert(printTemplateVersions)
        .values({
          id: createId(),
          templateId: defaultDeliveryTemplate.id,
          versionNo: (latestVersion?.versionNo ?? 0) + 1,
          htmlContent: defaultReceiptHtml,
          cssContent: defaultReceiptCss,
          createdBy: null,
          createdAt: new Date().toISOString()
        })
        .run();
      db.update(printTemplates)
        .set({
          paperSize: "A5",
          orientation: "PORTRAIT",
          marginMm: 0,
          logoHeight: 12,
          updatedAt: new Date().toISOString()
        })
        .where(eq(printTemplates.id, defaultDeliveryTemplate.id))
        .run();
    }
  }
}
