import type {
  CementDirection,
  CementMovementType,
  DeliveryTicketStatus,
  OilChangeHealthStatus,
  PostingStatus,
  PrintStatus
} from "./enums";
import type { PermissionCode } from "./permissions";

export interface AuthenticatedUser {
  id: string;
  username: string;
  displayName: string;
  roleId: string;
  roleName: string;
  permissions: PermissionCode[];
  mustChangePassword?: boolean;
}

export interface DocumentCounter {
  key: "ORDER" | "TICKET" | string;
  nextValue: number;
}

export interface OrderForRules {
  id: string;
  orderNo: number;
  requestedQuantityM3: number;
  distanceKm: number;
  postingStatus: PostingStatus;
  concreteGradeId?: string;
  mixtureId?: string;
}

export interface ConcreteGradeForRules {
  id: string;
  name: string;
  cementKgPerM3: number;
}

export interface MixtureForRules {
  id: string;
  name: string;
  cementKgPerM3: number;
}

export interface DeliveryTicketForRules {
  id: string;
  orderId: string;
  deliveredQuantityM3: number;
  ticketDistanceSnapshotKm: number;
  status: DeliveryTicketStatus;
  printStatus: PrintStatus;
  printCount: number;
  vehicleId: string;
  ticketDate: string;
  createdAt: string;
  pumpTypeId?: string | null;
  pumpOwnership?: string | null;
}

export interface LeasedOutTicketForRules {
  id: string;
  vehicleId: string;
  ticketDate: string;
  deliveredQuantityM3: number;
}

export interface CementMovementDraft {
  direction: CementDirection;
  movementType: CementMovementType;
  quantityKg: number;
  orderId?: string;
  notes?: string;
}

export interface OrderQuantitySummary {
  requestedQuantityM3: number;
  deliveredQuantityM3: number;
  remainingQuantityM3: number;
}

export interface OrderPostingResult {
  deliveredQuantityM3: number;
  cementConsumptionKg: number;
  movement: CementMovementDraft;
}

export interface OilChangeRecordForRules {
  vehicleId: string;
  changedAt: string;
}

export interface VehicleForOilReport {
  id: string;
  vehicleNo: string;
  plateNo: string;
  type: string;
  pumpTypeId?: string | null;
}

export interface OilChangeThresholds {
  warningKm: number;
  dueKm: number;
}

export interface OilChangeReportRow {
  vehicleId: string;
  vehicleNo: string;
  plateNo: string;
  vehicleType: string;
  lastOilChangeAt: string | null;
  distanceSinceLastOilChangeKm: number;
  status: OilChangeHealthStatus;
}

export interface AccountantOrderForRules {
  id: string;
  orderNo: number;
  orderDate: string;
  postingStatus: PostingStatus;
  requestedQuantityM3: number;
  deliveredQuantityM3: number;
  cementConsumptionKg: number;
}

export interface AccountantReport {
  orders: AccountantOrderForRules[];
  totals: {
    deliveredQuantityM3: number;
    cementConsumptionKg: number;
  };
}
