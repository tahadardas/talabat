import { compareSync, hashSync } from "bcryptjs";
import jwt, { type JwtPayload } from "jsonwebtoken";
import {
  assertOrderEditable,
  assertTicketEditable,
  buildAccountantReport,
  buildOilChangeReport,
  createConcreteGradeSchema,
  createCustomerSchema,
  createDelegateSchema,
  createDeliveryTicketSchema,
  createDriverSchema,
  createOrderSchema,
  createProjectSchema,
  createPumpTypeSchema,
  createCastElementSchema,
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
   type AuthenticatedUser,
   type ConcreteGradeForRules,
   type CreateDeliveryTicketInput,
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
  OrderRepository,
  ReportRepository,
  SearchRepository,
  SettingsRepository,
  LeasedOutRepository,
  type CreateLeasedOutTicketInput,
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
  type OrderDetails,
  type OrderListFilters,
  type OrderListRow,
  type PrintTemplateInput,
  type PumpReportFilters,
  type PumpReportRow,
  type RentalReportFilters,
  type RentalPumpReportRow,
  type RentalVehicleReportRow,
  type UserWithRole,
  type VehicleReportFilters,
  type VehicleReportRow
} from "@ready-mix/db";
import { AppError, todayIsoDate } from "@ready-mix/shared";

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
  orders: AccountantReportRow[];
  totals: {
    deliveredQuantityM3: number;
    cementConsumptionKg: number;
    cementPurchasesQuantityKg: number;
  };
  cementMovements: CementMovementReportRow[];
  cementPurchases: CementPurchaseReportRow[];
  cementBalanceKg: number;
}

export interface AccountantReportFilterData {
  customers: ReturnType<CatalogRepository["listCustomers"]>;
  projects: ReturnType<CatalogRepository["listProjects"]>;
  pumpTypes: ReturnType<CatalogRepository["listPumpTypes"]>;
  concreteGrades: ReturnType<CatalogRepository["listConcreteGrades"]>;
  mixtures: ReturnType<CatalogRepository["listMixtures"]>;
}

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
}

export class AppService {
  private readonly auth: AuthRepository;
  private readonly audit: AuditRepository;
  private readonly catalog: CatalogRepository;
  private readonly cement: CementRepository;
  private readonly maintenance: MaintenanceRepository;
  private readonly orders: OrderRepository;
  private readonly reports: ReportRepository;
  private readonly settings: SettingsRepository;
  private readonly imports: ImportRepository;
  private readonly search: SearchRepository;
  private readonly leasedOut: LeasedOutRepository;

