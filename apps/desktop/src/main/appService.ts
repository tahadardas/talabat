import { compareSync, hashSync } from "bcryptjs";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { createHash, randomBytes, randomInt } from "node:crypto";
import {
  assertOrderEditable,
  assertTicketEditable,
  buildAccountantReport,
  buildOilChangeReport,
  buildFleetFuelComparison,
  buildFleetAlerts,
  createFleetMaintenanceSchema,
  createFleetPartSchema,
  createOdometerReadingSchema,
  fleetAlertsFilterSchema,
  fleetAttachmentSchema,
  fleetCostReportFiltersSchema,
  fleetFuelReportFiltersSchema,
  fleetSettingsSchema,
  removeFleetPartSchema,
  saveFleetFuelLedgerSchema,
  updateFleetMaintenanceSchema,
  updateFleetPartSchema,
  voidFleetRecordSchema,
  voidOdometerReadingSchema,
  createConcreteGradeSchema,
  createCustomerSchema,
  createDelegateSchema,
  createDeliveryTicketSchema,
  createDriverSchema,
  createOrderSchema,
  createProjectSchema,
  createPumpTypeSchema,
  createCastElementSchema,
  createLeasedOutTicketSchema,
  createMixtureSchema,
  orderFieldsSchema,
  createVehicleSchema,
  createTicketSnapshot,
   hasPermission,
   markTicketPrinted,
   postOrder,
   renderTemplate,
   requirePermission,
   unpostOrder,
  normalizeArabicSearchText,
  permissions as permissionCodes,
   type AuthenticatedUser,
   type ConcreteGradeForRules,
   type CreateDeliveryTicketInput,
   type CreateLeasedOutTicketInput,
   type MixtureForRules,
   type OrderForRules,
   type PermissionCode,
   type PostingStatus,
   type PrintOrientation,
   type PrintPaperSize
} from "@ready-mix/domain";
import {
  AuditRepository,
  AuthRepository,
  CatalogRepository,
  CementRepository,
  ImportRepository,
  MaintenanceRepository,
  FleetAssetsRepository,
  NetworkRepository,
  OrderRepository,
  ReportRepository,
  SearchRepository,
  SettingsRepository,
  LeasedOutRepository,
  metadata,
  type LeasedOutTicketDetailsRow,
  type AccountantReportFilters,
  type AccountantReportRow,
  type CementPurchaseReportRow,
  type CementAdjustmentInput,
  type EconomicFeasibilityFilters,
  type EconomicFeasibilityResult,
  type CementReportFilters,
  type CementReportMovementRow,
  type CementMovementReportRow,
  type CementPurchaseInput,
  type DashboardSummary,
  type DatabaseContext,
  type DelegateReportFilters,
  type DelegateReportRow,
  type OrderDetails,
  type OrderListFilters,
  type OrderListRow,
  type OrdersReportFilters,
  type OrdersReportTotals,
  type TicketsReportFilters,
  type TicketsReportTotals,
  type PrintTemplateInput,
  type PumpReportFilters,
  type PumpReportRow,
  type RentalReportFilters,
  type RentalPumpReportRow,
  type RentalVehicleReportRow,
  type SafeUserWithRole,
  type VehicleReportFilters,
  type VehicleReportRow
} from "@ready-mix/db";
import { formatTime12h, AppError, todayIsoDate, MINIMUM_CLIENT_VERSION, PROTOCOL_VERSION, compareVersions, type LanDeviceView, type LanMaintenanceState } from "@ready-mix/shared";

export interface LoginResult {
  token: string;
  user: AuthenticatedUser;
}

export interface DashboardResult extends DashboardSummary {
  oilAttentionCount: number;
  castingTrend: Array<{ date: string; quantityM3: number; ticketCount: number }>;
  cementTrend: Array<{ date: string; consumptionKg: number; purchasesKg: number }>;
  gradeDistribution: Array<{ gradeName: string; quantityM3: number }>;
  vehicleStatus: {
    good: number;
    warning: number;
    due: number;
    total: number;
  };
}

export interface AccountantReportResult {
  companyNameAr: string;
  companyNameEn: string;
  companyLogo: string;
  orders: AccountantReportRow[];
  totals: {
    deliveredQuantityM3: number;
    cementConsumptionKg: number;
    cementPurchasesQuantityKg: number;
  };
  cementMovements: CementMovementReportRow[];
  cementPurchases: CementPurchaseReportRow[];
  cementBalanceKg: number;
  fleetCosts?: {
    fuelCost: number;
    maintenanceCost: number;
    partsCost: number;
    totalCost: number;
    totalDistanceKm: number;
    litersFilled: number;
  };
}

export interface AccountantReportFilterData {
  customers: ReturnType<CatalogRepository["listCustomers"]>;
  projects: ReturnType<CatalogRepository["listProjects"]>;
  pumpTypes: ReturnType<CatalogRepository["listPumpTypes"]>;
  concreteGrades: ReturnType<CatalogRepository["listConcreteGrades"]>;
  mixtures: ReturnType<CatalogRepository["listMixtures"]>;
}

export interface DelegateReportDelegateSummary {
  delegateId: string | null;
  delegateName: string;
  totalOrderCount: number;
  totalTicketCount: number;
  totalDeliveredQuantityM3: number;
  commissionAmount: number | null;
}

export interface DelegateReportMaterialSummary {
  delegateId: string | null;
  delegateName: string;
  materialType: DelegateReportRow["materialType"];
  materialId: string | null;
  materialName: string;
  totalOrderCount: number;
  totalTicketCount: number;
  totalDeliveredQuantityM3: number;
  percentageOfDelegate: number;
  commissionAmount: number | null;
}

export interface DelegateReportOverallMaterialSummary {
  materialType: DelegateReportRow["materialType"];
  materialId: string | null;
  materialName: string;
  delegateCount: number;
  totalOrderCount: number;
  totalTicketCount: number;
  totalDeliveredQuantityM3: number;
  percentageOfTotal: number;
  commissionAmount: number | null;
}

export interface DelegateReportResult {
  companyNameAr: string;
  companyLogo: string;
  commissionPerM3: number | null;
  rows: DelegateReportRow[];
  byDelegate: DelegateReportDelegateSummary[];
  byDelegateMaterial: DelegateReportMaterialSummary[];
  byMaterial: DelegateReportOverallMaterialSummary[];
  totals: {
    delegateCount: number;
    totalOrderCount: number;
    totalTicketCount: number;
    totalDeliveredQuantityM3: number;
    totalCommission: number | null;
  };
}

export interface DelegateReportFilterData {
  delegates: ReturnType<CatalogRepository["listDelegates"]>;
  concreteGrades: ReturnType<CatalogRepository["listConcreteGrades"]>;
  mixtures: ReturnType<CatalogRepository["listMixtures"]>;
}

export type AccountantReportOutputKind = "excel" | "pdf" | "print";

export interface BulkPostOrdersResult {
  totalMatchedCount: number;
  postableCount: number;
  postedCount: number;
  failed: Array<{
    orderId: string;
    orderNo: number;
    reason: string;
  }>;
}

export interface VehicleReportByVehicleRow {
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  modelName: string;
  totalOrderCount: number;
  totalTicketCount: number;
  totalDeliveredQuantityM3: number;
  totalDistanceKm: number;
  averageDistanceKm: number;
}

export interface VehicleReportResult {
  rows: VehicleReportRow[];
  totals: {
    totalOrderCount: number;
    totalTicketCount: number;
    totalDeliveredQuantityM3: number;
    totalDistanceKm: number;
    averageDistanceKm: number;
  };
  byVehicle: VehicleReportByVehicleRow[];
}

export interface VehicleReportFilterData {
  customers: ReturnType<CatalogRepository["listCustomers"]>;
  projects: ReturnType<CatalogRepository["listProjects"]>;
  vehicles: ReturnType<CatalogRepository["listVehicles"]>;
  drivers: ReturnType<CatalogRepository["listDrivers"]>;
}

export interface OrdersReportResult {
  rows: ReturnType<ReportRepository["ordersReport"]>["rows"];
  totalCount: number;
  totals: OrdersReportTotals;
}

export interface OrdersReportFilterData {
  customers: ReturnType<CatalogRepository["listCustomers"]>;
  projects: ReturnType<CatalogRepository["listProjects"]>;
  concreteGrades: ReturnType<CatalogRepository["listConcreteGrades"]>;
  mixtures: ReturnType<CatalogRepository["listMixtures"]>;
}

export interface TicketsReportResult {
  rows: ReturnType<ReportRepository["ticketsReport"]>["rows"];
  totalCount: number;
  totals: TicketsReportTotals;
}

export interface PumpReportSummaryRow {
  pumpTypeName: string;
  totalOrderCount: number;
  totalTicketCount: number;
  totalLoadedQuantityM3: number;
  totalCementConsumptionKg: number;
  percentageOfTotal: number;
}

export interface PumpReportResult {
  rows: PumpReportRow[];
  totals: {
    totalOrderCount: number;
    totalTicketCount: number;
    totalRequestedQuantityM3: number;
    totalLoadedQuantityM3: number;
    totalCementConsumptionKg: number;
  };
  summary: PumpReportSummaryRow[];
}

export interface PumpReportFilterData {
  customers: ReturnType<CatalogRepository["listCustomers"]>;
  projects: ReturnType<CatalogRepository["listProjects"]>;
  pumpTypes: ReturnType<CatalogRepository["listPumpTypes"]>;
  concreteGrades: ReturnType<CatalogRepository["listConcreteGrades"]>;
  mixtures: ReturnType<CatalogRepository["listMixtures"]>;
}

export interface CementReportResult {
  rows: CementReportMovementRow[];
  totals: {
    openingBalanceKg: number;
    totalInKg: number;
    totalOutKg: number;
    netChangeKg: number;
    closingBalanceKg: number;
    currentBalanceKg: number;
  };
}

export interface RentalReportResult {
  vehicles: RentalVehicleReportRow[];
  pumps: RentalPumpReportRow[];
  vehicleOwners: Array<{
    ownerName: string;
    tripCount: number;
    deliveredQuantityM3: number;
    distanceKm: number;
  }>;
  totals: {
    rentedVehicleTripCount: number;
    rentedVehicleQuantityM3: number;
    rentedVehicleDistanceKm: number;
    rentedPumpOrderCount: number;
    rentedPumpTicketCount: number;
    rentedPumpRequestedQuantityM3: number;
    rentedPumpLoadedQuantityM3: number;
  };
}

export interface RenderedDocument {
  html: string;
  fileName: string;
  paperSize?: string;
  orientation?: string;
  marginMm?: number;
}

export interface BootstrapData {
  customers: ReturnType<CatalogRepository["listCustomers"]>;
  projects: ReturnType<CatalogRepository["listProjects"]>;
  vehicles: ReturnType<CatalogRepository["listVehicles"]>;
  drivers: ReturnType<CatalogRepository["listDrivers"]>;
  concreteGrades: ReturnType<CatalogRepository["listConcreteGrades"]>;
  mixtures: ReturnType<CatalogRepository["listMixtures"]>;
  pumpTypes: ReturnType<CatalogRepository["listPumpTypes"]>;
  delegates: ReturnType<CatalogRepository["listDelegates"]>;
  castElements: ReturnType<CatalogRepository["listCastElements"]>;
  settings: ReturnType<SettingsRepository["getCompanySettings"]>;
}

export interface OrdersDaySummaryResult extends ReturnType<OrderRepository["daySummary"]> {
  cementBalanceKg: number;
  serverToday: string;
}

export interface PairingRequestNotification {
  pairingId: string;
  deviceName: string;
  requestedIp: string | null;
  clientVersion: string | null;
  expiresAt: string;
}

export class AppService {
  private readonly auth: AuthRepository;
  private readonly audit: AuditRepository;
  private readonly catalog: CatalogRepository;
  private readonly cement: CementRepository;
  private readonly maintenance: MaintenanceRepository;
  private readonly fleetAssets: FleetAssetsRepository;
  private readonly orders: OrderRepository;
  private readonly reports: ReportRepository;
  private readonly settings: SettingsRepository;
  private readonly imports: ImportRepository;
  private readonly search: SearchRepository;
  private readonly leasedOut: LeasedOutRepository;
  private readonly network: NetworkRepository;
  private readonly activePairingCodes = new Map<string, { code: string; expiresAt: number; deviceName: string; failedAttempts?: number }>();
  private readonly pairingRequestListeners = new Set<(request: PairingRequestNotification) => void>();
  private serverId = "";
  private serverName = "";
  private readonly defaultBrandLogoDataUrl: string;

  public getSearchRepository(): SearchRepository {
    return this.search;
  }

  public subscribePairingRequests(listener: (request: PairingRequestNotification) => void): () => void {
    this.pairingRequestListeners.add(listener);
    return () => {
      this.pairingRequestListeners.delete(listener);
    };
  }

  private indexEntity(entityType: string, entityId: string, title: string, subtitle: string, searchParts: Array<string | number | null | undefined>, route: string, metadataValue: Record<string, unknown>): void {
    this.search.upsertSearchIndex({
      entityType,
      entityId,
      title,
      subtitle,
      searchText: normalizeArabicSearchText([title, subtitle, ...searchParts].filter(Boolean).join(" ")),
      route,
      metadataJson: metadata(metadataValue),
      lastIndexedAt: new Date().toISOString()
    });
  }

  private removeSearchIndex(entityType: string, entityId: string): void {
    this.search.deleteSearchIndex(entityType, entityId);
  }

  public constructor(
    private readonly context: DatabaseContext,
    private readonly jwtSecret: string,
    private recoveryKey: string,
    options?: { serverId?: string; serverName?: string; defaultBrandLogoDataUrl?: string }
  ) {
    this.serverId = options?.serverId ?? "";
    this.serverName = options?.serverName ?? "";
    this.defaultBrandLogoDataUrl = options?.defaultBrandLogoDataUrl ?? "";
    this.auth = new AuthRepository(context.db, context.sqlite);
    this.audit = new AuditRepository(context.db);
    this.catalog = new CatalogRepository(context.db);
    this.cement = new CementRepository(context.db, context.sqlite);
    this.maintenance = new MaintenanceRepository(context.db, context.sqlite);
    this.fleetAssets = new FleetAssetsRepository(context.db, context.sqlite);
    this.orders = new OrderRepository(context.db, context.sqlite);
    this.reports = new ReportRepository(context.sqlite);
    this.settings = new SettingsRepository(context.db);
    this.imports = new ImportRepository(context.db);
    this.search = new SearchRepository(context.db, context.sqlite);
    this.leasedOut = new LeasedOutRepository(context.db, context.sqlite);
    this.network = new NetworkRepository(context.db);
  }

  public setServerInfo(serverId: string, serverName: string): void {
    this.serverId = serverId;
    this.serverName = serverName;
  }

  public getProtocolInfo(): { protocolVersion: number; minimumClientVersion: string } {
    return { protocolVersion: PROTOCOL_VERSION, minimumClientVersion: MINIMUM_CLIENT_VERSION };
  }

   private toOrderForRules(order: any): OrderForRules {
     return {
       id: order.id,
       orderNo: order.orderNo,
       requestedQuantityM3: order.requestedQuantityM3,
       distanceKm: order.distanceKm,
       postingStatus: order.postingStatus as PostingStatus,
       concreteGradeId: order.concreteGradeId ?? undefined,
       mixtureId: order.mixtureId ?? undefined
     };
   }

  public login(username: string, password: string): LoginResult {
    const user = this.auth.findUserByUsername(username.trim());
    if (!user || !user.isActive || !compareSync(password, user.passwordHash)) {
      throw new AppError("INVALID_LOGIN", "اسم المستخدم أو كلمة المرور غير صحيحة.", 401);
    }

    // The flag is set once (seed / admin reset) and cleared after a successful
    // change. It must never be re-armed on login, otherwise an admin who keeps
    // the default password is forced to change it on every single login.
    const mustChange = user.mustChangePassword;

    const role = this.auth.getRole(user.roleId);
    if (!role) {
      throw new AppError("ROLE_NOT_FOUND", "الدور المرتبط بالمستخدم غير موجود.", 403);
    }

    const permissions = this.auth.listPermissionCodesForRole(user.roleId);
    const authenticatedUser: AuthenticatedUser = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      roleId: user.roleId,
      roleName: role.name,
      permissions,
      mustChangePassword: mustChange
    };
    const token = jwt.sign({ sub: user.id } satisfies JwtPayload, this.jwtSecret, { expiresIn: "12h" });

    this.audit.create({
      actorUserId: user.id,
      action: "auth.login",
      entityType: "users",
      entityId: user.id,
      metadata: { username: user.username }
    });

