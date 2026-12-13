import type Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import {
  normalizeArabicSearchText,
  type CreateDeliveryTicketInput,
  type CreateOrderInput,
  type PostingStatus,
  type PrintStatus,
  type RecordStatus
} from "@ready-mix/domain";
import type { AppDatabase } from "../database";
import {
  concreteGrades,
  deliveryTickets,
  orders,
  mixtures,
  type ConcreteGrade,
  type DeliveryTicket,
  type Mixture,
  type Order
} from "../schema";
import { buildDeleteSafetyResult, type DeleteBlocker, type DeleteSafetyResult } from "./deleteSafety";
import { createId, timestamps, updatedAt } from "./helpers";

type SqliteValue = string | number | null;

export interface OrderListFilters {
  fromDate?: string;
  toDate?: string;
  customerId?: string;
  projectId?: string;
  pumpTypeId?: string;
  concreteGradeId?: string;
  mixtureId?: string;
  postingStatus?: PostingStatus | "";
  search?: string;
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
  postingStatus: PostingStatus;
}

export interface TicketDetailsRow extends DeliveryTicket {
  vehicleNo: string;
  plateNo: string;
  driverName: string;
}

export interface OrderDetails {
  order: Order;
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

export interface OrderDaySummary {
  orderCount: number;
  ticketCount: number;
  totalRequestedQuantityM3: number;
  totalDeliveredQuantityM3: number;
  totalCementConsumptionKg: number;
}

export class OrderRepository {
  public constructor(
    private readonly db: AppDatabase,
    private readonly sqlite: Database.Database
  ) {}