  public constructor(
    private readonly context: DatabaseContext,
    private readonly jwtSecret: string
  ) {
    this.auth = new AuthRepository(context.db);
    this.audit = new AuditRepository(context.db);
    this.catalog = new CatalogRepository(context.db);
    this.cement = new CementRepository(context.db, context.sqlite);
    this.maintenance = new MaintenanceRepository(context.db, context.sqlite);
    this.orders = new OrderRepository(context.db, context.sqlite);
    this.reports = new ReportRepository(context.sqlite);
    this.settings = new SettingsRepository(context.db);
    this.imports = new ImportRepository(context.db);
    this.search = new SearchRepository(context.db, context.sqlite);
    this.leasedOut = new LeasedOutRepository(context.db, context.sqlite);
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
      permissions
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

  public currentUser(token: string): AuthenticatedUser {
    return this.authenticate(token);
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
    return row;
  }

  public updateCustomer(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateCustomer"]> {
    const session = this.requireSession(token, "orders.edit");
    const parsed = createCustomerSchema.partial().parse(input);
    const row = this.catalog.updateCustomer(id, parsed);
    this.auditAction(session, "customers.update", "customers", id, parsed);
    return row;
  }

   public disableCustomer(token: string, id: string): ReturnType<CatalogRepository["disableCustomer"]> {
     const session = this.requireSession(token, "orders.delete");
     const row = this.catalog.disableCustomer(id);
     this.auditAction(session, "customers.disable", "customers", id, {});
     return row;
   }

   public deleteCustomer(token: string, id: string): void {
     const session = this.requireSession(token, "orders.delete");
     this.catalog.deleteCustomer(id);
     this.auditAction(session, "customers.delete", "customers", id, {});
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
    return row;
  }

  public updateProject(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateProject"]> {
    const session = this.requireSession(token, "orders.edit");
    const parsed = createProjectSchema.partial().parse(input);
    const row = this.catalog.updateProject(id, parsed);
    this.auditAction(session, "projects.update", "projects", id, parsed);
    return row;
  }

   public disableProject(token: string, id: string): ReturnType<CatalogRepository["disableProject"]> {
     const session = this.requireSession(token, "orders.delete");
     const row = this.catalog.disableProject(id);
     this.auditAction(session, "projects.disable", "projects", id, {});
     return row;
   }

   public deleteProject(token: string, id: string): void {
     const session = this.requireSession(token, "orders.delete");
     this.catalog.deleteProject(id);
     this.auditAction(session, "projects.delete", "projects", id, {});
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
    return row;
  }

  public updateDriver(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateDriver"]> {
    const session = this.requireSession(token, "vehicles.edit");
    const parsed = createDriverSchema.partial().parse(input);
    const row = this.catalog.updateDriver(id, parsed);
    this.auditAction(session, "drivers.update", "drivers", id, parsed);
    return row;
  }

   public disableDriver(token: string, id: string): ReturnType<CatalogRepository["disableDriver"]> {
     const session = this.requireSession(token, "vehicles.edit");
     const row = this.catalog.disableDriver(id);
     this.auditAction(session, "drivers.disable", "drivers", id, {});
     return row;
   }

   public deleteDriver(token: string, id: string): void {
     const session = this.requireSession(token, "vehicles.edit");
     this.catalog.deleteDriver(id);
     this.auditAction(session, "drivers.delete", "drivers", id, {});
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
    return row;
  }

  public updateVehicle(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateVehicle"]> {
    const session = this.requireSession(token, "vehicles.edit");
    const parsed = createVehicleSchema.partial().parse(input);
    const row = this.catalog.updateVehicle(id, parsed);
    this.auditAction(session, "vehicles.update", "vehicles", id, parsed);
    return row;
  }

   public disableVehicle(token: string, id: string): ReturnType<CatalogRepository["disableVehicle"]> {
     const session = this.requireSession(token, "vehicles.edit");
     const row = this.catalog.disableVehicle(id);
     this.auditAction(session, "vehicles.disable", "vehicles", id, {});
     return row;
   }

   public deleteVehicle(token: string, id: string): void {
     const session = this.requireSession(token, "vehicles.edit");
     this.catalog.deleteVehicle(id);
     this.auditAction(session, "vehicles.delete", "vehicles", id, {});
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
    return row;
  }

  public updateConcreteGrade(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateConcreteGrade"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createConcreteGradeSchema.partial().parse(input);
    const row = this.catalog.updateConcreteGrade(id, parsed);
    this.auditAction(session, "concrete_grades.update", "concrete_grades", id, parsed);
    return row;
  }

   public disableConcreteGrade(token: string, id: string): ReturnType<CatalogRepository["disableConcreteGrade"]> {
     const session = this.requireSession(token, "settings.edit");
     const row = this.catalog.disableConcreteGrade(id);
     this.auditAction(session, "concrete_grades.disable", "concrete_grades", id, {});
     return row;
   }

   public deleteConcreteGrade(token: string, id: string): void {
     const session = this.requireSession(token, "settings.edit");
     this.catalog.deleteConcreteGrade(id);
     this.auditAction(session, "concrete_grades.delete", "concrete_grades", id, {});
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
    return row;
  }

  public updateMixture(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateMixture"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createMixtureSchema.partial().parse(input);
    const row = this.catalog.updateMixture(id, parsed);
    this.auditAction(session, "mixtures.update", "mixtures", id, parsed);
    return row;
  }

   public disableMixture(token: string, id: string): ReturnType<CatalogRepository["disableMixture"]> {
     const session = this.requireSession(token, "settings.edit");
     const row = this.catalog.disableMixture(id);
     this.auditAction(session, "mixtures.disable", "mixtures", id, {});
     return row;
   }

   public deleteMixture(token: string, id: string): void {
     const session = this.requireSession(token, "settings.edit");
     this.catalog.deleteMixture(id);
     this.auditAction(session, "mixtures.delete", "mixtures", id, {});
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
    return row;
  }

  public updatePumpType(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updatePumpType"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createPumpTypeSchema.partial().parse(input);
    const row = this.catalog.updatePumpType(id, parsed);
    this.auditAction(session, "pump_types.update", "pump_types", id, parsed);
    return row;
  }

  public disablePumpType(token: string, id: string): ReturnType<CatalogRepository["disablePumpType"]> {
    const session = this.requireSession(token, "settings.edit");
    const row = this.catalog.disablePumpType(id);
    this.auditAction(session, "pump_types.disable", "pump_types", id, {});
    return row;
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
    return row;
  }

  public updateDelegate(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateDelegate"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createDelegateSchema.partial().parse(input);
    const row = this.catalog.updateDelegate(id, parsed);
    this.auditAction(session, "delegates.update", "delegates", id, parsed);
    return row;
  }

  public disableDelegate(token: string, id: string): ReturnType<CatalogRepository["disableDelegate"]> {
    const session = this.requireSession(token, "settings.edit");
    const row = this.catalog.disableDelegate(id);
    this.auditAction(session, "delegates.disable", "delegates", id, {});
    return row;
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
    return row;
  }

  public updateCastElement(token: string, id: string, input: unknown): ReturnType<CatalogRepository["updateCastElement"]> {
    const session = this.requireSession(token, "settings.edit");
    const parsed = createCastElementSchema.partial().parse(input);
    const row = this.catalog.updateCastElement(id, parsed);
    this.auditAction(session, "cast_elements.update", "cast_elements", id, parsed);
    return row;
  }

  public disableCastElement(token: string, id: string): ReturnType<CatalogRepository["disableCastElement"]> {
    const session = this.requireSession(token, "settings.edit");
    const row = this.catalog.disableCastElement(id);
    this.auditAction(session, "cast_elements.disable", "cast_elements", id, {});
    return row;
  }

  public listOrders(token: string, filters: OrderListFilters): OrderListRow[] {
    this.requireSession(token, "orders.view");
    return this.orders.listOrders(filters);
  }

  public ordersDaySummary(token: string, orderDate: string): OrdersDaySummaryResult {
    this.requireSession(token, "orders.view");
    return {
      ...this.orders.daySummary(orderDate),
      cementBalanceKg: this.cement.balanceKg()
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

      this.auditAction(session, "orders.create", "orders", row.id, { orderNo });
      return row;
    })();
  }

