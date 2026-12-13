import type { PermissionCode } from "@ready-mix/domain";

export type RuntimeMode = "UNSET" | "LOCAL" | "SERVER" | "CLIENT";

export interface RuntimeConfig {
  mode: RuntimeMode;
  serverPort: number;
  remoteUrl: string;
  serverId?: string;
  serverName?: string;
  recoveryKey?: string;
}

export interface LanServerStatus {
  running: boolean;
  host: string;
  port: number;
  ips: string[];
  url: string;
  message: string;
}

export interface RuntimeState {
  config: RuntimeConfig;
  server: LanServerStatus;
}

export interface UserSession {
  id: string;
  username: string;
  displayName: string;
  roleId: string;
  roleName: string;
  permissions: PermissionCode[];
  mustChangePassword?: boolean;
}

export interface LoginResult {
  token: string;
  user: UserSession;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  taxNumber: string;
  status: string;
}

export interface Project {
  id: string;
  customerId: string;
  customerName: string;
  name: string;
  area: string;
  address: string;
  status: string;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  licenseNo: string;
  status: string;
}

export interface Vehicle {
  id: string;
  vehicleNo: string;
  plateNo: string;
  modelName: string;
  type: string;
  typeLabel: string;
  ownership: string;
  ownershipLabel: string;
  rentalOwnerName: string;
  rentalStartDate: string;
  rentalEndDate: string;
  defaultDriverId: string | null;
  defaultDriverName: string | null;
  pumpTypeId?: string | null;
  pumpTypeName?: string | null;
  status: string;
}

export interface ConcreteGrade {
  id: string;
  name: string;
  cementKgPerM3: number;
  status: string;
}

export interface Mixture {
  id: string;
  name: string;
  cementKgPerM3: number;
  status: string;
}

export interface PumpType {
  id: string;
  name: string;
  status: string;
}

export interface Delegate {
  id: string;
  name: string;
  phone: string;
  status: string;
}

export interface CastElement {
  id: string;
  name: string;
  status: string;
}

export interface OrderListRow {
  id: string;
  orderNo: number;
  orderDate: string;
  customerId: string;
  customerName: string;
  projectId: string;
  projectName: string;
  concreteGradeName: string;
  requestedQuantityM3: number;
  deliveredQuantityM3: number;
  remainingQuantityM3: number;
  distanceKm: number;
  pumpType: string;
  postingStatus: string;
}

export interface DeliveryTicket {
  id: string;
  ticketNo: number;
  orderId: string;
  ticketDate: string;
  departureTime: string;
  vehicleId: string;
  vehicleOwnership: string;
  driverId: string;
  deliveredQuantityM3: number;
  ticketDistanceSnapshotKm: number;
  status: string;
  printStatus: string;
  printCount: number;
  vehicleNo: string;
  plateNo: string;
  driverName: string;
}

export interface OrderDetails {
  order: {
    id: string;
    orderNo: number;
    orderDate: string;
    customerId: string;
    projectId: string;
    concreteGradeId: string | null;
    mixtureId: string | null;
    requestedQuantityM3: number;
    distanceKm: number;
    pumpType: string;
    pumpTypeId: string | null;
    pumpOwnership: string;
    delegateId: string | null;
    castElementId: string | null;
    postingStatus: string;
  };
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  projectName: string;
  projectArea: string;
  projectAddress: string;
  concreteGrade?: ConcreteGrade;
  mixture?: Mixture;
  tickets: DeliveryTicket[];
  deliveredQuantityM3: number;
  remainingQuantityM3: number;
  cementConsumptionKg: number;
  delegateName?: string;
  castElementName?: string;
}

export interface BootstrapData {
  customers: Customer[];
  projects: Project[];
  vehicles: Vehicle[];
  drivers: Driver[];
  concreteGrades: ConcreteGrade[];
  mixtures: Mixture[];
  pumpTypes: PumpType[];
  delegates: Delegate[];
  castElements: CastElement[];
  settings?: CompanySettings;
}

export interface CompanySettings {
  id: string;
  companyNameAr: string;
  companyNameEn: string;
  logoPath: string;
  phone: string;
  mobile: string;
  address: string;
  defaultPaperSize: string;
  defaultOrientation: string;
  defaultMarginMm: number;
  oilChangeWarningKm: number;
  oilChangeDueKm: number;
}

