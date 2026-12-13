import { ipcMain, app, clipboard, dialog, shell } from "electron";
import { copyFileSync, existsSync, unlinkSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { pbkdf2Sync, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { desc } from "drizzle-orm";
import type { DatabaseContext } from "@ready-mix/db";
import { BackupService } from "./backupService";
import type { AppService } from "./appService";
import type { LanHttpApiServer } from "./lanServer";
import type { RuntimeConfigStore, RuntimeMode } from "./runtimeConfig";
import type { RecoveryKeyStore } from "./recoveryKeyStore";
import { expectDeletionRequest } from "./deletionRequest";
import {
  buildAccountantReportHtml,
  exportAccountantReportToExcel,
  exportFleetCostReportToExcel,
  exportHtmlToPdf,
  printHtml,
  type PrintOptions
} from "./printing";

export function encryptBackup(rawDatabaseBuffer: Buffer, password?: string): Buffer {
  const compressed = gzipSync(rawDatabaseBuffer);
  if (!password) {
    const header = Buffer.from("RMZP", "utf8");
    return Buffer.concat([header, compressed]);
  }
  
  const salt = randomBytes(16);
  const iv = randomBytes(12); // GCM standard IV is 12 bytes
  const key = pbkdf2Sync(password, salt, 100000, 32, "sha256"); // 100k iterations
  
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const authTag = cipher.getAuthTag(); // 16 bytes auth tag
  
  const header = Buffer.from("RMB2", "utf8"); // V2 hardened format
  return Buffer.concat([header, salt, iv, authTag, encrypted]);
}

export function decryptBackup(backupBuffer: Buffer, password?: string): Buffer {
  const magic = backupBuffer.subarray(0, 4).toString("utf8");
  
  if (magic === "RMB2") {
    if (!password) {
      throw new Error("هذا الملف محمي بكلمة مرور. يرجى إدخال كلمة المرور للاستعادة.");
    }
    const salt = backupBuffer.subarray(4, 20); // 16 bytes
    const iv = backupBuffer.subarray(20, 32);   // 12 bytes
    const authTag = backupBuffer.subarray(32, 48); // 16 bytes
    const encryptedData = backupBuffer.subarray(48);
    
    const key = pbkdf2Sync(password, salt, 100000, 32, "sha256"); // 100k iterations
    
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
      return gunzipSync(decrypted);
    } catch (e) {
      throw new Error("كلمة المرور غير صحيحة أو ملف النسخة الاحتياطية تالف!");
    }
  } else if (magic === "RMBK") {
    if (!password) {
      throw new Error("هذا الملف محمي بكلمة مرور. يرجى إدخال كلمة المرور للاستعادة.");
    }
    const salt = backupBuffer.subarray(4, 20);
    const iv = backupBuffer.subarray(20, 36);
    const encryptedData = backupBuffer.subarray(36);
    
    const key = pbkdf2Sync(password, salt, 1000, 32, "sha256"); // V1 iteration count 1000
    
    try {
      const decipher = createDecipheriv("aes-256-cbc", key, iv);
      const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);
      return gunzipSync(decrypted);
    } catch (e) {
      throw new Error("كلمة المرور غير صحيحة أو ملف النسخة الاحتياطية تالف!");
    }
  } else if (magic === "RMZP") {
    const compressed = backupBuffer.subarray(4);
    try {
      return gunzipSync(compressed);
    } catch (e) {
      throw new Error("ملف النسخة الاحتياطية المضغوط تالف!");
    }
  } else {
    return backupBuffer;
  }
}

interface ApiEnvelope<T = unknown> {
  token?: string;
  data?: T;
}

interface ApiSuccess<T> {
  ok: true;
  data: T;
}

interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

type Handler<TInput, TOutput> = (payload: ApiEnvelope<TInput>) => TOutput | Promise<TOutput>;

interface RuntimeIpcContext {
  store: RuntimeConfigStore;
  lanServer: LanHttpApiServer;
  recoveryKeys: RecoveryKeyStore;
}