  public updateOrder(token: string, orderId: string, input: unknown): ReturnType<OrderRepository["updateOrder"]> {
    const session = this.requireSession(token, "orders.edit");
    const order = this.orders.getOrder(orderId);
    if (!order) {
      throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
    }
    assertOrderEditable(this.toOrderForRules(order), hasPermission(session.permissions, "orders.edit_posted"));
    const parsed = orderFieldsSchema.partial().parse(input);
    const row = this.orders.updateOrder(orderId, parsed, session.id);
    this.auditAction(session, "orders.update", "orders", orderId, parsed);
    return row;
  }

  public createTicket(token: string, input: unknown): ReturnType<OrderRepository["createTicket"]> {
    const session = this.requireSession(token, "tickets.create");
    const parsed = createDeliveryTicketSchema.parse(input);
    return this.context.sqlite.transaction(() => {
      const order = this.orders.getOrder(parsed.orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
      }
      const snapshot = createTicketSnapshot(this.toOrderForRules(order));
      const ticketNo = this.settings.allocateCounter("TICKET");
      const row = this.orders.createTicket(ticketNo, parsed, snapshot.ticketDistanceSnapshotKm, session.id);
      
      // Track usage
      this.catalog.incrementVehicleUsage(row.vehicleId);
      this.catalog.incrementDriverUsage(row.driverId);

      this.auditAction(session, "tickets.create", "delivery_tickets", row.id, {
        ticketNo,
        orderId: parsed.orderId,
        distanceSnapshotKm: snapshot.ticketDistanceSnapshotKm
      });
      return row;
    })();
  }

  public cancelTicket(token: string, ticketId: string): ReturnType<OrderRepository["cancelTicket"]> {
    const session = this.requireSession(token, "tickets.cancel");
    const ticket = this.orders.getTicketDetails(ticketId);
    const order = this.orders.getOrder(ticket.orderId);
    if (!order) {
      throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
    }
    assertTicketEditable(this.toOrderForRules(order));
    const row = this.orders.cancelTicket(ticketId, session.id);
    this.auditAction(session, "tickets.cancel", "delivery_tickets", ticketId, {});
    return row;
  }

