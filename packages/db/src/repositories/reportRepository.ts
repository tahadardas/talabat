import type Database from "better-sqlite3";
import type { AccountantOrderForRules, DeliveryTicketStatus, PostingStatus } from "@ready-mix/domain";

export interface AccountantReportRow extends AccountantOrderForRules {
  customerName: string;
  projectName: string;
  projectArea: string;
  projectAddress: string;
  pumpType: string;
  concreteGradeName: string;
  delegateName: string | null;
}

export interface AccountantReportUnpostedOrderRow {
  id: string;
  orderNo: number;
  orderDate: string;
  firstTicketDate: string;
  lastTicketDate: string;
  postingStatus: PostingStatus;
  customerName: string;
  projectName: string;
}

export interface CementMovementReportRow {
  id: string;
  occurredAt: string;
  direction: "IN" | "OUT";
  movementType: string;
  quantityKg: number;
  notes: string;
}

export interface CementPurchaseReportRow {
  id: string;
  invoiceNo: string;
  purchaseDate: string;
  quantityKg: number;
  supplierName: string;
}

export interface AccountantReportFilters {
  fromDate?: string;
  toDate?: string;
  customerId?: string;
  projectId?: string;
  pumpTypeId?: string;
  pumpTypeName?: string;
  concreteGradeId?: string;
  mixtureId?: string;
}

export interface DelegateReportFilters {
  fromDate?: string;
  toDate?: string;
  delegateId?: string;
  concreteGradeId?: string;
  mixtureId?: string;
  commissionPerM3?: number | null;
}

export interface DelegateReportRow {
  orderId: string;
  orderNo: number;
  orderDate: string;
  delegateId: string | null;
  delegateName: string;
  customerName: string;
  projectName: string;
  projectArea: string;
  materialType: "GRADE" | "MIXTURE" | "UNKNOWN";
  materialId: string | null;
  materialName: string;
  activeTicketCount: number;
  deliveredQuantityM3: number;
}

export interface VehicleReportFilters {
  fromDate?: string;
  toDate?: string;
  vehicleId?: string;
  driverId?: string;
  customerId?: string;
  projectId?: string;
  orderStatus?: PostingStatus;
  ticketStatus?: DeliveryTicketStatus;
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
  orderStatus: PostingStatus;
  ticketStatus: DeliveryTicketStatus;
}

export interface PumpReportFilters {
  fromDate?: string;
  toDate?: string;
  pumpTypeId?: string;
  pumpTypeName?: string;
  customerId?: string;
  projectId?: string;
  concreteGradeId?: string;
  mixtureId?: string;
  statusMode?: "POSTED_ONLY" | "ALL";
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
  orderStatus: PostingStatus;
}

export interface CementReportFilters {
  fromDate?: string;
  toDate?: string;
  direction?: "IN" | "OUT";
  movementType?: string;
}

export interface CementReportMovementRow {
  id: string;
  occurredAt: string;
  direction: "IN" | "OUT";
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

export interface RentalReportFilters {
  fromDate?: string;
  toDate?: string;
}

export interface OrdersReportFilters {
  fromDate?: string;
  toDate?: string;
  orderNo?: string;
  customerId?: string;
  projectId?: string;
  concreteGradeId?: string;
  mixtureId?: string;
  postingStatus?: PostingStatus | "NOT_POSTED";
}

export interface OrdersReportRow {
  id: string;
  orderNo: number;
  orderDate: string;
  customerName: string;
  projectName: string;
  projectArea: string;
  materialName: string;
  requestedQuantityM3: number;
  deliveredQuantityM3: number;
  activeTicketCount: number;
  pumpType: string;
  delegateName: string;
  postingStatus: PostingStatus;
}

export interface OrdersReportTotals {
  orderCount: number;
  ticketCount: number;
  deliveredQuantityM3: number;
  cementConsumptionKg: number;
}

export interface OrdersReportPage {
  rows: OrdersReportRow[];
  totalCount: number;
}

export interface TicketsReportFilters {
  fromDate?: string;
  toDate?: string;
  ticketNo?: string;
  orderNo?: string;
  customerId?: string;
  projectId?: string;
  vehicleId?: string;
  driverId?: string;
  ticketStatus?: DeliveryTicketStatus;
}

export interface TicketsReportRow {
  id: string;
  ticketNo: number;
  ticketDate: string;
  departureTime: string;
  orderId: string;
  orderNo: number;
  customerName: string;
  projectName: string;
  projectArea: string;
  materialName: string;
  vehicleNo: string;
  plateNo: string;
  vehicleOwnership: string;
  driverName: string;
  deliveredQuantityM3: number;
  distanceKm: number;
  ticketStatus: DeliveryTicketStatus;
  printStatus: string;
}

export interface TicketsReportTotals {
  ticketCount: number;
  activeTicketCount: number;
  cancelledTicketCount: number;
  deliveredQuantityM3: number;
  totalDistanceKm: number;
}

export interface TicketsReportPage {
  rows: TicketsReportRow[];
  totalCount: number;
}

export interface EconomicFeasibilityFilters {
  fromDate: string;
  toDate: string;
  cementKgPrice: number;
  dieselLiterPrice: number;
  averageSellingPriceGrade300: number;
  gradePriceStepPer50Kg: number;
  aggregateM3PerConcreteM3: number;
  aggregateM3Price: number;
  maintenanceCostFromTo: number;
  laborCost: number;
  electricityCost: number;
  otherOverheads: number;
  vehicleFuelRateLiterPerKm: number;
  plantDieselLiterPerM3: number;
  pumpDieselLiterPerM3: number;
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

export interface EconomicFeasibilityResult {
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
  projectName: string;
  projectArea: string;
  pumpTypeName: string;
  requestedQuantityM3: number;
  loadedQuantityM3: number;
  activeTicketCount: number;
  orderStatus: PostingStatus;
}

export interface DashboardSummary {
  todayOrdersCount: number;
  todayDeliveredQuantityM3: number;
  todayCementOutKg: number;
  cementBalanceKg: number;
  unpostedOrdersCount: number;
  unprintedTicketsCount: number;
  castingTrend?: Array<{ date: string; quantityM3: number; ticketCount: number }>;
  cementTrend?: Array<{ date: string; consumptionKg: number; purchasesKg: number }>;
  gradeDistribution?: Array<{ gradeName: string; quantityM3: number }>;
}

export class ReportRepository {
  public constructor(private readonly sqlite: Database.Database) {}