  public listOrders(filters: OrderListFilters = {}): OrderListRow[] {
    const conditions: string[] = [];
    const params: SqliteValue[] = [];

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
    if (filters.pumpTypeId) {
      conditions.push("o.pump_type_id = ?");
      params.push(filters.pumpTypeId);
    }
    if (filters.concreteGradeId) {
      conditions.push("o.concrete_grade_id = ?");
      params.push(filters.concreteGradeId);
    }
    if (filters.mixtureId) {
      conditions.push("o.mixture_id = ?");
      params.push(filters.mixtureId);
    }
    if (filters.postingStatus) {
      conditions.push("o.posting_status = ?");
      params.push(filters.postingStatus);
    }
    if (filters.search) {
      conditions.push(`
        (
          CAST(o.order_no AS TEXT) LIKE ?
          OR c.name LIKE ?
          OR c.search_name LIKE ?
          OR p.name LIKE ?
          OR p.search_name LIKE ?
          OR p.area LIKE ?
          OR p.address LIKE ?
          OR COALESCE(g.name, '') LIKE ?
          OR COALESCE(g.search_name, '') LIKE ?
          OR COALESCE(m.name, '') LIKE ?
          OR COALESCE(m.search_name, '') LIKE ?
          OR o.pump_type LIKE ?
          OR COALESCE(pt.name, '') LIKE ?
          OR COALESCE(pt.search_name, '') LIKE ?
          OR COALESCE(dl.name, '') LIKE ?
          OR COALESCE(dl.search_name, '') LIKE ?
        )
      `);
      const search = `%${filters.search}%`;
      const normalizedSearch = `%${normalizeArabicSearchText(filters.search)}%`;
      params.push(
        search,
        search,
        normalizedSearch,
        search,
        normalizedSearch,
        search,
        search,
        search,
        normalizedSearch,
        search,
        normalizedSearch,
        search,
        search,
        normalizedSearch,
        search,
        normalizedSearch
      );
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `
      SELECT
        o.id,
        o.order_no AS orderNo,
        o.order_date AS orderDate,
        o.customer_id AS customerId,
        c.name AS customerName,
        o.project_id AS projectId,
        p.name AS projectName,
        COALESCE(g.name, m.name, '') AS concreteGradeName,
        o.requested_quantity_m3 AS requestedQuantityM3,
        COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0) AS deliveredQuantityM3,
        MAX(o.requested_quantity_m3 - COALESCE(SUM(CASE WHEN t.status = 'ACTIVE' THEN t.delivered_quantity_m3 ELSE 0 END), 0), 0) AS remainingQuantityM3,
        o.distance_km AS distanceKm,
        o.pump_type AS pumpType,
        o.posting_status AS postingStatus,
        dl.name AS delegateName
      FROM orders o
      INNER JOIN customers c ON c.id = o.customer_id
      INNER JOIN projects p ON p.id = o.project_id
      LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
      LEFT JOIN mixtures m ON m.id = o.mixture_id
      LEFT JOIN pump_types pt ON pt.id = o.pump_type_id
      LEFT JOIN delegates dl ON dl.id = o.delegate_id
      LEFT JOIN delivery_tickets t ON t.order_id = o.id
      ${whereSql}
      GROUP BY o.id
      ORDER BY o.order_no ASC
    `;

    return this.sqlite.prepare(sql).all(...params) as OrderListRow[];
  }

  public getOrder(id: string): Order | undefined {
    return this.db.select().from(orders).where(eq(orders.id, id)).get();
  }

  public daySummary(orderDate: string): OrderDaySummary {
    const orderTotals = this.sqlite
      .prepare(
        `
        SELECT
          COUNT(*) AS orderCount,
          COALESCE(SUM(requested_quantity_m3), 0) AS totalRequestedQuantityM3
        FROM orders
        WHERE order_date = ?
      `
      )
      .get(orderDate) as { orderCount: number; totalRequestedQuantityM3: number };

    const ticketTotals = this.sqlite
      .prepare(
        `
        SELECT
          COUNT(t.id) AS ticketCount,
          COALESCE(SUM(t.delivered_quantity_m3), 0) AS totalDeliveredQuantityM3,
          COALESCE(SUM(t.delivered_quantity_m3 * COALESCE(g.cement_kg_per_m3, m.cement_kg_per_m3, 0)), 0) AS totalCementConsumptionKg
        FROM delivery_tickets t
        INNER JOIN orders o ON o.id = t.order_id
        LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
        LEFT JOIN mixtures m ON m.id = o.mixture_id
        WHERE o.order_date = ? AND t.status = 'ACTIVE'
      `
      )
      .get(orderDate) as { ticketCount: number; totalDeliveredQuantityM3: number; totalCementConsumptionKg: number };

    return {
      orderCount: orderTotals.orderCount,
      ticketCount: ticketTotals.ticketCount,
      totalRequestedQuantityM3: orderTotals.totalRequestedQuantityM3,
      totalDeliveredQuantityM3: ticketTotals.totalDeliveredQuantityM3,
      totalCementConsumptionKg: ticketTotals.totalCementConsumptionKg
    };
  }

   public getGrade(id: string): ConcreteGrade | undefined {
     return this.db.select().from(concreteGrades).where(eq(concreteGrades.id, id)).get();
   }

   public getMixture(id: string): Mixture | undefined {
     return this.db.select().from(mixtures).where(eq(mixtures.id, id)).get();
   }

   public getTicketsByOrder(orderId: string): DeliveryTicket[] {
     return this.db.select().from(deliveryTickets).where(eq(deliveryTickets.orderId, orderId)).all();
   }

   public getOrderDetails(orderId: string): OrderDetails {
     const header = this.sqlite
       .prepare(
         `
         SELECT
           o.*,
           COALESCE(c.name, '') AS customerName,
           COALESCE(c.phone, '') AS customerPhone,
           COALESCE(c.address, '') AS customerAddress,
           COALESCE(p.name, '') AS projectName,
           COALESCE(p.area, '') AS projectArea,
           COALESCE(p.address, '') AS projectAddress,
           g.id AS gradeId,
           g.name AS gradeName,
           g.cement_kg_per_m3 AS cementKgPerM3,
           g.status AS gradeStatus,
           g.created_at AS gradeCreatedAt,
           g.updated_at AS gradeUpdatedAt,
           m.id AS mixtureId,
           m.name AS mixtureName,
           m.cement_kg_per_m3 AS mixtureCementKgPerM3,
           m.status AS mixtureStatus,
           m.created_at AS mixtureCreatedAt,
           m.updated_at AS mixtureUpdatedAt,
           dl.name AS delegateName,
           ce.name AS castElementName
         FROM orders o
         LEFT JOIN customers c ON c.id = o.customer_id
         LEFT JOIN projects p ON p.id = o.project_id
         LEFT JOIN concrete_grades g ON g.id = o.concrete_grade_id
         LEFT JOIN mixtures m ON m.id = o.mixture_id
         LEFT JOIN delegates dl ON dl.id = o.delegate_id
         LEFT JOIN cast_elements ce ON ce.id = o.cast_element_id
         WHERE o.id = ?
         `
       )
       .get(orderId) as
       | (Record<string, unknown> & {
           customerName: string;
           customerPhone: string;
           customerAddress: string;
           projectName: string;
           projectArea: string;
           projectAddress: string;
           gradeId: string | null;
           gradeName: string | null;
           cementKgPerM3: number | null;
           gradeStatus: RecordStatus | null;
           gradeCreatedAt: string | null;
           gradeUpdatedAt: string | null;
           mixtureId: string | null;
           mixtureName: string | null;
           mixtureCementKgPerM3: number | null;
           mixtureStatus: RecordStatus | null;
           mixtureCreatedAt: string | null;
           mixtureUpdatedAt: string | null;
           delegateName: string | null;
           castElementName: string | null;
         })
       | undefined;

     if (!header) {
       throw new Error("Order not found.");
     }

     const order = this.getOrder(orderId);
     if (!order) {
       throw new Error("Order not found.");
     }

     const tickets = this.sqlite
       .prepare(
         `
         SELECT
           t.id,
           t.ticket_no AS ticketNo,
           t.order_id AS orderId,
           t.ticket_date AS ticketDate,
           t.departure_time AS departureTime,
           t.vehicle_id AS vehicleId,
           t.vehicle_ownership AS vehicleOwnership,
           t.driver_id AS driverId,
           t.delivered_quantity_m3 AS deliveredQuantityM3,
           t.ticket_distance_snapshot_km AS ticketDistanceSnapshotKm,
           t.status,
           t.print_status AS printStatus,
           t.print_count AS printCount,
           t.created_by AS createdBy,
           t.updated_by AS updatedBy,
           t.created_at AS createdAt,
           t.updated_at AS updatedAt,
           v.vehicle_no AS vehicleNo,
           v.plate_no AS plateNo,
           d.name AS driverName
         FROM delivery_tickets t
         INNER JOIN vehicles v ON v.id = t.vehicle_id
         INNER JOIN drivers d ON d.id = t.driver_id
         WHERE t.order_id = ?
         ORDER BY t.ticket_no ASC
         `
       )
       .all(orderId) as TicketDetailsRow[];

     const deliveredQuantityM3 = tickets
       .filter((ticket) => ticket.status === "ACTIVE")
       .reduce((sum, ticket) => sum + ticket.deliveredQuantityM3, 0);

     // Determine which material (grade or mixture) to use for cement calculation
     let cementKgPerM3: number = 0;
     let concreteGradeOrMixture: ConcreteGrade | Mixture | null = null;
     
     if (header.gradeId && header.gradeName) {
       concreteGradeOrMixture = {
         id: header.gradeId,
         name: header.gradeName,
         cementKgPerM3: header.cementKgPerM3 ?? 0,
         status: header.gradeStatus ?? "ACTIVE",
         createdAt: header.gradeCreatedAt ?? "",
         updatedAt: header.gradeUpdatedAt ?? "",
         legacySource: null,
         importedAt: null,
         searchName: null,
         usageCount: 0,
         lastUsedAt: null
       };
       cementKgPerM3 = header.cementKgPerM3 ?? 0;
     } else if (header.mixtureId && header.mixtureName) {
       concreteGradeOrMixture = {
         id: header.mixtureId,
         name: header.mixtureName,
         cementKgPerM3: header.mixtureCementKgPerM3 ?? 0,
         status: header.mixtureStatus ?? "ACTIVE",
         createdAt: header.mixtureCreatedAt ?? "",
         updatedAt: header.mixtureUpdatedAt ?? "",
         legacySource: null,
         importedAt: null,
         searchName: null,
         usageCount: 0,
         lastUsedAt: null
       };
       cementKgPerM3 = header.mixtureCementKgPerM3 ?? 0;
     }

     return {
       order,
       customerName: header.customerName || "زبون غير محدد",
       customerPhone: header.customerPhone || "",
       customerAddress: header.customerAddress || "",
       projectName: header.projectName || "مشروع غير محدد",
       projectArea: header.projectArea || "",
       projectAddress: header.projectAddress || "",
       concreteGrade: concreteGradeOrMixture as ConcreteGrade, // Temporary cast for compatibility
       mixture: concreteGradeOrMixture as Mixture, // Temporary cast for compatibility
       tickets,
       deliveredQuantityM3,
       remainingQuantityM3: Math.max(order.requestedQuantityM3 - deliveredQuantityM3, 0),
       cementConsumptionKg: deliveredQuantityM3 * cementKgPerM3,
       delegateName: header.delegateName || undefined,
       castElementName: header.castElementName || undefined
     };
   }

   public createOrder(orderNo: number, input: CreateOrderInput, actorUserId: string): Order {
    const stamp = timestamps();
    const row: Order = {
      id: createId(),
      orderNo,
      orderDate: input.orderDate,
      customerId: input.customerId,
      projectId: input.projectId,
      concreteGradeId: input.concreteGradeId ?? null,
      mixtureId: input.mixtureId ?? null,
      requestedQuantityM3: input.requestedQuantityM3,
      distanceKm: input.distanceKm,
      pumpType: input.pumpType,
      pumpTypeId: input.pumpTypeId ?? null,
      pumpOwnership: input.pumpOwnership ?? "owned",
      delegateId: input.delegateId ?? null,
      castElementId: input.castElementId ?? null,
      postingStatus: "DRAFT",
      postedAt: null,
      postedBy: null,
      unpostedAt: null,
      unpostedBy: null,
      unpostReason: "",
      createdBy: actorUserId,
      updatedBy: actorUserId,
      version: 1,
      legacySource: null,
      importedAt: null,
      legacyOrderId: null,
      importBatchId: null,
      ...stamp
    };
    this.db.insert(orders).values(row).run();
    return row;
  }

  public updateOrder(orderId: string, input: Partial<CreateOrderInput>, actorUserId: string): Order {
    this.db
      .update(orders)
      .set({ ...input, updatedBy: actorUserId, updatedAt: updatedAt() })
      .where(eq(orders.id, orderId))
      .run();
    const row = this.getOrder(orderId);
    if (!row) {
      throw new Error("Order not found.");
    }
    return row;
  }

  public createTicket(
    ticketNo: number,
    input: CreateDeliveryTicketInput,
    distanceSnapshotKm: number,
    rentalOwnerNameSnapshot: string,
    actorUserId: string
  ): DeliveryTicket {
    const stamp = timestamps();
    const row: DeliveryTicket = {
      id: createId(),
      ticketNo,
      orderId: input.orderId,
      ticketDate: input.ticketDate,
      departureTime: input.departureTime,
      vehicleId: input.vehicleId,
      vehicleOwnership: input.vehicleOwnership ?? "owned",
      rentalOwnerNameSnapshot,
      driverId: input.driverId,
      deliveredQuantityM3: input.deliveredQuantityM3,
      ticketDistanceSnapshotKm: distanceSnapshotKm,
      status: "ACTIVE",
      printStatus: "NOT_PRINTED",
      printCount: 0,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      version: 1,
      legacySource: null,
      importedAt: null,
      importBatchId: null,
      legacyTicketNo: null,
      ...stamp
    };
    this.db.insert(deliveryTickets).values(row).run();
    return row;
  }

  public cancelTicket(ticketId: string, actorUserId: string): DeliveryTicket {
    this.db
      .update(deliveryTickets)
      .set({ status: "CANCELLED", updatedBy: actorUserId, updatedAt: updatedAt() })
      .where(eq(deliveryTickets.id, ticketId))
      .run();
    const row = this.db.select().from(deliveryTickets).where(eq(deliveryTickets.id, ticketId)).get();
    if (!row) {
      throw new Error("Delivery ticket not found.");
    }
    return row;
  }

  public updateTicket(
    ticketId: string,
    input: Partial<Omit<CreateDeliveryTicketInput, "orderId">> & { rentalOwnerNameSnapshot?: string },
    actorUserId: string
  ): DeliveryTicket {
    this.db
      .update(deliveryTickets)
      .set({ ...input, updatedBy: actorUserId, updatedAt: updatedAt() })
      .where(eq(deliveryTickets.id, ticketId))
      .run();
    const row = this.db.select().from(deliveryTickets).where(eq(deliveryTickets.id, ticketId)).get();
    if (!row) {
      throw new Error("Delivery ticket not found.");
    }
    return row;
  }

  public updatePostingStatus(
    orderId: string,
    postingStatus: PostingStatus,
    actorUserId: string,
    extra: { unpostReason?: string } = {}
  ): Order {
    const now = new Date().toISOString();
    this.db
      .update(orders)
      .set({
        postingStatus,
        postedAt: postingStatus === "POSTED" ? now : undefined,
        postedBy: postingStatus === "POSTED" ? actorUserId : undefined,
        unpostedAt: postingStatus === "UNPOSTED" ? now : undefined,
        unpostedBy: postingStatus === "UNPOSTED" ? actorUserId : undefined,
        unpostReason: extra.unpostReason ?? undefined,
        updatedBy: actorUserId,
        updatedAt: now
      })
      .where(eq(orders.id, orderId))
      .run();
    const row = this.getOrder(orderId);
    if (!row) {
      throw new Error("Order not found.");
    }
    return row;
  }

  public updateTicketPrint(ticketId: string, printCount: number, printStatus: PrintStatus, actorUserId: string): DeliveryTicket {
    this.db
      .update(deliveryTickets)
      .set({ printCount, printStatus, updatedBy: actorUserId, updatedAt: updatedAt() })
      .where(eq(deliveryTickets.id, ticketId))
      .run();
    const row = this.db.select().from(deliveryTickets).where(eq(deliveryTickets.id, ticketId)).get();
    if (!row) {
      throw new Error("Delivery ticket not found.");
    }
    return row;
  }

  public getTicketDetails(ticketId: string): TicketDetailsRow {
    const row = this.sqlite
      .prepare(
        `
        SELECT
          t.id,
          t.ticket_no AS ticketNo,
          t.order_id AS orderId,
          t.ticket_date AS ticketDate,
          t.departure_time AS departureTime,
          t.vehicle_id AS vehicleId,
          t.vehicle_ownership AS vehicleOwnership,
          t.driver_id AS driverId,
          t.delivered_quantity_m3 AS deliveredQuantityM3,
          t.ticket_distance_snapshot_km AS ticketDistanceSnapshotKm,
          t.status,
          t.print_status AS printStatus,
          t.print_count AS printCount,
          t.created_by AS createdBy,
          t.updated_by AS updatedBy,
          t.created_at AS createdAt,
          t.updated_at AS updatedAt,
          v.vehicle_no AS vehicleNo,
          v.plate_no AS plateNo,
          d.name AS driverName
        FROM delivery_tickets t
        INNER JOIN vehicles v ON v.id = t.vehicle_id
        INNER JOIN drivers d ON d.id = t.driver_id
        WHERE t.id = ?
      `
      )
      .get(ticketId) as TicketDetailsRow | undefined;

    if (!row) {
      throw new Error("Delivery ticket not found.");
    }
    return row;
  }

  public getOrderDeleteBlockers(orderId: string): DeleteSafetyResult {
    const order = this.getOrder(orderId);
    if (!order) {
      throw new Error("الطلبية غير موجودة.");
    }

    const blockers: DeleteBlocker[] = [];
    if (order.postingStatus === "POSTED") {
      blockers.push({
        type: "posting_status",
        label: "حالة الترحيل",
        count: 1,
        examples: [`الطلبية رقم ${order.orderNo} مرحلة`]
      });
    }

    const tickets = this.getTicketsByOrder(orderId);
    if (tickets.length > 0) {
      blockers.push({
        type: "delivery_tickets",
        label: "إيصالات",
        count: tickets.length,
        examples: tickets.slice(0, 5).map((ticket) => `إيصال رقم ${ticket.ticketNo}`)
      });
    }

    return buildDeleteSafetyResult(blockers);
  }

  public canDeleteOrder(orderId: string): DeleteSafetyResult {
    return this.getOrderDeleteBlockers(orderId);
  }

  public getTicketDeleteBlockers(ticketId: string): DeleteSafetyResult {
    const ticket = this.getTicketDetails(ticketId);
    const order = this.getOrder(ticket.orderId);
    if (!order) {
      throw new Error("الطلبية المرتبطة بالإيصال غير موجودة.");
    }

    const blockers: DeleteBlocker[] = [];
    if (order.postingStatus === "POSTED") {
      blockers.push({
        type: "posted_order",
        label: "طلبية مرحلة",
        count: 1,
        examples: [`الطلبية رقم ${order.orderNo}`]
      });
    }

    return buildDeleteSafetyResult(blockers);
  }

  public canDeleteTicket(ticketId: string): DeleteSafetyResult {
    return this.getTicketDeleteBlockers(ticketId);
  }

  public deleteOrder(orderId: string): number {
    const order = this.getOrder(orderId);
    if (!order) {
      throw new Error("الطلبية غير موجودة.");
    }
    if (order.postingStatus === "POSTED") {
      throw new Error("لا يمكن حذف طلبية مرحلة. قم بإلغاء الترحيل أولاً إذا كان لديك صلاحية.");
    }
    if (this.getTicketsByOrder(orderId).length > 0) {
      throw new Error("لا يمكن حذف الطلبية لأنها تحتوي على إيصالات. احذف الإيصالات أولاً إذا كانت غير مرحلة ومسموح حذفها.");
    }

    const detachedCementMovements = this.detachCementMovementsFromDeletedOrder(order.id, order.orderNo);
    this.sqlite.prepare("DELETE FROM orders WHERE id = ?").run(orderId);
    return detachedCementMovements;
  }

  private detachCementMovementsFromDeletedOrder(orderId: string, orderNo: number): number {
    const note = `فصلت حركة الإسمنت عن طلبية محذوفة رقم ${orderNo}.`;
    const result = this.sqlite
      .prepare(
        `
        UPDATE cement_stock_movements
        SET order_id = NULL,
            notes = CASE
              WHEN TRIM(COALESCE(notes, '')) = '' THEN ?
              ELSE notes || ' | ' || ?
            END
        WHERE order_id = ?
      `
      )
      .run(note, note, orderId);
    return Number(result.changes ?? 0);
  }

  public deleteTicket(ticketId: string): void {
    const ticket = this.getTicketDetails(ticketId);
    const order = this.getOrder(ticket.orderId);
    if (!order) {
      throw new Error("الطلبية المرتبطة بالإيصال غير موجودة.");
    }
    if (order.postingStatus === "POSTED") {
      throw new Error("لا يمكن حذف الإيصال لأن طلبيته مرحلة. قم بإلغاء الترحيل أولاً إذا كان لديك صلاحية.");
    }

    this.sqlite.prepare("DELETE FROM delivery_tickets WHERE id = ?").run(ticketId);
  }
}