  public updateTicket(token: string, ticketId: string, input: Partial<Omit<CreateDeliveryTicketInput, "orderId">>): ReturnType<OrderRepository["updateTicket"]> {
    const session = this.requireSession(token, "tickets.edit");
    const ticket = this.orders.getTicketDetails(ticketId);
    if (ticket.status !== "ACTIVE") {
      throw new AppError("TICKET_NOT_ACTIVE", "لا يمكن تعديل إيصال ملغى.", 400);
    }
    const order = this.orders.getOrder(ticket.orderId);
    if (!order) {
      throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
    }
    assertTicketEditable(this.toOrderForRules(order));
    const parsed = createDeliveryTicketSchema.omit({ orderId: true }).partial().parse(input);
    const row = this.orders.updateTicket(ticketId, parsed, session.id);
    this.auditAction(session, "tickets.update", "delivery_tickets", ticketId, parsed);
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

  public deleteOrder(token: string, orderId: string): boolean {
    const session = this.requireSession(token, "orders.delete");
    return this.context.sqlite.transaction(() => {
      const order = this.orders.getOrder(orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
      }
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
      const detachedCementMovements = this.orders.deleteOrder(orderId);
      this.auditAction(session, "orders.delete", "orders", orderId, { orderNo: order.orderNo, detachedCementMovements });
      return true;
    })();
  }

  public deleteTicket(token: string, ticketId: string): boolean {
    const session = this.requireSession(token, "tickets.cancel");
    return this.context.sqlite.transaction(() => {
      const ticket = this.orders.getTicketDetails(ticketId);
      if (!ticket) {
        throw new AppError("TICKET_NOT_FOUND", "الإيصال غير موجود.", 404);
      }
      const order = this.orders.getOrder(ticket.orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية المرتبطة بالإيصال غير موجودة.", 404);
      }
      if (order.postingStatus === "POSTED") {
        throw new AppError("ORDER_POSTED", "لا يمكن حذف الإيصال لأن طلبيته مرحلة. قم بإلغاء الترحيل أولاً إذا كان لديك صلاحية.", 400);
      }
      this.orders.deleteTicket(ticketId);
      this.auditAction(session, "tickets.delete", "delivery_tickets", ticketId, { ticketNo: ticket.ticketNo });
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
         occurredAt: todayIsoDate(),
         direction: result.movement.direction,
         movementType: result.movement.movementType,
         quantityKg: result.movement.quantityKg,
         orderId,
         notes: result.movement.notes ?? "",
         createdBy: session.id
       });
       this.orders.updatePostingStatus(orderId, "POSTED", session.id);
       this.auditAction(session, "orders.post", "orders", orderId, result);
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

  public unpostOrder(token: string, orderId: string, reason: string): OrderDetails {
    const session = this.requireSession(token, "orders.unpost");
    return this.context.sqlite.transaction(() => {
      const order = this.orders.getOrder(orderId);
      if (!order) {
        throw new AppError("ORDER_NOT_FOUND", "الطلبية غير موجودة.", 404);
      }
      const currentConsumption = this.cement.originalOrderPostingConsumption(orderId);
      const reverseMovement = unpostOrder(this.toOrderForRules(order), currentConsumption, reason);
      this.cement.createMovement({
        occurredAt: todayIsoDate(),
        direction: reverseMovement.direction,
        movementType: reverseMovement.movementType,
        quantityKg: reverseMovement.quantityKg,
        orderId,
        notes: reverseMovement.notes ?? "",
        createdBy: session.id
      });
      this.orders.updatePostingStatus(orderId, "UNPOSTED", session.id, { unpostReason: reason });
      this.auditAction(session, "orders.unpost", "orders", orderId, { reason, currentConsumption });
      return this.orders.getOrderDetails(orderId);
    })();
  }

  public previewTicket(token: string, ticketId: string): RenderedDocument {
    const session = this.requireSession(token, "tickets.view");
    return this.renderTicketDocument(ticketId, session, false);
  }

  public printTicket(token: string, ticketId: string): RenderedDocument {
    const session = this.authenticate(token);
    return this.context.sqlite.transaction(() => {
      const ticket = this.orders.getTicketDetails(ticketId);
      const printState = markTicketPrinted(ticket, session.permissions);
      this.orders.updateTicketPrint(ticketId, printState.printCount, printState.printStatus, session.id);
      this.auditAction(session, "tickets.print", "delivery_tickets", ticketId, printState);
      return this.renderTicketDocument(ticketId, session, true);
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
    this.requireSession(token, "reports.view");
    const normalizedFilters = this.normalizeAccountantReportFilters(filters);
    const rows = this.reports.accountantOrders(normalizedFilters);
    const fromDate = normalizedFilters.fromDate ?? todayIsoDate();
    const toDate = normalizedFilters.toDate ?? fromDate;
    const domainReport = buildAccountantReport(rows, fromDate, toDate);
    const postedOrderIds = new Set(domainReport.orders.map((order) => order.id));
    const cementPurchases = this.reports.cementPurchases(fromDate, toDate);
    const settings = this.settings.getCompanySettings();
    return {
      companyNameAr: settings?.companyNameAr ?? "شركة الغضب للبيتون المجبول ومواد البناء",
      companyNameEn: settings?.companyNameEn ?? "Al Ghadab Ready-Mix Concrete & Building Materials",
      orders: rows.filter((row) => postedOrderIds.has(row.id)),
      totals: {
        ...domainReport.totals,
        cementPurchasesQuantityKg: cementPurchases.reduce((sum, purchase) => sum + purchase.quantityKg, 0)
      },
      cementMovements: this.reports.cementMovements(fromDate, toDate),
      cementPurchases,
      cementBalanceKg: this.reports.cementBalanceKg()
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

  public listUsers(token: string): UserWithRole[] {
    this.requireSession(token, "users.view");
    return this.auth.listUsers();
  }

  public createUser(token: string, input: { username: string; password: string; displayName: string; roleId: string }): ReturnType<AuthRepository["createUser"]> {
    const session = this.requireSession(token, "users.create");
    const user = this.auth.createUser({
      username: input.username,
      passwordHash: hashSync(input.password, 12),
      displayName: input.displayName,
      roleId: input.roleId
    });
    this.auditAction(session, "users.create", "users", user.id, { username: user.username, roleId: user.roleId });
    return user;
  }

  public listRoles(token: string): ReturnType<AuthRepository["listRoles"]> {
    this.requireSession(token, "users.view");
    return this.auth.listRoles();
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
    const session = this.requireSession(token, "roles.manage");
    this.auth.setRolePermissions(roleId, codes);
    this.auditAction(session, "roles.permissions.update", "roles", roleId, { codes });
  }

  public listAuditLogs(token: string): ReturnType<AuditRepository["list"]> {
    this.requireSession(token, "users.view");
    return this.audit.list();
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

  private renderTicketDocument(ticketId: string, session: AuthenticatedUser, afterPrint: boolean): RenderedDocument {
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
    const printedCount = afterPrint ? ticket.printCount : ticket.printCount;

      const body = renderTemplate(template.version.htmlContent, {
        company_name_ar: settings.companyNameAr,
        company_name_en: settings.companyNameEn,
        company_logo: settings.logoPath || "الشعار",
        company_phone: settings.phone || "0952544454",
        company_mobile: settings.mobile || "0987080333",
        company_address: settings.address || "ريف دمشق - عدرا الصناعية",
        logo_height: template.template.logoHeight || 12,
        order_no: details.order.orderNo,
        ticket_no: ticket.ticketNo,
        ticket_date: ticket.ticketDate,
        departure_time: ticket.departureTime,
        customer_name: details.customerName,
        project_name: details.projectName,
        area: details.projectArea,
        address: details.projectAddress,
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
        reprint_label: ticket.printCount > 1 ? "إعادة طباعة" : ""
      });

    return {
      html: `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>${template.version.cssContent}</style></head><body>${body}</body></html>`,
      fileName: `ticket-${ticket.ticketNo}.html`,
      paperSize: template.template.paperSize,
      orientation: template.template.orientation,
      marginMm: template.template.marginMm
    };
  }

  private authenticate(token: string): AuthenticatedUser {
    try {
      const decoded = jwt.verify(token, this.jwtSecret);
      if (typeof decoded === "string" || typeof decoded.sub !== "string") {
        throw new AppError("INVALID_TOKEN", "جلسة الدخول غير صالحة.", 401);
      }

      const user = this.auth.findUserById(decoded.sub);
      if (!user || !user.isActive) {
        throw new AppError("INVALID_TOKEN", "جلسة الدخول غير صالحة.", 401);
      }

      return {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        roleId: user.roleId,
        permissions: this.auth.listPermissionCodesForRole(user.roleId)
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
  ): Promise<void> {
    const session = this.requireSession(token, "settings.edit");
    await this.imports.executeImport(batchId, data, options);
    this.auditAction(session, "LEGACY_IMPORT_COMPLETED", "import_batches", batchId, {
      ordersCount: data.orders.length,
      ticketsCount: data.tickets.length,
      options
    });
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
  ): any {
    const user = this.requireSession(token, "vehicles.view");
    return this.leasedOut.createLeasedOutTicket(input, user.id);
  }

  public deleteLeasedOutTicket(token: string, id: string): void {
    this.requireSession(token, "vehicles.view");
    this.leasedOut.deleteLeasedOutTicket(id);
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

export type { PrintOrientation, PrintPaperSize };