export interface DashboardSummary {
  todayOrdersCount: number;
  todayDeliveredQuantityM3: number;
  todayCementOutKg: number;
  cementBalanceKg: number;
  oilAttentionCount: number;
  unpostedOrdersCount: number;
  unprintedTicketsCount: number;
  castingTrend?: Array<{ date: string; quantityM3: number; ticketCount: number }>;
  cementTrend?: Array<{ date: string; consumptionKg: number; purchasesKg: number }>;
  gradeDistribution?: Array<{ gradeName: string; quantityM3: number }>;
  vehicleStatus?: {
    good: number;
    warning: number;
    due: number;
    total: number;
  };
}

export interface OrdersDaySummary {
  orderCount: number;
  ticketCount: number;
  totalRequestedQuantityM3: number;
  totalDeliveredQuantityM3: number;
  totalCementConsumptionKg: number;
  cementBalanceKg: number;
  serverToday: string;
}

export interface CementMovement {
  id: string;
  occurredAt: string;
  direction: string;
  movementType: string;
  quantityKg: number;
  notes: string;
}

export interface CementPurchase {
  id: string;
  supplierName: string;
  purchaseDate: string;
  quantityKg: number;
  unitPrice: number;
  notes: string;
}

export interface AccountantOrderRow {
  id: string;
  orderNo: number;
  orderDate: string;
  postingStatus: string;
  requestedQuantityM3: number;
  deliveredQuantityM3: number;
  cementConsumptionKg: number;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  projectName: string;
  projectArea: string;
  projectAddress: string;
  pumpType: string;
  concreteGradeName: string;
  delegateName: string;
}

export interface CementPurchaseReportRow {
  id: string;
  invoiceNo: string;
  purchaseDate: string;
  quantityKg: number;
  supplierName: string;
}

