import { ipcMain, app, clipboard, dialog } from "electron";
import { copyFileSync, existsSync, unlinkSync, readFileSync, writeFileSync } from "node:fs";
import { pbkdf2Sync, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import type { DatabaseContext } from "@ready-mix/db";
import type { AppService } from "./appService";
import type { LanHttpApiServer } from "./lanServer";
import type { RuntimeConfigStore, RuntimeMode } from "./runtimeConfig";
import {
  buildAccountantReportHtml,
  exportAccountantReportToExcel,
  exportHtmlToPdf,
  printHtml
} from "./printing";

function encryptBackup(rawDatabaseBuffer: Buffer, password?: string): Buffer {
  const compressed = gzipSync(rawDatabaseBuffer);
  if (!password) {
    const header = Buffer.from("RMZP", "utf8");
    return Buffer.concat([header, compressed]);
  }
  
  const salt = randomBytes(16);
  const iv = randomBytes(16);
  const key = pbkdf2Sync(password, salt, 1000, 32, "sha256");
  
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  
  const header = Buffer.from("RMBK", "utf8");
  return Buffer.concat([header, salt, iv, encrypted]);
}

function decryptBackup(backupBuffer: Buffer, password?: string): Buffer {
  const magic = backupBuffer.subarray(0, 4).toString("utf8");
  
  if (magic === "RMBK") {
    if (!password) {
      throw new Error("هذا الملف محمي بكلمة مرور. يرجى إدخال كلمة المرور للاستعادة.");
    }
    const salt = backupBuffer.subarray(4, 20);
    const iv = backupBuffer.subarray(20, 36);
    const encryptedData = backupBuffer.subarray(36);
    
    const key = pbkdf2Sync(password, salt, 1000, 32, "sha256");
    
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
}

export function registerIpcHandlers(
  service: AppService,
  databasePath: string,
  context: DatabaseContext,
  runtime?: RuntimeIpcContext
): void {
  registerRuntimeHandlers(runtime);

  register("auth.login", (payload) => {
    const data = expectObject<{ username: string; password: string }>(payload.data);
    return service.login(data.username, data.password);
  });
  register("auth.me", (payload) => service.currentUser(expectToken(payload)));
  register("dashboard.get", (payload) => service.dashboard(expectToken(payload)));
  register("bootstrap.get", (payload) => service.bootstrap(expectToken(payload)));

  register("customers.list", (payload) => service.listCustomers(expectToken(payload)));
  register("customers.create", (payload) => service.createCustomer(expectToken(payload), payload.data));
  register("customers.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateCustomer(expectToken(payload), data.id, data.values);
  });
  register("customers.disable", (payload) => service.disableCustomer(expectToken(payload), expectId(payload.data)));
  register("customers.delete", (payload) => service.deleteCustomer(expectToken(payload), expectId(payload.data)));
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
  register("projects.delete", (payload) => service.deleteProject(expectToken(payload), expectId(payload.data)));

  register("drivers.list", (payload) => service.listDrivers(expectToken(payload)));
  register("drivers.create", (payload) => service.createDriver(expectToken(payload), payload.data));
  register("drivers.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateDriver(expectToken(payload), data.id, data.values);
  });
  register("drivers.disable", (payload) => service.disableDriver(expectToken(payload), expectId(payload.data)));
  register("drivers.delete", (payload) => service.deleteDriver(expectToken(payload), expectId(payload.data)));

  register("vehicles.list", (payload) => service.listVehicles(expectToken(payload)));
  register("vehicles.create", (payload) => service.createVehicle(expectToken(payload), payload.data));
  register("vehicles.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateVehicle(expectToken(payload), data.id, data.values);
  });
  register("vehicles.disable", (payload) => service.disableVehicle(expectToken(payload), expectId(payload.data)));
  register("vehicles.delete", (payload) => service.deleteVehicle(expectToken(payload), expectId(payload.data)));
 
  register("leased_out.list", (payload) => service.listLeasedOutTickets(expectToken(payload), expectObject(payload.data ?? {})));
  register("leased_out.create", (payload) => service.createLeasedOutTicket(expectToken(payload), expectObject(payload.data)));
  register("leased_out.delete", (payload) => service.deleteLeasedOutTicket(expectToken(payload), expectId(payload.data)));

  register("grades.list", (payload) => service.listConcreteGrades(expectToken(payload)));
  register("grades.create", (payload) => service.createConcreteGrade(expectToken(payload), payload.data));
  register("grades.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateConcreteGrade(expectToken(payload), data.id, data.values);
  });
  register("grades.disable", (payload) => service.disableConcreteGrade(expectToken(payload), expectId(payload.data)));
  register("grades.delete", (payload) => service.deleteConcreteGrade(expectToken(payload), expectId(payload.data)));

  register("mixtures.list", (payload) => service.listMixtures(expectToken(payload)));
  register("mixtures.create", (payload) => service.createMixture(expectToken(payload), payload.data));
  register("mixtures.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateMixture(expectToken(payload), data.id, data.values);
  });
  register("mixtures.disable", (payload) => service.disableMixture(expectToken(payload), expectId(payload.data)));
  register("mixtures.delete", (payload) => service.deleteMixture(expectToken(payload), expectId(payload.data)));

  register("pump_types.list", (payload) => service.listPumpTypes(expectToken(payload)));
  register("pump_types.create", (payload) => service.createPumpType(expectToken(payload), payload.data));
  register("pump_types.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updatePumpType(expectToken(payload), data.id, data.values);
  });
  register("pump_types.disable", (payload) => service.disablePumpType(expectToken(payload), expectId(payload.data)));

  register("delegates.list", (payload) => service.listDelegates(expectToken(payload)));
  register("delegates.create", (payload) => service.createDelegate(expectToken(payload), payload.data));
  register("delegates.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateDelegate(expectToken(payload), data.id, data.values);
  });
  register("delegates.disable", (payload) => service.disableDelegate(expectToken(payload), expectId(payload.data)));
 
  register("cast_elements.list", (payload) => service.listCastElements(expectToken(payload)));
  register("cast_elements.create", (payload) => service.createCastElement(expectToken(payload), payload.data));
  register("cast_elements.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateCastElement(expectToken(payload), data.id, data.values);
  });
  register("cast_elements.disable", (payload) => service.disableCastElement(expectToken(payload), expectId(payload.data)));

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
  register("orders.delete", (payload) => service.deleteOrder(expectToken(payload), expectId(payload.data)));


  register("tickets.create", (payload) => service.createTicket(expectToken(payload), payload.data));
  register("tickets.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateTicket(expectToken(payload), data.id, data.values as Record<string, unknown>);
  });
  register("tickets.cancel", (payload) => service.cancelTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.deleteBlockers", (payload) => service.getTicketDeleteBlockers(expectToken(payload), expectId(payload.data)));
  register("tickets.delete", (payload) => service.deleteTicket(expectToken(payload), expectId(payload.data)));

  register("tickets.preview", (payload) => service.previewTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.print", async (payload) => {
    const rendered = service.printTicket(expectToken(payload), expectId(payload.data));
    await printHtml(rendered.html, {
      pageSize: rendered.paperSize,
      orientation: rendered.orientation,
      marginMm: rendered.marginMm
    });
    return rendered;
  });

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
  register("reports.vehicles", (payload) => {
    const data = expectObject<Parameters<AppService["vehicleReport"]>[1]>(payload.data);
    return service.vehicleReport(expectToken(payload), data);
  });
  register("reports.vehiclesFilters", (payload) => service.vehicleReportFilters(expectToken(payload)));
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
    service.assertAccountantReportCanOutput(expectToken(payload), data, "reports.export_excel");
    const report = service.accountantReport(expectToken(payload), data);
    return exportAccountantReportToExcel(report);
  });
  register("reports.exportPdf", async (payload) => {
    const data = expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data);
    service.assertAccountantReportCanOutput(expectToken(payload), data, "reports.export_pdf");
    const report = service.accountantReport(expectToken(payload), data);
    const html = buildAccountantReportHtml(report, data.fromDate ?? "", data.toDate ?? data.fromDate ?? "");
    return exportHtmlToPdf(html, "accountant-report.pdf");
  });
  register("reports.print", async (payload) => {
    const data = expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data);
    service.assertAccountantReportCanOutput(expectToken(payload), data, "reports.print");
    const report = service.accountantReport(expectToken(payload), data);
    await printHtml(buildAccountantReportHtml(report, data.fromDate ?? "", data.toDate ?? data.fromDate ?? ""));
    return true;
  });

  register("print.html", async (payload) => {
    const data = expectObject<{ html: string; pageSize?: string; orientation?: "portrait" | "landscape" }>(payload.data);
    await printHtml(data.html, {
      pageSize: data.pageSize || "A4",
      orientation: data.orientation || "portrait",
      marginMm: 10
    });
    return true;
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
  register("roles.list", (payload) => service.listRoles(expectToken(payload)));
  register("permissions.list", (payload) => service.listPermissions(expectToken(payload)));
  register("roles.permissions", (payload) => service.rolePermissions(expectToken(payload), expectId(payload.data)));
  register("roles.setPermissions", (payload) => {
    const data = expectObject<{ roleId: string; codes: Parameters<AppService["setRolePermissions"]>[2] }>(payload.data);
    service.setRolePermissions(expectToken(payload), data.roleId, data.codes);
    return true;
  });
  register("audit.list", (payload) => service.listAuditLogs(expectToken(payload)));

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

  register("settings.backup", async (payload) => {
    expectToken(payload);
    const { password } = expectObject<{ password?: string }>(payload.data);
    try {
      context.sqlite.pragma("wal_checkpoint(TRUNCATE)");
    } catch (e) {
      console.error("Failed to run wal_checkpoint", e);
    }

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

    try {
      const rawDb = readFileSync(databasePath);
      const encrypted = encryptBackup(rawDb, password);
      writeFileSync(filePath, encrypted);
      return { success: true, filePath };
    } catch (err) {
      console.error("Failed to create backup:", err);
      throw new Error(`فشل إنشاء النسخة الاحتياطية: ${(err as Error).message}`);
    }
  });

  register("settings.restore_select", async (payload) => {
    expectToken(payload);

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
    const requiresPassword = magic === "RMBK";

    return { success: true, requiresPassword, filePath: selectedPath };
  });

  register("settings.restore_confirm", async (payload) => {
    expectToken(payload);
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

    let decryptedDb: Buffer;
    try {
      const backupBuffer = readFileSync(filePath);
      decryptedDb = decryptBackup(backupBuffer, password);
    } catch (error) {
      throw new Error((error as Error).message);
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
      throw new Error(`فشلت عملية الاستعادة: ${(error as Error).message}`);
    }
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

function registerRuntimeHandlers(runtime?: RuntimeIpcContext): void {
  register("runtime.getConfig", () => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    return {
      config: runtime.store.getConfig(),
      server: runtime.lanServer.status()
    };
  });

  register("runtime.setMode", async (payload) => {
    if (!runtime) {
      throw new Error("إعدادات وضع التشغيل غير متاحة.");
    }
    const data = expectObject<{ mode: RuntimeMode; serverPort?: number; remoteUrl?: string }>(payload.data);
    if (data.mode === "CLIENT") {
      throw new Error("وضع الكلاينت سيتم تفعيله في المرحلة التالية. لا يتم فتح قاعدة SQLite عبر الشبكة.");
    }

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