export function registerIpcHandlers(
  service: AppService,
  databasePath: string,
  context: DatabaseContext,
  runtime?: RuntimeIpcContext
): void {
  registerRuntimeHandlers(service, runtime);

  register("auth.login", (payload) => {
    const data = expectObject<{ username: string; password: string }>(payload.data);
    return service.login(data.username, data.password);
  });
  register("auth.me", (payload) => service.currentUser(expectToken(payload)));
  register("auth.changePassword", (payload) => {
    const data = expectObject<{ currentPassword?: string; newPassword: string }>(payload.data);
    return service.changePassword(expectToken(payload), data);
  });
  register("auth.recoverPassword", (payload) => {
    const data = expectObject<{ username: string; recoveryKey: string; newPassword: string }>(payload.data);
    return service.recoverPassword(data);
  });
  register("auth.setupStatus", () => service.setupStatus());
  register("auth.createInitialAdmin", (payload) => {
    const data = expectObject<{ username: string; displayName?: string; password: string }>(payload.data);
    return service.createInitialAdmin(data);
  });
  register("dashboard.get", (payload) => service.dashboard(expectToken(payload)));
  register("bootstrap.get", (payload) => service.bootstrap(expectToken(payload)));

  register("customers.list", (payload) => service.listCustomers(expectToken(payload)));
  register("customers.create", (payload) => service.createCustomer(expectToken(payload), payload.data));
  register("customers.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateCustomer(expectToken(payload), data.id, data.values);
  });
  register("customers.disable", (payload) => service.disableCustomer(expectToken(payload), expectId(payload.data)));
  register("customers.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteCustomer(expectToken(payload), data.id, data.reason);
  });
  register("entities.checkDependencies", (payload) => {
    const data = expectObject<{ entityType: string; id: string }>(payload.data);
    return service.checkDependencies(expectToken(payload), data.entityType, data.id);
  });
  register("entities.deleteBlockers", (payload) => {
    const data = expectObject<{ entityType: string; id: string }>(payload.data);
    return service.getDeleteBlockers(expectToken(payload), data.entityType, data.id);
  });
  register("entities.canDelete", (payload) => {
    const data = expectObject<{ entityType: string; id: string }>(payload.data);
    return service.canDeleteEntity(expectToken(payload), data.entityType, data.id);
  });

  register("projects.list", (payload) => service.listProjects(expectToken(payload)));
  register("projects.create", (payload) => service.createProject(expectToken(payload), payload.data));
  register("projects.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateProject(expectToken(payload), data.id, data.values);
  });
  register("projects.disable", (payload) => service.disableProject(expectToken(payload), expectId(payload.data)));
  register("projects.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteProject(expectToken(payload), data.id, data.reason);
  });

  register("drivers.list", (payload) => service.listDrivers(expectToken(payload)));
  register("drivers.create", (payload) => service.createDriver(expectToken(payload), payload.data));
  register("drivers.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateDriver(expectToken(payload), data.id, data.values);
  });
  register("drivers.disable", (payload) => service.disableDriver(expectToken(payload), expectId(payload.data)));
  register("drivers.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteDriver(expectToken(payload), data.id, data.reason);
  });

  register("vehicles.list", (payload) => service.listVehicles(expectToken(payload)));
  register("vehicles.create", (payload) => service.createVehicle(expectToken(payload), payload.data));
  register("vehicles.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateVehicle(expectToken(payload), data.id, data.values);
  });
  register("vehicles.disable", (payload) => service.disableVehicle(expectToken(payload), expectId(payload.data)));
  register("vehicles.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteVehicle(expectToken(payload), data.id, data.reason);
  });

  register("fleet.vehicles", (payload) => service.fleetVehicles(expectToken(payload)));
  register("fleet.parts", (payload) => service.fleetParts(expectToken(payload), expectObject(payload.data ?? {})));
  register("fleet.parts.create", (payload) => service.addFleetPart(expectToken(payload), payload.data));
  register("fleet.parts.update", (payload) => {
    const data = expectObject<{ partId: string; values: unknown }>(payload.data);
    return service.updateFleetPart(expectToken(payload), data.partId, data.values);
  });
  register("fleet.parts.remove", (payload) => {
    const data = expectObject<{ partId: string; values: unknown }>(payload.data);
    return service.removeFleetPart(expectToken(payload), data.partId, data.values);
  });
  register("fleet.parts.void", (payload) => {
    const data = expectObject<{ partId: string; values: unknown }>(payload.data);
    return service.voidFleetPart(expectToken(payload), data.partId, data.values);
  });
  register("fleet.maintenance", (payload) => service.fleetMaintenance(expectToken(payload), expectObject(payload.data ?? {})));
  register("fleet.maintenance.create", (payload) => service.addFleetMaintenance(expectToken(payload), payload.data));
  register("fleet.maintenance.update", (payload) => {
    const data = expectObject<{ recordId: string; values: unknown }>(payload.data);
    return service.updateFleetMaintenance(expectToken(payload), data.recordId, data.values);
  });
  register("fleet.maintenance.void", (payload) => {
    const data = expectObject<{ recordId: string; values: unknown }>(payload.data);
    return service.voidFleetMaintenance(expectToken(payload), data.recordId, data.values);
  });
  register("fleet.fuel.ledger", (payload) => {
    const data = expectObject<{ fuelDate: string }>(payload.data);
    return service.fleetFuelLedger(expectToken(payload), data.fuelDate);
  });
  register("fleet.fuel.save", (payload) => service.saveFleetFuelLedger(expectToken(payload), payload.data));
  register("fleet.fuel.void", (payload) => {
    const data = expectObject<{ entryId: string; values: unknown }>(payload.data);
    return service.voidFleetFuelEntry(expectToken(payload), data.entryId, data.values);
  });
  register("fleet.fuel.report", (payload) => service.fleetFuelReport(expectToken(payload), payload.data));
  register("fleet.costs", (payload) => service.fleetCostReport(expectToken(payload), payload.data));
  register("fleet.alerts", (payload) => service.fleetAlerts(expectToken(payload), payload.data));
  register("fleet.overview", (payload) => service.fleetOverview(expectToken(payload)));
  register("fleet.odometer", (payload) => service.fleetOdometer(expectToken(payload), expectObject(payload.data ?? {})));
  register("fleet.odometer.create", (payload) => service.addFleetOdometer(expectToken(payload), payload.data));
  register("fleet.odometer.void", (payload) => {
    const data = expectObject<{ readingId: string; values: unknown }>(payload.data);
    return service.voidFleetOdometer(expectToken(payload), data.readingId, data.values);
  });
  register("fleet.attachments", (payload) => service.fleetAttachments(expectToken(payload), expectObject(payload.data ?? {})));
  register("fleet.attachments.get", (payload) => {
    const data = expectObject<{ attachmentId: string }>(payload.data);
    return service.fleetAttachment(expectToken(payload), data.attachmentId);
  });
  register("fleet.attachments.add", (payload) => service.addFleetAttachment(expectToken(payload), payload.data));
  register("fleet.attachments.delete", (payload) => {
    const data = expectObject<{ attachmentId: string }>(payload.data);
    return service.deleteFleetAttachment(expectToken(payload), data.attachmentId);
  });
  register("fleet.settings", (payload) => service.fleetSettings(expectToken(payload)));
  register("fleet.settings.update", (payload) => service.updateFleetSettings(expectToken(payload), payload.data));
  register("fleet.exportExcel", async (payload) => {
    const data = expectObject(payload.data);
    const report = service.fleetCostReport(expectToken(payload), data);
    return exportFleetCostReportToExcel(report);
  });
  register("fleet.exportExcelPrepared", async (payload) => {
    const data = expectObject<{ report: ReturnType<AppService["fleetCostReport"]> }>(payload.data);
    return exportFleetCostReportToExcel(data.report);
  });
 
  register("leased_out.list", (payload) => service.listLeasedOutTickets(expectToken(payload), expectObject(payload.data ?? {})));
  register("leased_out.create", (payload) => service.createLeasedOutTicket(expectToken(payload), expectObject(payload.data)));
  register("leased_out.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteLeasedOutTicket(expectToken(payload), data.id, data.reason);
  });

  register("grades.list", (payload) => service.listConcreteGrades(expectToken(payload)));
  register("grades.create", (payload) => service.createConcreteGrade(expectToken(payload), payload.data));
  register("grades.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateConcreteGrade(expectToken(payload), data.id, data.values);
  });
  register("grades.disable", (payload) => service.disableConcreteGrade(expectToken(payload), expectId(payload.data)));
  register("grades.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteConcreteGrade(expectToken(payload), data.id, data.reason);
  });

  register("mixtures.list", (payload) => service.listMixtures(expectToken(payload)));
  register("mixtures.create", (payload) => service.createMixture(expectToken(payload), payload.data));
  register("mixtures.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateMixture(expectToken(payload), data.id, data.values);
  });
  register("mixtures.disable", (payload) => service.disableMixture(expectToken(payload), expectId(payload.data)));
  register("mixtures.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteMixture(expectToken(payload), data.id, data.reason);
  });

  register("pump_types.list", (payload) => service.listPumpTypes(expectToken(payload)));
  register("pump_types.create", (payload) => service.createPumpType(expectToken(payload), payload.data));
  register("pump_types.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updatePumpType(expectToken(payload), data.id, data.values);
  });
  register("pump_types.disable", (payload) => service.disablePumpType(expectToken(payload), expectId(payload.data)));
  register("pump_types.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deletePumpType(expectToken(payload), data.id, data.reason);
  });

  register("delegates.list", (payload) => service.listDelegates(expectToken(payload)));
  register("delegates.create", (payload) => service.createDelegate(expectToken(payload), payload.data));
  register("delegates.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateDelegate(expectToken(payload), data.id, data.values);
  });
  register("delegates.disable", (payload) => service.disableDelegate(expectToken(payload), expectId(payload.data)));
  register("delegates.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteDelegate(expectToken(payload), data.id, data.reason);
  });
 
  register("cast_elements.list", (payload) => service.listCastElements(expectToken(payload)));
  register("cast_elements.create", (payload) => service.createCastElement(expectToken(payload), payload.data));
  register("cast_elements.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateCastElement(expectToken(payload), data.id, data.values);
  });
  register("cast_elements.disable", (payload) => service.disableCastElement(expectToken(payload), expectId(payload.data)));
  register("cast_elements.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteCastElement(expectToken(payload), data.id, data.reason);
  });

  register("orders.list", (payload) => service.listOrders(expectToken(payload), expectObject(payload.data ?? {})));
  register("orders.summary", (payload) => service.ordersDaySummary(expectToken(payload), expectId(payload.data)));
  register("orders.get", (payload) => service.getOrderDetails(expectToken(payload), expectId(payload.data)));
  register("orders.create", (payload) => service.createOrder(expectToken(payload), payload.data));
  register("orders.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateOrder(expectToken(payload), data.id, data.values);
  });
  register("orders.post", (payload) => service.postOrder(expectToken(payload), expectId(payload.data)));
  register("orders.postAll", (payload) => service.postAllOrders(expectToken(payload), expectObject(payload.data ?? {})));
  register("orders.unpost", (payload) => {
    const data = expectObject<{ id: string; reason: string }>(payload.data);
    return service.unpostOrder(expectToken(payload), data.id, data.reason);
  });
  register("orders.deleteBlockers", (payload) => service.getOrderDeleteBlockers(expectToken(payload), expectId(payload.data)));
  register("orders.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteOrder(expectToken(payload), data.id, data.reason);
  });


  register("tickets.create", (payload) => service.createTicket(expectToken(payload), payload.data));
  register("tickets.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateTicket(expectToken(payload), data.id, data.values as Record<string, unknown>);
  });
  register("tickets.cancel", (payload) => service.cancelTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.deleteBlockers", (payload) => service.getTicketDeleteBlockers(expectToken(payload), expectId(payload.data)));
  register("tickets.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteTicket(expectToken(payload), data.id, data.reason);
  });

  register("tickets.preview", (payload) => service.previewTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.print", async (payload) => {
    const rendered = service.printTicket(expectToken(payload), expectId(payload.data));
    await printHtml(rendered.html, {
      pageSize: rendered.paperSize as PrintOptions["pageSize"],
      orientation: rendered.orientation,
      marginMm: rendered.marginMm
    });
    return rendered;
  });
  register("tickets.printPrepare", (payload) => service.preparePrintTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.confirmPrinted", (payload) => service.confirmTicketPrinted(expectToken(payload), expectId(payload.data)));

  register("cement.movements", (payload) => service.listCementMovements(expectToken(payload)));
  register("cement.balance", (payload) => service.cementBalance(expectToken(payload)));
  register("cement.purchases", (payload) => service.listCementPurchases(expectToken(payload)));
  register("cement.purchase", (payload) => service.createCementPurchase(expectToken(payload), expectObject(payload.data)));
  register("cement.update", (payload) => {
    const data = expectObject<{ id: string; values: Record<string, string | number> }>(payload.data);
    return service.updateCementPurchase(expectToken(payload), data.id, data.values);
  });
  register("cement.adjust", (payload) => service.createCementAdjustment(expectToken(payload), expectObject(payload.data)));

  register("reports.accountant", (payload) => {
    const data = expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data);
    return service.accountantReport(expectToken(payload), data);
  });
  register("reports.accountantFilters", (payload) => service.accountantReportFilters(expectToken(payload)));
  register("reports.delegates", (payload) => {
    const data = expectObject<Parameters<AppService["delegateReport"]>[1]>(payload.data);
    return service.delegateReport(expectToken(payload), data);
  });
  register("reports.delegatesFilters", (payload) => service.delegateReportFilters(expectToken(payload)));
  register("reports.vehicles", (payload) => {
    const data = expectObject<Parameters<AppService["vehicleReport"]>[1]>(payload.data);
    return service.vehicleReport(expectToken(payload), data);
  });
  register("reports.vehiclesFilters", (payload) => service.vehicleReportFilters(expectToken(payload)));
  register("reports.ordersList", (payload) => {
    const data = expectObject<Parameters<AppService["ordersReport"]>[1]>(payload.data);
    return service.ordersReport(expectToken(payload), data);
  });
  register("reports.ordersListFilters", (payload) => service.ordersReportFilters(expectToken(payload)));
  register("reports.ordersPostAll", (payload) => {
    const data = expectObject<Parameters<AppService["postAllOrdersFromReport"]>[1]>(payload.data);
    return service.postAllOrdersFromReport(expectToken(payload), data);
  });
  register("reports.ticketsList", (payload) => {
    const data = expectObject<Parameters<AppService["ticketsReport"]>[1]>(payload.data);
    return service.ticketsReport(expectToken(payload), data);
  });
  register("reports.ticketsListFilters", (payload) => service.ticketsReportFilters(expectToken(payload)));
  register("reports.pumps", (payload) => {
    const data = expectObject<Parameters<AppService["pumpReport"]>[1]>(payload.data);
    return service.pumpReport(expectToken(payload), data);
  });
  register("reports.pumpsFilters", (payload) => service.pumpReportFilters(expectToken(payload)));
  register("reports.cement", (payload) => {
    const data = expectObject<Parameters<AppService["cementReport"]>[1]>(payload.data);
    return service.cementReport(expectToken(payload), data);
  });
  register("reports.economicFeasibility", (payload) => {
    const data = expectObject<Parameters<AppService["economicFeasibility"]>[1]>(payload.data);
    return service.economicFeasibility(expectToken(payload), data);
  });
  register("reports.rentals", (payload) => {
    const data = expectObject<Parameters<AppService["rentalReport"]>[1]>(payload.data);
    return service.rentalReport(expectToken(payload), data);
  });
  register("reports.exportExcel", async (payload) => {
    const data = expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data);
    const report = service.accountantReportForOutput(expectToken(payload), data, "excel");
    return exportAccountantReportToExcel(report);
  });
  register("reports.exportPdf", async (payload) => {
    const data = expectObject<Parameters<AppService["accountantReport"]>[1] & { orientation?: "portrait" | "landscape" }>(payload.data);
    const orientation = data.orientation ?? "portrait";
    const report = service.accountantReportForOutput(expectToken(payload), data, "pdf");
    const html = buildAccountantReportHtml(report, data.fromDate ?? "", data.toDate ?? data.fromDate ?? "", orientation);
    return exportHtmlToPdf(html, "accountant-report.pdf", { pageSize: "A4", orientation, marginMm: 8 });
  });
  register("reports.print", async (payload) => {
    const data = expectObject<Parameters<AppService["accountantReport"]>[1] & { orientation?: "portrait" | "landscape" }>(payload.data);
    const orientation = data.orientation ?? "portrait";
    const report = service.accountantReportForOutput(expectToken(payload), data, "print");
    await printHtml(buildAccountantReportHtml(report, data.fromDate ?? "", data.toDate ?? data.fromDate ?? "", orientation), {
      pageSize: "A4",
      orientation,
      marginMm: 8,
      silent: false
    });
    return true;
  });

  register("reports.exportExcelPrepared", async (payload) => {
    const data = expectObject<{ report: ReturnType<AppService["accountantReport"]> }>(payload.data);
    return exportAccountantReportToExcel(data.report);
  });
  register("reports.exportPdfPrepared", async (payload) => {
    const data = expectObject<{
      report: ReturnType<AppService["accountantReport"]>;
      filters: Parameters<AppService["accountantReport"]>[1] & { orientation?: "portrait" | "landscape" };
    }>(payload.data);
    const orientation = data.filters?.orientation ?? "portrait";
    const html = buildAccountantReportHtml(data.report, data.filters.fromDate ?? "", data.filters.toDate ?? data.filters.fromDate ?? "", orientation);
    return exportHtmlToPdf(html, "accountant-report.pdf", { pageSize: "A4", orientation, marginMm: 8 });
  });
  register("reports.printPrepared", async (payload) => {
    const data = expectObject<{
      report: ReturnType<AppService["accountantReport"]>;
      filters: Parameters<AppService["accountantReport"]>[1] & { orientation?: "portrait" | "landscape" };
    }>(payload.data);
    const orientation = data.filters?.orientation ?? "portrait";
    const html = buildAccountantReportHtml(data.report, data.filters.fromDate ?? "", data.filters.toDate ?? data.filters.fromDate ?? "", orientation);
    await printHtml(html, { pageSize: "A4", orientation, marginMm: 8, silent: false });
    return true;
  });

  register("print.html", async (payload) => {
    const data = expectObject<{
      html: string;
      pageSize?: PrintOptions["pageSize"];
      orientation?: "portrait" | "landscape";
      marginMm?: number;
      silent?: boolean;
    }>(payload.data);
    await printHtml(data.html, {
      pageSize: data.pageSize || "A4",
      orientation: data.orientation || "portrait",
      marginMm: data.marginMm ?? 10,
      silent: data.silent === true
    });
    return true;
  });
  register("print.exportPdf", async (payload) => {
    const data = expectObject<{
      html: string;
      defaultFileName: string;
      pageSize?: PrintOptions["pageSize"];
      orientation?: "portrait" | "landscape";
      marginMm?: number;
    }>(payload.data);
    return exportHtmlToPdf(data.html, data.defaultFileName, {
      pageSize: data.pageSize || "A4",
      orientation: data.orientation || "portrait",
      marginMm: data.marginMm ?? 10
    });
  });

  register("maintenance.oilChanges", (payload) => service.listOilChanges(expectToken(payload)));
  register("maintenance.addOilChange", (payload) => service.addOilChange(expectToken(payload), expectObject(payload.data)));
  register("maintenance.oilReport", (payload) => service.oilReport(expectToken(payload)));

  register("templates.list", (payload) => service.listTemplates(expectToken(payload)));
  register("templates.version", (payload) => service.getTemplateVersion(expectToken(payload), expectId(payload.data)));
  register("templates.save", (payload) => {
    const data = expectObject<{ id: string | null; values: Parameters<AppService["saveTemplate"]>[2] }>(payload.data);
    return service.saveTemplate(expectToken(payload), data.id, data.values);
  });

  register("settings.get", (payload) => service.getCompanySettings(expectToken(payload)));
  register("settings.update", (payload) => {
    const data = expectObject<{ id: string; values: Parameters<AppService["updateCompanySettings"]>[2] }>(payload.data);
    return service.updateCompanySettings(expectToken(payload), data.id, data.values);
  });

  register("users.list", (payload) => service.listUsers(expectToken(payload)));
  register("users.create", (payload) => service.createUser(expectToken(payload), expectObject(payload.data)));
  register("users.update", (payload) => {
    const data = expectObject<{ id: string; values: Parameters<AppService["updateUser"]>[2] }>(payload.data);
    return service.updateUser(expectToken(payload), data.id, data.values);
  });
  register("users.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteUser(expectToken(payload), data.id, data.reason);
  });
  register("roles.list", (payload) => service.listRoles(expectToken(payload)));
  register("roles.create", (payload) => service.createRole(expectToken(payload), expectObject(payload.data)));
  register("permissions.list", (payload) => service.listPermissions(expectToken(payload)));
  register("roles.permissions", (payload) => service.rolePermissions(expectToken(payload), expectId(payload.data)));
  register("roles.setPermissions", (payload) => {
    const data = expectObject<{ roleId: string; codes: Parameters<AppService["setRolePermissions"]>[2] }>(payload.data);
    service.setRolePermissions(expectToken(payload), data.roleId, data.codes);
    return true;
  });
  register("roles.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteRole(expectToken(payload), data.id, data.reason);
  });
  register("audit.list", (payload) => service.listAuditLogs(expectToken(payload)));
  register("audit.deletions.list", (payload) => service.listDeletionLogs(expectToken(payload)));

  register("lan.devices.list", (payload) => service.listLanDevices(expectToken(payload)));
  register("lan.devices.block", (payload) => service.blockLanDevice(expectToken(payload), expectId(payload.data)));
  register("lan.devices.untrust", (payload) => service.untrustLanDevice(expectToken(payload), expectId(payload.data)));
  register("lan.devices.rename", (payload) => {
    const data = expectObject<{ deviceId: string; deviceName: string }>(payload.data);
    service.renameLanDevice(expectToken(payload), data.deviceId, data.deviceName);
    return true;
  });
  register("lan.devices.disconnect", (payload) => service.disconnectLanDevice(expectToken(payload), expectId(payload.data)));
  register("lan.maintenance.get", (payload) => service.getMaintenanceMode());
  register("lan.maintenance.set", (payload) => {
    const data = expectObject<{ maintenanceMode: boolean; reason?: string }>(payload.data);
    return service.setMaintenanceMode(expectToken(payload), data.maintenanceMode, data.reason);
  });
  register("lan.pairings.list", (payload) => service.listPendingPairings(expectToken(payload)));
  register("lan.pairings.cancel", (payload) => service.cancelPairing(expectToken(payload), expectId(payload.data)));

  register("imports.list", (payload) => service.listImportBatches(expectToken(payload)));
  register("imports.batch", (payload) => service.getImportBatch(expectToken(payload), expectId(payload.data)));
  register("imports.errors", (payload) => service.getImportErrors(expectToken(payload), expectId(payload.data)));
  register("imports.createBatch", (payload) => service.createImportBatch(expectToken(payload), expectObject(payload.data)));
  register("imports.execute", (payload) => {
    const data = expectObject<{ batchId: string; data: any; options?: any }>(payload.data);
    return service.executeLegacyImport(expectToken(payload), data.batchId, data.data, data.options);
  });

  register("search.customers", (payload) => service.searchCustomers(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.projects", (payload) => {
    const data = expectObject<{ query: string; customerId?: string }>(payload.data);
    return service.searchProjects(expectToken(payload), data.query, data.customerId);
  });
  register("search.drivers", (payload) => service.searchDrivers(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.vehicles", (payload) => service.searchVehicles(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.areas", (payload) => service.getAreaSuggestions(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.pumpTypes", (payload) => service.getPumpTypeSuggestions(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.grades", (payload) => service.searchGrades(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.mixtures", (payload) => service.searchMixtures(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.castElements", (payload) => service.searchCastElements(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.delegates", (payload) => service.searchDelegates(expectToken(payload), expectObject<{ query: string }>(payload.data).query));
  register("search.global", (payload) => service.globalSearch(expectToken(payload), expectObject<{ query: string }>(payload.data).query));

  register("settings.getBackupSettings", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view", "server.backup", "settings.edit");
    return await BackupService.getSettings(context);
  });

  register("settings.saveBackupSettings", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "server.backup", "settings.edit");
    const data = expectObject<{
      backupDir: string;
      autoBackupOnClose: boolean;
      retentionDays: number;
      scheduledBackupEnabled?: boolean;
      scheduledBackupIntervalHours?: number;
    }>(payload.data);
    return await BackupService.saveSettings(context, data);
  });

  register("settings.verifyLatestBackup", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view", "server.backup");
    const latest = await BackupService.getLatestSuccessfulAutoBackup(context);
    if (!latest || !existsSync(latest.filePath)) {
      throw new Error("لا توجد نسخة احتياطية تلقائية متاحة لاختبار الاسترجاع.");
    }
    const password = runtime?.recoveryKeys.getKey() || undefined;
    const verification = BackupService.verifyBackupFile(
      latest.filePath,
      password,
      latest.checksumSha256 ?? null
    );
    return {
      ...verification,
      startedAt: latest.startedAt,
      fileSizeBytes: latest.fileSizeBytes ?? null
    };
  });

  register("settings.listBackupLogs", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view", "server.backup");
    const { backupLogs: logsTable } = await import("@ready-mix/db");
    return await context.db.select().from(logsTable).orderBy(desc(logsTable.startedAt)).limit(50).all();
  });

  register("settings.openBackupFolder", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view", "server.backup");
    const settings = await BackupService.getSettings(context);
    if (existsSync(settings.backupDir)) {
      await shell.openPath(settings.backupDir);
    } else {
      mkdirSync(settings.backupDir, { recursive: true });
      await shell.openPath(settings.backupDir);
    }
    return { success: true };
  });

  register("settings.backup", async (payload) => {
    const token = expectToken(payload);
    const session = service.assertAnyPermission(token, "server.backup", "settings.edit");
    const { password } = expectObject<{ password?: string }>(payload.data);

    const { filePath, canceled } = await dialog.showSaveDialog({
      title: "حفظ نسخة احتياطية من قاعدة البيانات",
      defaultPath: `ready_mix_backup_${new Date().toISOString().slice(0, 10).replace(/-/g, "_")}.rmbak`,
      filters: [
        { name: "Ready Mix Backup File", extensions: ["rmbak"] },
        { name: "All Files", extensions: ["*"] }
      ]
    });

    if (canceled || !filePath) {
      return { success: false, message: "تم إلغاء عملية النسخ الاحتياطي" };
    }

    const result = await BackupService.createBackup(context, databasePath, "MANUAL", session.id, password);

    if (result.success && result.filePath) {
      try {
        copyFileSync(result.filePath, filePath);
        return { success: true, filePath };
      } catch (err) {
        throw new Error(`تعذر حفظ الملف إلى المسار المختار: ${(err as Error).message}`);
      }
    } else {
      throw new Error(result.error || "فشلت عملية إنشاء النسخة الاحتياطية.");
    }
  });

  register("settings.restore_select", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "server.restore");

    const { filePaths, canceled } = await dialog.showOpenDialog({
      title: "اختيار ملف النسخة الاحتياطية للاستعادة",
      properties: ["openFile"],
      filters: [
        { name: "Backup and SQLite Files", extensions: ["rmbak", "sqlite", "db"] },
        { name: "All Files", extensions: ["*"] }
      ]
    });

    if (canceled || !filePaths || filePaths.length === 0) {
      return { success: false, message: "تم إلغاء عملية الاستعادة" };
    }

    const selectedPath = filePaths[0];
    if (!selectedPath || !existsSync(selectedPath)) {
      throw new Error("ملف النسخة الاحتياطية غير موجود.");
    }

    const header = readFileSync(selectedPath, { encoding: null }).subarray(0, 4);
    const magic = header.toString("utf8");
    const requiresPassword = magic === "RMBK" || magic === "RMB2";

    return { success: true, requiresPassword, filePath: selectedPath };
  });

  register("settings.restore_confirm", async (payload) => {
    const token = expectToken(payload);
    const session = service.assertAnyPermission(token, "server.restore");
    const { filePath, password } = expectObject<{ filePath: string; password?: string }>(payload.data);

    if (!filePath || !existsSync(filePath)) {
      throw new Error("ملف النسخة الاحتياطية غير موجود.");
    }

    const choice = dialog.showMessageBoxSync({
      type: "warning",
      buttons: ["إلغاء", "نعم، استعادة وإعادة تشغيل"],
      defaultId: 0,
      cancelId: 0,
      title: "تأكيد استعادة البيانات",
      message: "تحذير هام: استعادة قاعدة البيانات ستقوم باستبدال كافة البيانات الحالية بالبيانات الموجودة في الملف المحدد.\n\nسيقوم البرنامج بإعادة التشغيل تلقائياً بعد نجاح العملية لتحديث البيانات.\n\nهل أنت متأكد من الاستمرار؟"
    });

    if (choice !== 1) {
      return { success: false, message: "تم إلغاء العملية" };
    }

    // 1. Create a PRE_RESTORE backup first
    const safety = await BackupService.createBackup(
      context,
      databasePath,
      "PRE_RESTORE",
      session.id,
      runtime?.recoveryKeys.getKey() || undefined
    );
    if (!safety.success) {
      throw new Error(`تعذر إنشاء نسخة أمان قبل الاستعادة، فأُلغيت العملية: ${safety.error ?? ""}`);
    }

    let decryptedDb: Buffer;
    try {
      const backupBuffer = readFileSync(filePath);
      decryptedDb = decryptBackup(backupBuffer, password);
    } catch (error) {
      throw new Error((error as Error).message);
    }

    // Inspect the magic header of decrypted database stream
    const sqliteSignature = decryptedDb.subarray(0, 16).toString("utf8");
    if (!sqliteSignature.startsWith("SQLite format 3\0")) {
      throw new Error("الملف الذي تم فك تشفيره ليس قاعدة بيانات SQLite صالحة.");
    }

    try {
      context.sqlite.close();
    } catch (e) {
      console.error("Error closing sqlite context during restore:", e);
    }

    const backupOfCurrent = databasePath + ".restore_backup";
    try {
      copyFileSync(databasePath, backupOfCurrent);
    } catch (e) {
      console.error("Failed to create safety backup of current database", e);
    }

    try {
      // Stale journal files must not be replayed over the restored database.
      for (const suffix of ["-wal", "-shm"]) {
        rmSync(databasePath + suffix, { force: true });
      }
      writeFileSync(databasePath, decryptedDb);

      if (existsSync(backupOfCurrent)) {
        unlinkSync(backupOfCurrent);
      }

      app.relaunch();
      app.exit(0);

      return { success: true };
    } catch (error) {
      console.error("Failed to restore database, reverting:", error);
      if (existsSync(backupOfCurrent)) {
        try {
          copyFileSync(backupOfCurrent, databasePath);
          unlinkSync(backupOfCurrent);
        } catch (revertErr) {
          console.error("Failed to revert to safety backup:", revertErr);
        }
      }
      // The database handle is already closed, so only a restart can recover.
      dialog.showErrorBox("فشلت عملية الاستعادة", `${(error as Error).message}\n\nسيُعاد تشغيل البرنامج بالبيانات السابقة.`);
      app.relaunch();
      app.exit(1);
      return { success: false };
    }
  });

  register("maintenance.getStats", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view");
    const fs = await import("node:fs");
    const dbSize = fs.existsSync(databasePath) ? fs.statSync(databasePath).size : 0;

    let lastMigration = "لا يوجد";
    try {
      const migs = context.sqlite.prepare("SELECT name FROM __migrations ORDER BY name DESC LIMIT 1").get() as any;
      if (migs) lastMigration = migs.name;
    } catch {}

    let lastBackup = null;
    try {
      const logsTable = (await import("@ready-mix/db")).backupLogs;
      lastBackup = await context.db.select().from(logsTable).orderBy(desc(logsTable.startedAt)).limit(1).get();
    } catch {}

    return {
      databaseSize: dbSize,
      lastMigration,
      lastBackup
    };
  });

  register("maintenance.runDiagnostics", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view");
    const { and, eq } = await import("drizzle-orm");
    const results: Array<{ checkType: string; status: "SUCCESS" | "WARNING" | "FAILED"; message: string; details: any }> = [];

    // 1. Connection check
    try {
      context.sqlite.prepare("SELECT 1").get();
      results.push({
        checkType: "DB_CONNECTION",
        status: "SUCCESS",
        message: "الاتصال بقاعدة البيانات يعمل بنجاح والاتصال مستقر.",
        details: {}
      });
    } catch (e) {
      results.push({
        checkType: "DB_CONNECTION",
        status: "FAILED",
        message: `فشل الاتصال بقاعدة البيانات: ${(e as Error).message}`,
        details: { error: (e as Error).message }
      });
    }

    // 2. Recent backup check
    try {
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const logsTable = (await import("@ready-mix/db")).backupLogs;
      const recent = await context.db
        .select()
        .from(logsTable)
        .where(eq(logsTable.status, "SUCCESS"))
        .all();
      const hasRecent = recent.some((r) => r.completedAt && r.completedAt >= cutoff);

      if (hasRecent) {
        results.push({
          checkType: "RECENT_BACKUP",
          status: "SUCCESS",
          message: "تم العثور على نسخة احتياطية ناجحة وحديثة خلال الـ 24 ساعة الماضية.",
          details: {}
        });
      } else {
        results.push({
          checkType: "RECENT_BACKUP",
          status: "WARNING",
          message: "لم يتم العثور على نسخة احتياطية ناجحة خلال الـ 24 ساعة الماضية. يرجى إنشاء نسخة احتياطية لحماية البيانات.",
          details: {}
        });
      }
    } catch (e) {
      results.push({
        checkType: "RECENT_BACKUP",
        status: "FAILED",
        message: `فشل فحص النسخ الاحتياطي: ${(e as Error).message}`,
        details: { error: (e as Error).message }
      });
    }

    // 3. Document counter sequence check
    try {
      const dbCounters = context.sqlite.prepare("SELECT counter_key, next_value FROM document_counters").all() as any[];
      const maxOrder = (context.sqlite.prepare("SELECT MAX(order_no) as max_no FROM orders").get() as any).max_no || 0;
      const maxTicket = (context.sqlite.prepare("SELECT MAX(ticket_no) as max_no FROM delivery_tickets").get() as any).max_no || 0;

      const orderCounter = dbCounters.find((c) => c.counter_key === "ORDER");
      const ticketCounter = dbCounters.find((c) => c.counter_key === "TICKET");

      const orderOk = !orderCounter || orderCounter.next_value > maxOrder;
      const ticketOk = !ticketCounter || ticketCounter.next_value > maxTicket;

      if (orderOk && ticketOk) {
        results.push({
          checkType: "DOCUMENT_COUNTERS",
          status: "SUCCESS",
          message: "عدادات المستندات سليمة ومرتبة بشكل صحيح وتمنع التداخل.",
          details: { maxOrder, maxTicket, orderCounter, ticketCounter }
        });
      } else {
        results.push({
          checkType: "DOCUMENT_COUNTERS",
          status: "FAILED",
          message: "تم اكتشاف خلل في تسلسل عدادات المستندات (قد يتسبب في تكرار الأرقام).",
          details: { maxOrder, maxTicket, orderCounter, ticketCounter }
        });
      }
    } catch (e) {
      results.push({
        checkType: "DOCUMENT_COUNTERS",
        status: "FAILED",
        message: `فشل فحص عدادات المستندات: ${(e as Error).message}`,
        details: { error: (e as Error).message }
      });
    }

    // 4. Orphaned tickets
    try {
      const orphans = context.sqlite.prepare(
        "SELECT id, ticket_no FROM delivery_tickets WHERE order_id IS NOT NULL AND order_id NOT IN (SELECT id FROM orders)"
      ).all() as any[];

      if (orphans.length === 0) {
        results.push({
          checkType: "ORPHANED_TICKETS",
          status: "SUCCESS",
          message: "لا توجد أي إيصالات تسليم معلقة بلا طلبية مرتبطة.",
          details: {}
        });
      } else {
        results.push({
          checkType: "ORPHANED_TICKETS",
          status: "FAILED",
          message: `تم العثور على عدد (${orphans.length}) إيصالات تسليم بدون طلبية مرتبطة في النظام.`,
          details: { count: orphans.length, orphans }
        });
      }
    } catch (e) {
      results.push({
        checkType: "ORPHANED_TICKETS",
        status: "FAILED",
        message: `فشل فحص الإيصالات المعلقة: ${(e as Error).message}`,
        details: { error: (e as Error).message }
      });
    }

    // 5. POSTED orders missing cement movements
    try {
      const missingMovements = context.sqlite.prepare(
        "SELECT id, order_no FROM orders WHERE posting_status = 'POSTED' AND id NOT IN (SELECT order_id FROM cement_movements WHERE order_id IS NOT NULL)"
      ).all() as any[];

      if (missingMovements.length === 0) {
        results.push({
          checkType: "POSTED_WITHOUT_MOVEMENTS",
          status: "SUCCESS",
          message: "جميع الطلبيات المرحّلة تحتوي على حركات مخزون إسمنت مطابقة.",
          details: {}
        });
      } else {
        results.push({
          checkType: "POSTED_WITHOUT_MOVEMENTS",
          status: "FAILED",
          message: `تم العثور على عدد (${missingMovements.length}) طلبيات مرحّلة (POSTED) لا يوجد لها حركات إسمنت مخزنية.`,
          details: { count: missingMovements.length, missingMovements }
        });
      }
    } catch (e) {
      results.push({
        checkType: "POSTED_WITHOUT_MOVEMENTS",
        status: "FAILED",
        message: `فشل فحص حركات الطلبيات المرحّلة: ${(e as Error).message}`,
        details: { error: (e as Error).message }
      });
    }

    // 6. Cement movements lacking valid parent orders
    try {
      const movementsLackingOrder = context.sqlite.prepare(
        "SELECT id, quantity_kg FROM cement_movements WHERE direction = 'OUT' AND movement_type = 'CONSUMPTION' AND (order_id IS NULL OR order_id NOT IN (SELECT id FROM orders))"
      ).all() as any[];

      if (movementsLackingOrder.length === 0) {
        results.push({
          checkType: "ORPHANED_MOVEMENTS",
          status: "SUCCESS",
          message: "جميع حركات صرف الإسمنت مرتبطة بطلبيات تشغيلية صالحة.",
          details: {}
        });
      } else {
        results.push({
          checkType: "ORPHANED_MOVEMENTS",
          status: "WARNING",
          message: `تم العثور على عدد (${movementsLackingOrder.length}) حركات صرف إسمنت خارج بدون طلبية صالحة.`,
          details: { count: movementsLackingOrder.length, movementsLackingOrder }
        });
      }
    } catch (e) {
      results.push({
        checkType: "ORPHANED_MOVEMENTS",
        status: "FAILED",
        message: `فشل فحص حركات الإسمنت اليتيمة: ${(e as Error).message}`,
        details: { error: (e as Error).message }
      });
    }

    // 7. Print templates without effective version
    try {
      const inactiveTemplates = context.sqlite.prepare(
        "SELECT id, name FROM print_templates WHERE status = 'ACTIVE' AND id NOT IN (SELECT template_id FROM print_template_versions)"
      ).all() as any[];

      if (inactiveTemplates.length === 0) {
        results.push({
          checkType: "PRINT_TEMPLATES_VERSIONS",
          status: "SUCCESS",
          message: "جميع قوالب الطباعة النشطة تمتلك نسخ تصميم فعالة وجاهزة للطباعة.",
          details: {}
        });
      } else {
        results.push({
          checkType: "PRINT_TEMPLATES_VERSIONS",
          status: "FAILED",
          message: `تم العثور على عدد (${inactiveTemplates.length}) قوالب طباعة نشطة بدون أي نسخة تصميم HTML/CSS فعالة.`,
          details: { count: inactiveTemplates.length, inactiveTemplates }
        });
      }
    } catch (e) {
      results.push({
        checkType: "PRINT_TEMPLATES_VERSIONS",
        status: "FAILED",
        message: `فشل فحص قوالب الطباعة: ${(e as Error).message}`,
        details: { error: (e as Error).message }
      });
    }

    const { systemHealthChecks: healthTable } = await import("@ready-mix/db");
    const checkedAt = new Date().toISOString();

    try {
      context.db.delete(healthTable).all();
    } catch (e) {
      console.error("Failed to clear old health checks:", e);
    }

    for (const r of results) {
      try {
        await context.db.insert(healthTable).values({
          id: `hc_${randomBytes(8).toString("hex")}`,
          checkType: r.checkType,
          status: r.status,
          message: r.message,
          detailsJson: JSON.stringify(r.details),
          checkedAt
        });
      } catch (e) {
        console.error("Failed to insert health check to database:", e);
      }
    }

    return results;
  });

  register("maintenance.listErrorLogs", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view");
    const { systemErrorLogs: errTable } = await import("@ready-mix/db");
    return await context.db.select().from(errTable).orderBy(desc(errTable.occurredAt)).limit(100).all();
  });

  register("maintenance.resolveError", async (payload) => {
    const token = expectToken(payload);
    const session = service.assertAnyPermission(token, "system_maintenance.resolve_errors");
    const { errorId, notes } = expectObject<{ errorId: string; notes?: string }>(payload.data);
    const { systemErrorLogs: errTable } = await import("@ready-mix/db");
    const { eq } = await import("drizzle-orm");

    await context.db
      .update(errTable)
      .set({
        resolvedAt: new Date().toISOString(),
        resolvedBy: session.id,
        resolutionNotes: notes || "تم الحل بنجاح"
      })
      .where(eq(errTable.id, errorId));

    return { success: true };
  });

  register("maintenance.exportErrorLogs", async (payload) => {
    service.assertAnyPermission(expectToken(payload), "system_maintenance.view");
    const { systemErrorLogs: errTable } = await import("@ready-mix/db");
    const logs = await context.db.select().from(errTable).orderBy(desc(errTable.occurredAt)).all();

    const { filePath, canceled } = await dialog.showSaveDialog({
      title: "تصدير سجل الأخطاء",
      defaultPath: `system_error_logs_${new Date().toISOString().slice(0, 10).replace(/-/g, "_")}.json`,
      filters: [
        { name: "JSON Files", extensions: ["json"] },
        { name: "All Files", extensions: ["*"] }
      ]
    });

    if (canceled || !filePath) {
      return { success: false, message: "تم إلغاء التصدير" };
    }

    writeFileSync(filePath, JSON.stringify(logs, null, 2), "utf8");
    return { success: true, filePath };
  });

  register("maintenance.logRendererError", async (payload) => {
    const token = payload.token;
    let userId: string | undefined = undefined;
    if (token) {
      try {
        const session = service.authenticate(token);
        userId = session.id;
      } catch {}
    }
    const { errorCode, errorMessage, stackTrace, page, metadata } = expectObject<{
      errorCode: string;
      errorMessage: string;
      stackTrace?: string;
      page?: string;
      metadata?: Record<string, unknown>;
    }>(payload.data);

    const { CentralLogger } = await import("./logger");
    await CentralLogger.logError({
      errorCode,
      errorMessage,
      stackTrace,
      module: "RENDERER",
      page,
      userId,
      severity: "ERROR",
      metadata
    });

    return { success: true };
  });
}