    return { token, user: authenticatedUser };
  }

  public setRecoveryKey(recoveryKey: string): void {
    this.recoveryKey = recoveryKey;
  }

  /** Admin always passes; other roles need at least one of the listed permissions. */
  public assertAnyPermission(token: string, ...codes: PermissionCode[]): AuthenticatedUser {
    const session = this.authenticate(token);
    if (!this.isAdminSession(session) && !codes.some((code) => session.permissions.includes(code))) {
      throw new AppError("PERMISSION_DENIED", "ليس لديك الصلاحية المطلوبة لتنفيذ هذه العملية.", 403);
    }
    return session;
  }

  public currentUser(token: string): AuthenticatedUser {
    return this.authenticate(token);
  }

  public setupStatus(): { needsSetup: boolean } {
    return { needsSetup: this.auth.countAllUsers() === 0 };
  }

  public createInitialAdmin(input: { username: string; displayName?: string; password: string }): LoginResult {
    if (this.auth.countAllUsers() > 0) {
      throw new AppError("SETUP_CLOSED", "الإعداد الأولي مغلق: يوجد مستخدمون في قاعدة البيانات.", 403);
    }

    const username = (input.username || "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      throw new AppError("INVALID_USERNAME", "اسم المستخدم يجب أن يحتوي على 3 إلى 32 رمزاً (حروف إنجليزية صغيرة، أرقام، نقطة، شرطة سفلية أو شرطة).", 400);
    }

    const password = (input.password || "").trim();
    if (password.length < 8) {
      throw new AppError("WEAK_PASSWORD", "كلمة المرور الجديدة قصيرة جداً (الحد الأدنى 8 رموز).", 400);
    }

    if (password === "admin123") {
      throw new AppError("DEFAULT_PASSWORD", "لا يمكن استخدام كلمة المرور الافتراضية. اختر كلمة مرور جديدة مختلفة.", 400);
    }

    const adminRole = this.auth.listRoles().find((role) => role.name === "Admin");
    if (!adminRole) {
      throw new AppError("ROLE_NOT_FOUND", "دور المدير غير موجود. أعد تشغيل البرنامج لتهيئة قاعدة البيانات.", 500);
    }

    const created = this.auth.createUser({
      username,
      passwordHash: hashSync(password, 12),
      displayName: (input.displayName || "").trim() || "مدير النظام",
      roleId: adminRole.id
    });

    this.audit.create({
      actorUserId: created.id,
      action: "auth.setup.createInitialAdmin",
      entityType: "users",
      entityId: created.id,
      metadata: { username }
    });

    return this.login(username, password);
  }

  public dashboard(token: string): DashboardResult {
    const session = this.requireSession(token, "orders.view");
    const summary = this.reports.dashboardSummary(todayIsoDate());
    const oilReport = this.oilReportInternal(session);
    const oilAttentionCount = oilReport.filter((row) => row.status !== "GOOD").length;

    // Generate dates for the last 7 days in chronological order
    const dates: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dates.push(d.toISOString().slice(0, 10));
    }

    const castingTrend = this.reports.castingTrend(dates);
    const cementTrend = this.reports.cementTrend(dates);
    const gradeDistribution = this.reports.gradeDistribution();

    // Group vehicles by status
    const good = oilReport.filter((row) => row.status === "GOOD").length;
    const warning = oilReport.filter((row) => row.status === "NEAR").length;
    const due = oilReport.filter((row) => row.status === "DUE" || row.status === "OVERDUE").length;

    return {
      ...summary,
      oilAttentionCount,
      castingTrend,
      cementTrend,
      gradeDistribution,
      vehicleStatus: {
        good,
        warning,
        due,
        total: oilReport.length
      }
    };
  }

   public bootstrap(token: string): BootstrapData {
     this.requireSession(token, "orders.view");
     return {
       customers: this.catalog.listCustomers(),
       projects: this.catalog.listProjects(),
       vehicles: this.catalog.listVehicles(),
       drivers: this.catalog.listDrivers(),
       concreteGrades: this.catalog.listConcreteGrades(),
       mixtures: this.catalog.listMixtures(),
       pumpTypes: this.catalog.listPumpTypes(),
       delegates: this.catalog.listDelegates(),
       castElements: this.catalog.listCastElements(),
       settings: this.settings.getCompanySettings()
     };
   }

  public listCustomers(token: string): ReturnType<CatalogRepository["listCustomers"]> {
    this.requireSession(token, "orders.view");
    return this.catalog.listCustomers();
  }

  public createCustomer(token: string, input: unknown): ReturnType<CatalogRepository["createCustomer"]> {
    const session = this.requireSession(token, "orders.create");
    const parsed = createCustomerSchema.parse(input);
    const row = this.catalog.createCustomer(parsed);
    this.auditAction(session, "customers.create", "customers", row.id, row);
    this.indexEntity("customers", row.id, row.name, [row.phone, row.address].filter(Boolean).join(" | "), [row.name, row.phone, row.address], "customers", { customerId: row.id });
    return row;
  }

  public updateCustomer(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateCustomer"]> {
    const session = this.requireSession(token, "orders.edit");
    const baseUpdatedAt = this.extractBaseUpdatedAt(input);
    const current = this.catalog.getCustomerOrThrow(id);
    this.assertNotStale(current.updatedAt, baseUpdatedAt);
    const parsed = createCustomerSchema.partial().parse(input);
    const row = this.catalog.updateCustomer(id, parsed);
    this.auditAction(session, "customers.update", "customers", id, parsed);
    this.indexEntity("customers", row.id, row.name, [row.phone, row.address].filter(Boolean).join(" | "), [row.name, row.phone, row.address], "customers", { customerId: row.id });
    return row;
  }

   public disableCustomer(token: string, id: string): ReturnType<CatalogRepository["disableCustomer"]> {
     const session = this.requireSession(token, "orders.delete");
     const row = this.catalog.disableCustomer(id);
     this.auditAction(session, "customers.disable", "customers", id, {});
     this.removeSearchIndex("customers", id);
     return row;
   }

   public deleteCustomer(token: string, id: string, reason: string): void {
     const session = this.requireAdminSession(token);
     const deletionReason = this.normalizeDeletionReason(reason);
     this.context.sqlite.transaction(() => {
       const customer = this.catalog.getCustomerOrThrow(id);
       this.catalog.deleteCustomer(id);
       this.auditAction(session, "customers.delete", "customers", id, this.deletionMetadata(session, deletionReason, customer.name, { deletedSnapshot: customer }));
       this.removeSearchIndex("customers", id);
     })();
   }

   public getDeleteBlockers(token: string, entityType: string, id: string): ReturnType<CatalogRepository["getDeleteBlockers"]> {
     this.requireSession(token, "orders.view");
     return this.catalog.getDeleteBlockers(entityType, id);
   }

   public canDeleteEntity(token: string, entityType: string, id: string): ReturnType<CatalogRepository["canDeleteEntity"]> {
     this.requireSession(token, "orders.view");
     return this.catalog.canDeleteEntity(entityType, id);
   }

   public checkDependencies(token: string, entityType: string, id: string): ReturnType<CatalogRepository["checkDependencies"]> {
     this.requireSession(token, "orders.view");
     return this.catalog.checkDependencies(entityType, id);
   }

  public listProjects(token: string): ReturnType<CatalogRepository["listProjects"]> {
    this.requireSession(token, "orders.view");
    return this.catalog.listProjects();
  }

  public createProject(token: string, input: unknown): ReturnType<CatalogRepository["createProject"]> {
    const session = this.requireSession(token, "orders.create");
    const parsed = createProjectSchema.parse(input);
    const row = this.catalog.createProject(parsed);
    this.auditAction(session, "projects.create", "projects", row.id, row);
    this.indexEntity("projects", row.id, row.name, [row.area, row.address].filter(Boolean).join(" | "), ["مشروع", row.name, row.area, row.address], "projects", { projectId: row.id, customerId: row.customerId });
    return row;
  }

  public updateProject(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateProject"]> {
    const session = this.requireSession(token, "orders.edit");
    const baseUpdatedAt = this.extractBaseUpdatedAt(input);
    const current = this.catalog.getProjectOrThrow(id);
    this.assertNotStale(current.updatedAt, baseUpdatedAt);
    const parsed = createProjectSchema.partial().parse(input);
    const row = this.catalog.updateProject(id, parsed);
    this.auditAction(session, "projects.update", "projects", id, parsed);
    this.indexEntity("projects", row.id, row.name, [row.area, row.address].filter(Boolean).join(" | "), ["مشروع", row.name, row.area, row.address], "projects", { projectId: row.id, customerId: row.customerId });
    return row;
  }

   public disableProject(token: string, id: string): ReturnType<CatalogRepository["disableProject"]> {
     const session = this.requireSession(token, "orders.delete");
     const row = this.catalog.disableProject(id);
     this.auditAction(session, "projects.disable", "projects", id, {});
     this.removeSearchIndex("projects", id);
     return row;
   }

   public deleteProject(token: string, id: string, reason: string): void {
     const session = this.requireAdminSession(token);
     const deletionReason = this.normalizeDeletionReason(reason);
     this.context.sqlite.transaction(() => {
       const project = this.catalog.getProjectOrThrow(id);
       this.catalog.deleteProject(id);
       this.auditAction(session, "projects.delete", "projects", id, this.deletionMetadata(session, deletionReason, project.name, { deletedSnapshot: project }));
       this.removeSearchIndex("projects", id);
     })();
   }

  public listDrivers(token: string): ReturnType<CatalogRepository["listDrivers"]> {
    this.requireSession(token, "vehicles.view");
    return this.catalog.listDrivers();
  }

  public createDriver(token: string, input: unknown): ReturnType<CatalogRepository["createDriver"]> {
    const session = this.requireSession(token, "vehicles.create");
    const parsed = createDriverSchema.parse(input);
    const row = this.catalog.createDriver(parsed);
    this.auditAction(session, "drivers.create", "drivers", row.id, row);
    this.indexEntity("drivers", row.id, row.name, row.phone || "", ["سائق", row.name, row.phone, row.licenseNo], "drivers", { driverId: row.id });
    return row;
  }

  public updateDriver(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateDriver"]> {
    const session = this.requireSession(token, "vehicles.edit");
    const baseUpdatedAt = this.extractBaseUpdatedAt(input);
    const current = this.catalog.getDriverOrThrow(id);
    this.assertNotStale(current.updatedAt, baseUpdatedAt);
    const parsed = createDriverSchema.partial().parse(input);
    const row = this.catalog.updateDriver(id, parsed);
    this.auditAction(session, "drivers.update", "drivers", id, parsed);
    this.indexEntity("drivers", row.id, row.name, row.phone || "", ["سائق", row.name, row.phone, row.licenseNo], "drivers", { driverId: row.id });
    return row;
  }

   public disableDriver(token: string, id: string): ReturnType<CatalogRepository["disableDriver"]> {
     const session = this.requireSession(token, "vehicles.edit");
     const row = this.catalog.disableDriver(id);
     this.auditAction(session, "drivers.disable", "drivers", id, {});
     this.removeSearchIndex("drivers", id);
     return row;
   }

   public deleteDriver(token: string, id: string, reason: string): void {
     const session = this.requireAdminSession(token);
     const deletionReason = this.normalizeDeletionReason(reason);
     this.context.sqlite.transaction(() => {
       const driver = this.catalog.getDriverOrThrow(id);
       this.catalog.deleteDriver(id);
       this.auditAction(session, "drivers.delete", "drivers", id, this.deletionMetadata(session, deletionReason, driver.name, { deletedSnapshot: driver }));
       this.removeSearchIndex("drivers", id);
     })();
   }

  public listVehicles(token: string): ReturnType<CatalogRepository["listVehicles"]> {
    this.requireSession(token, "vehicles.view");
    return this.catalog.listVehicles();
  }

  public createVehicle(token: string, input: unknown): ReturnType<CatalogRepository["createVehicle"]> {
    const session = this.requireSession(token, "vehicles.create");
    const parsed = createVehicleSchema.parse(input);
    const row = this.catalog.createVehicle(parsed);
    this.auditAction(session, "vehicles.create", "vehicles", row.id, row);
    this.indexEntity("vehicles", row.id, `سيارة ${row.vehicleNo}`, `اللوحة: ${row.plateNo}${row.modelName ? ` | الموديل: ${row.modelName}` : ""}`, ["سيارة", row.vehicleNo, row.plateNo, row.modelName, row.type, row.ownership], "vehicles", { vehicleId: row.id, ownership: row.ownership, modelName: row.modelName });
    return row;
  }

  public updateVehicle(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateVehicle"]> {
    const session = this.requireSession(token, "vehicles.edit");
    const baseUpdatedAt = this.extractBaseUpdatedAt(input);
    const current = this.catalog.getVehicleOrThrow(id);
    this.assertNotStale(current.updatedAt, baseUpdatedAt);
    const parsed = createVehicleSchema.partial().parse(input);
    if (current.ownership === "owned" && parsed.ownership && parsed.ownership !== "owned" && this.fleetAssets.hasFleetHistory(id)) {
      throw new Error("لا يمكن تغيير ملكية السيارة لأنها تحتوي على سجل أصول أو صيانة أو تعبئة مازوت. يمكن تعطيلها مع الاحتفاظ بتاريخها.");
    }
    const row = this.catalog.updateVehicle(id, parsed);
    this.auditAction(session, "vehicles.update", "vehicles", id, parsed);
    this.indexEntity("vehicles", row.id, `سيارة ${row.vehicleNo}`, `اللوحة: ${row.plateNo}${row.modelName ? ` | الموديل: ${row.modelName}` : ""}`, ["سيارة", row.vehicleNo, row.plateNo, row.modelName, row.type, row.ownership], "vehicles", { vehicleId: row.id, ownership: row.ownership, modelName: row.modelName });
    return row;
  }

   public disableVehicle(token: string, id: string): ReturnType<CatalogRepository["disableVehicle"]> {
     const session = this.requireSession(token, "vehicles.edit");
     const row = this.catalog.disableVehicle(id);
     this.auditAction(session, "vehicles.disable", "vehicles", id, {});
     this.removeSearchIndex("vehicles", id);
     return row;
   }

   public deleteVehicle(token: string, id: string, reason: string): void {
     const session = this.requireAdminSession(token);
     const deletionReason = this.normalizeDeletionReason(reason);
     this.context.sqlite.transaction(() => {
       const vehicle = this.catalog.getVehicleOrThrow(id);
       this.catalog.deleteVehicle(id);
       this.auditAction(session, "vehicles.delete", "vehicles", id, this.deletionMetadata(session, deletionReason, `السيارة ${vehicle.vehicleNo}`, { deletedSnapshot: vehicle }));
       this.removeSearchIndex("vehicles", id);
     })();
   }

  public listConcreteGrades(token: string): ReturnType<CatalogRepository["listConcreteGrades"]> {
    this.requireSession(token, "orders.view");
    return this.catalog.listConcreteGrades();
  }

  public createConcreteGrade(token: string, input: unknown): ReturnType<CatalogRepository["createConcreteGrade"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createConcreteGradeSchema.parse(input);
    const row = this.catalog.createConcreteGrade(parsed);
    this.auditAction(session, "concrete_grades.create", "concrete_grades", row.id, row);
    this.indexEntity("concrete_grades", row.id, row.name, "", ["عيار", row.name], "grades", { gradeId: row.id });
    return row;
  }

  public updateConcreteGrade(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateConcreteGrade"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createConcreteGradeSchema.partial().parse(input);
    const row = this.catalog.updateConcreteGrade(id, parsed);
    this.auditAction(session, "concrete_grades.update", "concrete_grades", id, parsed);
    this.indexEntity("concrete_grades", row.id, row.name, "", ["عيار", row.name], "grades", { gradeId: row.id });
    return row;
  }

   public disableConcreteGrade(token: string, id: string): ReturnType<CatalogRepository["disableConcreteGrade"]> {
     const session = this.requireSession(token, "settings.edit");
     const row = this.catalog.disableConcreteGrade(id);
     this.auditAction(session, "concrete_grades.disable", "concrete_grades", id, {});
     this.removeSearchIndex("concrete_grades", id);
     return row;
   }

   public deleteConcreteGrade(token: string, id: string, reason: string): void {
     const session = this.requireAdminSession(token);
     const deletionReason = this.normalizeDeletionReason(reason);
     this.context.sqlite.transaction(() => {
       const grade = this.catalog.getConcreteGradeOrThrow(id);
       this.catalog.deleteConcreteGrade(id);
       this.auditAction(session, "concrete_grades.delete", "concrete_grades", id, this.deletionMetadata(session, deletionReason, grade.name, { deletedSnapshot: grade }));
       this.removeSearchIndex("concrete_grades", id);
     })();
   }

  public listMixtures(token: string): ReturnType<CatalogRepository["listMixtures"]> {
    this.requireSession(token, "orders.view");
    return this.catalog.listMixtures();
  }

  public createMixture(token: string, input: unknown): ReturnType<CatalogRepository["createMixture"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createMixtureSchema.parse(input);
    const row = this.catalog.createMixture(parsed);
    this.auditAction(session, "mixtures.create", "mixtures", row.id, row);
    this.indexEntity("mixtures", row.id, row.name, `الإسمنت: ${row.cementKgPerM3} كغ/م³`, ["خلطة", row.name, row.cementKgPerM3], "mixtures", { mixtureId: row.id });
    return row;
  }

  public updateMixture(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateMixture"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createMixtureSchema.partial().parse(input);
    const row = this.catalog.updateMixture(id, parsed);
    this.auditAction(session, "mixtures.update", "mixtures", id, parsed);
    this.indexEntity("mixtures", row.id, row.name, `الإسمنت: ${row.cementKgPerM3} كغ/م³`, ["خلطة", row.name, row.cementKgPerM3], "mixtures", { mixtureId: row.id });
    return row;
  }

   public disableMixture(token: string, id: string): ReturnType<CatalogRepository["disableMixture"]> {
     const session = this.requireSession(token, "settings.edit");
     const row = this.catalog.disableMixture(id);
     this.auditAction(session, "mixtures.disable", "mixtures", id, {});
     this.removeSearchIndex("mixtures", id);
     return row;
   }

   public deleteMixture(token: string, id: string, reason: string): void {
     const session = this.requireAdminSession(token);
     const deletionReason = this.normalizeDeletionReason(reason);
     this.context.sqlite.transaction(() => {
       const mixture = this.catalog.listMixtures().find((row) => row.id === id);
       if (!mixture) throw new AppError("MIXTURE_NOT_FOUND", "الخلطة غير موجودة.", 404);
       this.catalog.deleteMixture(id);
       this.auditAction(session, "mixtures.delete", "mixtures", id, this.deletionMetadata(session, deletionReason, mixture.name, { deletedSnapshot: mixture }));
       this.removeSearchIndex("mixtures", id);
     })();
   }

  public listPumpTypes(token: string): ReturnType<CatalogRepository["listPumpTypes"]> {
    this.requireSession(token, "orders.view");
    return this.catalog.listPumpTypes();
  }

  public createPumpType(token: string, input: unknown): ReturnType<CatalogRepository["createPumpType"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createPumpTypeSchema.parse(input);
    const row = this.catalog.createPumpType(parsed);
    this.auditAction(session, "pump_types.create", "pump_types", row.id, row);
    this.indexEntity("pump_types", row.id, row.name, "", ["نوع صب", row.name], "pump-types", { pumpTypeId: row.id });
    return row;
  }

  public updatePumpType(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updatePumpType"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createPumpTypeSchema.partial().parse(input);
    const row = this.catalog.updatePumpType(id, parsed);
    this.auditAction(session, "pump_types.update", "pump_types", id, parsed);
    this.indexEntity("pump_types", row.id, row.name, "", ["نوع صب", row.name], "pump-types", { pumpTypeId: row.id });
    return row;
  }

   public disablePumpType(token: string, id: string): ReturnType<CatalogRepository["disablePumpType"]> {
     const session = this.requireSession(token, "settings.edit");
     const row = this.catalog.disablePumpType(id);
     this.auditAction(session, "pump_types.disable", "pump_types", id, {});
     this.removeSearchIndex("pump_types", id);
     return row;
   }

  public deletePumpType(token: string, id: string, reason: string): void {
    const session = this.requireAdminSession(token);
    const deletionReason = this.normalizeDeletionReason(reason);
    this.context.sqlite.transaction(() => {
      const pumpType = this.catalog.getPumpTypeOrThrow(id);
      this.catalog.deletePumpType(id);
      this.auditAction(session, "pump_types.delete", "pump_types", id, this.deletionMetadata(session, deletionReason, pumpType.name, { deletedSnapshot: pumpType }));
      this.removeSearchIndex("pump_types", id);
    })();
  }

  public listDelegates(token: string): ReturnType<CatalogRepository["listDelegates"]> {
    this.requireSession(token, "orders.view");
    return this.catalog.listDelegates();
  }

  public createDelegate(token: string, input: unknown): ReturnType<CatalogRepository["createDelegate"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createDelegateSchema.parse(input);
    const row = this.catalog.createDelegate(parsed);
    this.auditAction(session, "delegates.create", "delegates", row.id, row);
    this.indexEntity("delegates", row.id, row.name, row.phone || "", ["مندوب", row.name, row.phone], "delegates", { delegateId: row.id });
    return row;
  }

  public updateDelegate(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateDelegate"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createDelegateSchema.partial().parse(input);
    const row = this.catalog.updateDelegate(id, parsed);
    this.auditAction(session, "delegates.update", "delegates", id, parsed);
    this.indexEntity("delegates", row.id, row.name, row.phone || "", ["مندوب", row.name, row.phone], "delegates", { delegateId: row.id });
    return row;
  }

   public disableDelegate(token: string, id: string): ReturnType<CatalogRepository["disableDelegate"]> {
     const session = this.requireSession(token, "settings.edit");
     const row = this.catalog.disableDelegate(id);
     this.auditAction(session, "delegates.disable", "delegates", id, {});
     this.removeSearchIndex("delegates", id);
     return row;
   }

  public deleteDelegate(token: string, id: string, reason: string): void {
    const session = this.requireAdminSession(token);
    const deletionReason = this.normalizeDeletionReason(reason);
    this.context.sqlite.transaction(() => {
      const delegate = this.catalog.listDelegates().find((row) => row.id === id);
      if (!delegate) throw new AppError("DELEGATE_NOT_FOUND", "المندوب غير موجود.", 404);
      this.catalog.deleteDelegate(id);
      this.auditAction(session, "delegates.delete", "delegates", id, this.deletionMetadata(session, deletionReason, delegate.name, { deletedSnapshot: delegate }));
      this.removeSearchIndex("delegates", id);
    })();
  }

  public listCastElements(token: string): ReturnType<CatalogRepository["listCastElements"]> {
    this.requireSession(token, "orders.view");
    return this.catalog.listCastElements();
  }

  public createCastElement(token: string, input: unknown): ReturnType<CatalogRepository["createCastElement"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createCastElementSchema.parse(input);
    const row = this.catalog.createCastElement(parsed);
    this.auditAction(session, "cast_elements.create", "cast_elements", row.id, row);
    this.indexEntity("cast_elements", row.id, row.name, "", ["عنصر مصبوب", row.name], "cast-elements", { castElementId: row.id });
    return row;
  }

  public updateCastElement(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateCastElement"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createCastElementSchema.partial().parse(input);
    const row = this.catalog.updateCastElement(id, parsed);
    this.auditAction(session, "cast_elements.update", "cast_elements", id, parsed);
    this.indexEntity("cast_elements", row.id, row.name, "", ["عنصر مصبوب", row.name], "cast-elements", { castElementId: row.id });
    return row;
  }

   public disableCastElement(token: string, id: string): ReturnType<CatalogRepository["disableCastElement"]> {
     const session = this.requireSession(token, "settings.edit");
     const row = this.catalog.disableCastElement(id);
     this.auditAction(session, "cast_elements.disable", "cast_elements", id, {});
     this.removeSearchIndex("cast_elements", id);
     return row;
   }

  public deleteCastElement(token: string, id: string, reason: string): void {
    const session = this.requireAdminSession(token);
    const deletionReason = this.normalizeDeletionReason(reason);
    this.context.sqlite.transaction(() => {
      const castElement = this.catalog.listCastElements().find((row) => row.id === id);
      if (!castElement) throw new AppError("CAST_ELEMENT_NOT_FOUND", "العنصر المصبوب غير موجود.", 404);
      this.catalog.deleteCastElement(id);
      this.auditAction(session, "cast_elements.delete", "cast_elements", id, this.deletionMetadata(session, deletionReason, castElement.name, { deletedSnapshot: castElement }));
      this.removeSearchIndex("cast_elements", id);
    })();
  }

  public listOrders(token: string, filters: OrderListFilters): OrderListRow[] {
    this.requireSession(token, "orders.view");
    return this.orders.listOrders(filters);
  }

  public ordersDaySummary(token: string, orderDate: string): OrdersDaySummaryResult {
    this.requireSession(token, "orders.view");
    return {
      ...this.orders.daySummary(orderDate),
      cementBalanceKg: this.cement.balanceKg(),
      serverToday: todayIsoDate()
    };
  }

  public getOrderDetails(token: string, orderId: string): OrderDetails {
    const session = this.requireSession(token, "orders.view");
    const details = this.orders.getOrderDetails(orderId);
    this.auditAction(session, "orders.view_details", "orders", orderId, { orderNo: details.order.orderNo });
    return details;
  }

  public createOrder(token: string, input: unknown): ReturnType<OrderRepository["createOrder"]> {
    const session = this.requireSession(token, "orders.create");
    const parsed = createOrderSchema.parse(input);
    this.assertNotBackdated(session, parsed.orderDate, "لا يمكن إنشاء طلبية بتاريخ سابق لغير مدير النظام.");
    return this.context.sqlite.transaction(() => {
      const orderNo = this.settings.allocateCounter("ORDER");
      const row = this.orders.createOrder(orderNo, parsed, session.id);
      
   // Track usage
   this.catalog.incrementCustomerUsage(row.customerId);
   this.catalog.incrementProjectUsage(row.projectId);
   if (row.concreteGradeId) this.catalog.incrementGradeUsage(row.concreteGradeId);
   if (row.mixtureId) this.catalog.incrementMixtureUsage(row.mixtureId);
      if (row.delegateId) this.catalog.incrementDelegateUsage(row.delegateId);
      if (row.castElementId) this.catalog.incrementCastElementUsage(row.castElementId);
      if (row.pumpTypeId) this.catalog.incrementPumpTypeUsage(row.pumpTypeId);

      const customer = this.catalog.listCustomers().find((c) => c.id === row.customerId);
      const project = this.catalog.listProjects().find((p) => p.id === row.projectId);
      this.indexEntity("orders", row.id, `طلبية رقم ${orderNo}`, `الزبون: ${customer?.name || ""} | المشروع: ${project?.name || ""} | التاريخ: ${row.orderDate}`, ["طلبية", orderNo, row.orderDate, row.postingStatus, customer?.name, project?.name], "orders", { orderId: row.id, orderNo, orderDate: row.orderDate, postingStatus: row.postingStatus });

      this.auditAction(session, "orders.create", "orders", row.id, this.withHistoricalOverride(session, row.orderDate, { orderNo }));
      return row;
    })();
  }

  public updateOrder(token: string, orderId: string, input: unknown): ReturnType<OrderRepository["updateOrder"]> {
    const session = this.requireSession(token, "orders.edit");
    const baseUpdatedAt = this.extractBaseUpdatedAt(input);
    const order = this.orders.getOrder(orderId);
    if (!order) {
      throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
    }
    this.assertHistoricalOrderWritable(session, order.orderDate);
    this.assertNotStale(order.updatedAt, baseUpdatedAt);
    assertOrderEditable(this.toOrderForRules(order), hasPermission(session.permissions, "orders.edit_posted"));
    const parsed = orderFieldsSchema.partial().parse(input);
    if (parsed.orderDate) {
      this.assertNotBackdated(session, parsed.orderDate, "لا يمكن تغيير تاريخ الطلبية إلى تاريخ سابق لغير مدير النظام.");
    }
    const row = this.orders.updateOrder(orderId, parsed, session.id);
    this.auditAction(session, "orders.update", "orders", orderId, this.withHistoricalOverride(session, row.orderDate, parsed));
    const customer = this.catalog.listCustomers().find((c) => c.id === row.customerId);
    const project = this.catalog.listProjects().find((p) => p.id === row.projectId);
    this.indexEntity("orders", row.id, `طلبية رقم ${row.orderNo}`, `الزبون: ${customer?.name || ""} | المشروع: ${project?.name || ""} | التاريخ: ${row.orderDate}`, ["طلبية", row.orderNo, row.orderDate, row.postingStatus, customer?.name, project?.name], "orders", { orderId: row.id, orderNo: row.orderNo, orderDate: row.orderDate, postingStatus: row.postingStatus });
    return row;
  }

  public createTicket(token: string, input: unknown): ReturnType<OrderRepository["createTicket"]> {
    const session = this.requireSession(token, "tickets.create");
    const parsed = createDeliveryTicketSchema.parse(input);
    this.assertNotBackdated(session, parsed.ticketDate, "لا يمكن إنشاء إيصال بتاريخ سابق لغير مدير النظام.");
    return this.context.sqlite.transaction(() => {
      const order = this.orders.getOrder(parsed.orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
      }
      this.assertHistoricalOrderWritable(session, order.orderDate);
      const vehicle = this.catalog.getVehicleOrThrow(parsed.vehicleId);
      if (vehicle.status !== "ACTIVE") {
        throw new AppError("VEHICLE_NOT_ACTIVE", "لا يمكن إنشاء إيصال باستخدام آلية معطلة.", 400);
      }
      const snapshot = createTicketSnapshot(this.toOrderForRules(order));
      const ticketNo = this.settings.allocateCounter("TICKET");
      const authoritativeInput: CreateDeliveryTicketInput = {
        ...parsed,
        vehicleOwnership: vehicle.ownership === "rented" ? "rented" : "owned"
      };
      const row = this.orders.createTicket(
        ticketNo,
        authoritativeInput,
        snapshot.ticketDistanceSnapshotKm,
        vehicle.ownership === "rented" ? vehicle.rentalOwnerName : "",
        session.id
      );
      
      // Track usage
      this.catalog.incrementVehicleUsage(row.vehicleId);
      this.catalog.incrementDriverUsage(row.driverId);

      this.auditAction(session, "tickets.create", "delivery_tickets", row.id, this.withHistoricalOverride(session, row.ticketDate, {
        ticketNo,
        orderId: parsed.orderId,
        distanceSnapshotKm: snapshot.ticketDistanceSnapshotKm
      }));
      const driver = this.catalog.listDrivers().find((d) => d.id === row.driverId);
      const customer = this.catalog.listCustomers().find((c) => c.id === order.customerId);
      const project = this.catalog.listProjects().find((p) => p.id === order.projectId);
      this.indexEntity("delivery_tickets", row.id, `إيصال رقم ${ticketNo}`, `طلبية ${order.orderNo} | السيارة ${vehicle?.vehicleNo || ""}`, ["إيصال", ticketNo, row.ticketDate, row.status, order.orderNo, customer?.name, project?.name, vehicle?.vehicleNo, vehicle?.plateNo, driver?.name], "orders", { ticketId: row.id, ticketNo, ticketDate: row.ticketDate, orderId: row.orderId, orderNo: order.orderNo, status: row.status });
      return row;
    })();
  }

  public cancelTicket(token: string, ticketId: string): ReturnType<OrderRepository["cancelTicket"]> {
    const session = this.requireSession(token, "tickets.cancel");
    const ticket = this.orders.getTicketDetails(ticketId);
    this.assertHistoricalTicketWritable(session, ticket.ticketDate);
    const order = this.orders.getOrder(ticket.orderId);
    if (!order) {
      throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
    }
    this.assertHistoricalOrderWritable(session, order.orderDate);
    assertTicketEditable(this.toOrderForRules(order));
    const row = this.orders.cancelTicket(ticketId, session.id);
    this.auditAction(session, "tickets.cancel", "delivery_tickets", ticketId, this.withHistoricalOverride(session, ticket.ticketDate, {}));
    this.removeSearchIndex("delivery_tickets", ticketId);
    return row;
  }

  public updateTicket(token: string, ticketId: string, input: Partial<Omit<CreateDeliveryTicketInput, "orderId">>): ReturnType<OrderRepository["updateTicket"]> {
    const session = this.requireSession(token, "tickets.edit");
    const baseUpdatedAt = this.extractBaseUpdatedAt(input);
    const ticket = this.orders.getTicketDetails(ticketId);
    this.assertHistoricalTicketWritable(session, ticket.ticketDate);
    if (ticket.status !== "ACTIVE") {
      throw new AppError("TICKET_NOT_ACTIVE", "لا يمكن تعديل إيصال ملغى.", 400);
    }
    this.assertNotStale(ticket.updatedAt, baseUpdatedAt);
    const order = this.orders.getOrder(ticket.orderId);
    if (!order) {
      throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
    }
    this.assertHistoricalOrderWritable(session, order.orderDate);
    assertTicketEditable(this.toOrderForRules(order));
    const parsed = createDeliveryTicketSchema.omit({ orderId: true }).partial().parse(input);
    if (parsed.ticketDate) {
      this.assertNotBackdated(session, parsed.ticketDate, "لا يمكن تغيير تاريخ الإيصال إلى تاريخ سابق لغير مدير النظام.");
    }
    const { vehicleOwnership: _ignoredVehicleOwnership, ...authoritativeInput } = parsed;
    if (authoritativeInput.vehicleId) {
      const vehicle = this.catalog.getVehicleOrThrow(authoritativeInput.vehicleId);
      if (vehicle.status !== "ACTIVE") {
        throw new AppError("VEHICLE_NOT_ACTIVE", "لا يمكن نقل الإيصال إلى آلية معطلة.", 400);
      }
      Object.assign(authoritativeInput, {
        vehicleOwnership: vehicle.ownership === "rented" ? "rented" : "owned",
        rentalOwnerNameSnapshot: vehicle.ownership === "rented" ? vehicle.rentalOwnerName : ""
      });
    }
    const row = this.orders.updateTicket(ticketId, authoritativeInput, session.id);
    this.auditAction(session, "tickets.update", "delivery_tickets", ticketId, this.withHistoricalOverride(session, row.ticketDate, authoritativeInput));
    const vehicle = this.catalog.listVehicles().find((v) => v.id === row.vehicleId);
    const driver = this.catalog.listDrivers().find((d) => d.id === row.driverId);
    const customer = this.catalog.listCustomers().find((c) => c.id === order.customerId);
    const project = this.catalog.listProjects().find((p) => p.id === order.projectId);
    this.indexEntity("delivery_tickets", row.id, `إيصال رقم ${ticket.ticketNo}`, `طلبية ${order.orderNo} | السيارة ${vehicle?.vehicleNo || ""}`, ["إيصال", ticket.ticketNo, row.ticketDate, row.status, order.orderNo, customer?.name, project?.name, vehicle?.vehicleNo, driver?.name], "orders", { ticketId: row.id, ticketNo: ticket.ticketNo, ticketDate: row.ticketDate, orderId: order.id, orderNo: order.orderNo, status: row.status });
    return row;
  }

  public getOrderDeleteBlockers(token: string, orderId: string): ReturnType<OrderRepository["getOrderDeleteBlockers"]> {
    this.requireSession(token, "orders.view");
    return this.orders.getOrderDeleteBlockers(orderId);
  }

  public getTicketDeleteBlockers(token: string, ticketId: string): ReturnType<OrderRepository["getTicketDeleteBlockers"]> {
    this.requireSession(token, "tickets.view");
    return this.orders.getTicketDeleteBlockers(ticketId);
  }

  public deleteOrder(token: string, orderId: string, reason: string): boolean {
    const session = this.requireSession(token, "orders.delete");
    const deletionReason = this.normalizeDeletionReason(reason);
    return this.context.sqlite.transaction(() => {
      const order = this.orders.getOrder(orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
      }
      this.assertCanDeleteDatedRecord(
        session,
        order.orderDate,
        "لا يمكنك حذف هذه الطلبية لأنها ليست من طلبيات اليوم.\nالبيانات التاريخية لا يمكن حذفها إلا بواسطة مدير النظام."
      );
      if (order.postingStatus === "POSTED") {
        throw new AppError("ORDER_POSTED", "لا يمكن حذف طلبية مرحلة. قم بإلغاء الترحيل أولاً إذا كان لديك صلاحية.", 400);
      }
      const tickets = this.orders.getTicketsByOrder(orderId);
      if (tickets.length > 0) {
        throw new AppError(
          "ORDER_HAS_TICKETS",
          "لا يمكن حذف الطلبية لأنها تحتوي على إيصالات. احذف الإيصالات أولاً إذا كانت غير مرحلة ومسموح حذفها.",
          400
        );
      }
      const deletedSnapshot = this.orderDeletionSnapshot(orderId);
      const detachedCementMovements = this.orders.deleteOrder(orderId);
      this.auditAction(session, "orders.delete", "orders", orderId, this.withHistoricalOverride(session, order.orderDate, this.deletionMetadata(session, deletionReason, `الطلبية رقم ${order.orderNo}`, { deletedSnapshot, detachedCementMovements })));
      this.removeSearchIndex("orders", orderId);
      return true;
    })();
  }

  public deleteTicket(token: string, ticketId: string, reason: string): boolean {
    const session = this.requireSession(token, "tickets.cancel");
    const deletionReason = this.normalizeDeletionReason(reason);
    return this.context.sqlite.transaction(() => {
      const ticket = this.orders.getTicketDetails(ticketId);
      if (!ticket) {
        throw new AppError("TICKET_NOT_FOUND", "الإيصال غير موجود.", 404);
      }
      const order = this.orders.getOrder(ticket.orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية المرتبطة بالإيصال غير موجودة.", 404);
      }
      this.assertCanDeleteDatedRecord(
        session,
        ticket.ticketDate,
        "لا يمكنك حذف هذا الإيصال لأنه ليس من إيصالات اليوم.\nالبيانات التاريخية لا يمكن حذفها إلا بواسطة مدير النظام."
      );
      if (order.postingStatus === "POSTED") {
        throw new AppError("ORDER_POSTED", "لا يمكن حذف الإيصال لأن طلبيته مرحلة. قم بإلغاء الترحيل أولاً إذا كان لديك صلاحية.", 400);
      }
      const deletedSnapshot = this.ticketDeletionSnapshot(ticket, order);
      this.orders.deleteTicket(ticketId);
      this.auditAction(session, "tickets.delete", "delivery_tickets", ticketId, this.withHistoricalOverride(session, ticket.ticketDate, this.deletionMetadata(session, deletionReason, `الإيصال رقم ${ticket.ticketNo}`, { deletedSnapshot })));
      this.removeSearchIndex("delivery_tickets", ticketId);
      return true;
    })();
  }


   public postOrder(token: string, orderId: string): OrderDetails {
     const session = this.requireSession(token, "orders.post");
     return this.context.sqlite.transaction(() => {
       const order = this.orders.getOrder(orderId);
       if (!order) {
         throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
       }
       this.assertHistoricalOrderWritable(session, order.orderDate);
       
       // Get either grade or mixture based on what's available in the order
       let grade: ConcreteGradeForRules | undefined;
       let mixture: MixtureForRules | undefined;
       
       if (order.concreteGradeId) {
         grade = this.orders.getGrade(order.concreteGradeId);
         if (!grade) {
           throw new AppError("GRADE_NOT_FOUND", "عيار الخرسانة غير موجود.", 404);
         }
       } else if (order.mixtureId) {
         mixture = this.orders.getMixture(order.mixtureId);
         if (!mixture) {
           throw new AppError("MIXTURE_NOT_FOUND", "الخلطة غير موجودة.", 404);
         }
       } else {
         throw new AppError("MISSING_MATERIAL", "يجب تحديد العيار أو الخلطة.", 400);
       }
       
       const tickets = this.orders.getTicketsByOrder(orderId);
       const result = postOrder(this.toOrderForRules(order), grade, mixture, tickets);
       this.cement.createMovement({
         occurredAt: order.orderDate,
         direction: result.movement.direction,
         movementType: result.movement.movementType,
         quantityKg: result.movement.quantityKg,
         orderId,
         notes: result.movement.notes ?? "",
         createdBy: session.id
       });
       this.orders.updatePostingStatus(orderId, "POSTED", session.id);
       this.auditAction(session, "orders.post", "orders", orderId, this.withHistoricalOverride(session, order.orderDate, result));
       return this.orders.getOrderDetails(orderId);
     })();
   }

  public postAllOrders(token: string, filters: OrderListFilters): BulkPostOrdersResult {
    this.requireSession(token, "orders.post");
    const rows = this.orders.listOrders(filters);
    const postableRows = rows.filter((row) => row.postingStatus === "DRAFT" || row.postingStatus === "UNPOSTED");
    const failed: BulkPostOrdersResult["failed"] = [];
    let postedCount = 0;

    for (const row of postableRows) {
      try {
        this.postOrder(token, row.id);
        postedCount += 1;
      } catch (error) {
        failed.push({
          orderId: row.id,
          orderNo: row.orderNo,
          reason: error instanceof Error ? error.message : "تعذر ترحيل الطلبية."
        });
      }
    }

    return {
      totalMatchedCount: rows.length,
      postableCount: postableRows.length,
      postedCount,
      failed
    };
  }

  public postAllOrdersFromReport(token: string, filters: OrdersReportFilters): BulkPostOrdersResult {
    this.requireSession(token, "orders.post");
    const rows = this.reports.unpostedOrdersReport(this.normalizeOrdersReportFilters(filters));
    const failed: BulkPostOrdersResult["failed"] = [];
    let postedCount = 0;

    for (const row of rows) {
      try {
        this.postOrder(token, row.id);
        postedCount += 1;
      } catch (error) {
        failed.push({
          orderId: row.id,
          orderNo: row.orderNo,
          reason: error instanceof Error ? error.message : "تعذر ترحيل الطلبية."
        });
      }
    }

    return {
      totalMatchedCount: rows.length,
      postableCount: rows.length,
      postedCount,
      failed
    };
  }

  public unpostOrder(token: string, orderId: string, reason: string): OrderDetails {
    const session = this.requireSession(token, "orders.unpost");
    return this.context.sqlite.transaction(() => {
      const order = this.orders.getOrder(orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
      }
      this.assertHistoricalOrderWritable(session, order.orderDate);
      const currentConsumption = this.cement.originalOrderPostingConsumption(orderId);
      const reverseMovement = unpostOrder(this.toOrderForRules(order), currentConsumption, reason);
      this.cement.createMovement({
        occurredAt: order.orderDate,
        direction: reverseMovement.direction,
        movementType: reverseMovement.movementType,
        quantityKg: reverseMovement.quantityKg,
        orderId,
        notes: reverseMovement.notes ?? "",
        createdBy: session.id
      });
      this.orders.updatePostingStatus(orderId, "UNPOSTED", session.id, { unpostReason: reason });
      this.auditAction(session, "orders.unpost", "orders", orderId, this.withHistoricalOverride(session, order.orderDate, { reason, currentConsumption }));
      return this.orders.getOrderDetails(orderId);
    })();
  }

  public previewTicket(token: string, ticketId: string): RenderedDocument {
    const session = this.requireSession(token, "tickets.view");
    return this.renderTicketDocument(ticketId, session);
  }

  public printTicket(token: string, ticketId: string): RenderedDocument {
    const session = this.authenticate(token);
    return this.context.sqlite.transaction(() => {
      const ticket = this.orders.getTicketDetails(ticketId);
      const printState = markTicketPrinted(ticket, session.permissions);
      this.orders.updateTicketPrint(ticketId, printState.printCount, printState.printStatus, session.id);
      this.auditAction(session, "tickets.print", "delivery_tickets", ticketId, printState);
      return this.renderTicketDocument(ticketId, session);
    })();
  }

  public preparePrintTicket(token: string, ticketId: string): RenderedDocument {
    const session = this.authenticate(token);
    // Checked before anything reaches the printer; the count is recorded on confirmation.
    const { printCount } = markTicketPrinted(this.orders.getTicketDetails(ticketId), session.permissions);
    return this.renderTicketDocument(ticketId, session, printCount);
  }

  public confirmTicketPrinted(token: string, ticketId: string): boolean {
    const session = this.authenticate(token);
    return this.context.sqlite.transaction(() => {
      const ticket = this.orders.getTicketDetails(ticketId);
      const printState = markTicketPrinted(ticket, session.permissions);
      this.orders.updateTicketPrint(ticketId, printState.printCount, printState.printStatus, session.id);
      this.auditAction(session, "tickets.print", "delivery_tickets", ticketId, printState);
      return true;
    })();
  }

  public listCementMovements(token: string): ReturnType<CementRepository["listMovements"]> {
    this.requireSession(token, "cement.view");
    return this.cement.listMovements();
  }

  public cementBalance(token: string): number {
    this.requireSession(token, "cement.view_balance");
    return this.cement.balanceKg();
  }

  public listCementPurchases(token: string): ReturnType<CementRepository["listPurchases"]> {
    this.requireSession(token, "cement.view");
    return this.cement.listPurchases();
  }

  public createCementPurchase(token: string, input: CementPurchaseInput): ReturnType<CementRepository["createPurchase"]> {
    const session = this.requireSession(token, "cement.purchase");
    const result = this.cement.createPurchase(input, session.id);
    this.auditAction(session, "cement.purchase", "cement_purchases", result.purchase.id, input);
    return result;
  }

  public updateCementPurchase(token: string, purchaseId: string, input: Partial<CementPurchaseInput>): ReturnType<CementRepository["updatePurchase"]> {
    const session = this.requireSession(token, "cement.purchase");
    return this.context.sqlite.transaction(() => {
      const result = this.cement.updatePurchase(purchaseId, input);
      this.auditAction(session, "cement.purchase.update", "cement_purchases", purchaseId, input);
      return result;
    })();
  }

  public createCementAdjustment(token: string, input: CementAdjustmentInput): ReturnType<CementRepository["createAdjustment"]> {
    const session = this.requireSession(token, "cement.adjust");
    const result = this.cement.createAdjustment(input, session.id);
    this.auditAction(session, "cement.adjust", "cement_stock_movements", result.id, input);
    return result;
  }

  // --- Search Methods ---

  public searchCustomers(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchCustomers(query);
  }

  public searchProjects(token: string, query: string, customerId?: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchProjects(query, customerId);
  }

  public searchDrivers(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchDrivers(query);
  }

  public searchVehicles(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchVehicles(query);
  }

  public getAreaSuggestions(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.getAreaSuggestions(query);
  }

  public getPumpTypeSuggestions(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.getPumpTypeSuggestions(query);
  }

  public searchGrades(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchGrades(query);
  }

  public searchCastElements(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchCastElements(query);
  }

  public searchMixtures(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchMixtures(query);
  }

  public searchDelegates(token: string, query: string) {
    this.requireSession(token, "orders.view");
    return this.search.searchDelegates(query);
  }

  public globalSearch(token: string, query: string) {
    this.requireSession(token, "search.global");
    return this.search.globalSearch(query);
  }

  public accountantReport(token: string, filters: AccountantReportFilters): AccountantReportResult {
    const session = this.requireSession(token, "reports.view");
    const normalizedFilters = this.normalizeAccountantReportFilters(filters);
    const rows = this.reports.accountantOrders(normalizedFilters);
    const fromDate = normalizedFilters.fromDate ?? todayIsoDate();
    const toDate = normalizedFilters.toDate ?? fromDate;
    const domainReport = buildAccountantReport(rows, fromDate, toDate);
    const postedOrderIds = new Set(domainReport.orders.map((order) => order.id));
    const cementPurchases = this.reports.cementPurchases(fromDate, toDate);
    const settings = this.settings.getCompanySettings();
    const fleetTotals = hasPermission(session.permissions, "fleet.costs.view")
      ? this.fleetAssets.costReport({ fromDate, toDate, vehicleType: "" }).totals
      : null;
    return {
      companyNameAr: settings?.companyNameAr ?? "شركة الغضب للبيتون المجبول ومواد البناء",
      companyNameEn: settings?.companyNameEn ?? "Al Ghadab Ready-Mix Concrete & Building Materials",
      companyLogo: settings?.logoPath || this.defaultBrandLogoDataUrl,
      orders: rows.filter((row) => postedOrderIds.has(row.id)),
      totals: {
        ...domainReport.totals,
        cementPurchasesQuantityKg: cementPurchases.reduce((sum, purchase) => sum + purchase.quantityKg, 0)
      },
      cementMovements: this.reports.cementMovements(fromDate, toDate),
      cementPurchases,
      cementBalanceKg: this.reports.cementBalanceKg(),
      fleetCosts: fleetTotals
        ? {
            fuelCost: fleetTotals.fuelCost,
            maintenanceCost: fleetTotals.maintenanceCost,
            partsCost: fleetTotals.partsCost,
            totalCost: fleetTotals.totalCost,
            totalDistanceKm: fleetTotals.totalDistanceKm,
            litersFilled: fleetTotals.litersFilled
          }
        : undefined
    };
  }

  public assertAccountantReportCanOutput(
    token: string,
    filters: AccountantReportFilters,
    permission: PermissionCode
  ): void {
    this.requireSession(token, permission);
    const unpostedOrders = this.reports.unpostedAccountantOrders(this.normalizeAccountantReportFilters(filters));
    if (unpostedOrders.length === 0) {
      return;
    }

    const orderNos = unpostedOrders
      .slice(0, 8)
      .map((order) => order.orderNo)
      .join(", ");
    const suffix = unpostedOrders.length > 8 ? "..." : "";
    throw new AppError(
      "ACCOUNTANT_REPORT_HAS_UNPOSTED_ORDERS",
      `هنالك طلبيات غير مرحلة ضمن نطاق التقرير (${unpostedOrders.length}): ${orderNos}${suffix}. قم بترحيلها ثم أعد المحاولة.`,
      400
    );
  }

  public accountantReportForOutput(
    token: string,
    filters: AccountantReportFilters,
    output: AccountantReportOutputKind
  ): AccountantReportResult {
    const permissions: Record<AccountantReportOutputKind, PermissionCode> = {
      excel: "reports.export_excel",
      pdf: "reports.export_pdf",
      print: "reports.print"
    };
    this.assertAccountantReportCanOutput(token, filters, permissions[output]);
    return this.accountantReport(token, filters);
  }

  public accountantReportFilters(token: string): AccountantReportFilterData {
    this.requireSession(token, "reports.view");
    return {
      customers: this.catalog.listCustomers(),
      projects: this.catalog.listProjects(),
      pumpTypes: this.catalog.listPumpTypes(),
      concreteGrades: this.catalog.listConcreteGrades(),
      mixtures: this.catalog.listMixtures()
    };
  }

  public delegateReport(token: string, filters: DelegateReportFilters): DelegateReportResult {
    this.requireSession(token, "reports.view");
    const today = todayIsoDate();
    const fromDate = filters.fromDate || today;
    const toDate = filters.toDate || filters.fromDate || today;
    if (fromDate > toDate) {
      throw new AppError("INVALID_DELEGATE_REPORT_DATES", "تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.", 400);
    }
    const commissionPerM3 = this.normalizeOptionalCommission(filters.commissionPerM3);
    const normalizedFilters: DelegateReportFilters = {
      fromDate,
      toDate,
      delegateId: filters.delegateId || undefined,
      concreteGradeId: filters.concreteGradeId || undefined,
      mixtureId: filters.mixtureId || undefined,
      commissionPerM3
    };
    const rows = this.reports.delegateReport(normalizedFilters);
    const commissionFor = (quantityM3: number): number | null =>
      commissionPerM3 === null ? null : quantityM3 * commissionPerM3;

    const delegateMap = new Map<string, DelegateReportDelegateSummary>();
    const delegateMaterialMap = new Map<string, Omit<DelegateReportMaterialSummary, "percentageOfDelegate" | "commissionAmount">>();
    const materialMap = new Map<
      string,
      Omit<DelegateReportOverallMaterialSummary, "delegateCount" | "percentageOfTotal" | "commissionAmount"> & { delegateKeys: Set<string> }
    >();

    for (const row of rows) {
      const delegateKey = row.delegateId ?? "__unassigned__";
      const materialKey = `${row.materialType}:${row.materialId ?? row.materialName}`;
      const delegate = delegateMap.get(delegateKey) ?? {
        delegateId: row.delegateId,
        delegateName: row.delegateName,
        totalOrderCount: 0,
        totalTicketCount: 0,
        totalDeliveredQuantityM3: 0,
        commissionAmount: null
      };
      delegate.totalOrderCount += 1;
      delegate.totalTicketCount += row.activeTicketCount;
      delegate.totalDeliveredQuantityM3 += row.deliveredQuantityM3;
      delegateMap.set(delegateKey, delegate);

      const delegateMaterialKey = `${delegateKey}:${materialKey}`;
      const delegateMaterial = delegateMaterialMap.get(delegateMaterialKey) ?? {
        delegateId: row.delegateId,
        delegateName: row.delegateName,
        materialType: row.materialType,
        materialId: row.materialId,
        materialName: row.materialName,
        totalOrderCount: 0,
        totalTicketCount: 0,
        totalDeliveredQuantityM3: 0
      };
      delegateMaterial.totalOrderCount += 1;
      delegateMaterial.totalTicketCount += row.activeTicketCount;
      delegateMaterial.totalDeliveredQuantityM3 += row.deliveredQuantityM3;
      delegateMaterialMap.set(delegateMaterialKey, delegateMaterial);

      const material = materialMap.get(materialKey) ?? {
        materialType: row.materialType,
        materialId: row.materialId,
        materialName: row.materialName,
        delegateKeys: new Set<string>(),
        totalOrderCount: 0,
        totalTicketCount: 0,
        totalDeliveredQuantityM3: 0
      };
      material.delegateKeys.add(delegateKey);
      material.totalOrderCount += 1;
      material.totalTicketCount += row.activeTicketCount;
      material.totalDeliveredQuantityM3 += row.deliveredQuantityM3;
      materialMap.set(materialKey, material);
    }

    const totalDeliveredQuantityM3 = rows.reduce((sum, row) => sum + row.deliveredQuantityM3, 0);
    const byDelegate = [...delegateMap.values()]
      .map((row) => ({ ...row, commissionAmount: commissionFor(row.totalDeliveredQuantityM3) }))
      .sort((left, right) => right.totalDeliveredQuantityM3 - left.totalDeliveredQuantityM3 || left.delegateName.localeCompare(right.delegateName, "ar"));
    const byDelegateMaterial = [...delegateMaterialMap.values()]
      .map((row): DelegateReportMaterialSummary => {
        const delegateTotal = delegateMap.get(row.delegateId ?? "__unassigned__")?.totalDeliveredQuantityM3 ?? 0;
        return {
          ...row,
          percentageOfDelegate: delegateTotal > 0 ? (row.totalDeliveredQuantityM3 / delegateTotal) * 100 : 0,
          commissionAmount: commissionFor(row.totalDeliveredQuantityM3)
        };
      })
      .sort((left, right) => left.delegateName.localeCompare(right.delegateName, "ar") || right.totalDeliveredQuantityM3 - left.totalDeliveredQuantityM3);
    const byMaterial = [...materialMap.values()]
      .map(({ delegateKeys, ...row }): DelegateReportOverallMaterialSummary => ({
        ...row,
        delegateCount: delegateKeys.size,
        percentageOfTotal: totalDeliveredQuantityM3 > 0 ? (row.totalDeliveredQuantityM3 / totalDeliveredQuantityM3) * 100 : 0,
        commissionAmount: commissionFor(row.totalDeliveredQuantityM3)
      }))
      .sort((left, right) => right.totalDeliveredQuantityM3 - left.totalDeliveredQuantityM3 || left.materialName.localeCompare(right.materialName, "ar"));
    const settings = this.settings.getCompanySettings();

    return {
      companyNameAr: settings?.companyNameAr ?? "شركة الغضب للبيتون المجبول ومواد البناء",
      companyLogo: settings?.logoPath || this.defaultBrandLogoDataUrl,
      commissionPerM3,
      rows,
      byDelegate,
      byDelegateMaterial,
      byMaterial,
      totals: {
        delegateCount: delegateMap.size,
        totalOrderCount: rows.length,
        totalTicketCount: rows.reduce((sum, row) => sum + row.activeTicketCount, 0),
        totalDeliveredQuantityM3,
        totalCommission: commissionFor(totalDeliveredQuantityM3)
      }
    };
  }

  public delegateReportFilters(token: string): DelegateReportFilterData {
    this.requireSession(token, "reports.view");
    return {
      delegates: this.catalog.listDelegates(),
      concreteGrades: this.catalog.listConcreteGrades(),
      mixtures: this.catalog.listMixtures()
    };
  }

  public vehicleReport(token: string, filters: VehicleReportFilters): VehicleReportResult {
    this.requireSession(token, "vehicles.reports");
    const today = todayIsoDate();
    const normalizedFilters: VehicleReportFilters = {
      fromDate: filters.fromDate || today,
      toDate: filters.toDate || filters.fromDate || today,
      vehicleId: filters.vehicleId || undefined,
      driverId: filters.driverId || undefined,
      customerId: filters.customerId || undefined,
      projectId: filters.projectId || undefined,
      orderStatus: filters.orderStatus || undefined,
      ticketStatus: filters.ticketStatus || undefined
    };
    const rows = this.reports.vehicleReport(normalizedFilters);
    const activeRows = rows.filter((row) => row.ticketStatus === "ACTIVE");
    const totalDistanceKm = activeRows.reduce((sum, row) => sum + row.ticketDistanceSnapshotKm, 0);
    const totalTicketCount = activeRows.length;

    const byVehicleMap = new Map<
      string,
      {
        vehicleId: string;
        vehicleNo: string;
        plateNo: string;
        modelName: string;
        orderIds: Set<string>;
        totalTicketCount: number;
        totalDeliveredQuantityM3: number;
        totalDistanceKm: number;
      }
    >();

    for (const row of activeRows) {
      const existing =
        byVehicleMap.get(row.vehicleId) ??
        {
          vehicleId: row.vehicleId,
          vehicleNo: row.vehicleNo,
          plateNo: row.plateNo,
          modelName: row.modelName,
          orderIds: new Set<string>(),
          totalTicketCount: 0,
          totalDeliveredQuantityM3: 0,
          totalDistanceKm: 0
        };
      existing.orderIds.add(row.orderId);
      existing.totalTicketCount += 1;
      existing.totalDeliveredQuantityM3 += row.deliveredQuantityM3;
      existing.totalDistanceKm += row.ticketDistanceSnapshotKm;
      byVehicleMap.set(row.vehicleId, existing);
    }

    const byVehicle = [...byVehicleMap.values()].map((row) => ({
      vehicleId: row.vehicleId,
      vehicleNo: row.vehicleNo,
      plateNo: row.plateNo,
      modelName: row.modelName,
      totalOrderCount: row.orderIds.size,
      totalTicketCount: row.totalTicketCount,
      totalDeliveredQuantityM3: row.totalDeliveredQuantityM3,
      totalDistanceKm: row.totalDistanceKm,
      averageDistanceKm: row.totalTicketCount > 0 ? row.totalDistanceKm / row.totalTicketCount : 0
    }));

    return {
      rows,
      totals: {
        totalOrderCount: new Set(activeRows.map((row) => row.orderId)).size,
        totalTicketCount,
        totalDeliveredQuantityM3: activeRows.reduce((sum, row) => sum + row.deliveredQuantityM3, 0),
        totalDistanceKm,
        averageDistanceKm: totalTicketCount > 0 ? totalDistanceKm / totalTicketCount : 0
      },
      byVehicle
    };
  }

  public vehicleReportFilters(token: string): VehicleReportFilterData {
    this.requireSession(token, "vehicles.reports");
    return {
      customers: this.catalog.listCustomers(),
      projects: this.catalog.listProjects(),
      vehicles: this.catalog.listVehicles(),
      drivers: this.catalog.listDrivers()
    };
  }

  public ordersReport(
    token: string,
    filters: OrdersReportFilters & { page?: number; pageSize?: number }
  ): OrdersReportResult {
    this.requireSession(token, "reports.view");
    const normalized = this.normalizeOrdersReportFilters(filters);
    const { pageSize, offset } = normalizeReportPaging(filters);
    const { rows, totalCount } = this.reports.ordersReport(normalized, pageSize, offset);
    return { rows, totalCount, totals: this.reports.ordersReportTotals(normalized) };
  }

  public ordersReportFilters(token: string): OrdersReportFilterData {
    this.requireSession(token, "reports.view");
    return {
      customers: this.catalog.listCustomers(),
      projects: this.catalog.listProjects(),
      concreteGrades: this.catalog.listConcreteGrades(),
      mixtures: this.catalog.listMixtures()
    };
  }

  public ticketsReport(
    token: string,
    filters: TicketsReportFilters & { page?: number; pageSize?: number }
  ): TicketsReportResult {
    this.requireSession(token, "reports.view");
    const normalized = this.normalizeTicketsReportFilters(filters);
    const { pageSize, offset } = normalizeReportPaging(filters);
    const { rows, totalCount } = this.reports.ticketsReport(normalized, pageSize, offset);
    return { rows, totalCount, totals: this.reports.ticketsReportTotals(normalized) };
  }

  public ticketsReportFilters(token: string): VehicleReportFilterData {
    this.requireSession(token, "reports.view");
    return {
      customers: this.catalog.listCustomers(),
      projects: this.catalog.listProjects(),
      vehicles: this.catalog.listVehicles(),
      drivers: this.catalog.listDrivers()
    };
  }

  private normalizeOrdersReportFilters(filters: OrdersReportFilters): OrdersReportFilters {
    const fromDate = filters.fromDate || undefined;
    const toDate = filters.toDate || undefined;
    if (fromDate && toDate && fromDate > toDate) {
      throw new AppError("INVALID_ORDERS_REPORT_DATES", "تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.", 400);
    }
    const postingStatus = ["DRAFT", "POSTED", "UNPOSTED", "CLOSED", "CANCELLED", "NOT_POSTED"].includes(filters.postingStatus ?? "")
      ? filters.postingStatus
      : undefined;
    return {
      fromDate,
      toDate,
      orderNo: normalizeNumericSearch(filters.orderNo),
      customerId: filters.customerId || undefined,
      projectId: filters.projectId || undefined,
      concreteGradeId: filters.concreteGradeId || undefined,
      mixtureId: filters.mixtureId || undefined,
      postingStatus
    };
  }

  private normalizeTicketsReportFilters(filters: TicketsReportFilters): TicketsReportFilters {
    const fromDate = filters.fromDate || undefined;
    const toDate = filters.toDate || undefined;
    if (fromDate && toDate && fromDate > toDate) {
      throw new AppError("INVALID_TICKETS_REPORT_DATES", "تاريخ البداية يجب ألا يتجاوز تاريخ النهاية.", 400);
    }
    const ticketStatus = filters.ticketStatus === "ACTIVE" || filters.ticketStatus === "CANCELLED" ? filters.ticketStatus : undefined;
    return {
      fromDate,
      toDate,
      ticketNo: normalizeNumericSearch(filters.ticketNo),
      orderNo: normalizeNumericSearch(filters.orderNo),
      customerId: filters.customerId || undefined,
      projectId: filters.projectId || undefined,
      vehicleId: filters.vehicleId || undefined,
      driverId: filters.driverId || undefined,
      ticketStatus
    };
  }

  public pumpReport(token: string, filters: PumpReportFilters): PumpReportResult {
    this.requireSession(token, "reports.view");
    const today = todayIsoDate();
    const selectedPumpType = filters.pumpTypeId
      ? this.catalog.listPumpTypes().find((pumpType) => pumpType.id === filters.pumpTypeId)
      : undefined;
    const normalizedFilters: PumpReportFilters = {
      fromDate: filters.fromDate || today,
      toDate: filters.toDate || filters.fromDate || today,
      pumpTypeId: filters.pumpTypeId || undefined,
      pumpTypeName: filters.pumpTypeName || selectedPumpType?.name || undefined,
      customerId: filters.customerId || undefined,
      projectId: filters.projectId || undefined,
      concreteGradeId: filters.concreteGradeId || undefined,
      mixtureId: filters.mixtureId || undefined,
      statusMode: filters.statusMode || "POSTED_ONLY"
    };
    const rows = this.reports.pumpReport(normalizedFilters);
    const totalLoadedQuantityM3 = rows.reduce((sum, row) => sum + row.loadedQuantityM3, 0);

    const summaryMap = new Map<
      string,
      {
        pumpTypeName: string;
        totalOrderCount: number;
        totalTicketCount: number;
        totalLoadedQuantityM3: number;
        totalCementConsumptionKg: number;
      }
    >();

    for (const row of rows) {
      const pumpTypeName = row.pumpTypeName || "غير محدد";
      const existing =
        summaryMap.get(pumpTypeName) ??
        {
          pumpTypeName,
          totalOrderCount: 0,
          totalTicketCount: 0,
          totalLoadedQuantityM3: 0,
          totalCementConsumptionKg: 0
        };
      existing.totalOrderCount += 1;
      existing.totalTicketCount += row.activeTicketCount;
      existing.totalLoadedQuantityM3 += row.loadedQuantityM3;
      existing.totalCementConsumptionKg += row.cementConsumptionKg;
      summaryMap.set(pumpTypeName, existing);
    }

    const summary = [...summaryMap.values()].map((row) => ({
      ...row,
      percentageOfTotal: totalLoadedQuantityM3 > 0 ? (row.totalLoadedQuantityM3 / totalLoadedQuantityM3) * 100 : 0
    }));

    return {
      rows,
      totals: {
        totalOrderCount: rows.length,
        totalTicketCount: rows.reduce((sum, row) => sum + row.activeTicketCount, 0),
        totalRequestedQuantityM3: rows.reduce((sum, row) => sum + row.requestedQuantityM3, 0),
        totalLoadedQuantityM3,
        totalCementConsumptionKg: rows.reduce((sum, row) => sum + row.cementConsumptionKg, 0)
      },
      summary
    };
  }

  public pumpReportFilters(token: string): PumpReportFilterData {
    this.requireSession(token, "reports.view");
    return {
      customers: this.catalog.listCustomers(),
      projects: this.catalog.listProjects(),
      pumpTypes: this.catalog.listPumpTypes(),
      concreteGrades: this.catalog.listConcreteGrades(),
      mixtures: this.catalog.listMixtures()
    };
  }

  public cementReport(token: string, filters: CementReportFilters): CementReportResult {
    const session = this.requireSession(token, "reports.view");
    requirePermission(session.permissions, "cement.view");
    requirePermission(session.permissions, "cement.view_balance");
    const today = todayIsoDate();
    const normalizedFilters: CementReportFilters = {
      fromDate: filters.fromDate || today,
      toDate: filters.toDate || filters.fromDate || today,
      direction: filters.direction || undefined,
      movementType: filters.movementType || undefined
    };
    const rows = this.reports.cementReportMovements(normalizedFilters);
    const openingBalanceKg = this.reports.cementBalanceBefore(normalizedFilters.fromDate ?? today);
    const totalInKg = rows.filter((row) => row.direction === "IN").reduce((sum, row) => sum + row.quantityKg, 0);
    const totalOutKg = rows.filter((row) => row.direction === "OUT").reduce((sum, row) => sum + row.quantityKg, 0);
    const netChangeKg = totalInKg - totalOutKg;

    return {
      rows,
      totals: {
        openingBalanceKg,
        totalInKg,
        totalOutKg,
        netChangeKg,
        closingBalanceKg: openingBalanceKg + netChangeKg,
        currentBalanceKg: this.reports.cementBalanceKg()
      }
    };
  }

  public economicFeasibility(
    token: string,
    filters: Partial<EconomicFeasibilityFilters>
  ): EconomicFeasibilityResult {
    this.requireSession(token, "reports.view");
    const today = todayIsoDate();
    const normalizedFilters: EconomicFeasibilityFilters = {
      fromDate: filters.fromDate || today,
      toDate: filters.toDate || filters.fromDate || today,
      cementKgPrice: this.toNonNegativeNumber(filters.cementKgPrice),
      dieselLiterPrice: this.toNonNegativeNumber(filters.dieselLiterPrice),
      averageSellingPriceGrade300: this.toNonNegativeNumber(filters.averageSellingPriceGrade300),
      gradePriceStepPer50Kg:
        filters.gradePriceStepPer50Kg === undefined ? 5 : this.toNonNegativeNumber(filters.gradePriceStepPer50Kg),
      aggregateM3PerConcreteM3:
        filters.aggregateM3PerConcreteM3 === undefined ? 1.2 : this.toNonNegativeNumber(filters.aggregateM3PerConcreteM3),
      aggregateM3Price: this.toNonNegativeNumber(filters.aggregateM3Price),
      maintenanceCostFromTo: this.toNonNegativeNumber(filters.maintenanceCostFromTo),
      laborCost: this.toNonNegativeNumber(filters.laborCost),
      electricityCost: this.toNonNegativeNumber(filters.electricityCost),
      otherOverheads: this.toNonNegativeNumber(filters.otherOverheads),
      vehicleFuelRateLiterPerKm: this.toNonNegativeNumber(filters.vehicleFuelRateLiterPerKm),
      plantDieselLiterPerM3: this.toNonNegativeNumber(filters.plantDieselLiterPerM3),
      pumpDieselLiterPerM3: this.toNonNegativeNumber(filters.pumpDieselLiterPerM3)
    };

    return this.reports.economicFeasibility(normalizedFilters);
  }

  private toNonNegativeNumber(value: unknown): number {
    const numericValue = Number(value ?? 0);
    return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : 0;
  }

  private normalizeOptionalCommission(value: unknown): number | null {
    if (value === undefined || value === null || value === "") {
      return null;
    }
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 1_000_000) {
      throw new AppError("INVALID_DELEGATE_COMMISSION", "عمولة المتر يجب أن تكون رقماً غير سالب ضمن الحد المسموح.", 400);
    }
    return numericValue;
  }

  public rentalReport(token: string, filters: RentalReportFilters): RentalReportResult {
    this.requireSession(token, "reports.view");
    const today = todayIsoDate();
    const normalizedFilters: RentalReportFilters = {
      fromDate: filters.fromDate || today,
      toDate: filters.toDate || filters.fromDate || today
    };
    const vehicles = this.reports.rentalVehicleReport(normalizedFilters);
    const pumps = this.reports.rentalPumpReport(normalizedFilters);

    return {
      vehicles,
      pumps,
      vehicleOwners: summarizeRentedVehicleOwners(vehicles),
      totals: {
        rentedVehicleTripCount: vehicles.length,
        rentedVehicleQuantityM3: vehicles.reduce((sum, row) => sum + row.deliveredQuantityM3, 0),
        rentedVehicleDistanceKm: vehicles.reduce((sum, row) => sum + row.ticketDistanceSnapshotKm, 0),
        rentedPumpOrderCount: pumps.length,
        rentedPumpTicketCount: pumps.reduce((sum, row) => sum + row.activeTicketCount, 0),
        rentedPumpRequestedQuantityM3: pumps.reduce((sum, row) => sum + row.requestedQuantityM3, 0),
        rentedPumpLoadedQuantityM3: pumps.reduce((sum, row) => sum + row.loadedQuantityM3, 0)
      }
    };
  }

  public listOilChanges(token: string): ReturnType<MaintenanceRepository["listOilChanges"]> {
    this.requireSession(token, "maintenance.view");
    return this.maintenance.listOilChanges();
  }

  public addOilChange(token: string, input: Parameters<MaintenanceRepository["createOilChange"]>[0]): ReturnType<MaintenanceRepository["createOilChange"]> {
    const session = this.requireSession(token, "maintenance.create_oil_change");
    const vehicle = this.catalog.getVehicleOrThrow(input.vehicleId);
    if (vehicle.ownership !== "owned") {
      throw new Error("لا يمكن تسجيل غيار زيت لسيارة مستأجرة. سيارات الشركة فقط تدخل في الصيانة.");
    }
    const row = this.maintenance.createOilChange(input, session.id);
    this.auditAction(session, "maintenance.oil_change.create", "vehicle_oil_changes", row.id, input);
    return row;
  }

  public oilReport(token: string): ReturnType<typeof buildOilChangeReport> {
    const session = this.requireSession(token, "maintenance.reports");
    return this.oilReportInternal(session);
  }

  public fleetVehicles(token: string): ReturnType<FleetAssetsRepository["listOwnedVehicles"]> {
    const session = this.requireSession(token);
    if (!["fleet.assets.view", "fleet.fuel.view", "fleet.reports", "fleet.costs.view"].some((permission) => hasPermission(session.permissions, permission as PermissionCode))) {
      throw new AppError("MISSING_PERMISSION", "ليس لديك الصلاحية المطلوبة لعرض سيارات الأسطول.", 403);
    }
    return this.fleetAssets.listOwnedVehicles();
  }

  public fleetParts(
    token: string,
    filters: { vehicleId?: string; status?: string; search?: string }
  ): ReturnType<FleetAssetsRepository["listParts"]> {
    this.requireSession(token, "fleet.assets.view");
    return this.fleetAssets.listParts(filters.vehicleId ?? "", filters.status ?? "", filters.search ?? "");
  }

  public addFleetPart(token: string, values: unknown): ReturnType<FleetAssetsRepository["createPart"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = createFleetPartSchema.parse(values);
    const row = this.fleetAssets.createPart(input, session.id);
    this.auditAction(session, "fleet.part.install", "vehicle_asset_parts", row.id, input);
    return row;
  }

  public updateFleetPart(token: string, partId: string, values: unknown): ReturnType<FleetAssetsRepository["updatePart"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = updateFleetPartSchema.parse(values);
    const row = this.fleetAssets.updatePart(partId, input, session.id);
    this.auditAction(session, "fleet.part.update", "vehicle_asset_parts", partId, input);
    return row;
  }

  public removeFleetPart(token: string, partId: string, values: unknown): ReturnType<FleetAssetsRepository["removePart"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = removeFleetPartSchema.parse(values);
    const row = this.fleetAssets.removePart(partId, input, session.id);
    this.auditAction(session, "fleet.part.remove", "vehicle_asset_parts", row.id, input);
    return row;
  }

  public voidFleetPart(token: string, partId: string, values: unknown): ReturnType<FleetAssetsRepository["voidPart"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = voidFleetRecordSchema.parse(values);
    const row = this.fleetAssets.voidPart(partId, input, session.id);
    this.auditAction(session, "fleet.part.void", "vehicle_asset_parts", partId, input);
    return row;
  }

  public fleetMaintenance(
    token: string,
    filters: { vehicleId?: string; fromDate?: string; toDate?: string; status?: string; search?: string }
  ): ReturnType<FleetAssetsRepository["listMaintenance"]> {
    this.requireSession(token, "fleet.assets.view");
    return this.fleetAssets.listMaintenance(
      filters.vehicleId ?? "",
      filters.fromDate ?? "",
      filters.toDate ?? "",
      filters.status ?? "",
      filters.search ?? ""
    );
  }

  public addFleetMaintenance(token: string, values: unknown): ReturnType<FleetAssetsRepository["createMaintenance"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = createFleetMaintenanceSchema.parse(values);
    const row = this.fleetAssets.createMaintenance(input, session.id);
    this.auditAction(session, "fleet.maintenance.create", "vehicle_maintenance_records", row.id, input);
    return row;
  }

  public updateFleetMaintenance(
    token: string,
    recordId: string,
    values: unknown
  ): ReturnType<FleetAssetsRepository["updateMaintenance"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = updateFleetMaintenanceSchema.parse(values);
    const row = this.fleetAssets.updateMaintenance(recordId, input, session.id);
    this.auditAction(session, "fleet.maintenance.update", "vehicle_maintenance_records", recordId, input);
    return row;
  }

  public voidFleetMaintenance(
    token: string,
    recordId: string,
    values: unknown
  ): ReturnType<FleetAssetsRepository["voidMaintenance"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = voidFleetRecordSchema.parse(values);
    const row = this.fleetAssets.voidMaintenance(recordId, input, session.id);
    this.auditAction(session, "fleet.maintenance.void", "vehicle_maintenance_records", recordId, input);
    return row;
  }

  public fleetFuelLedger(token: string, fuelDate: string): ReturnType<FleetAssetsRepository["listFuelLedger"]> {
    this.requireSession(token, "fleet.fuel.view");
    const parsedDate = fleetFuelReportFiltersSchema.shape.fromDate.parse(fuelDate);
    return this.fleetAssets.listFuelLedger(parsedDate);
  }

  public saveFleetFuelLedger(token: string, values: unknown): ReturnType<FleetAssetsRepository["saveFuelLedger"]> {
    const session = this.requireSession(token, "fleet.fuel.manage");
    const input = saveFleetFuelLedgerSchema.parse(values);
    const rows = this.fleetAssets.saveFuelLedger(input.entries, session.id);
    this.auditAction(session, "fleet.fuel.ledger.save", "vehicle_daily_fuel_entries", input.fuelDate, {
      fuelDate: input.fuelDate,
      vehicleCount: rows.length,
      totalDistanceKm: rows.reduce((sum, row) => sum + row.distanceKm, 0),
      totalLiters: rows.reduce((sum, row) => sum + row.litersFilled, 0),
      entryIds: rows.map((row) => row.id)
    });
    return rows;
  }

  public voidFleetFuelEntry(token: string, entryId: string, values: unknown): ReturnType<FleetAssetsRepository["voidFuelEntry"]> {
    const session = this.requireSession(token, "fleet.fuel.manage");
    const input = voidFleetRecordSchema.parse(values);
    const row = this.fleetAssets.voidFuelEntry(entryId, input, session.id);
    this.auditAction(session, "fleet.fuel.void", "vehicle_daily_fuel_entries", entryId, {
      ...input,
      fuelDate: row.fuelDate,
      vehicleId: row.vehicleId,
      litersFilled: row.litersFilled,
      totalCost: row.totalCost
    });
    return row;
  }

  public fleetFuelReport(token: string, values: unknown): ReturnType<typeof buildFleetFuelComparison> {
    this.requireSession(token, "fleet.reports");
    const filters = fleetFuelReportFiltersSchema.parse(values);
    return buildFleetFuelComparison(
      this.fleetAssets.listOwnedVehiclesForReport(filters.vehicleType),
      this.fleetAssets.fuelEntriesForReport(filters)
    );
  }

  public fleetCostReport(token: string, values: unknown): ReturnType<FleetAssetsRepository["costReport"]> {
    this.requireSession(token, "fleet.costs.view");
    const filters = fleetCostReportFiltersSchema.parse(values);
    return this.fleetAssets.costReport(filters);
  }

  public fleetAlerts(token: string, values: unknown): ReturnType<typeof buildFleetAlerts> {
    this.requireSession(token, "fleet.assets.view");
    const filters = fleetAlertsFilterSchema.parse(values ?? {});
    return buildFleetAlerts(this.fleetAssets.listAlertCandidates(), filters, todayIsoDate());
  }

  public fleetOverview(token: string): ReturnType<FleetAssetsRepository["listVehicleOverviews"]> {
    this.requireSession(token, "fleet.assets.view");
    const alerts = buildFleetAlerts(this.fleetAssets.listAlertCandidates(), { withinDays: 30, withinKm: 1000 }, todayIsoDate());
    const alertCounts = new Map<string, number>();
    alerts.forEach((alert) => alertCounts.set(alert.vehicleId, (alertCounts.get(alert.vehicleId) ?? 0) + 1));
    return this.fleetAssets
      .listVehicleOverviews()
      .map((overview) => ({ ...overview, activeAlerts: alertCounts.get(overview.vehicle.id) ?? 0 }));
  }

  public fleetOdometer(
    token: string,
    filters: { vehicleId?: string; includeVoided?: boolean }
  ): ReturnType<FleetAssetsRepository["listOdometerReadings"]> {
    this.requireSession(token, "fleet.assets.view");
    return this.fleetAssets.listOdometerReadings(filters.vehicleId ?? "", filters.includeVoided === true);
  }

  public addFleetOdometer(token: string, values: unknown): ReturnType<FleetAssetsRepository["createOdometerReading"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = createOdometerReadingSchema.parse(values);
    const row = this.fleetAssets.createOdometerReading(input, session.id);
    this.auditAction(session, "fleet.odometer.create", "vehicle_odometer_readings", row.id, input);
    return row;
  }

  public voidFleetOdometer(
    token: string,
    readingId: string,
    values: unknown
  ): ReturnType<FleetAssetsRepository["voidOdometerReading"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = voidOdometerReadingSchema.parse(values);
    const row = this.fleetAssets.voidOdometerReading(readingId, input, session.id);
    this.auditAction(session, "fleet.odometer.void", "vehicle_odometer_readings", readingId, input);
    return row;
  }

  public fleetAttachments(
    token: string,
    filters: { entityType: string; entityId: string }
  ): ReturnType<FleetAssetsRepository["listAttachments"]> {
    this.requireSession(token, "fleet.assets.view");
    return this.fleetAssets.listAttachments(filters.entityType, filters.entityId);
  }

  public fleetAttachment(token: string, attachmentId: string): ReturnType<FleetAssetsRepository["getAttachment"]> {
    this.requireSession(token, "fleet.assets.view");
    const attachment = this.fleetAssets.getAttachment(attachmentId);
    if (!attachment) {
      throw new Error("المرفق المطلوب غير موجود.");
    }
    return attachment;
  }

  public addFleetAttachment(token: string, values: unknown): ReturnType<FleetAssetsRepository["addAttachment"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = fleetAttachmentSchema.parse(values);
    const row = this.fleetAssets.addAttachment(input, session.id);
    this.auditAction(session, "fleet.attachment.add", row.entityType === "PART" ? "vehicle_asset_parts" : "vehicle_maintenance_records", row.entityId, {
      attachmentId: row.id,
      fileName: row.fileName,
      sizeBytes: row.sizeBytes
    });
    return row;
  }

  public deleteFleetAttachment(token: string, attachmentId: string): ReturnType<FleetAssetsRepository["deleteAttachment"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const row = this.fleetAssets.deleteAttachment(attachmentId);
    this.auditAction(session, "fleet.attachment.delete", row.entityType === "PART" ? "vehicle_asset_parts" : "vehicle_maintenance_records", row.entityId, {
      attachmentId: row.id,
      fileName: row.fileName
    });
    return row;
  }

  public fleetSettings(token: string): ReturnType<FleetAssetsRepository["getFleetSettings"]> {
    this.requireSession(token, "fleet.assets.view");
    return this.fleetAssets.getFleetSettings();
  }

  public updateFleetSettings(token: string, values: unknown): ReturnType<FleetAssetsRepository["updateFleetSettings"]> {
    const session = this.requireSession(token, "fleet.assets.manage");
    const input = fleetSettingsSchema.parse(values);
    const row = this.fleetAssets.updateFleetSettings(input, session.id);
    this.auditAction(session, "fleet.settings.update", "fleet_settings", "default", input);
    return row;
  }

  public listTemplates(token: string): ReturnType<SettingsRepository["listTemplates"]> {
    this.requireSession(token, "templates.view");
    return this.settings.listTemplates();
  }

  public getTemplateVersion(token: string, templateId: string): ReturnType<SettingsRepository["getTemplateVersion"]> {
    this.requireSession(token, "templates.view");
    return this.settings.getTemplateVersion(templateId);
  }

  public saveTemplate(
    token: string,
    templateId: string | null,
    input: Omit<PrintTemplateInput, "createdBy">
  ): ReturnType<SettingsRepository["createTemplate"] | SettingsRepository["addTemplateVersion"]> {
    const session = this.requireSession(token, templateId ? "templates.edit" : "templates.create");
    const payload: PrintTemplateInput = { ...input, createdBy: session.id };
    const result = templateId
      ? this.settings.addTemplateVersion(templateId, payload)
      : this.settings.createTemplate(payload);
    this.auditAction(session, templateId ? "templates.update" : "templates.create", "print_templates", result.template.id, {
      versionNo: result.version.versionNo
    });
    return result;
  }

  public getCompanySettings(token: string): ReturnType<SettingsRepository["getCompanySettings"]> {
    this.requireSession(token, "orders.view");
    return this.settings.getCompanySettings();
  }

  public updateCompanySettings(token: string, id: string, input: Parameters<SettingsRepository["updateCompanySettings"]>[1]): ReturnType<SettingsRepository["updateCompanySettings"]> {
    const session = this.requireSession(token, "settings.edit");
    const row = this.settings.updateCompanySettings(id, input);
    this.auditAction(session, "settings.update", "company_settings", id, input);
    return row;
  }

  public listUsers(token: string): SafeUserWithRole[] {
    this.requireSession(token, "users.view");
    return this.auth.listUsers();
  }

  public createUser(token: string, input: { username: string; password: string; displayName: string; roleId: string }): SafeUserWithRole {
    const session = this.requireSession(token, "users.create");
    const username = input.username.trim();
    const displayName = input.displayName.trim();
    if (username.length < 3) throw new AppError("INVALID_USERNAME", "اسم المستخدم يجب أن يتكون من 3 رموز على الأقل.", 400);
    if (!displayName) throw new AppError("INVALID_DISPLAY_NAME", "اسم المستخدم المعروض مطلوب.", 400);
    if (input.password.length < 8) throw new AppError("WEAK_PASSWORD", "كلمة المرور يجب ألا تقل عن 8 رموز.", 400);
    if (this.auth.findUserByUsername(username)) throw new AppError("USERNAME_EXISTS", "اسم المستخدم مستخدم مسبقًا.", 409);
    const role = this.auth.getRole(input.roleId);
    if (!role) throw new AppError("ROLE_NOT_FOUND", "الدور المحدد غير موجود.", 404);
    if (role.name === "Admin" && !this.isAdminSession(session)) {
      throw new AppError("ADMIN_REQUIRED", "تعيين دور مدير النظام متاح لمدير النظام فقط.", 403);
    }
    const user = this.auth.createUser({
      username,
      passwordHash: hashSync(input.password, 12),
      displayName,
      roleId: input.roleId
    });
    this.auditAction(session, "users.create", "users", user.id, { username: user.username, roleId: user.roleId });
    const safeUser = this.auth.getSafeUserById(user.id);
    if (!safeUser) throw new AppError("USER_NOT_FOUND", "تعذر قراءة المستخدم بعد إنشائه.", 500);
    return safeUser;
  }

  public updateUser(
    token: string,
    userId: string,
    input: { username: string; displayName: string; roleId: string; isActive: boolean; newPassword?: string }
  ): SafeUserWithRole {
    const session = this.requireSession(token, "users.edit");
    const target = this.auth.findUserById(userId);
    if (!target) throw new AppError("USER_NOT_FOUND", "المستخدم غير موجود.", 404);
    const currentRole = this.auth.getRole(target.roleId);
    const nextRole = this.auth.getRole(input.roleId);
    if (!nextRole) throw new AppError("ROLE_NOT_FOUND", "الدور المحدد غير موجود.", 404);
    if ((currentRole?.name === "Admin" || nextRole.name === "Admin") && !this.isAdminSession(session)) {
      throw new AppError("ADMIN_REQUIRED", "إدارة حسابات مديري النظام متاحة لمدير النظام فقط.", 403);
    }

    const username = input.username.trim();
    const displayName = input.displayName.trim();
    if (username.length < 3) throw new AppError("INVALID_USERNAME", "اسم المستخدم يجب أن يتكون من 3 رموز على الأقل.", 400);
    if (!displayName) throw new AppError("INVALID_DISPLAY_NAME", "اسم المستخدم المعروض مطلوب.", 400);
    const duplicate = this.auth.findUserByUsername(username);
    if (duplicate && duplicate.id !== userId) throw new AppError("USERNAME_EXISTS", "اسم المستخدم مستخدم مسبقًا.", 409);
    if (input.newPassword && input.newPassword.length < 8) {
      throw new AppError("WEAK_PASSWORD", "كلمة المرور الجديدة يجب ألا تقل عن 8 رموز.", 400);
    }
    if (target.isActive !== input.isActive) this.requireSession(token, "users.disable");
    if (target.id === session.id && (!input.isActive || input.roleId !== target.roleId)) {
      throw new AppError("CANNOT_RESTRICT_CURRENT_USER", "لا يمكنك تعطيل حسابك الحالي أو تغيير دوره أثناء استخدامه.", 409);
    }
    if (currentRole?.name === "Admin" && target.isActive && (!input.isActive || nextRole.name !== "Admin") && this.auth.countActiveUsersInRole(target.roleId) <= 1) {
      throw new AppError("LAST_ACTIVE_ADMIN", "لا يمكن تعطيل آخر مدير نظام فعال أو تغيير دوره.", 409);
    }

    this.auth.updateUser(userId, {
      username,
      displayName,
      roleId: input.roleId,
      isActive: input.isActive,
      passwordHash: input.newPassword ? hashSync(input.newPassword, 12) : undefined
    });
    this.auditAction(session, "users.update", "users", userId, {
      username,
      displayName,
      roleId: input.roleId,
      isActive: input.isActive,
      passwordChanged: Boolean(input.newPassword)
    });
    const safeUser = this.auth.getSafeUserById(userId);
    if (!safeUser) throw new AppError("USER_NOT_FOUND", "تعذر قراءة المستخدم بعد تعديله.", 500);
    return safeUser;
  }

  public deleteUser(token: string, userId: string, reason: string): void {
    const session = this.requireAdminSession(token);
    const deletionReason = this.normalizeDeletionReason(reason);
    const target = this.auth.findUserById(userId);
    if (!target) throw new AppError("USER_NOT_FOUND", "المستخدم غير موجود.", 404);
    const targetRole = this.auth.getRole(target.roleId);
    if (targetRole?.name === "Admin" && target.isActive && this.auth.countActiveUsersInRole(target.roleId) <= 1) {
      throw new AppError("LAST_ACTIVE_ADMIN", "لا يمكن حذف آخر مدير نظام فعال.", 409);
    }
    if (target.id === session.id) {
      throw new AppError("CANNOT_DELETE_CURRENT_USER", "لا يمكنك حذف المستخدم الذي تعمل من خلاله حاليًا.", 409);
    }
    if (this.auth.hasUserHistoricalReferences(userId)) {
      throw new AppError(
        "USER_HAS_HISTORY",
        "لا يمكن حذف المستخدم لأنه مرتبط بسجلات تاريخية.\nيمكن تعطيل الحساب بدلًا من حذفه.",
        409
      );
    }
    this.context.sqlite.transaction(() => {
      this.auth.deleteUser(userId);
      this.auditAction(session, "users.delete", "users", userId, this.deletionMetadata(session, deletionReason, target.displayName || target.username, {
        deletedSnapshot: {
          id: target.id,
          username: target.username,
          displayName: target.displayName,
          roleId: target.roleId,
          roleName: targetRole?.name ?? "",
          isActive: target.isActive,
          mustChangePassword: target.mustChangePassword,
          version: target.version,
          createdAt: target.createdAt,
          updatedAt: target.updatedAt
        }
      }));
    })();
  }

  public changePassword(token: string, input: { currentPassword?: string; newPassword: string }): AuthenticatedUser {
    const session = this.authenticate(token);
    const dbUser = this.auth.findUserById(session.id);
    if (!dbUser) {
      throw new AppError("USER_NOT_FOUND", "المستخدم غير موجود.", 404);
    }

    if (!input.currentPassword || !compareSync(input.currentPassword, dbUser.passwordHash)) {
      throw new AppError("INVALID_PASSWORD", "كلمة المرور الحالية غير صحيحة.", 400);
    }

    if (!input.newPassword || input.newPassword.trim().length < 8) {
      throw new AppError("WEAK_PASSWORD", "كلمة المرور الجديدة قصيرة جداً (الحد الأدنى 8 رموز).", 400);
    }

    if (input.newPassword === "admin123") {
      throw new AppError("DEFAULT_PASSWORD", "لا يمكن استخدام كلمة المرور الافتراضية. اختر كلمة مرور جديدة مختلفة.", 400);
    }

    if (compareSync(input.newPassword, dbUser.passwordHash)) {
      throw new AppError("PASSWORD_UNCHANGED", "كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور الحالية.", 400);
    }

    const hashed = hashSync(input.newPassword, 12);
    this.auth.updateUserPasswordAndFlag(session.id, hashed, false);

    this.auditAction(session, "users.password.change", "users", session.id, { username: session.username });

    return {
      id: session.id,
      username: session.username,
      displayName: session.displayName,
      roleId: session.roleId,
      roleName: session.roleName,
      permissions: session.permissions,
      mustChangePassword: false
    };
  }

  public recoverPassword(input: { username: string; recoveryKey: string; newPassword: string }): { ok: true; username: string } {
    if (!this.recoveryKey || input.recoveryKey !== this.recoveryKey) {
      throw new AppError("INVALID_RECOVERY_KEY", "مفتاح الاسترجاع غير صحيح.", 400);
    }

    const user = this.auth.findUserByUsername(input.username.trim());
    if (!user) {
      throw new AppError("USER_NOT_FOUND", "المستخدم غير موجود.", 404);
    }

    if (!input.newPassword || input.newPassword.trim().length < 8) {
      throw new AppError("WEAK_PASSWORD", "كلمة المرور الجديدة قصيرة جداً (الحد الأدنى 8 رموز).", 400);
    }

    const hashed = hashSync(input.newPassword.trim(), 12);
    this.auth.updateUserPasswordAndFlag(user.id, hashed, false);

    this.auditAction(
      { id: user.id, username: user.username, displayName: user.displayName, roleId: user.roleId, roleName: this.auth.getRole(user.roleId)?.name ?? "", permissions: [] },
      "users.password.recover",
      "users",
      user.id,
      { username: user.username }
    );

    return { ok: true, username: user.username };
  }

  public listRoles(token: string): ReturnType<AuthRepository["listRoles"]> {
    this.requireSession(token, "users.view");
    return this.auth.listRoles();
  }

  public createRole(token: string, input: { name: string; description?: string }): ReturnType<AuthRepository["createRole"]> {
    const session = this.requireAdminSession(token);
    const name = input.name.trim();
    if (name.length < 2) throw new AppError("INVALID_ROLE_NAME", "اسم الدور يجب أن يتكون من رمزين على الأقل.", 400);
    if (this.auth.listRoles().some((role) => role.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      throw new AppError("ROLE_EXISTS", "يوجد دور بهذا الاسم مسبقًا.", 409);
    }
    const role = this.auth.createRole(name, input.description?.trim() || name);
    this.auditAction(session, "roles.create", "roles", role.id, { name: role.name });
    return role;
  }

  public listPermissions(token: string): ReturnType<AuthRepository["listPermissions"]> {
    this.requireSession(token, "roles.manage");
    return this.auth.listPermissions();
  }

  public rolePermissions(token: string, roleId: string): PermissionCode[] {
    this.requireSession(token, "roles.manage");
    return this.auth.listPermissionCodesForRole(roleId);
  }

  public setRolePermissions(token: string, roleId: string, codes: PermissionCode[]): void {
    const session = this.requireAdminSession(token);
    const role = this.auth.getRole(roleId);
    if (!role) throw new AppError("ROLE_NOT_FOUND", "الدور غير موجود.", 404);
    if (role.name === "Admin") {
      throw new AppError("ADMIN_ROLE_PROTECTED", "صلاحيات دور مدير النظام محمية ولا يمكن تقليصها.", 409);
    }
    const normalizedCodes = [...new Set(codes)].filter((code): code is PermissionCode => permissionCodes.includes(code));
    this.auth.setRolePermissions(roleId, normalizedCodes);
    this.auditAction(session, "roles.permissions.update", "roles", roleId, { codes: normalizedCodes });
  }

  public deleteRole(token: string, roleId: string, reason: string): void {
    const session = this.requireAdminSession(token);
    const deletionReason = this.normalizeDeletionReason(reason);
    const role = this.auth.getRole(roleId);
    if (!role) throw new AppError("ROLE_NOT_FOUND", "الدور غير موجود.", 404);
    if (role.name === "Admin") {
      throw new AppError("ADMIN_ROLE_PROTECTED", "لا يمكن حذف دور مدير النظام.", 409);
    }
    if (this.auth.countUsersInRole(roleId) > 0) {
      throw new AppError("ROLE_HAS_USERS", "لا يمكن حذف هذا الدور لأنه مرتبط بمستخدمين.", 409);
    }
    const deletedSnapshot = { ...role, permissionCodes: this.auth.listPermissionCodesForRole(roleId) };
    this.context.sqlite.transaction(() => {
      this.auth.deleteRole(roleId);
      this.auditAction(session, "roles.delete", "roles", roleId, this.deletionMetadata(session, deletionReason, role.name, {
        deletedSnapshot
      }));
    })();
  }

  public listAuditLogs(token: string): ReturnType<AuditRepository["list"]> {
    this.requireSession(token, "users.view");
    return this.audit.list();
  }

  public listDeletionLogs(token: string): Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    entityLabel: string;
    reason: string;
    actorUserId: string | null;
    actorUsername: string;
    actorDisplayName: string;
    createdAt: string;
    hasCompleteSnapshot: boolean;
    snapshotVersion: number | null;
    snapshotSource: "deleted_record" | "audit_history" | "deletion_context" | "none";
    snapshot: Record<string, unknown>;
    context: Record<string, unknown>;
  }> {
    this.requireSession(token, "audit.deletions.view");
    return this.audit.listDeletions().map((row) => {
      const details = this.parseAuditMetadata(row.metadataJson);
      const rawSnapshot = details.deletedSnapshot;
      const hasCompleteSnapshot = this.isPlainRecord(rawSnapshot);
      const context = Object.fromEntries(
        Object.entries(details).filter(([key]) => ![
          "deletedSnapshot",
          "snapshotVersion",
          "deletionReason",
          "entityLabel",
          "actorUsername",
          "actorDisplayName"
        ].includes(key))
      );
      const reconstructed = hasCompleteSnapshot
        ? null
        : this.reconstructLegacySnapshot(row.entityType, row.entityId, row.createdAt, context);
      return {
        id: row.id,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        entityLabel: typeof details.entityLabel === "string" ? details.entityLabel : row.entityId,
        reason: typeof details.deletionReason === "string" ? details.deletionReason : "لم يُسجّل سبب لهذا الحذف القديم.",
        actorUserId: row.actorUserId,
        actorUsername: row.actorUsername ?? (typeof details.actorUsername === "string" ? details.actorUsername : "غير معروف"),
        actorDisplayName: row.actorDisplayName ?? (typeof details.actorDisplayName === "string" ? details.actorDisplayName : "مستخدم محذوف أو غير معروف"),
        createdAt: row.createdAt,
        hasCompleteSnapshot,
        snapshotVersion: typeof details.snapshotVersion === "number" ? details.snapshotVersion : null,
        snapshotSource: hasCompleteSnapshot
          ? "deleted_record"
          : reconstructed?.fromHistory
            ? "audit_history"
            : Object.keys(context).length > 0
              ? "deletion_context"
              : "none",
        snapshot: hasCompleteSnapshot ? rawSnapshot : reconstructed?.snapshot ?? context,
        context: hasCompleteSnapshot ? context : {}
      };
    });
  }

  private reconstructLegacySnapshot(
    entityType: string,
    entityId: string,
    deletedAt: string,
    storedContext: Record<string, unknown>
  ): { snapshot: Record<string, unknown>; fromHistory: boolean } {
    const snapshot: Record<string, unknown> = { ...storedContext };
    let fromHistory = false;
    for (const entry of this.audit.listEntityHistory(entityType, entityId, deletedAt)) {
      if (!/\.(create|update|post|unpost|disable|permissions\.update)$/.test(entry.action)) continue;
      const metadata = this.parseAuditMetadata(entry.metadataJson);
      for (const [key, value] of Object.entries(metadata)) {
        if (this.sensitiveAuditKeyPattern.test(key) || key === "historicalOverride" || key === "recordDate") continue;
        if (value === null || value === undefined || value === "") continue;
        snapshot[key] = value;
        fromHistory = true;
      }
    }
    if (fromHistory) {
      this.enrichReconstructedSnapshot(entityType, entityId, snapshot);
    }
    return { snapshot, fromHistory };
  }

  private readonly sensitiveAuditKeyPattern = /(password|hash|secret|token|recovery|credential)/i;

  private enrichReconstructedSnapshot(entityType: string, entityId: string, snapshot: Record<string, unknown>): void {
    const setIfBlank = (key: string, value: unknown): void => {
      const current = snapshot[key];
      if (current === undefined || current === null || current === "") {
        snapshot[key] = value;
      }
    };

    if (typeof snapshot.roleId === "string") {
      const role = this.auth.getRole(snapshot.roleId);
      if (role) setIfBlank("roleName", role.name);
    }

    const orderId = typeof snapshot.orderId === "string" ? snapshot.orderId : entityType === "orders" ? entityId : undefined;
    const order = orderId ? this.orders.getOrder(orderId) : undefined;
    if (order) {
      setIfBlank("orderNo", order.orderNo);
      setIfBlank("orderDate", order.orderDate);
      setIfBlank("postingStatus", order.postingStatus);
      setIfBlank("requestedQuantityM3", order.requestedQuantityM3);
      setIfBlank("distanceKm", order.distanceKm);
      setIfBlank("pumpType", order.pumpType);
      setIfBlank("pumpOwnership", order.pumpOwnership);
      const customer = this.catalog.listCustomers().find((row) => row.id === order.customerId);
      if (customer) setIfBlank("customerName", customer.name);
      const project = this.catalog.listProjects().find((row) => row.id === order.projectId);
      if (project) {
        setIfBlank("projectName", project.name);
        setIfBlank("projectArea", project.area);
        setIfBlank("projectAddress", project.address);
      }
      const grade = order.concreteGradeId ? this.orders.getGrade(order.concreteGradeId) : undefined;
      if (grade) setIfBlank("concreteGradeName", grade.name);
      const mixture = order.mixtureId ? this.orders.getMixture(order.mixtureId) : undefined;
      if (mixture) setIfBlank("mixtureName", mixture.name);
      const delegate = order.delegateId ? this.catalog.listDelegates().find((row) => row.id === order.delegateId) : undefined;
      if (delegate) setIfBlank("delegateName", delegate.name);
      const castElement = order.castElementId ? this.catalog.listCastElements().find((row) => row.id === order.castElementId) : undefined;
      if (castElement) setIfBlank("castElementName", castElement.name);
      const pumpType = order.pumpTypeId ? this.catalog.listPumpTypes().find((row) => row.id === order.pumpTypeId) : undefined;
      if (pumpType) setIfBlank("pumpTypeName", pumpType.name);
    }

    if (entityType === "delivery_tickets") {
      const vehicle = typeof snapshot.vehicleId === "string"
        ? this.catalog.listVehicles().find((row) => row.id === snapshot.vehicleId)
        : undefined;
      if (vehicle) {
        setIfBlank("vehicleNo", vehicle.vehicleNo);
        setIfBlank("plateNo", vehicle.plateNo);
        setIfBlank("vehicleOwnership", vehicle.ownership);
      }
      const driver = typeof snapshot.driverId === "string"
        ? this.catalog.listDrivers().find((row) => row.id === snapshot.driverId)
        : undefined;
      if (driver) setIfBlank("driverName", driver.name);
      if (typeof snapshot.distanceSnapshotKm === "number") {
        setIfBlank("ticketDistanceSnapshotKm", snapshot.distanceSnapshotKm);
      }
    }

    if (entityType === "leased_out_tickets") {
      const vehicle = typeof snapshot.vehicleId === "string"
        ? this.catalog.listVehicles().find((row) => row.id === snapshot.vehicleId)
        : undefined;
      if (vehicle) {
        setIfBlank("vehicleNo", vehicle.vehicleNo);
        setIfBlank("plateNo", vehicle.plateNo);
        setIfBlank("vehicleOwnership", vehicle.ownership);
      }
    }
  }

  private normalizeAccountantReportFilters(filters: AccountantReportFilters): AccountantReportFilters {
    const today = todayIsoDate();
    const selectedPumpType = filters.pumpTypeId
      ? this.catalog.listPumpTypes().find((pumpType) => pumpType.id === filters.pumpTypeId)
      : undefined;

    return {
      fromDate: filters.fromDate || today,
      toDate: filters.toDate || filters.fromDate || today,
      customerId: filters.customerId || undefined,
      projectId: filters.projectId || undefined,
      pumpTypeId: filters.pumpTypeId || undefined,
      pumpTypeName: filters.pumpTypeName || selectedPumpType?.name || undefined,
      concreteGradeId: filters.concreteGradeId || undefined,
      mixtureId: filters.mixtureId || undefined
    };
  }

  private oilReportInternal(_session: AuthenticatedUser): ReturnType<typeof buildOilChangeReport> {
    const settings = this.settings.getCompanySettings();
    const thresholds = {
      warningKm: settings?.oilChangeWarningKm ?? 4500,
      dueKm: settings?.oilChangeDueKm ?? 5000
    };
    return buildOilChangeReport(
      this.maintenance.vehiclesForReport(),
      this.maintenance.oilChangesForRules(),
      this.maintenance.ticketsForOilReport(),
      this.maintenance.leasedOutTicketsForOilReport(),
      thresholds
    );
  }

  private renderTicketDocument(ticketId: string, session: AuthenticatedUser, copyNo?: number): RenderedDocument {
    const ticket = this.orders.getTicketDetails(ticketId);
    const details = this.orders.getOrderDetails(ticket.orderId);
    const settings = this.settings.getCompanySettings();
    const template = this.settings.getDefaultTemplate("DELIVERY_TICKET");
    if (!settings || !template) {
      throw new AppError("PRINT_TEMPLATE_MISSING", "إعدادات الشركة أو قالب الإيصال غير موجودة.", 500);
    }

    const activeTickets = details.tickets.filter((row) => row.status === "ACTIVE");
    const cumulativeQuantity = activeTickets
      .filter((row) => row.ticketNo <= ticket.ticketNo)
      .reduce((sum, row) => sum + row.deliveredQuantityM3, 0);
    const remainingQuantity = Math.max(details.order.requestedQuantityM3 - cumulativeQuantity, 0);
    const printedCount = copyNo ?? ticket.printCount;

    const customerName = details.customerName || "زبون غير محدد";
    const customerPhone = details.customerPhone || "";
    const customerAddress = details.customerAddress || "";
    const projectAddress = details.projectAddress || "";
    const projectArea = details.projectArea || "";
    const effectiveAddress =
      projectAddress && customerAddress && projectAddress !== customerAddress
        ? `${projectAddress} - ${customerAddress}`
        : projectAddress || customerAddress || projectArea || "";

      const body = renderTemplate(template.version.htmlContent, {
        company_name_ar: settings.companyNameAr,
        company_name_en: settings.companyNameEn,
        company_logo: settings.logoPath || this.defaultBrandLogoDataUrl,
        company_phone: settings.phone || "0952544454",
        company_mobile: settings.mobile || "0987080333",
        company_address: settings.address || "ريف دمشق - عدرا الصناعية",
        logo_height: template.template.logoHeight || 12,
        order_no: details.order.orderNo,
        ticket_no: ticket.ticketNo,
        ticket_date: ticket.ticketDate,
        departure_time: formatTime12h(ticket.departureTime),
        customer_name: customerName,
        customer_phone: customerPhone,
        phone: customerPhone,
        customer_address: customerAddress || effectiveAddress,
        project_name: details.projectName,
        area: projectArea,
        address: effectiveAddress,
        concrete_grade: details.concreteGrade?.name || details.mixture?.name || "",
        pump_type: details.order.pumpType || "",
        cast_element: details.castElementName || "",
        requested_quantity: details.order.requestedQuantityM3,
        delivered_quantity: ticket.deliveredQuantityM3,
        cumulative_quantity: cumulativeQuantity,
        remaining_quantity: remainingQuantity,
        vehicle_no: ticket.vehicleNo,
        vehicle_ownership: ticket.vehicleOwnership === "rented" ? "مستأجرة" : "مملوكة",
        plate_no: ticket.plateNo,
        driver_name: ticket.driverName,
        distance_km: ticket.ticketDistanceSnapshotKm,
        printed_by: session.displayName,
        print_count: printedCount,
        reprint_label: printedCount > 1 ? "إعادة طباعة" : ""
      });

    return {
      html: `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${template.version.cssContent}</style></head><body>${body}</body></html>`,
      fileName: `ticket-${ticket.ticketNo}.html`,
      paperSize: template.template.paperSize,
      orientation: template.template.orientation,
      marginMm: template.template.marginMm
    };
  }

  public authenticate(token: string): AuthenticatedUser {
    try {
      const decoded = jwt.verify(token, this.jwtSecret);
      if (typeof decoded === "string" || typeof decoded.sub !== "string") {
        throw new AppError("INVALID_TOKEN", "جلسة الدخول غير صالحة.", 401);
      }

      const user = this.auth.findUserById(decoded.sub);
      if (!user || !user.isActive) {
        throw new AppError("INVALID_TOKEN", "جلسة الدخول غير صالحة.", 401);
      }
      const role = this.auth.getRole(user.roleId);
      if (!role) {
        throw new AppError("INVALID_TOKEN", "الدور المرتبط بالمستخدم غير موجود.", 401);
      }

      return {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        roleId: user.roleId,
        roleName: role.name,
        permissions: this.auth.listPermissionCodesForRole(user.roleId),
        mustChangePassword: user.mustChangePassword
      };
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError("INVALID_TOKEN", "جلسة الدخول غير صالحة أو منتهية.", 401);
    }
  }

  private requireSession(token: string, permission?: PermissionCode): AuthenticatedUser {
    const session = this.authenticate(token);
    if (permission) {
      requirePermission(session.permissions, permission);
    }
    return session;
  }

  private isAdminSession(session: AuthenticatedUser): boolean {
    return session.roleName === "Admin";
  }

  private requireAdminSession(token: string): AuthenticatedUser {
    const session = this.authenticate(token);
    if (!this.isAdminSession(session)) {
      throw new AppError("ADMIN_REQUIRED", "هذه العملية متاحة لمدير النظام فقط.", 403);
    }
    return session;
  }

  private assertHistoricalOrderWritable(session: AuthenticatedUser, orderDate: string): void {
    if (!this.isAdminSession(session) && orderDate < todayIsoDate()) {
      throw new AppError(
        "HISTORICAL_ORDER_READ_ONLY",
        "هذه الطلبية تاريخية وأصبحت للقراءة فقط.\nالتعديل على البيانات التاريخية متاح لمدير النظام فقط.",
        403
      );
    }
  }

  private assertHistoricalTicketWritable(session: AuthenticatedUser, ticketDate: string): void {
    if (!this.isAdminSession(session) && ticketDate < todayIsoDate()) {
      throw new AppError(
        "HISTORICAL_TICKET_READ_ONLY",
        "هذا الإيصال تاريخي وأصبح للقراءة فقط.\nالتعديل على البيانات التاريخية متاح لمدير النظام فقط.",
        403
      );
    }
  }

  private assertNotBackdated(session: AuthenticatedUser, businessDate: string, message: string): void {
    if (!this.isAdminSession(session) && businessDate < todayIsoDate()) {
      throw new AppError("BACKDATING_FORBIDDEN", message, 403);
    }
  }

  private assertCanDeleteDatedRecord(session: AuthenticatedUser, businessDate: string, message: string): void {
    if (!this.isAdminSession(session) && businessDate !== todayIsoDate()) {
      throw new AppError("NON_TODAY_DELETE_FORBIDDEN", message, 403);
    }
  }

  private withHistoricalOverride<T extends object>(session: AuthenticatedUser, businessDate: string, metadataValue: T): T & { historicalOverride?: true; businessDate?: string } {
    if (this.isAdminSession(session) && businessDate < todayIsoDate()) {
      return { ...metadataValue, historicalOverride: true, businessDate };
    }
    return metadataValue;
  }

  private auditAction(
    session: AuthenticatedUser,
    action: string,
    entityType: string,
    entityId: string,
    metadata: unknown
  ): void {
    this.audit.create({
      actorUserId: session.id,
      action,
      entityType,
      entityId,
      metadata
    });
  }

  private normalizeDeletionReason(reason: string): string {
    const normalized = typeof reason === "string" ? reason.trim().replace(/\s+/g, " ") : "";
    if (normalized.length < 3) {
      throw new AppError("DELETE_REASON_REQUIRED", "سبب الحذف مطلوب ويجب أن يكون واضحاً (3 أحرف على الأقل).", 400);
    }
    if (normalized.length > 500) {
      throw new AppError("DELETE_REASON_TOO_LONG", "سبب الحذف طويل جداً؛ الحد الأقصى 500 حرف.", 400);
    }
    return normalized;
  }

  private deletionMetadata(
    session: AuthenticatedUser,
    deletionReason: string,
    entityLabel: string,
    details: Record<string, unknown> = {}
  ): Record<string, unknown> {
    return {
      ...details,
      ...(this.isPlainRecord(details.deletedSnapshot) ? { snapshotVersion: 1 } : {}),
      deletionReason,
      entityLabel,
      actorUsername: session.username,
      actorDisplayName: session.displayName
    };
  }

  private orderDeletionSnapshot(orderId: string): Record<string, unknown> {
    const details = this.orders.getOrderDetails(orderId);
    return {
      order: details.order,
      customerName: details.customerName,
      projectName: details.projectName,
      projectArea: details.projectArea,
      projectAddress: details.projectAddress,
      concreteGrade: details.concreteGrade ?? null,
      mixture: details.mixture ?? null,
      delegateName: details.delegateName ?? "",
      castElementName: details.castElementName ?? "",
      deliveredQuantityM3: details.deliveredQuantityM3,
      remainingQuantityM3: details.remainingQuantityM3,
      cementConsumptionKg: details.cementConsumptionKg
    };
  }

  private ticketDeletionSnapshot(
    ticket: ReturnType<OrderRepository["getTicketDetails"]>,
    order: NonNullable<ReturnType<OrderRepository["getOrder"]>>
  ): Record<string, unknown> {
    const orderDetails = this.orders.getOrderDetails(order.id);
    const fullTicket = this.orders.getTicketsByOrder(order.id).find((row) => row.id === ticket.id);
    return {
      ticket: fullTicket ? { ...fullTicket, ...ticket } : ticket,
      order: orderDetails.order,
      customerName: orderDetails.customerName,
      projectName: orderDetails.projectName,
      projectArea: orderDetails.projectArea,
      projectAddress: orderDetails.projectAddress,
      concreteGrade: orderDetails.concreteGrade ?? null,
      mixture: orderDetails.mixture ?? null,
      concreteGradeName: orderDetails.concreteGrade?.name ?? "",
      mixtureName: orderDetails.mixture?.name ?? "",
      delegateName: orderDetails.delegateName ?? "",
      castElementName: orderDetails.castElementName ?? ""
    };
  }

  private isPlainRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  private parseAuditMetadata(value: string): Record<string, unknown> {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }

  public auditNetworkRequest(token: string | undefined, action: string, ip: string, metadata: unknown): void {
    let actorUserId: string | null = null;
    if (token) {
      try {
        const session = this.authenticate(token);
        actorUserId = session.id;
      } catch {}
    }
    this.audit.create({
      actorUserId,
      action: `network.${action}`,
      entityType: "network",
      entityId: ip,
      metadata
    });
  }

  public requestPairing(
    input: { deviceName: string; clientVersion?: string; protocolVersion?: number; requestedIp?: string }
  ): { pairingId: string; serverName: string; deviceName: string; expiresAt: string } {
    if (typeof input.protocolVersion === "number" && input.protocolVersion !== PROTOCOL_VERSION) {
      throw new AppError("VERSION_INCOMPATIBLE", "نسخة الكلاينت غير متوافقة مع السيرفر. يرجى تحديث البرنامج.", 426);
    }
    const deviceName = (input.deviceName || "جهاز غير مسمى").slice(0, 80);
    const code = generatePairingCode();
    const expiresAt = Date.now() + 5 * 60 * 1000;
    const pairingId = randomBytes(12).toString("hex");

    const pairing = this.network.requestPairing({
      id: pairingId,
      codeHash: hashDeviceToken(code),
      deviceName,
      clientVersion: input.clientVersion,
      protocolVersion: input.protocolVersion,
      requestedIp: input.requestedIp
    });

    this.activePairingCodes.set(pairing.id, { code, expiresAt, deviceName });
    this.auditNetworkRequest(undefined, "pairing_requested", input.requestedIp ?? "unknown", { deviceName, pairingId: pairing.id });
    const expiresAtIso = new Date(expiresAt).toISOString();
    const notification: PairingRequestNotification = {
      pairingId: pairing.id,
      deviceName,
      requestedIp: input.requestedIp ?? null,
      clientVersion: input.clientVersion ?? null,
      expiresAt: expiresAtIso
    };
    for (const listener of this.pairingRequestListeners) {
      try {
        listener(notification);
      } catch {}
    }
    return { pairingId: pairing.id, serverName: this.serverName || "سيرفر الشبكة", deviceName, expiresAt: expiresAtIso };
  }

  public listPendingPairings(token: string): Array<{
    pairingId: string;
    deviceName: string;
    expiresAt: string;
    clientVersion: string | null;
    protocolVersion: number | null;
  }> {
    const session = this.requireSession(token, "devices.manage");
    this.expireActivePairingCodes();
    const pending = this.network.listPendingPairings();
    return pending
      .map((row) => {
        const active = this.activePairingCodes.get(row.id);
        if (!active) {
          return null;
        }
        return {
          pairingId: row.id,
          deviceName: row.deviceName,
          expiresAt: row.expiresAt,
          clientVersion: row.clientVersion,
          protocolVersion: row.protocolVersion
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .slice(0, 20)
      .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  }

  public listPendingPairingsLocal(): Array<{
    pairingId: string;
    code: string;
    deviceName: string;
    expiresAt: string;
    clientVersion: string | null;
    protocolVersion: number | null;
  }> {
    this.expireActivePairingCodes();
    const pending = this.network.listPendingPairings();
    return pending
      .map((row) => {
        const active = this.activePairingCodes.get(row.id);
        if (!active) {
          return null;
        }
        return {
          pairingId: row.id,
          code: active.code,
          deviceName: row.deviceName,
          expiresAt: row.expiresAt,
          clientVersion: row.clientVersion,
          protocolVersion: row.protocolVersion
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .slice(0, 20)
      .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  }

  public verifyPairing(input: {
    pairingId: string;
    code: string;
    deviceId: string;
    deviceName: string;
    clientVersion?: string;
    protocolVersion?: number;
    requestedIp?: string;
  }): { deviceId: string; deviceToken: string; serverId: string; serverName: string; protocolVersion: number; minimumClientVersion: string } {
    const active = this.activePairingCodes.get(input.pairingId);
    if (active && Date.now() <= active.expiresAt && active.code !== (input.code ?? "").trim()) {
      // A six-digit code must not be guessable: drop it after a few wrong tries.
      active.failedAttempts = (active.failedAttempts ?? 0) + 1;
      if (active.failedAttempts >= 5) {
        this.activePairingCodes.delete(input.pairingId);
      }
    }
    if (!active || Date.now() > active.expiresAt || active.code !== (input.code ?? "").trim()) {
      throw new AppError("PAIRING_INVALID", "رمز الربط غير صحيح أو منتهي الصلاحية.", 400);
    }
    const pairing = this.network.getActivePairingById(input.pairingId);
    if (!pairing) {
      throw new AppError("PAIRING_INVALID", "رمز الربط غير صحيح أو منتهي الصلاحية.", 400);
    }
    if (typeof input.protocolVersion === "number" && input.protocolVersion !== PROTOCOL_VERSION) {
      throw new AppError("VERSION_INCOMPATIBLE", "نسخة الكلاينت غير متوافقة مع السيرفر. يرجى تحديث البرنامج.", 426);
    }
    if (typeof input.clientVersion === "string" && compareVersions(input.clientVersion, MINIMUM_CLIENT_VERSION) < 0) {
      throw new AppError("VERSION_INCOMPATIBLE", "نسخة الكلاينت غير متوافقة مع السيرفر. يرجى تحديث البرنامج.", 426);
    }

    const deviceToken = randomBytes(32).toString("hex");
    const device = this.network.registerTrustedDevice({
      deviceId: input.deviceId || randomBytes(12).toString("hex"),
      serverId: this.serverId,
      deviceName: (input.deviceName || "جهاز غير مسمى").slice(0, 80),
      deviceTokenHash: hashDeviceToken(deviceToken),
      clientVersion: input.clientVersion,
      protocolVersion: input.protocolVersion,
      requestedIp: input.requestedIp
    });
    this.network.markPairingVerified(input.pairingId);
    this.activePairingCodes.delete(input.pairingId);
    this.auditNetworkRequest(undefined, "pairing_verified", input.requestedIp ?? "unknown", {
      deviceId: device.deviceId,
      deviceName: device.deviceName
    });
    return {
      deviceId: device.deviceId,
      deviceToken,
      serverId: this.serverId,
      serverName: this.serverName || "سيرفر الشبكة",
      protocolVersion: PROTOCOL_VERSION,
      minimumClientVersion: MINIMUM_CLIENT_VERSION
    };
  }

  public cancelPairing(token: string, pairingId: string): void {
    this.requireSession(token, "devices.manage");
    this.network.revokePairing(pairingId);
    this.activePairingCodes.delete(pairingId);
    this.auditNetworkRequest(token, "pairing_cancelled", "local", { pairingId });
  }

  public verifyLanDevice(
    deviceToken: string | undefined,
    ip: string,
    clientVersion?: string,
    protocolVersion?: number
  ): LanDeviceContext {
    if (!deviceToken) {
      throw new AppError("DEVICE_NOT_TRUSTED", "الجهاز غير موثوق. يرجى إعادة ربطه بالسيرفر.", 403);
    }
    const device = this.network.findTrustedDeviceByTokenHash(hashDeviceToken(deviceToken));
    if (!device) {
      throw new AppError("DEVICE_NOT_TRUSTED", "الجهاز غير موثوق. يرجى إعادة ربطه بالسيرفر.", 403);
    }
    if (device.status === "BLOCKED") {
      throw new AppError("DEVICE_BLOCKED", "تم حظر هذا الجهاز من قبل مدير النظام.", 403);
    }
    if (device.status !== "TRUSTED") {
      throw new AppError("DEVICE_NOT_TRUSTED", "الجهاز غير موثوق. يرجى إعادة ربطه بالسيرفر.", 403);
    }
    if (protocolVersion !== undefined && protocolVersion !== PROTOCOL_VERSION) {
      throw new AppError("VERSION_INCOMPATIBLE", "نسخة الكلاينت غير متوافقة مع السيرفر. يرجى تحديث البرنامج.", 426);
    }
    this.network.recordDeviceActivity(device.deviceId, ip, null, clientVersion ?? null, protocolVersion ?? null);
    return {
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      ip,
      clientVersion: clientVersion ?? null,
      protocolVersion: protocolVersion ?? null
    };
  }

  public recordLanUser(deviceId: string, userId: string | null, ip: string): void {
    this.network.recordDeviceActivity(deviceId, ip, userId, null, null);
  }

  public listLanDevices(token: string): LanDeviceView[] {
    const session = this.requireSession(token, "devices.manage");
    const usersById = new Map(this.auth.listUsers().map((user) => [user.id, user.username]));
    return this.network.listDevices().map((device) => ({
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      lastIp: device.lastIp,
      lastConnectedAt: device.lastConnectedAt,
      status: device.status as LanDeviceView["status"],
      lastUserId: device.lastUserId,
      lastUsername: device.lastUserId ? (usersById.get(device.lastUserId) ?? null) : null,
      clientVersion: device.clientVersion,
      protocolVersion: device.protocolVersion,
      trustedAt: device.trustedAt
    }));
  }

  public blockLanDevice(token: string, deviceId: string): void {
    const session = this.requireSession(token, "devices.manage");
    this.network.updateDeviceStatus(deviceId, "BLOCKED");
    this.auditAction(session, "lan.device.blocked", "lan_devices", deviceId, {});
  }

  public untrustLanDevice(token: string, deviceId: string): void {
    const session = this.requireSession(token, "devices.manage");
    this.network.updateDeviceStatus(deviceId, "UNTRUSTED");
    this.auditAction(session, "lan.device.untrusted", "lan_devices", deviceId, {});
  }

  public renameLanDevice(token: string, deviceId: string, deviceName: string): void {
    const session = this.requireSession(token, "devices.manage");
    this.network.renameDevice(deviceId, (deviceName || "جهاز غير مسمى").slice(0, 80));
    this.auditAction(session, "lan.device.renamed", "lan_devices", deviceId, { deviceName });
  }

  public disconnectLanDevice(token: string, deviceId: string): void {
    const session = this.requireSession(token, "devices.manage");
    this.network.disconnectDevice(deviceId);
    this.auditAction(session, "lan.device.disconnected", "lan_devices", deviceId, {});
  }

  public getMaintenanceMode(): LanMaintenanceState {
    const setting = this.network.getSetting("maintenance_mode");
    let state: { maintenanceMode: boolean; reason: string | null; updatedBy: string | null; updatedAt: string | null };
    try {
      state = setting ? (JSON.parse(setting.value) as typeof state) : { maintenanceMode: false, reason: null, updatedBy: null, updatedAt: null };
    } catch {
      state = { maintenanceMode: false, reason: null, updatedBy: null, updatedAt: null };
    }
    return state;
  }

  public setMaintenanceMode(token: string, maintenanceMode: boolean, reason?: string): LanMaintenanceState {
    const session = this.requireSession(token, "server.maintenance");
    const next: LanMaintenanceState = {
      maintenanceMode,
      reason: maintenanceMode ? (reason ?? null) : null,
      updatedAt: new Date().toISOString(),
      updatedBy: session.id
    };
    this.network.setSetting("maintenance_mode", JSON.stringify(next), session.id);
    this.auditAction(session, maintenanceMode ? "lan.maintenance.enabled" : "lan.maintenance.disabled", "system_settings", "maintenance_mode", {
      reason
    });
    return next;
  }

  public assertMaintenanceAllowsMutation(): void {
    if (this.getMaintenanceMode().maintenanceMode) {
      throw new AppError("MAINTENANCE_MODE", "النظام تحت الصيانة مؤقتًا. يرجى المحاولة لاحقًا.", 503);
    }
  }

  private extractBaseUpdatedAt(input: unknown): unknown {
    if (!input || typeof input !== "object") {
      return undefined;
    }
    return (input as { baseUpdatedAt?: unknown }).baseUpdatedAt;
  }

  private assertNotStale(currentUpdatedAt: string | undefined, baseUpdatedAt: unknown): void {
    if (typeof baseUpdatedAt !== "string" || !baseUpdatedAt) {
      return;
    }
    if (currentUpdatedAt && baseUpdatedAt !== currentUpdatedAt) {
      throw new AppError(
        "CONFLICT",
        "تم تعديل هذا السجل من جهاز آخر. يرجى تحديث البيانات قبل الحفظ.",
        409
      );
    }
  }

  public idempotentRun<T>(
    requestKey: string | undefined,
    channel: string,
    token: string | null,
    run: () => T
  ): T {
    if (!requestKey) {
      return run();
    }
    const existing = this.network.getIdempotencyResult(requestKey);
    if (existing) {
      this.auditNetworkRequest(token ?? undefined, "idempotent_replay", "local", { channel, requestKey });
      return JSON.parse(existing.resultJson) as T;
    }
    const result = run();
    let actorUserId: string | null = null;
    if (token) {
      try {
        actorUserId = this.authenticate(token).id;
      } catch {}
    }
    this.network.saveIdempotencyResult(requestKey, channel, actorUserId, result);
    return result;
  }

  public getIdempotencyResult(requestKey: string): unknown | undefined {
    const row = this.network.getIdempotencyResult(requestKey);
    return row ? JSON.parse(row.resultJson) : undefined;
  }

  public saveIdempotencyResult(requestKey: string, channel: string, token: string | null, result: unknown): void {
    let actorUserId: string | null = null;
    if (token) {
      try {
        actorUserId = this.authenticate(token).id;
      } catch {}
    }
    this.network.saveIdempotencyResult(requestKey, channel, actorUserId, result);
  }

  private expireActivePairingCodes(): void {
    const now = Date.now();
    for (const [pairingId, entry] of this.activePairingCodes) {
      if (entry.expiresAt < now) {
        this.activePairingCodes.delete(pairingId);
      }
    }
  }

  public listImportBatches(token: string): ReturnType<ImportRepository["listBatches"]> {
    this.requireSession(token, "settings.edit");
    return this.imports.listBatches();
  }

  public getImportBatch(token: string, id: string): ReturnType<ImportRepository["getBatch"]> {
    this.requireSession(token, "settings.edit");
    return this.imports.getBatch(id);
  }

  public getImportErrors(token: string, batchId: string): ReturnType<ImportRepository["getErrors"]> {
    this.requireSession(token, "settings.edit");
    return this.imports.getErrors(batchId);
  }

  public async createImportBatch(token: string, batch: Parameters<ImportRepository["createBatch"]>[0]): Promise<string> {
    this.requireSession(token, "settings.edit");
    return this.imports.createBatch(batch);
  }

  public async executeLegacyImport(
    token: string,
    batchId: string,
    data: Parameters<ImportRepository["executeImport"]>[1],
    options?: Parameters<ImportRepository["executeImport"]>[2]
  ): ReturnType<ImportRepository["executeImport"]> {
    const session = this.requireSession(token, "settings.edit");
    const summary = await this.imports.executeImport(batchId, data, options);
    this.auditAction(session, "LEGACY_IMPORT_COMPLETED", "import_batches", batchId, {
      ordersCount: data.orders.length,
      ticketsCount: data.tickets.length,
      masterData: summary,
      options
    });
    return summary;
  }

  public listLeasedOutTickets(
    token: string,
    filters: { fromDate?: string; toDate?: string; vehicleId?: string; customerName?: string }
  ): LeasedOutTicketDetailsRow[] {
    this.requireSession(token, "vehicles.view");
    return this.leasedOut.listLeasedOutTickets(filters);
  }

  public createLeasedOutTicket(
    token: string,
    input: CreateLeasedOutTicketInput
  ): ReturnType<LeasedOutRepository["createLeasedOutTicket"]> {
    const session = this.requireSession(token, "vehicles.edit");
    const parsed = createLeasedOutTicketSchema.parse(input);
    this.assertNotBackdated(session, parsed.ticketDate, "لا يمكن إنشاء إيصال تأجير بتاريخ سابق لغير مدير النظام.");
    const vehicle = this.catalog.getVehicleOrThrow(parsed.vehicleId);
    if (vehicle.status !== "ACTIVE") {
      throw new AppError("VEHICLE_NOT_ACTIVE", "لا يمكن تسجيل تشغيل لآلية معطلة.", 400);
    }
    if (vehicle.ownership !== "owned") {
      throw new AppError("VEHICLE_NOT_OWNED", "تأجير الآليات للغير متاح للآليات المملوكة للشركة فقط.", 400);
    }

    return this.context.sqlite.transaction(() => {
      const row = this.leasedOut.createLeasedOutTicket(parsed, session.id);
      this.auditAction(session, "leased_out.create", "leased_out_tickets", row.id, this.withHistoricalOverride(session, row.ticketDate, {
        ticketNo: row.ticketNo,
        vehicleId: row.vehicleId,
        customerName: row.customerName,
        deliveredQuantityM3: row.deliveredQuantityM3,
        fuelConsumedLiters: row.fuelConsumedLiters
      }));
      return row;
    })();
  }

  public deleteLeasedOutTicket(token: string, id: string, reason: string): boolean {
    const session = this.requireSession(token, "vehicles.edit");
    const deletionReason = this.normalizeDeletionReason(reason);
    return this.context.sqlite.transaction(() => {
      const ticket = this.leasedOut.getLeasedOutTicket(id);
      if (!ticket) {
        throw new AppError("LEASED_OUT_TICKET_NOT_FOUND", "إيصال التأجير غير موجود.", 404);
      }
      this.assertCanDeleteDatedRecord(
        session,
        ticket.ticketDate,
        "لا يمكنك حذف إيصال التأجير لأنه ليس من إيصالات اليوم.\nالبيانات التاريخية لا يمكن حذفها إلا بواسطة مدير النظام."
      );
      const deleted = this.leasedOut.deleteLeasedOutTicket(id);
      const vehicle = this.catalog.getVehicleOrThrow(ticket.vehicleId);
      this.auditAction(session, "leased_out.delete", "leased_out_tickets", id, this.withHistoricalOverride(session, ticket.ticketDate, this.deletionMetadata(session, deletionReason, `إيصال التأجير رقم ${ticket.ticketNo}`, {
        deletedSnapshot: {
          ticket,
          vehicle
        }
      })));
      return deleted;
    })();
  }
}

function summarizeRentedVehicleOwners(rows: RentalVehicleReportRow[]): RentalReportResult["vehicleOwners"] {
  const summaries = new Map<string, RentalReportResult["vehicleOwners"][number]>();

  for (const row of rows) {
    const ownerName = row.rentalOwnerName?.trim() || "غير محدد";
    const current = summaries.get(ownerName) ?? {
      ownerName,
      tripCount: 0,
      deliveredQuantityM3: 0,
      distanceKm: 0
    };
    current.tripCount += 1;
    current.deliveredQuantityM3 += row.deliveredQuantityM3;
    current.distanceKm += row.ticketDistanceSnapshotKm;
    summaries.set(ownerName, current);
  }

  return Array.from(summaries.values()).sort((a, b) => b.deliveredQuantityM3 - a.deliveredQuantityM3);
}

export interface LanDeviceContext {
  deviceId: string;
  deviceName: string;
  ip: string;
  clientVersion: string | null;
  protocolVersion: number | null;
}

function generatePairingCode(): string {
  const first = randomInt(100, 999);
  const second = randomInt(100, 999);
  return `${first}-${second}`;
}

function normalizeReportPaging(filters: { page?: number; pageSize?: number }): { pageSize: number; offset: number } {
  const pageSize = Math.min(1000, Math.max(10, Math.trunc(Number(filters.pageSize) || 100)));
  const page = Math.max(0, Math.trunc(Number(filters.page) || 0));
  return { pageSize, offset: page * pageSize };
}

function normalizeNumericSearch(value: string | undefined): string | undefined {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length > 0 ? digits.slice(0, 12) : undefined;
}


function hashDeviceToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type { PrintOrientation, PrintPaperSize };
