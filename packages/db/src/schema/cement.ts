import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { CementDirection, CementMovementType } from "@ready-mix/domain";
import { users } from "./auth";
import { orders } from "./operations";

export const cementPurchases = sqliteTable(
  "cement_purchases",
  {
    id: text("id").primaryKey(),
    supplierName: text("supplier_name").notNull(),
    purchaseDate: text("purchase_date").notNull(),
    quantityKg: real("quantity_kg").notNull(),
    unitPrice: real("unit_price").notNull().default(0),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    purchaseDateIdx: index("cement_purchases_date_idx").on(table.purchaseDate)
  })
);

export const cementStockMovements = sqliteTable(
  "cement_stock_movements",
  {
    id: text("id").primaryKey(),
    occurredAt: text("occurred_at").notNull(),
    direction: text("direction").$type<CementDirection>().notNull(),
    movementType: text("movement_type").$type<CementMovementType>().notNull(),
    quantityKg: real("quantity_kg").notNull(),
    orderId: text("order_id").references(() => orders.id, { onDelete: "restrict" }),
    purchaseId: text("purchase_id").references(() => cementPurchases.id, { onDelete: "restrict" }),
    notes: text("notes").notNull().default(""),
    affectsBalance: integer("affects_balance", { mode: "boolean" }).notNull().default(true),
    legacySource: text("legacy_source"),
    importBatchId: text("import_batch_id"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull()
  },
  (table) => ({
    occurredAtIdx: index("cement_stock_movements_occurred_idx").on(table.occurredAt),
    orderIdx: index("cement_stock_movements_order_idx").on(table.orderId),
    typeIdx: index("cement_stock_movements_type_idx").on(table.movementType)
  })
);

export type CementPurchase = typeof cementPurchases.$inferSelect;
export type CementStockMovement = typeof cementStockMovements.$inferSelect;
