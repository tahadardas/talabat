import type { FleetFuelComparisonReport, FleetVehicleRef } from "@ready-mix/domain";

export type {
  FleetAlert,
  FleetAttachmentMeta,
  FleetCostReport,
  FleetFuelComparisonReport,
  FleetFuelMonthSummary,
  FleetFuelTotals,
  FleetFuelTypeSummary,
  FleetFuelVehicleSummary,
  FleetFuelYearSummary,
  FleetLatestOdometer,
  FleetOdometerReading,
  FleetSettings,
  FleetVehicleOverview
} from "@ready-mix/domain";

export type FleetVehicle = FleetVehicleRef;
export type FleetFuelReport = FleetFuelComparisonReport;

export interface FleetPart {
  id: string;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  maintenanceRecordId: string | null;
  partName: string;
  category: string;
  partNumber: string;
  serialNumber: string;
  manufacturer: string;
  installedAt: string;
  installedOdometerKm: number;
  cost: number;
  supplier: string;
  warrantyUntil: string | null;
  status: string;
  removedAt: string | null;
  removedOdometerKm: number | null;
  removalReason: string;
  notes: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string;
  attachmentCount: number;
}

export interface FleetMaintenanceRecord {
  id: string;
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  maintenanceType: string;
  title: string;
  performedAt: string;
  odometerKm: number;
  workshop: string;
  invoiceNo: string;
  cost: number;
  description: string;
  nextDueDate: string | null;
  nextDueOdometerKm: number | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string;
  legacySource: string | null;
  legacyId: string | null;
  partsCost: number;
  partsCount: number;
  attachmentCount: number;
}

export interface FleetFuelLedgerRow {
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  entryId: string | null;
  fuelDate: string;
  tripCount: number;
  ticketDistanceKm: number;
  manualDistanceKm: number;
  distanceKm: number;
  litersFilled: number;
  unitPrice: number;
  totalCost: number;
  status: string;
  station: string;
  supplierName: string;
  invoiceNo: string;
  fuelType: string;
  fueledByName: string;
  notes: string;
  version: number | null;
}

export const maintenanceTypeLabels: Record<string, string> = {
  PREVENTIVE: "صيانة وقائية",
  REPAIR: "إصلاح عطل",
  INSPECTION: "فحص",
  TIRES: "إطارات",
  BATTERY: "بطارية وكهرباء",
  ACCIDENT: "حادث",
  OIL_CHANGE: "غيار زيت",
  OTHER: "أخرى"
};

export const vehicleTypeLabels: Record<string, string> = {
  MIXER: "جبالة",
  PUMP: "مضخة"
};

export const fleetStatusLabels: Record<string, string> = {
  ACTIVE: "فعال",
  INSTALLED: "مركبة",
  REMOVED: "مفكوكة",
  VOIDED: "ملغى"
};

export const alertKindLabels: Record<string, string> = {
  MAINTENANCE_DUE_DATE: "استحقاق صيانة بتاريخ",
  MAINTENANCE_DUE_ODOMETER: "استحقاق صيانة عند عداد",
  MAINTENANCE_OVERDUE: "صيانة متأخرة",
  WARRANTY_EXPIRING: "ضمان قطعة قارب الانتهاء"
};

export const alertSeverityLabels: Record<string, string> = {
  INFO: "معلومة",
  WARNING: "تحذير",
  CRITICAL: "حرج"
};

export const odometerSourceLabels: Record<string, string> = {
  MANUAL: "قراءة يدوية",
  MAINTENANCE: "من صيانة",
  PART: "من قطعة",
  FUEL: "من مازوت"
};

export const fuelTypeLabels: Record<string, string> = {
  DIESEL: "مازوت",
  GASOLINE: "بنزين",
  OTHER: "أخرى"
};

export function formatVehicleType(value: string): string {
  return vehicleTypeLabels[value] ?? (value || "غير محدد");
}

export function formatFleetNumber(value: number, maximumFractionDigits = 2): string {
  return value.toLocaleString("en-US", { maximumFractionDigits });
}

export function formatEfficiency(value: number | null): string {
  return value === null ? "غير قابل للحساب" : `${formatFleetNumber(value)} ل/100كم`;
}

export function formatCoverage(value: number | null): string {
  return value === null ? "-" : `${formatFleetNumber(value)}%`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function monthStartIso(): string {
  return `${todayIso().slice(0, 7)}-01`;
}
