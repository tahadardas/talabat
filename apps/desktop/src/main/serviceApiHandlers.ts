import type { AppService } from "./appService";
import { expectDeletionRequest } from "./deletionRequest";

export interface ApiEnvelope<T = unknown> {
  token?: string;
  data?: T;
  requestId?: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface ApiInvokeRequest<T = unknown> extends ApiEnvelope<T> {
  channel: string;
}

type Handler = (payload: ApiEnvelope<unknown>) => unknown | Promise<unknown>;

export function createServiceApiDispatcher(service: AppService): (request: ApiInvokeRequest) => Promise<ApiResponse<unknown>> {
  const handlers = new Map<string, Handler>();
  const register = (channel: string, handler: Handler): void => {
    handlers.set(channel, handler);
  };

  // Wrap mutating operations with maintenance checks only; idempotency is handled at the network boundary
  const mutate = (channel: string, handler: Handler): void => {
    register(channel, (payload) => {
      service.assertMaintenanceAllowsMutation();
      return handler(payload);
    });
  };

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
  mutate("customers.create", (payload) => service.createCustomer(expectToken(payload), payload.data));
  mutate("customers.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateCustomer(expectToken(payload), data.id, data.values);
  });
  mutate("customers.disable", (payload) => service.disableCustomer(expectToken(payload), expectId(payload.data)));
  mutate("customers.delete", (payload) => {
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
  mutate("projects.create", (payload) => service.createProject(expectToken(payload), payload.data));
  mutate("projects.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateProject(expectToken(payload), data.id, data.values);
  });
  mutate("projects.disable", (payload) => service.disableProject(expectToken(payload), expectId(payload.data)));
  mutate("projects.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteProject(expectToken(payload), data.id, data.reason);
  });