  public dashboardSummary(today: string): DashboardSummary {
    const ordersRow = this.sqlite
      .prepare(
        `
        SELECT
          COUNT(*) AS todayOrdersCount,
          COALESCE((
            SELECT SUM(t.delivered_quantity_m3)
            FROM delivery_tickets t
            INNER JOIN orders o2 ON o2.id = t.order_id
            WHERE o2.order_date = ? AND t.status = 'ACTIVE'
          ), 0) AS todayDeliveredQuantityM3
        FROM orders
        WHERE order_date = ?
      `
      )
      .get(today, today) as { todayOrdersCount: number; todayDeliveredQuantityM3: number };

    const cementToday = this.sqlite
      .prepare(
        `
        SELECT COALESCE(SUM(
          CASE
            WHEN direction = 'OUT' AND movement_type = 'ORDER_POSTING' THEN quantity_kg
            WHEN direction = 'IN' AND movement_type = 'ORDER_UNPOSTING' THEN -quantity_kg
            WHEN direction = 'OUT' THEN quantity_kg
            ELSE 0
          END
        ), 0) AS todayCementOutKg
        FROM cement_stock_movements
        WHERE occurred_at = ? AND affects_balance = 1
      `
      )
      .get(today) as { todayCementOutKg: number };

    const balance = this.sqlite
      .prepare(
        `
        SELECT COALESCE(SUM(CASE WHEN direction = 'IN' THEN quantity_kg ELSE -quantity_kg END), 0) AS cementBalanceKg
        FROM cement_stock_movements
        WHERE affects_balance = 1
      `
      )
      .get() as { cementBalanceKg: number };

    const unposted = this.sqlite
      .prepare(
        `
        SELECT COUNT(*) AS count
        FROM orders
        WHERE posting_status IN ('DRAFT', 'UNPOSTED')
      `
      )
      .get() as { count: number };

    const unprinted = this.sqlite
      .prepare(
        `
        SELECT COUNT(*) AS count
        FROM delivery_tickets
        WHERE print_status = 'NOT_PRINTED' AND status = 'ACTIVE'
      `
      )
      .get() as { count: number };

    return {
      todayOrdersCount: ordersRow.todayOrdersCount,
      todayDeliveredQuantityM3: ordersRow.todayDeliveredQuantityM3,
      todayCementOutKg: cementToday.todayCementOutKg,
      cementBalanceKg: balance.cementBalanceKg,
      unpostedOrdersCount: unposted.count,
      unprintedTicketsCount: unprinted.count
    };
  }

  public accountantOrders(filters: AccountantReportFilters): AccountantReportRow[] {
    const { whereSql, params } = this.buildAccountantOrderWhere(filters);

    return this.sqlite
      .prepare(
        `
        SELECT
          o.id,
          o.order_no AS orderNo,
          o.order_date AS orderDate,
          o.posting_status AS postingStatus,
          o.requested_quantity_m3 AS requestedQuantityM3,
          COALESCE(pt.name, o.pump_type, '') AS pumpType,
          c.name AS customerName,
          p.name AS projectName,
          p.area AS projectArea,
          p.address AS projectAddress,
          COALESCE(g.name, mix.name, '') AS concreteGradeName,
          dl.name AS delegateName,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0) AS deliveredQuantityM3,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 * COALESCE(g.cement_kg_per_m3, mix.cement_kg_per_m3, 0) ELSE 0 END), 0) AS cementConsumptionKg
        FROM orders o
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        LEFT JOIN pump_types pt ON pt.id = o.pump_type_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        LEFT JOIN delegates dl ON dl.id = o.delegate_id
        LEFT JOIN delivery_tickets t ON t.order_id = o.id
        ${whereSql}
        GROUP BY o.id
        ORDER BY o.order_no ASC
      `
      )
      .all(...params) as AccountantReportRow[];
  }

  public unpostedAccountantOrders(filters: AccountantReportFilters): AccountantReportUnpostedOrderRow[] {
    const { conditions, params } = this.buildAccountantOrderConditions(filters);
    conditions.push("o.posting_status IN ('DRAFT', 'UNPOSTED')");
    const whereSql = `WHERE ${conditions.join(" AND ")}`;

    return this.sqlite
      .prepare(
        `
        SELECT
          o.id,
          o.order_no AS orderNo,
          o.order_date AS orderDate,
          o.posting_status AS postingStatus,
          c.name AS customerName,
          p.name AS projectName
        FROM orders o
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        LEFT JOIN pump_types pt ON pt.id = o.pump_type_id
        ${whereSql}
        ORDER BY o.order_date ASC, o.order_no ASC
      `
      )
      .all(...params) as AccountantReportUnpostedOrderRow[];
  }

  private buildAccountantOrderWhere(filters: AccountantReportFilters): { whereSql: string; params: string[] } {
    const { conditions, params } = this.buildAccountantOrderConditions(filters);
    return {
      whereSql: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
      params
    };
  }

