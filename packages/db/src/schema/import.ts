import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { timestamps } from "../repositories/helpers";

export const importBatches = sqliteTable("import_batches", {
  id: text("id").primaryKey(),
  batchType: text("batch_type").notNull(), // e.g. "LEGACY_FILEMAKER"
  ordersFileName: text("orders_file_name"),
  ticketsFileName: text("tickets_file_name"),
  status: text("status").notNull(), // "PENDING", "COMPLETED", "FAILED"
  isDryRun: integer("is_dry_run", { mode: "boolean" }).notNull().default(false),
  totalOrders: integer("total_orders").notNull().default(0),
  totalTickets: integer("total_tickets").notNull().default(0),
  importedOrders: integer("imported_orders").notNull().default(0),
  importedTickets: integer("imported_tickets").notNull().default(0),
  unmatchedTickets: integer("unmatched_tickets").notNull().default(0),
  warningsCount: integer("warnings_count").notNull().default(0),
  errorsCount: integer("errors_count").notNull().default(0),
  startedBy: text("started_by").notNull(),
  startedAt: text("started_at").notNull(),
  completedAt: text("completed_at"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull()
});

export const importErrors = sqliteTable("import_errors", {
  id: text("id").primaryKey(),
  importBatchId: text("import_batch_id").notNull().references(() => importBatches.id),
  fileType: text("file_type"), // "ORDERS", "TICKETS"
  rowNumber: integer("row_number"),
  severity: text("severity").notNull(), // "INFO", "WARNING", "ERROR"
  code: text("code"),
  message: text("message").notNull(),
  rawDataJson: text("raw_data_json"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull()
});

export type ImportBatch = typeof importBatches.$inferSelect;
export type NewImportBatch = typeof importBatches.$inferInsert;
export type ImportError = typeof importErrors.$inferSelect;
export type NewImportError = typeof importErrors.$inferInsert;
