export interface FleetVehicleRef {
  id: string;
  vehicleNo: string;
  plateNo: string;
  type: string;
}

// ---------------------------------------------------------------------------
// Fuel
// ---------------------------------------------------------------------------

export interface FleetFuelEntryForReport {
  vehicleId: string;
  fuelDate: string;
  ticketDistanceKm: number;
  manualDistanceKm: number;
  /** Effective distance used for efficiency: ticket distance × trip factor + manual distance. */
  distanceKm: number;
  litersFilled: number;
  totalCost: number;
}

export interface FleetFuelTotals {
  entryCount: number;
  entriesWithDistance: number;
  coveragePercent: number | null;
  totalTicketDistanceKm: number;
  totalManualDistanceKm: number;
  totalDistanceKm: number;
  totalLiters: number;
  totalCost: number;
  litersPer100Km: number | null;
  costPerKm: number | null;
}

export interface FleetFuelVehicleSummary extends FleetVehicleRef, FleetFuelTotals {
  consumptionRank: number | null;
}

export interface FleetFuelTypeSummary extends FleetFuelTotals {
  vehicleType: string;
  vehicleCount: number;
  activeVehicleCount: number;
}

export interface FleetFuelMonthSummary extends FleetFuelTotals {
  month: string;
}

export interface FleetFuelYearSummary extends FleetFuelTotals {
  year: string;
}

export interface FleetFuelComparisonReport {
  totals: FleetFuelTotals & { vehicleCount: number; activeVehicleCount: number };
  byVehicle: FleetFuelVehicleSummary[];
  byType: FleetFuelTypeSummary[];
  byMonth: FleetFuelMonthSummary[];
  byYear: FleetFuelYearSummary[];
}

// ---------------------------------------------------------------------------
// Cost report
// ---------------------------------------------------------------------------

export interface FleetCostReportFilters {
  fromDate: string;
  toDate: string;
  vehicleType: string;
}

export interface FleetCostPeriodSummary {
  key: string;
  fuelCost: number;
  maintenanceCost: number;
  partsCost: number;
  totalCost: number;
}

export interface FleetCostVehicleSummary extends FleetVehicleRef {
  fuelCost: number;
  maintenanceCost: number;
  partsCost: number;
  totalCost: number;
  maintenanceCount: number;
  partsCount: number;
  fuelEntryCount: number;
  totalDistanceKm: number;
  litersFilled: number;
  litersPer100Km: number | null;
  costPerKm: number | null;
}

export interface FleetCostTypeSummary {
  vehicleType: string;
  vehicleCount: number;
  fuelCost: number;
  maintenanceCost: number;
  partsCost: number;
  totalCost: number;
  totalDistanceKm: number;
  litersFilled: number;
  litersPer100Km: number | null;
  costPerKm: number | null;
}

export interface FleetCostReport {
  fromDate: string;
  toDate: string;
  totals: {
    vehicleCount: number;
    fuelCost: number;
    maintenanceCost: number;
    partsCost: number;
    totalCost: number;
    totalDistanceKm: number;
    litersFilled: number;
    litersPer100Km: number | null;
    costPerKm: number | null;
  };
  byVehicle: FleetCostVehicleSummary[];
  byType: FleetCostTypeSummary[];
  byMonth: FleetCostPeriodSummary[];
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

export type FleetAlertSeverity = "INFO" | "WARNING" | "CRITICAL";

export type FleetAlertKind =
  | "MAINTENANCE_DUE_DATE"
  | "MAINTENANCE_DUE_ODOMETER"
  | "MAINTENANCE_OVERDUE"
  | "WARRANTY_EXPIRING";

export interface FleetAlert {
  id: string;
  kind: FleetAlertKind;
  severity: FleetAlertSeverity;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  recordType: "MAINTENANCE" | "PART";
  recordId: string;
  title: string;
  dueDate: string | null;
  dueOdometerKm: number | null;
  latestOdometerKm: number | null;
  daysRemaining: number | null;
  kmRemaining: number | null;
}

// ---------------------------------------------------------------------------
// Odometer
// ---------------------------------------------------------------------------

export type FleetOdometerSource = "MANUAL" | "MAINTENANCE" | "PART" | "FUEL";

export interface FleetOdometerReading {
  id: string;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  readingDate: string;
  odometerKm: number;
  source: string;
  notes: string;
  status: string;
  createdAt: string;
}

export interface FleetLatestOdometer {
  vehicleId: string;
  latestOdometerKm: number | null;
  latestReadingDate: string | null;
  source: string | null;
}

// ---------------------------------------------------------------------------
// Attachments & settings
// ---------------------------------------------------------------------------

export type FleetAttachmentEntity = "MAINTENANCE" | "PART";

export interface FleetAttachmentMeta {
  id: string;
  vehicleId: string;
  entityType: string;
  entityId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface FleetAttachment extends FleetAttachmentMeta {
  dataBase64: string;
}

export interface FleetSettings {
  tripDistanceFactor: number;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Vehicle overview
// ---------------------------------------------------------------------------

export interface FleetVehicleOverview {
  vehicle: FleetVehicleRef;
  latestOdometerKm: number | null;
  latestReadingDate: string | null;
  installedParts: number;
  activeAlerts: number;
  lastMaintenanceAt: string | null;
  lastFuelDate: string | null;
  fuelCost: number;
  maintenanceCost: number;
  partsCost: number;
}