  private buildAccountantOrderConditions(filters: AccountantReportFilters): { conditions: string[]; params: string[] } {
    const conditions: string[] = [];
    const params: string[] = [];

    if (filters.fromDate) {
      conditions.push("o.order_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("o.order_date <= ?");
      params.push(filters.toDate);
    }
    if (filters.customerId) {
      conditions.push("o.customer_id = ?");
      params.push(filters.customerId);
    }
    if (filters.projectId) {
      conditions.push("o.project_id = ?");
      params.push(filters.projectId);
    }
    if (filters.pumpTypeId && filters.pumpTypeName) {
      conditions.push("(o.pump_type_id = ? OR COALESCE(pt.name, o.pump_type, '') = ?)");
      params.push(filters.pumpTypeId, filters.pumpTypeName);
    } else if (filters.pumpTypeId) {
      conditions.push("o.pump_type_id = ?");
      params.push(filters.pumpTypeId);
    } else if (filters.pumpTypeName) {
      conditions.push("COALESCE(pt.name, o.pump_type, '') = ?");
      params.push(filters.pumpTypeName);
    }
    if (filters.concreteGradeId) {
      conditions.push("o.concrete_grade_id = ?");
      params.push(filters.concreteGradeId);
    }
    if (filters.mixtureId) {
      conditions.push("o.mixture_id = ?");
      params.push(filters.mixtureId);
    }

    return { conditions, params };
  }

  public delegateReport(filters: DelegateReportFilters): DelegateReportRow[] {
    const conditions = ["o.posting_status = 'POSTED'", "t.status = 'ACTIVE'"];
    const params: string[] = [];

    if (filters.fromDate) {
      conditions.push("t.ticket_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("t.ticket_date <= ?");
      params.push(filters.toDate);
    }
    if (filters.delegateId) {
      conditions.push("o.delegate_id = ?");
      params.push(filters.delegateId);
    }
    if (filters.concreteGradeId) {
      conditions.push("o.concrete_grade_id = ?");
      params.push(filters.concreteGradeId);
    }
    if (filters.mixtureId) {
      conditions.push("o.mixture_id = ?");
      params.push(filters.mixtureId);
    }

    return this.sqlite
      .prepare(
        `
          SELECT
            o.id AS orderId,
            o.order_no AS orderNo,
            o.order_date AS orderDate,
            MIN(t.ticket_date) AS firstTicketDate,
            MAX(t.ticket_date) AS lastTicketDate,
            o.delegate_id AS delegateId,
            COALESCE(dl.name, 'دون مندوب') AS delegateName,
            c.name AS customerName,
            p.name AS projectName,
            p.area AS projectArea,
            CASE
              WHEN g.id IS NOT NULL THEN 'GRADE'
              WHEN mix.id IS NOT NULL THEN 'MIXTURE'
              ELSE 'UNKNOWN'
            END AS materialType,
            COALESCE(g.id, mix.id) AS materialId,
            COALESCE(g.name, mix.name, 'غير محدد') AS materialName,
            COUNT(t.id) AS activeTicketCount,
            COALESCE(SUM(t.delivered_quantity_m3), 0) AS deliveredQuantityM3
          FROM orders o
          INNER JOIN delivery_tickets t ON t.order_id = o.id
          INNER JOIN customers c ON c.id = o.customer_id
          INNER JOIN projects p ON p.id = o.project_id
          LEFT JOIN delegates dl ON dl.id = o.delegate_id
          LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
          LEFT JOIN mixtures mix ON mix.id = o.mixture_id
          WHERE ${conditions.join(" AND ")}
          GROUP BY o.id, o.delegate_id, dl.name, g.id, g.name, mix.id, mix.name
          ORDER BY delegateName ASC, materialType ASC, materialName ASC, o.order_date ASC, o.order_no ASC
        `
      )
      .all(...params) as DelegateReportRow[];
  }

  public cementMovements(fromDate: string, toDate: string): CementMovementReportRow[] {
    return this.sqlite
      .prepare(
        `
        SELECT
          id,
          occurred_at AS occurredAt,
          direction,
          movement_type AS movementType,
          quantity_kg AS quantityKg,
          notes
        FROM cement_stock_movements
        WHERE occurred_at >= ? AND occurred_at <= ? AND affects_balance = 1
        ORDER BY occurred_at ASC, created_at ASC
      `
      )
      .all(fromDate, toDate) as CementMovementReportRow[];
  }

  public cementPurchases(fromDate: string, toDate: string): CementPurchaseReportRow[] {
    return this.sqlite
      .prepare(
        `
        SELECT
          id,
          substr(id, 1, 8) AS invoiceNo,
          purchase_date AS purchaseDate,
          quantity_kg AS quantityKg,
          supplier_name AS supplierName
        FROM cement_purchases
        WHERE purchase_date >= ? AND purchase_date <= ?
        ORDER BY purchase_date ASC, created_at ASC
      `
      )
      .all(fromDate, toDate) as CementPurchaseReportRow[];
  }

  public cementReportMovements(filters: CementReportFilters): CementReportMovementRow[] {
    const conditions = ["m.affects_balance = 1"];
    const params: string[] = [];

    if (filters.fromDate) {
      conditions.push("m.occurred_at >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("m.occurred_at <= ?");
      params.push(filters.toDate);
    }
    if (filters.direction) {
      conditions.push("m.direction = ?");
      params.push(filters.direction);
    }
    if (filters.movementType) {
      conditions.push("m.movement_type = ?");
      params.push(filters.movementType);
    }

    return this.sqlite
      .prepare(
        `
        SELECT
          m.id,
          m.occurred_at AS occurredAt,
          m.direction,
          m.movement_type AS movementType,
          m.quantity_kg AS quantityKg,
          m.order_id AS orderId,
          o.order_no AS orderNo,
          m.purchase_id AS purchaseId,
          cp.supplier_name AS supplierName,
          c.name AS customerName,
          p.name AS projectName,
          m.notes
        FROM cement_stock_movements m
        LEFT JOIN orders o ON o.id = m.order_id
        LEFT JOIN customers c ON c.id = o.customer_id
        LEFT JOIN projects p ON p.id = o.project_id
        LEFT JOIN cement_purchases cp ON cp.id = m.purchase_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY m.occurred_at ASC, m.created_at ASC
      `
      )
      .all(...params) as CementReportMovementRow[];
  }

  public cementBalanceBefore(date: string): number {
    const row = this.sqlite
      .prepare(
        `
        SELECT COALESCE(SUM(CASE WHEN direction = 'IN' THEN quantity_kg ELSE -quantity_kg END), 0) AS balanceKg
        FROM cement_stock_movements
        WHERE affects_balance = 1 AND occurred_at < ?
      `
      )
      .get(date) as { balanceKg: number };
    return row.balanceKg;
  }

  public rentalVehicleReport(filters: RentalReportFilters): RentalVehicleReportRow[] {
    const conditions = ["t.vehicle_ownership = 'rented'", "t.status = 'ACTIVE'"];
    const params: string[] = [];

    if (filters.fromDate) {
      conditions.push("t.ticket_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("t.ticket_date <= ?");
      params.push(filters.toDate);
    }

    return this.sqlite
      .prepare(
        `
        SELECT
          t.id AS ticketId,
          t.ticket_no AS ticketNo,
          t.ticket_date AS ticketDate,
          t.departure_time AS departureTime,
          v.id AS vehicleId,
          v.vehicle_no AS vehicleNo,
          v.plate_no AS plateNo,
          v.model_name AS modelName,
          COALESCE(NULLIF(t.rental_owner_name_snapshot, ''), v.rental_owner_name, '') AS rentalOwnerName,
          v.rental_start_date AS rentalStartDate,
          v.rental_end_date AS rentalEndDate,
          d.name AS driverName,
          o.order_no AS orderNo,
          c.name AS customerName,
          p.name AS projectName,
          p.area AS projectArea,
          t.delivered_quantity_m3 AS deliveredQuantityM3,
          t.ticket_distance_snapshot_km AS ticketDistanceSnapshotKm
        FROM delivery_tickets t
        INNER JOIN vehicles v ON v.id = t.vehicle_id
        INNER JOIN drivers d ON d.id = t.driver_id
        INNER JOIN orders o ON o.id = t.order_id
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY t.ticket_date ASC, t.ticket_no ASC
      `
      )
      .all(...params) as RentalVehicleReportRow[];
  }

  public rentalPumpReport(filters: RentalReportFilters): RentalPumpReportRow[] {
    const conditions = ["o.pump_ownership = 'rented'"];
    const params: string[] = [];

    if (filters.fromDate) {
      conditions.push("o.order_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("o.order_date <= ?");
      params.push(filters.toDate);
    }

    return this.sqlite
      .prepare(
        `
        SELECT
          o.id AS orderId,
          o.order_no AS orderNo,
          o.order_date AS orderDate,
          c.name AS customerName,
          p.name AS projectName,
          p.area AS projectArea,
          COALESCE(pt.name, o.pump_type, '') AS pumpTypeName,
          o.requested_quantity_m3 AS requestedQuantityM3,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0) AS loadedQuantityM3,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeTicketCount,
          o.posting_status AS orderStatus
        FROM orders o
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        LEFT JOIN pump_types pt ON pt.id = o.pump_type_id
        LEFT JOIN delivery_tickets t ON t.order_id = o.id
        WHERE ${conditions.join(" AND ")}
        GROUP BY o.id
        ORDER BY o.order_date ASC, o.order_no ASC
      `
      )
      .all(...params) as RentalPumpReportRow[];
  }

  public vehicleReport(filters: VehicleReportFilters): VehicleReportRow[] {
    const conditions: string[] = [];
    const params: string[] = [];

    if (filters.fromDate) {
      conditions.push("t.ticket_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("t.ticket_date <= ?");
      params.push(filters.toDate);
    }
    if (filters.vehicleId) {
      conditions.push("t.vehicle_id = ?");
      params.push(filters.vehicleId);
    }
    if (filters.driverId) {
      conditions.push("t.driver_id = ?");
      params.push(filters.driverId);
    }
    if (filters.customerId) {
      conditions.push("o.customer_id = ?");
      params.push(filters.customerId);
    }
    if (filters.projectId) {
      conditions.push("o.project_id = ?");
      params.push(filters.projectId);
    }
    if (filters.orderStatus) {
      conditions.push("o.posting_status = ?");
      params.push(filters.orderStatus);
    }
    if (filters.ticketStatus) {
      conditions.push("t.status = ?");
      params.push(filters.ticketStatus);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    return this.sqlite
      .prepare(
        `
        SELECT
          v.id AS vehicleId,
          v.vehicle_no AS vehicleNo,
          v.plate_no AS plateNo,
          d.id AS driverId,
          d.name AS driverName,
          o.id AS orderId,
          o.order_no AS orderNo,
          t.id AS ticketId,
          t.ticket_no AS ticketNo,
          t.ticket_date AS ticketDate,
          t.departure_time AS departureTime,
          c.id AS customerId,
          c.name AS customerName,
          p.id AS projectId,
          p.name AS projectName,
          p.area AS projectArea,
          COALESCE(g.name, mix.name, '') AS concreteGradeName,
          t.delivered_quantity_m3 AS deliveredQuantityM3,
          t.ticket_distance_snapshot_km AS ticketDistanceSnapshotKm,
          o.posting_status AS orderStatus,
          t.status AS ticketStatus
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        INNER JOIN vehicles v ON v.id = t.vehicle_id
        INNER JOIN drivers d ON d.id = t.driver_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        ${whereSql}
        ORDER BY v.vehicle_no ASC, t.ticket_date ASC, t.ticket_no ASC
      `
      )
      .all(...params) as VehicleReportRow[];
  }

  public ordersReport(filters: OrdersReportFilters, pageSize: number, offset: number): OrdersReportPage {
    const { whereSql, params } = this.buildOrdersReportWhere(filters);
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          o.id,
          o.order_no AS orderNo,
          o.order_date AS orderDate,
          c.name AS customerName,
          p.name AS projectName,
          p.area AS projectArea,
          COALESCE(g.name, mix.name, '') AS materialName,
          o.requested_quantity_m3 AS requestedQuantityM3,
          COALESCE(pt.name, o.pump_type, '') AS pumpType,
          COALESCE(dl.name, '') AS delegateName,
          o.posting_status AS postingStatus,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeTicketCount,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0) AS deliveredQuantityM3
        FROM orders o
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        LEFT JOIN pump_types pt ON pt.id = o.pump_type_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        LEFT JOIN delegates dl ON dl.id = o.delegate_id
        LEFT JOIN delivery_tickets t ON t.order_id = o.id
        ${whereSql}
        GROUP BY o.id
        ORDER BY o.order_date DESC, o.order_no DESC
        LIMIT ? OFFSET ?
      `
      )
      .all(...params, pageSize, offset) as OrdersReportRow[];

    const totalCountRow = this.sqlite
      .prepare(`SELECT COUNT(*) AS totalCount FROM orders o ${whereSql}`)
      .get(...params) as { totalCount: number };

    return { rows, totalCount: totalCountRow.totalCount };
  }

  public ordersReportTotals(filters: OrdersReportFilters): OrdersReportTotals {
    const { whereSql, params } = this.buildOrdersReportWhere(filters);

    return this.sqlite
      .prepare(
        `
        SELECT
          COUNT(DISTINCT o.id) AS orderCount,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS ticketCount,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0) AS deliveredQuantityM3,
          COALESCE(SUM(CASE WHEN o.posting_status = 'POSTED' AND t.status = 'ACTIVE' THEN t.delivered_quantity_m3 * COALESCE(g.cement_kg_per_m3, mix.cement_kg_per_m3, 0) ELSE 0 END), 0) AS cementConsumptionKg
        FROM orders o
        LEFT JOIN delivery_tickets t ON t.order_id = o.id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        ${whereSql}
      `
      )
      .get(...params) as OrdersReportTotals;
  }

  private buildOrdersReportWhere(filters: OrdersReportFilters): { whereSql: string; conditions: string[]; params: Array<string | number> } {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.fromDate) {
      conditions.push("o.order_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("o.order_date <= ?");
      params.push(filters.toDate);
    }
    if (filters.orderNo) {
      conditions.push("CAST(o.order_no AS TEXT) LIKE ?");
      params.push(`%${filters.orderNo}%`);
    }
    if (filters.customerId) {
      conditions.push("o.customer_id = ?");
      params.push(filters.customerId);
    }
    if (filters.projectId) {
      conditions.push("o.project_id = ?");
      params.push(filters.projectId);
    }
    if (filters.concreteGradeId) {
      conditions.push("o.concrete_grade_id = ?");
      params.push(filters.concreteGradeId);
    }
    if (filters.mixtureId) {
      conditions.push("o.mixture_id = ?");
      params.push(filters.mixtureId);
    }
    if (filters.postingStatus === "NOT_POSTED") {
      conditions.push("o.posting_status IN ('DRAFT', 'UNPOSTED')");
    } else if (filters.postingStatus) {
      conditions.push("o.posting_status = ?");
      params.push(filters.postingStatus);
    }

    return {
      whereSql: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
      conditions,
      params
    };
  }

  public unpostedOrdersReport(filters: OrdersReportFilters): Array<{ id: string; orderNo: number }> {
    const { whereSql, params } = this.buildOrdersReportWhere(filters);
    const unpostedSql = whereSql
      ? `${whereSql} AND o.posting_status IN ('DRAFT', 'UNPOSTED')`
      : "WHERE o.posting_status IN ('DRAFT', 'UNPOSTED')";

    return this.sqlite
      .prepare(
        `
        SELECT o.id, o.order_no AS orderNo
        FROM orders o
        ${unpostedSql}
        ORDER BY o.order_date ASC, o.order_no ASC
      `
      )
      .all(...params) as Array<{ id: string; orderNo: number }>;
  }

  public ticketsReport(filters: TicketsReportFilters, pageSize: number, offset: number): TicketsReportPage {
    const { whereSql, params } = this.buildTicketsReportWhere(filters);
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          t.id,
          t.ticket_no AS ticketNo,
          t.ticket_date AS ticketDate,
          t.departure_time AS departureTime,
          o.id AS orderId,
          o.order_no AS orderNo,
          c.name AS customerName,
          p.name AS projectName,
          p.area AS projectArea,
          COALESCE(g.name, mix.name, '') AS materialName,
          v.vehicle_no AS vehicleNo,
          v.plate_no AS plateNo,
          t.vehicle_ownership AS vehicleOwnership,
          d.name AS driverName,
          t.delivered_quantity_m3 AS deliveredQuantityM3,
          t.ticket_distance_snapshot_km AS distanceKm,
          t.status AS ticketStatus,
          t.print_status AS printStatus
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        INNER JOIN vehicles v ON v.id = t.vehicle_id
        INNER JOIN drivers d ON d.id = t.driver_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        ${whereSql}
        ORDER BY t.ticket_date DESC, t.ticket_no DESC
        LIMIT ? OFFSET ?
      `
      )
      .all(...params, pageSize, offset) as TicketsReportRow[];

    const totalCountRow = this.sqlite
      .prepare(
        `
        SELECT COUNT(*) AS totalCount
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        ${whereSql}
      `
      )
      .get(...params) as { totalCount: number };

    return { rows, totalCount: totalCountRow.totalCount };
  }

  public ticketsReportTotals(filters: TicketsReportFilters): TicketsReportTotals {
    const { whereSql, params } = this.buildTicketsReportWhere(filters);
    return this.sqlite
      .prepare(
        `
        SELECT
          COUNT(*) AS ticketCount,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeTicketCount,
          COALESCE(SUM(CASE WHEN t.status = 'CANCELLED' THEN 1 ELSE 0 END), 0) AS cancelledTicketCount,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0) AS deliveredQuantityM3,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.ticket_distance_snapshot_km ELSE 0 END), 0) AS totalDistanceKm
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        ${whereSql}
      `
      )
      .get(...params) as TicketsReportTotals;
  }

  private buildTicketsReportWhere(filters: TicketsReportFilters): { whereSql: string; conditions: string[]; params: Array<string | number> } {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.fromDate) {
      conditions.push("t.ticket_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("t.ticket_date <= ?");
      params.push(filters.toDate);
    }
    if (filters.ticketNo) {
      conditions.push("CAST(t.ticket_no AS TEXT) LIKE ?");
      params.push(`%${filters.ticketNo}%`);
    }
    if (filters.orderNo) {
      conditions.push("CAST(o.order_no AS TEXT) LIKE ?");
      params.push(`%${filters.orderNo}%`);
    }
    if (filters.customerId) {
      conditions.push("o.customer_id = ?");
      params.push(filters.customerId);
    }
    if (filters.projectId) {
      conditions.push("o.project_id = ?");
      params.push(filters.projectId);
    }
    if (filters.vehicleId) {
      conditions.push("t.vehicle_id = ?");
      params.push(filters.vehicleId);
    }
    if (filters.driverId) {
      conditions.push("t.driver_id = ?");
      params.push(filters.driverId);
    }
    if (filters.ticketStatus) {
      conditions.push("t.status = ?");
      params.push(filters.ticketStatus);
    }

    return {
      whereSql: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
      conditions,
      params
    };
  }

  public pumpReport(filters: PumpReportFilters): PumpReportRow[] {
    const conditions: string[] = [];
    const params: string[] = [];

    if (filters.fromDate) {
      conditions.push("o.order_date >= ?");
      params.push(filters.fromDate);
    }
    if (filters.toDate) {
      conditions.push("o.order_date <= ?");
      params.push(filters.toDate);
    }
    if (filters.pumpTypeId && filters.pumpTypeName) {
      conditions.push("(o.pump_type_id = ? OR COALESCE(pt.name, o.pump_type, '') = ?)");
      params.push(filters.pumpTypeId, filters.pumpTypeName);
    } else if (filters.pumpTypeId) {
      conditions.push("o.pump_type_id = ?");
      params.push(filters.pumpTypeId);
    } else if (filters.pumpTypeName) {
      conditions.push("COALESCE(pt.name, o.pump_type, '') = ?");
      params.push(filters.pumpTypeName);
    }
    if (filters.customerId) {
      conditions.push("o.customer_id = ?");
      params.push(filters.customerId);
    }
    if (filters.projectId) {
      conditions.push("o.project_id = ?");
      params.push(filters.projectId);
    }
    if (filters.concreteGradeId) {
      conditions.push("o.concrete_grade_id = ?");
      params.push(filters.concreteGradeId);
    }
    if (filters.mixtureId) {
      conditions.push("o.mixture_id = ?");
      params.push(filters.mixtureId);
    }
    if (filters.statusMode !== "ALL") {
      conditions.push("o.posting_status = 'POSTED'");
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    return this.sqlite
      .prepare(
        `
        SELECT
          o.id AS orderId,
          o.order_date AS orderDate,
          o.order_no AS orderNo,
          c.id AS customerId,
          c.name AS customerName,
          p.id AS projectId,
          p.name AS projectName,
          p.area AS projectArea,
          o.pump_type_id AS pumpTypeId,
          COALESCE(pt.name, o.pump_type, '') AS pumpTypeName,
          o.concrete_grade_id AS concreteGradeId,
          o.mixture_id AS mixtureId,
          COALESCE(g.name, mix.name, '') AS concreteGradeName,
          o.requested_quantity_m3 AS requestedQuantityM3,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0) AS loadedQuantityM3,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeTicketCount,
          COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0)
            * COALESCE(g.cement_kg_per_m3, mix.cement_kg_per_m3, 0) AS cementConsumptionKg,
          o.posting_status AS orderStatus
        FROM orders o
        INNER JOIN customers c ON c.id = o.customer_id
        INNER JOIN projects p ON p.id = o.project_id
        LEFT JOIN pump_types pt ON pt.id = o.pump_type_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        LEFT JOIN delivery_tickets t ON t.order_id = o.id
        ${whereSql}
        GROUP BY o.id
        ORDER BY COALESCE(pt.name, o.pump_type, '') ASC, o.order_date ASC, o.order_no ASC
      `
      )
      .all(...params) as PumpReportRow[];
  }

  public cementBalanceKg(): number {
    const row = this.sqlite
      .prepare(
        `
        SELECT COALESCE(SUM(CASE WHEN direction = 'IN' THEN quantity_kg ELSE -quantity_kg END), 0) AS balanceKg
        FROM cement_stock_movements
        WHERE affects_balance = 1
      `
      )
      .get() as { balanceKg: number };
    return row.balanceKg;
  }

  public economicFeasibility(filters: EconomicFeasibilityFilters): EconomicFeasibilityResult {
    const materialBaseRows = this.sqlite
      .prepare(
        `
        SELECT
          CASE
            WHEN g.id IS NOT NULL THEN 'GRADE'
            WHEN mix.id IS NOT NULL THEN 'MIXTURE'
            ELSE 'UNKNOWN'
          END AS materialType,
          COALESCE(g.name, mix.name, 'غير محدد') AS materialName,
          COUNT(t.id) AS ticketCount,
          COALESCE(SUM(t.delivered_quantity_m3), 0) AS totalM3,
          COALESCE(SUM(t.ticket_distance_snapshot_km), 0) AS totalDistanceKm,
          COALESCE(g.cement_kg_per_m3, mix.cement_kg_per_m3, 0) AS cementKgPerM3,
          COALESCE(SUM(t.delivered_quantity_m3 * COALESCE(g.cement_kg_per_m3, mix.cement_kg_per_m3, 0)), 0) AS cementConsumptionKg
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        WHERE t.status = 'ACTIVE' AND t.ticket_date >= ? AND t.ticket_date <= ?
        GROUP BY materialType, materialName, cementKgPerM3
        ORDER BY totalM3 DESC, materialName ASC
      `
      )
      .all(filters.fromDate, filters.toDate) as Array<
      Omit<
        EconomicFeasibilityMaterialRow,
        | "sellingPricePerM3"
        | "estimatedRevenue"
        | "aggregateM3"
        | "aggregateCost"
        | "directMaterialCost"
        | "directProfitBeforeSharedCosts"
      >
    >;

    const byMaterial: EconomicFeasibilityMaterialRow[] = materialBaseRows.map((row) => {
      const sellingPricePerM3 = this.calculateMaterialSellingPrice(
        row.cementKgPerM3,
        filters.averageSellingPriceGrade300,
        filters.gradePriceStepPer50Kg
      );
      const estimatedRevenue = row.totalM3 * sellingPricePerM3;
      const aggregateM3 = row.totalM3 * filters.aggregateM3PerConcreteM3;
      const aggregateCost = aggregateM3 * filters.aggregateM3Price;
      const cementCost = row.cementConsumptionKg * filters.cementKgPrice;
      const directMaterialCost = cementCost + aggregateCost;

      return {
        ...row,
        sellingPricePerM3,
        estimatedRevenue,
        aggregateM3,
        aggregateCost,
        directMaterialCost,
        directProfitBeforeSharedCosts: estimatedRevenue - directMaterialCost
      };
    });

    const vehicleBaseRows = this.sqlite
      .prepare(
        `
        SELECT
          v.id AS vehicleId,
          v.vehicle_no AS vehicleNo,
          v.plate_no AS plateNo,
          COUNT(t.id) AS ticketCount,
          COALESCE(SUM(t.delivered_quantity_m3), 0) AS totalM3,
          COALESCE(SUM(t.ticket_distance_snapshot_km), 0) AS totalDistanceKm
        FROM delivery_tickets t
        INNER JOIN vehicles v ON v.id = t.vehicle_id
        WHERE t.status = 'ACTIVE' AND t.ticket_date >= ? AND t.ticket_date <= ?
        GROUP BY v.id
        ORDER BY totalDistanceKm DESC, totalM3 DESC
      `
      )
      .all(filters.fromDate, filters.toDate) as Array<Omit<EconomicFeasibilityVehicleRow, "estimatedDieselLiters">>;

    const byVehicle: EconomicFeasibilityVehicleRow[] = vehicleBaseRows.map((row) => ({
      ...row,
      estimatedDieselLiters:
        row.totalDistanceKm * filters.vehicleFuelRateLiterPerKm +
        row.totalM3 * filters.plantDieselLiterPerM3 +
        row.totalM3 * filters.pumpDieselLiterPerM3
    }));

    const cementStockMovement = this.sqlite
      .prepare(
        `
        SELECT COALESCE(SUM(
          CASE
            WHEN direction = 'OUT' AND movement_type = 'ORDER_POSTING' THEN quantity_kg
            WHEN direction = 'IN' AND movement_type = 'ORDER_UNPOSTING' THEN -quantity_kg
            ELSE 0
          END
        ), 0) AS totalKg
        FROM cement_stock_movements
        WHERE affects_balance = 1
          AND occurred_at >= ?
          AND occurred_at <= ?
      `
      )
      .get(filters.fromDate, filters.toDate) as { totalKg: number };

    const maintenanceRecords = this.sqlite
      .prepare(
        `
        SELECT COUNT(*) AS count, COALESCE(SUM(cost), 0) AS cost
        FROM vehicle_maintenance_records
        WHERE status = 'ACTIVE' AND performed_at >= ? AND performed_at <= ?
      `
      )
      .get(filters.fromDate, filters.toDate) as { count: number; cost: number };

    const partsRecords = this.sqlite
      .prepare(
        `
        SELECT COUNT(*) AS count, COALESCE(SUM(cost), 0) AS cost
        FROM vehicle_asset_parts
        WHERE status <> 'VOIDED' AND installed_at >= ? AND installed_at <= ?
      `
      )
      .get(filters.fromDate, filters.toDate) as { count: number; cost: number };

    const fleetFuel = this.sqlite
      .prepare(
        `
        SELECT COUNT(*) AS count, COALESCE(SUM(liters_filled), 0) AS liters, COALESCE(SUM(total_cost), 0) AS cost
        FROM vehicle_daily_fuel_entries
        WHERE status = 'ACTIVE' AND fuel_date >= ? AND fuel_date <= ?
      `
      )
      .get(filters.fromDate, filters.toDate) as { count: number; liters: number; cost: number };

    const totalM3 = byMaterial.reduce((sum, row) => sum + row.totalM3, 0);
    const totalDistanceKm = byMaterial.reduce((sum, row) => sum + row.totalDistanceKm, 0);
    const totalCementKg = byMaterial.reduce((sum, row) => sum + row.cementConsumptionKg, 0);
    const cementCost = totalCementKg * filters.cementKgPrice;
    const totalAggregateM3 = byMaterial.reduce((sum, row) => sum + row.aggregateM3, 0);
    const aggregateCost = byMaterial.reduce((sum, row) => sum + row.aggregateCost, 0);
    const estimatedDieselLiters =
      totalDistanceKm * filters.vehicleFuelRateLiterPerKm +
      totalM3 * filters.plantDieselLiterPerM3 +
      totalM3 * filters.pumpDieselLiterPerM3;
    const estimatedDieselCost = estimatedDieselLiters * filters.dieselLiterPrice;
    const fuelSource: "ACTUAL" | "ESTIMATED" = fleetFuel.count > 0 ? "ACTUAL" : "ESTIMATED";
    const dieselLiters = fuelSource === "ACTUAL" ? fleetFuel.liters : estimatedDieselLiters;
    const dieselCost = fuelSource === "ACTUAL" ? fleetFuel.cost : estimatedDieselCost;
    const actualMaintenanceCost = maintenanceRecords.cost;
    const actualPartsCost = partsRecords.cost;
    const maintenanceCostSource: "ACTUAL" | "MANUAL" =
      maintenanceRecords.count > 0 || partsRecords.count > 0 ? "ACTUAL" : "MANUAL";
    const maintenanceCost =
      maintenanceCostSource === "ACTUAL" ? actualMaintenanceCost + actualPartsCost : filters.maintenanceCostFromTo;
    const totalCost =
      cementCost +
      aggregateCost +
      dieselCost +
      maintenanceCost +
      filters.laborCost +
      filters.electricityCost +
      filters.otherOverheads;
    const estimatedRevenue = byMaterial.reduce((sum, row) => sum + row.estimatedRevenue, 0);
    const averageSellingPricePerM3 = totalM3 > 0 ? estimatedRevenue / totalM3 : 0;
    const estimatedProfit = estimatedRevenue - totalCost;
    const costPerM3 = totalM3 > 0 ? totalCost / totalM3 : 0;
    const profitPerM3 = totalM3 > 0 ? estimatedProfit / totalM3 : 0;
    const profitMarginPercent = estimatedRevenue > 0 ? (estimatedProfit / estimatedRevenue) * 100 : 0;

    return {
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      note: "تحليل جدوى تقديري وليس حساباً محاسبياً رسمياً. يُستخدم المازوت والصيانة والقطع الفعلية من وحدة الأسطول عند توفرها.",
      totals: {
        totalM3,
        totalCementKg,
        cementStockMovementKg: cementStockMovement.totalKg,
        cementCost,
        totalAggregateM3,
        aggregateCost,
        totalDistanceKm,
        dieselLiters,
        dieselCost,
        estimatedDieselLiters,
        estimatedDieselCost,
        actualFuelLiters: fleetFuel.liters,
        actualFuelCost: fleetFuel.cost,
        fuelSource,
        maintenanceCost,
        maintenanceCostSource,
        actualMaintenanceCost,
        actualPartsCost,
        laborCost: filters.laborCost,
        electricityCost: filters.electricityCost,
        otherOverheads: filters.otherOverheads,
        totalCost,
        estimatedRevenue,
        averageSellingPricePerM3,
        estimatedProfit,
        costPerM3,
        profitPerM3,
        profitMarginPercent,
        maintenanceRecordsCount: maintenanceRecords.count + partsRecords.count
      },
      byMaterial,
      byVehicle
    };
  }

  private calculateMaterialSellingPrice(cementKgPerM3: number, grade300Price: number, priceStepPer50Kg: number): number {
    if (cementKgPerM3 <= 0) {
      return grade300Price;
    }

    const gradeStepCount = (cementKgPerM3 - 300) / 50;
    return Math.max(0, grade300Price + gradeStepCount * priceStepPer50Kg);
  }

  public castingTrend(dates: string[]): Array<{ date: string; quantityM3: number; ticketCount: number }> {
    const placeholders = dates.map(() => "?").join(",");
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          t.ticket_date AS date,
          COALESCE(SUM(t.delivered_quantity_m3), 0) AS quantityM3,
          COUNT(*) AS ticketCount
        FROM delivery_tickets t
        WHERE t.status = 'ACTIVE' AND t.ticket_date IN (${placeholders})
        GROUP BY t.ticket_date
      `
      )
      .all(...dates) as Array<{ date: string; quantityM3: number; ticketCount: number }>;

    const rowMap = new Map(rows.map((row) => [row.date, row]));
    return dates.map((date) => {
      const match = rowMap.get(date);
      return {
        date,
        quantityM3: match?.quantityM3 ?? 0,
        ticketCount: match?.ticketCount ?? 0
      };
    });
  }

  public cementTrend(dates: string[]): Array<{ date: string; consumptionKg: number; purchasesKg: number }> {
    const placeholders = dates.map(() => "?").join(",");
    const rows = this.sqlite
      .prepare(
        `
        SELECT
          occurred_at AS date,
          COALESCE(SUM(
            CASE
              WHEN direction = 'OUT' AND movement_type = 'ORDER_POSTING' THEN quantity_kg
              WHEN direction = 'IN' AND movement_type = 'ORDER_UNPOSTING' THEN -quantity_kg
              WHEN direction = 'OUT' THEN quantity_kg
              ELSE 0
            END
          ), 0) AS consumptionKg,
          COALESCE(SUM(CASE WHEN movement_type = 'PURCHASE' THEN quantity_kg ELSE 0 END), 0) AS purchasesKg
        FROM cement_stock_movements
        WHERE affects_balance = 1 AND occurred_at IN (${placeholders})
        GROUP BY occurred_at
      `
      )
      .all(...dates) as Array<{ date: string; consumptionKg: number; purchasesKg: number }>;

    const rowMap = new Map(rows.map((row) => [row.date, row]));
    return dates.map((date) => {
      const match = rowMap.get(date);
      return {
        date,
        consumptionKg: match?.consumptionKg ?? 0,
        purchasesKg: match?.purchasesKg ?? 0
      };
    });
  }

  public gradeDistribution(): Array<{ gradeName: string; quantityM3: number }> {
    return this.sqlite
      .prepare(
        `
        SELECT
          COALESCE(g.name, mix.name, 'غير محدد') AS gradeName,
          COALESCE(SUM(t.delivered_quantity_m3), 0) AS quantityM3
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures mix ON mix.id = o.mixture_id
        WHERE t.status = 'ACTIVE'
        GROUP BY gradeName
        ORDER BY quantityM3 DESC
        LIMIT 5
      `
      )
      .all() as Array<{ gradeName: string; quantityM3: number }>;
  }
}