export interface AccountantReport {
  companyNameAr: string;
  companyNameEn: string;
  companyLogo: string;
  orders: AccountantOrderRow[];
  totals: {
    deliveredQuantityM3: number;
    cementConsumptionKg: number;
    cementPurchasesQuantityKg: number;
  };
  cementMovements: CementMovement[];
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

export interface VehicleReportRow {
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  modelName: string;
  driverId: string;
  driverName: string;
  orderId: string;
  orderNo: number;
  ticketId: string;
  ticketNo: number;
  ticketDate: string;
  departureTime: string;
  customerId: string;
  customerName: string;
  projectId: string;
  projectName: string;
  projectArea: string;
  concreteGradeName: string;
  deliveredQuantityM3: number;
  ticketDistanceSnapshotKm: number;
  orderStatus: string;
  ticketStatus: string;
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

export interface VehicleReport {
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

export interface OrdersReportRow {
  id: string;
  orderNo: number;
  orderDate: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  projectName: string;
  projectArea: string;
  materialName: string;
  requestedQuantityM3: number;
  deliveredQuantityM3: number;
  activeTicketCount: number;
  pumpType: string;
  delegateName: string;
  postingStatus: string;
}

export interface OrdersReport {
  rows: OrdersReportRow[];
  totalCount: number;
  totals: {
    orderCount: number;
    ticketCount: number;
    deliveredQuantityM3: number;
    cementConsumptionKg: number;
  };
}

export interface TicketsReportRow {
  id: string;
  ticketNo: number;
  ticketDate: string;
  departureTime: string;
  orderId: string;
  orderNo: number;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  projectName: string;
  projectArea: string;
  materialName: string;
  vehicleNo: string;
  plateNo: string;
  vehicleOwnership: string;
  driverName: string;
  deliveredQuantityM3: number;
  distanceKm: number;
  ticketStatus: string;
  printStatus: string;
}

export interface TicketsReport {
  rows: TicketsReportRow[];
  totalCount: number;
  totals: {
    ticketCount: number;
    activeTicketCount: number;
    cancelledTicketCount: number;
    deliveredQuantityM3: number;
    totalDistanceKm: number;
  };
}

export interface PumpReportRow {
  orderId: string;
  orderDate: string;
  orderNo: number;
  customerId: string;
  customerName: string;
  projectId: string;
  projectName: string;
  projectArea: string;
  pumpTypeId: string | null;
  pumpTypeName: string;
  concreteGradeId: string | null;
  mixtureId: string | null;
  concreteGradeName: string;
  requestedQuantityM3: number;
  loadedQuantityM3: number;
  activeTicketCount: number;
  cementConsumptionKg: number;
  orderStatus: string;
}

export interface PumpReportSummaryRow {
  pumpTypeName: string;
  totalOrderCount: number;
  totalTicketCount: number;
  totalLoadedQuantityM3: number;
  totalCementConsumptionKg: number;
  percentageOfTotal: number;
}

export interface PumpReport {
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

export interface CementReportMovementRow {
  id: string;
  occurredAt: string;
  direction: string;
  movementType: string;
  quantityKg: number;
  orderId: string | null;
  orderNo: number | null;
  purchaseId: string | null;
  supplierName: string | null;
  customerName: string | null;
  projectName: string | null;
  notes: string;
}

export interface CementReport {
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

export interface EconomicFeasibilityMaterialRow {
  materialType: "GRADE" | "MIXTURE" | "UNKNOWN";
  materialName: string;
  ticketCount: number;
  totalM3: number;
  totalDistanceKm: number;
  cementKgPerM3: number;
  cementConsumptionKg: number;
  sellingPricePerM3: number;
  estimatedRevenue: number;
  aggregateM3: number;
  aggregateCost: number;
  directMaterialCost: number;
  directProfitBeforeSharedCosts: number;
}

export interface EconomicFeasibilityVehicleRow {
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  ticketCount: number;
  totalM3: number;
  totalDistanceKm: number;
  estimatedDieselLiters: number;
}

export interface EconomicFeasibilityReport {
  fromDate: string;
  toDate: string;
  note: string;
  totals: {
    totalM3: number;
    totalCementKg: number;
    cementStockMovementKg: number;
    cementCost: number;
    totalAggregateM3: number;
    aggregateCost: number;
    totalDistanceKm: number;
    dieselLiters: number;
    dieselCost: number;
    estimatedDieselLiters: number;
    estimatedDieselCost: number;
    actualFuelLiters: number;
    actualFuelCost: number;
    fuelSource: "ACTUAL" | "ESTIMATED";
    maintenanceCost: number;
    maintenanceCostSource: "ACTUAL" | "MANUAL";
    actualMaintenanceCost: number;
    actualPartsCost: number;
    laborCost: number;
    electricityCost: number;
    otherOverheads: number;
    totalCost: number;
    estimatedRevenue: number;
    averageSellingPricePerM3: number;
    estimatedProfit: number;
    costPerM3: number;
    profitPerM3: number;
    profitMarginPercent: number;
    maintenanceRecordsCount: number;
  };
  byMaterial: EconomicFeasibilityMaterialRow[];
  byVehicle: EconomicFeasibilityVehicleRow[];
}

export interface RentalVehicleReportRow {
  ticketId: string;
  ticketNo: number;
  ticketDate: string;
  departureTime: string;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  rentalOwnerName: string;
  rentalStartDate: string;
  rentalEndDate: string;
  driverName: string;
  orderNo: number;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  projectName: string;
  projectArea: string;
  deliveredQuantityM3: number;
  ticketDistanceSnapshotKm: number;
}

export interface RentalPumpReportRow {
  orderId: string;
  orderNo: number;
  orderDate: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  projectName: string;
  projectArea: string;
  pumpTypeName: string;
  requestedQuantityM3: number;
  loadedQuantityM3: number;
  activeTicketCount: number;
  orderStatus: string;
}

export interface RentalVehicleOwnerSummaryRow {
  ownerName: string;
  tripCount: number;
  deliveredQuantityM3: number;
  distanceKm: number;
}

export interface RentalReport {
  vehicles: RentalVehicleReportRow[];
  pumps: RentalPumpReportRow[];
  vehicleOwners: RentalVehicleOwnerSummaryRow[];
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

export interface OilReportRow {
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  lastOilChangeAt: string | null;
  distanceSinceLastOilChangeKm: number;
  status: string;
}

export interface PrintTemplate {
  id: string;
  code: string;
  name: string;
  documentType: string;
  paperSize: string;
  orientation: string;
  marginMm: number;
  logoHeight: number;
  isDefault: boolean;
  status: string;
}

export interface PrintTemplateVersion {
  id: string;
  templateId: string;
  versionNo: number;
  htmlContent: string;
  cssContent: string;
  createdAt: string;
}

export interface AppRole {
  id: string;
  name: string;
  description: string;
}

export interface AppPermission {
  id: string;
  code: PermissionCode;
  description: string;
}

export interface AppUser {
  id: string;
  username: string;
  displayName: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
}

export interface RenderedDocument {
  html: string;
  fileName: string;
  paperSize?: string;
  orientation?: string;
  marginMm?: number;
}

export interface GlobalSearchResult {
  id: string;
  entityType: string;
  entityId: string;
  title: string;
  subtitle: string;
  route: string;
  metadata: Record<string, unknown>;
  score: number;
}

export interface LeasedOutTicketDetailsRow {
  id: string;
  ticketNo: number;
  ticketDate: string;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  customerName: string;
  deliveredQuantityM3: number;
  fuelConsumedLiters: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}