function register<TInput, TOutput>(channel: string, handler: Handler<TInput, TOutput>): void {
  ipcMain.handle(channel, async (_event, payload: ApiEnvelope<TInput>): Promise<ApiResponse<TOutput>> => {
    try {
      const data = await handler(payload ?? {});
      return { ok: true, data };
    } catch (error) {
      const appError = error as { code?: string; message?: string };
      return {
        ok: false,
        error: {
          code: appError.code ?? "APP_ERROR",
          message: appError.message ?? "حدث خطأ غير متوقع."
        }
      };
    }
  });
}

function registerRuntimeHandlers(service: AppService, runtime?: RuntimeIpcContext): void {
  register("runtime.getConfig", () => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    return {
      config: { ...runtime.store.getConfig(), recoveryKey: "" },
      server: runtime.lanServer.status()
    };
  });

  register("runtime.revealRecoveryKey", (payload) => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const session = service.currentUser(expectToken(payload));
    if (session.roleName !== "Admin") {
      throw new Error("عرض مفتاح الاسترجاع متاح لمدير النظام فقط.");
    }
    return { recoveryKey: runtime.recoveryKeys.getKey() };
  });

  register("runtime.setMode", async (payload) => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const data = expectObject<{ mode: RuntimeMode; serverPort?: number; remoteUrl?: string }>(payload.data);

    const nextConfig = runtime.store.saveConfig({
      mode: data.mode,
      serverPort: data.serverPort,
      remoteUrl: data.remoteUrl
    });

    if (nextConfig.mode === "SERVER") {
      await runtime.lanServer.start(nextConfig.serverPort);
    } else {
      await runtime.lanServer.stop();
    }

    return {
      config: nextConfig,
      server: runtime.lanServer.status()
    };
  });

  register("runtime.serverStatus", () => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    return runtime.lanServer.status();
  });

  register("runtime.copyConnectionUrl", () => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const status = runtime.lanServer.status();
    clipboard.writeText(status.url);
    return status.url;
  });

  register("runtime.saveClientSettings", (payload) => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const data = expectObject<{
      serverHost?: string;
      serverPort?: number;
      serverId?: string;
      serverName?: string;
      deviceId?: string;
      deviceName?: string;
      deviceToken?: string;
      lastConnectedAt?: string | null;
    }>(payload.data);

    const current = runtime.store.getConfig();
    const nextClient = {
      ...current.client,
      ...(data.serverHost !== undefined ? { serverHost: data.serverHost } : {}),
      ...(data.serverPort !== undefined ? { serverPort: data.serverPort } : {}),
      ...(data.serverId !== undefined ? { serverId: data.serverId } : {}),
      ...(data.serverName !== undefined ? { serverName: data.serverName } : {}),
      ...(data.deviceName !== undefined ? { deviceName: data.deviceName } : {}),
      ...(data.deviceToken !== undefined ? { deviceToken: data.deviceToken } : {}),
      ...(data.lastConnectedAt !== undefined ? { lastConnectedAt: data.lastConnectedAt } : {}),
      ...(data.deviceId !== undefined ? { deviceId: data.deviceId } : {})
    };

    runtime.store.saveConfig({ client: nextClient });
    return runtime.store.getConfig().client;
  });

  register("runtime.saveServerSettings", (payload) => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const data = expectObject<{ serverName?: string; serverId?: string }>(payload.data);
    runtime.store.saveConfig({
      ...(data.serverName !== undefined ? { serverName: data.serverName } : {}),
      ...(data.serverId !== undefined ? { serverId: data.serverId } : {})
    });
    return {
      serverId: runtime.store.getConfig().serverId,
      serverName: runtime.store.getConfig().serverName
    };
  });

  register("runtime.getClientSettings", () => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const config = runtime.store.getConfig();
    return config.client;
  });

  register("runtime.saveRecoveryKey", (payload) => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    service.assertAnyPermission(expectToken(payload));
    const data = expectObject<{ recoveryKey: string }>(payload.data);
    runtime.recoveryKeys.setKey(data.recoveryKey);
    service.setRecoveryKey(runtime.recoveryKeys.getKey());
    return { saved: true };
  });

  register("runtime.getNetworkState", () => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const config = runtime.store.getConfig();
    const serverStatus = runtime.lanServer.status();
    return {
      mode: config.mode,
      serverId: config.serverId,
      serverName: config.serverName,
      serverStatus,
      client: config.client
    };
  });

  register("runtime.listPendingPairings", () => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    return service.listPendingPairingsLocal();
  });

  register("lan.httpPost", async (payload) => {
    const { LanWorkerPool } = await import("./lanWorkerPool");
    const { url, body, timeoutMs } = expectObject<{ url: string; body: unknown; timeoutMs?: number }>(payload.data);
    return await LanWorkerPool.getInstance().httpPost(url, body, timeoutMs);
  });

  register("lan.httpGet", async (payload) => {
    const { LanWorkerPool } = await import("./lanWorkerPool");
    const { url, timeoutMs } = expectObject<{ url: string; timeoutMs?: number }>(payload.data);
    return await LanWorkerPool.getInstance().httpGet(url, timeoutMs);
  });

  register("lan.parallelScan", async (payload) => {
    const { LanWorkerPool } = await import("./lanWorkerPool");
    const data = (payload.data as { subnetBase?: string; port?: number; timeoutMs?: number }) || {};
    let subnet = data.subnetBase;
    if (!subnet) {
      const os = await import("node:os");
      const ifaces = os.networkInterfaces();
      for (const list of Object.values(ifaces)) {
        for (const entry of list ?? []) {
          if (entry.family === "IPv4" && !entry.internal && (entry.address.startsWith("192.168.") || entry.address.startsWith("10."))) {
            const parts = entry.address.split(".");
            subnet = `${parts[0]}.${parts[1]}.${parts[2]}`;
            break;
          }
        }
        if (subnet) break;
      }
      if (!subnet) subnet = "192.168.1";
    }
    return await LanWorkerPool.getInstance().parallelSubnetScan(subnet, data.port || 3838, data.timeoutMs || 1200);
  });

  register("network.getWindowsProfile", async () => {
    const { getWindowsNetworkStatus } = await import("./windowsNetworkHelper");
    return await getWindowsNetworkStatus();
  });

  register("network.fixWindowsProfile", async (payload) => {
    const { fixWindowsNetworkProfile } = await import("./windowsNetworkHelper");
    const data = (payload.data as { port?: number }) || {};
    return await fixWindowsNetworkProfile(data.port || 3838);
  });
}

function expectToken(payload: ApiEnvelope): string {
  if (!payload.token) {
    throw new Error("Missing auth token.");
  }
  return payload.token;
}

function expectId(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error("Invalid identifier.");
  }
  return value;
}

function expectObject<T extends object>(value: unknown): T {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid payload.");
  }
  return value as T;
}
