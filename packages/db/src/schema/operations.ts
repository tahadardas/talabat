import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { DeliveryTicketStatus, PostingStatus, PrintStatus } from "@ready-mix/domain";
import { users } from "./auth";
import { castElements, concreteGrades, customers, delegates, drivers, mixtures, projects, pumpTypes, vehicles } from "./catalog";

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    orderNo: integer("order_no").notNull(),
    orderDate: text("order_date").notNull(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    concreteGradeId: text("concrete_grade_id").references(() => concreteGrades.id, { onDelete: "restrict" }),
    mixtureId: text("mixture_id").references(() => mixtures.id, { onDelete: "restrict" }),
    requestedQuantityM3: real("requested_quantity_m3").notNull(),
    distanceKm: real("distance_km").notNull(),
    pumpType: text("pump_type").notNull().default(""),
    pumpTypeId: text("pump_type_id").references(() => pumpTypes.id, { onDelete: "set null" }),
    pumpOwnership: text("pump_ownership").notNull().default("owned"),
    delegateId: text("delegate_id").references(() => delegates.id, { onDelete: "set null" }),
    castElementId: text("cast_element_id").references(() => castElements.id, { onDelete: "set null" }),
    postingStatus: text("posting_status").$type<PostingStatus>().notNull().default("DRAFT"),
    postedAt: text("posted_at"),
    postedBy: text("posted_by").references(() => users.id, { onDelete: "set null" }),
    unpostedAt: text("unposted_at"),
    unpostedBy: text("unposted_by").references(() => users.id, { onDelete: "set null" }),
    unpostReason: text("unpost_reason").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    legacyOrderId: text("legacy_order_id"),
    legacySource: text("legacy_source"),
    importedAt: text("imported_at"),
    importBatchId: text("import_batch_id")
  },
  (table) => ({
    orderNoUnique: uniqueIndex("orders_order_no_unique").on(table.orderNo),
    dateIdx: index("orders_order_date_idx").on(table.orderDate),
    statusIdx: index("orders_posting_status_idx").on(table.postingStatus),
    pumpOwnershipDateIdx: index("orders_pump_ownership_date_idx").on(table.pumpOwnership, table.orderDate),
    customerIdx: index("orders_customer_idx").on(table.customerId),
    legacyUnique: uniqueIndex("orders_legacy_unique").on(table.legacySource, table.legacyOrderId)
  })
);

export const deliveryTickets = sqliteTable(
  "delivery_tickets",
  {
    id: text("id").primaryKey(),
    ticketNo: integer("ticket_no").notNull(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    ticketDate: text("ticket_date").notNull(),
    departureTime: text("departure_time").notNull(),
    vehicleId: text("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    vehicleOwnership: text("vehicle_ownership").notNull().default("owned"),
    rentalOwnerNameSnapshot: text("rental_owner_name_snapshot").notNull().default(""),
    driverId: text("driver_id")
      .notNull()
      .references(() => drivers.id, { onDelete: "restrict" }),
    deliveredQuantityM3: real("delivered_quantity_m3").notNull(),
    ticketDistanceSnapshotKm: real("ticket_distance_snapshot_km").notNull(),
    status: text("status").$type<DeliveryTicketStatus>().notNull().default("ACTIVE"),
    printStatus: text("print_status").$type<PrintStatus>().notNull().default("NOT_PRINTED"),
    printCount: integer("print_count").notNull().default(0),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    legacyTicketNo: text("legacy_ticket_no"),
    legacySource: text("legacy_source"),
    importedAt: text("imported_at"),
    importBatchId: text("import_batch_id")
  },
  (table) => ({
    ticketNoUnique: uniqueIndex("delivery_tickets_ticket_no_unique").on(table.ticketNo),
    orderIdx: index("delivery_tickets_order_idx").on(table.orderId),
    vehicleDateIdx: index("delivery_tickets_vehicle_date_idx").on(table.vehicleId, table.ticketDate),
    dateStatusIdx: index("delivery_tickets_date_status_idx").on(table.ticketDate, table.status),
    legacyUnique: uniqueIndex("delivery_tickets_legacy_unique").on(table.legacySource, table.legacyTicketNo)
  })
);

export type Order = typeof orders.$inferSelect;
export type DeliveryTicket = typeof deliveryTickets.$inferSelect;

export const leasedOutTickets = sqliteTable(
  "leased_out_tickets",
  {
    id: text("id").primaryKey(),
    ticketNo: integer("ticket_no").notNull(),
    ticketDate: text("ticket_date").notNull(),
    vehicleId: text("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    customerName: text("customer_name").notNull(),
    deliveredQuantityM3: real("delivered_quantity_m3").notNull().default(0.0),
    fuelConsumedLiters: real("fuel_consumed_liters").notNull().default(0.0),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    ticketNoUnique: uniqueIndex("leased_out_tickets_ticket_no_unique").on(table.ticketNo),
    vehicleDateIdx: index("leased_out_tickets_vehicle_date_idx").on(table.vehicleId, table.ticketDate),
    dateIdx: index("leased_out_tickets_ticket_date_idx").on(table.ticketDate),
    customerNameIdx: index("leased_out_tickets_customer_name_idx").on(table.customerName)
  })
);

export type LeasedOutTicket = typeof leasedOutTickets.$inferSelect;