  register("drivers.list", (payload) => service.listDrivers(expectToken(payload)));
  mutate("drivers.create", (payload) => service.createDriver(expectToken(payload), payload.data));
  mutate("drivers.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateDriver(expectToken(payload), data.id, data.values);
  });
  mutate("drivers.disable", (payload) => service.disableDriver(expectToken(payload), expectId(payload.data)));
  mutate("drivers.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteDriver(expectToken(payload), data.id, data.reason);
  });

  register("vehicles.list", (payload) => service.listVehicles(expectToken(payload)));
  mutate("vehicles.create", (payload) => service.createVehicle(expectToken(payload), payload.data));
  mutate("vehicles.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateVehicle(expectToken(payload), data.id, data.values);
  });
  mutate("vehicles.disable", (payload) => service.disableVehicle(expectToken(payload), expectId(payload.data)));
  mutate("vehicles.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteVehicle(expectToken(payload), data.id, data.reason);
  });

  register("leased_out.list", (payload) => service.listLeasedOutTickets(expectToken(payload), expectObject(payload.data ?? {})));
  mutate("leased_out.create", (payload) => service.createLeasedOutTicket(expectToken(payload), expectObject(payload.data)));
  mutate("leased_out.delete", (payload) => {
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
  mutate("pump_types.delete", (payload) => {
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
  mutate("delegates.delete", (payload) => {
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
  mutate("cast_elements.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteCastElement(expectToken(payload), data.id, data.reason);
  });

  register("orders.list", (payload) => service.listOrders(expectToken(payload), expectObject(payload.data ?? {})));
  register("orders.summary", (payload) => service.ordersDaySummary(expectToken(payload), expectId(payload.data)));
  register("orders.get", (payload) => service.getOrderDetails(expectToken(payload), expectId(payload.data)));
  mutate("orders.create", (payload) => service.createOrder(expectToken(payload), payload.data));
  mutate("orders.update", (payload) => {
    const data = expectObject<{ id: string; values: unknown }>(payload.data);
    return service.updateOrder(expectToken(payload), data.id, data.values);
  });
  mutate("orders.post", (payload) => service.postOrder(expectToken(payload), expectId(payload.data)));
  mutate("orders.postAll", (payload) => service.postAllOrders(expectToken(payload), expectObject(payload.data ?? {})));
  mutate("orders.unpost", (payload) => {
    const data = expectObject<{ id: string; reason: string }>(payload.data);
    return service.unpostOrder(expectToken(payload), data.id, data.reason);
  });
  register("orders.deleteBlockers", (payload) => service.getOrderDeleteBlockers(expectToken(payload), expectId(payload.data)));
  register("orders.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteOrder(expectToken(payload), data.id, data.reason);
  });

  mutate("tickets.create", (payload) => service.createTicket(expectToken(payload), payload.data));
  mutate("tickets.update", (payload) => {
    const data = expectObject<{ id: string; values: Record<string, unknown> }>(payload.data);
    return service.updateTicket(expectToken(payload), data.id, data.values);
  });
  mutate("tickets.cancel", (payload) => service.cancelTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.deleteBlockers", (payload) => service.getTicketDeleteBlockers(expectToken(payload), expectId(payload.data)));
  mutate("tickets.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteTicket(expectToken(payload), data.id, data.reason);
  });
  register("tickets.preview", (payload) => service.previewTicket(expectToken(payload), expectId(payload.data)));
  mutate("tickets.print", (payload) => service.printTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.printPrepare", (payload) => service.preparePrintTicket(expectToken(payload), expectId(payload.data)));
  mutate("tickets.confirmPrinted", (payload) => service.confirmTicketPrinted(expectToken(payload), expectId(payload.data)));

  register("cement.movements", (payload) => service.listCementMovements(expectToken(payload)));
  register("cement.balance", (payload) => service.cementBalance(expectToken(payload)));
  register("cement.purchases", (payload) => service.listCementPurchases(expectToken(payload)));
  mutate("cement.purchase", (payload) => service.createCementPurchase(expectToken(payload), expectObject(payload.data)));
  mutate("cement.update", (payload) => {
    const data = expectObject<{ id: string; values: Record<string, string | number> }>(payload.data);
    return service.updateCementPurchase(expectToken(payload), data.id, data.values);
  });
  mutate("cement.adjust", (payload) => service.createCementAdjustment(expectToken(payload), expectObject(payload.data)));

  register("reports.accountant", (payload) =>
    service.accountantReport(expectToken(payload), expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data))
  );
  register("reports.accountantFilters", (payload) => service.accountantReportFilters(expectToken(payload)));
  register("reports.delegates", (payload) =>
    service.delegateReport(expectToken(payload), expectObject<Parameters<AppService["delegateReport"]>[1]>(payload.data))
  );
  register("reports.delegatesFilters", (payload) => service.delegateReportFilters(expectToken(payload)));
  register("reports.vehicles", (payload) =>
    service.vehicleReport(expectToken(payload), expectObject<Parameters<AppService["vehicleReport"]>[1]>(payload.data))
  );
  register("reports.vehiclesFilters", (payload) => service.vehicleReportFilters(expectToken(payload)));
  register("reports.ordersList", (payload) =>
    service.ordersReport(expectToken(payload), expectObject<Parameters<AppService["ordersReport"]>[1]>(payload.data))
  );
  register("reports.ordersListFilters", (payload) => service.ordersReportFilters(expectToken(payload)));
  mutate("reports.ordersPostAll", (payload) =>
    service.postAllOrdersFromReport(
      expectToken(payload),
      expectObject<Parameters<AppService["postAllOrdersFromReport"]>[1]>(payload.data)
    )
  );
  register("reports.ticketsList", (payload) =>
    service.ticketsReport(expectToken(payload), expectObject<Parameters<AppService["ticketsReport"]>[1]>(payload.data))
  );
  register("reports.ticketsListFilters", (payload) => service.ticketsReportFilters(expectToken(payload)));
  register("reports.pumps", (payload) =>
    service.pumpReport(expectToken(payload), expectObject<Parameters<AppService["pumpReport"]>[1]>(payload.data))
  );
  register("reports.pumpsFilters", (payload) => service.pumpReportFilters(expectToken(payload)));
  register("reports.cement", (payload) =>
    service.cementReport(expectToken(payload), expectObject<Parameters<AppService["cementReport"]>[1]>(payload.data))
  );
  register("reports.economicFeasibility", (payload) =>
    service.economicFeasibility(expectToken(payload), expectObject<Parameters<AppService["economicFeasibility"]>[1]>(payload.data))
  );
  register("reports.rentals", (payload) =>
    service.rentalReport(expectToken(payload), expectObject<Parameters<AppService["rentalReport"]>[1]>(payload.data))
  );
  register("reports.exportExcel", (payload) =>
    service.accountantReportForOutput(
      expectToken(payload),
      expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data),
      "excel"
    )
  );
  register("reports.exportPdf", (payload) =>
    service.accountantReportForOutput(
      expectToken(payload),
      expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data),
      "pdf"
    )
  );
  register("reports.print", (payload) =>
    service.accountantReportForOutput(
      expectToken(payload),
      expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data),
      "print"
    )
  );

  register("maintenance.oilChanges", (payload) => service.listOilChanges(expectToken(payload)));
  register("maintenance.addOilChange", (payload) => service.addOilChange(expectToken(payload), expectObject(payload.data)));
  register("maintenance.oilReport", (payload) => service.oilReport(expectToken(payload)));

  register("fleet.vehicles", (payload) => service.fleetVehicles(expectToken(payload)));
  register("fleet.parts", (payload) => service.fleetParts(expectToken(payload), expectObject(payload.data ?? {})));
  mutate("fleet.parts.create", (payload) => service.addFleetPart(expectToken(payload), payload.data));
  mutate("fleet.parts.update", (payload) => {
    const data = expectObject<{ partId: string; values: unknown }>(payload.data);
    return service.updateFleetPart(expectToken(payload), data.partId, data.values);
  });
  mutate("fleet.parts.remove", (payload) => {
    const data = expectObject<{ partId: string; values: unknown }>(payload.data);
    return service.removeFleetPart(expectToken(payload), data.partId, data.values);
  });
  mutate("fleet.parts.void", (payload) => {
    const data = expectObject<{ partId: string; values: unknown }>(payload.data);
    return service.voidFleetPart(expectToken(payload), data.partId, data.values);
  });
  register("fleet.maintenance", (payload) => service.fleetMaintenance(expectToken(payload), expectObject(payload.data ?? {})));
  mutate("fleet.maintenance.create", (payload) => service.addFleetMaintenance(expectToken(payload), payload.data));
  mutate("fleet.maintenance.update", (payload) => {
    const data = expectObject<{ recordId: string; values: unknown }>(payload.data);
    return service.updateFleetMaintenance(expectToken(payload), data.recordId, data.values);
  });
  mutate("fleet.maintenance.void", (payload) => {
    const data = expectObject<{ recordId: string; values: unknown }>(payload.data);
    return service.voidFleetMaintenance(expectToken(payload), data.recordId, data.values);
  });
  register("fleet.fuel.ledger", (payload) => {
    const data = expectObject<{ fuelDate: string }>(payload.data);
    return service.fleetFuelLedger(expectToken(payload), data.fuelDate);
  });
  mutate("fleet.fuel.save", (payload) => service.saveFleetFuelLedger(expectToken(payload), payload.data));
  mutate("fleet.fuel.void", (payload) => {
    const data = expectObject<{ entryId: string; values: unknown }>(payload.data);
    return service.voidFleetFuelEntry(expectToken(payload), data.entryId, data.values);
  });
  register("fleet.fuel.report", (payload) => service.fleetFuelReport(expectToken(payload), payload.data));
  register("fleet.costs", (payload) => service.fleetCostReport(expectToken(payload), payload.data));
  register("fleet.alerts", (payload) => service.fleetAlerts(expectToken(payload), payload.data));
  register("fleet.overview", (payload) => service.fleetOverview(expectToken(payload)));
  register("fleet.odometer", (payload) => service.fleetOdometer(expectToken(payload), expectObject(payload.data ?? {})));
  mutate("fleet.odometer.create", (payload) => service.addFleetOdometer(expectToken(payload), payload.data));
  mutate("fleet.odometer.void", (payload) => {
    const data = expectObject<{ readingId: string; values: unknown }>(payload.data);
    return service.voidFleetOdometer(expectToken(payload), data.readingId, data.values);
  });
  register("fleet.attachments", (payload) => service.fleetAttachments(expectToken(payload), expectObject(payload.data ?? {})));
  register("fleet.attachments.get", (payload) => {
    const data = expectObject<{ attachmentId: string }>(payload.data);
    return service.fleetAttachment(expectToken(payload), data.attachmentId);
  });
  mutate("fleet.attachments.add", (payload) => service.addFleetAttachment(expectToken(payload), payload.data));
  mutate("fleet.attachments.delete", (payload) => {
    const data = expectObject<{ attachmentId: string }>(payload.data);
    return service.deleteFleetAttachment(expectToken(payload), data.attachmentId);
  });
  register("fleet.settings", (payload) => service.fleetSettings(expectToken(payload)));
  mutate("fleet.settings.update", (payload) => service.updateFleetSettings(expectToken(payload), payload.data));
  register("fleet.exportExcel", (payload) => service.fleetCostReport(expectToken(payload), payload.data));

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
  mutate("users.update", (payload) => {
    const data = expectObject<{ id: string; values: Parameters<AppService["updateUser"]>[2] }>(payload.data);
    return service.updateUser(expectToken(payload), data.id, data.values);
  });
  mutate("users.delete", (payload) => {
    const data = expectDeletionRequest(payload.data);
    return service.deleteUser(expectToken(payload), data.id, data.reason);
  });
  register("roles.list", (payload) => service.listRoles(expectToken(payload)));
  mutate("roles.create", (payload) => service.createRole(expectToken(payload), expectObject(payload.data)));
  register("permissions.list", (payload) => service.listPermissions(expectToken(payload)));
  register("roles.permissions", (payload) => service.rolePermissions(expectToken(payload), expectId(payload.data)));
  register("roles.setPermissions", (payload) => {
    const data = expectObject<{ roleId: string; codes: Parameters<AppService["setRolePermissions"]>[2] }>(payload.data);
    service.setRolePermissions(expectToken(payload), data.roleId, data.codes);
    return true;
  });
  mutate("roles.delete", (payload) => {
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
    const data = expectObject<{
      batchId: string;
      data: Parameters<AppService["executeLegacyImport"]>[2];
      options?: Parameters<AppService["executeLegacyImport"]>[3];
    }>(payload.data);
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

  return async (request) => {
    const handler = handlers.get(request.channel);
    if (!handler) {
      return {
        ok: false,
        error: {
          code: "UNKNOWN_CHANNEL",
          message: "قناة API غير مدعومة على سيرفر الشبكة الداخلية."
        }
      };
    }

    try {
      const data = await handler({ token: request.token, data: request.data });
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
  };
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
