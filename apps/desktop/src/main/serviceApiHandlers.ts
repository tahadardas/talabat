import type { AppService } from "./appService";

export interface ApiEnvelope<T = unknown> {
  token?: string;
  data?: T;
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
    const data = expectObject<{ id: string; values: Record<string, unknown> }>(payload.data);
    return service.updateTicket(expectToken(payload), data.id, data.values);
  });
  register("tickets.cancel", (payload) => service.cancelTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.deleteBlockers", (payload) => service.getTicketDeleteBlockers(expectToken(payload), expectId(payload.data)));
  register("tickets.delete", (payload) => service.deleteTicket(expectToken(payload), expectId(payload.data)));
  register("tickets.preview", (payload) => service.previewTicket(expectToken(payload), expectId(payload.data)));

  register("cement.movements", (payload) => service.listCementMovements(expectToken(payload)));
  register("cement.balance", (payload) => service.cementBalance(expectToken(payload)));
  register("cement.purchases", (payload) => service.listCementPurchases(expectToken(payload)));
  register("cement.purchase", (payload) => service.createCementPurchase(expectToken(payload), expectObject(payload.data)));
  register("cement.update", (payload) => {
    const data = expectObject<{ id: string; values: Record<string, string | number> }>(payload.data);
    return service.updateCementPurchase(expectToken(payload), data.id, data.values);
  });
  register("cement.adjust", (payload) => service.createCementAdjustment(expectToken(payload), expectObject(payload.data)));

  register("reports.accountant", (payload) =>
    service.accountantReport(expectToken(payload), expectObject<Parameters<AppService["accountantReport"]>[1]>(payload.data))
  );
  register("reports.accountantFilters", (payload) => service.accountantReportFilters(expectToken(payload)));
  register("reports.vehicles", (payload) =>
    service.vehicleReport(expectToken(payload), expectObject<Parameters<AppService["vehicleReport"]>[1]>(payload.data))
  );
  register("reports.vehiclesFilters", (payload) => service.vehicleReportFilters(expectToken(payload)));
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
