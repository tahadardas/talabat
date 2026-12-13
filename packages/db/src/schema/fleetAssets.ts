import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { users } from "./auth";
import { vehicles } from "./catalog";

export const vehicleMaintenanceRecords = sqliteTable(
  "vehicle_maintenance_records",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "restrict" }),
    maintenanceType: text("maintenance_type").notNull(),
    title: text("title").notNull(),
    performedAt: text("performed_at").notNull(),
    odometerKm: integer("odometer_km").notNull().default(0),
    workshop: text("workshop").notNull().default(""),
    invoiceNo: text("invoice_no").notNull().default(""),
    cost: real("cost").notNull().default(0),
    description: text("description").notNull().default(""),
    nextDueDate: text("next_due_date"),
    nextDueOdometerKm: integer("next_due_odometer_km"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    voidedAt: text("voided_at"),
    voidedBy: text("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason").notNull().default(""),
    legacySource: text("legacy_source"),
    legacyId: text("legacy_id")
  },
  (table) => ({
    vehicleDateIdx: index("vehicle_maintenance_records_vehicle_date_idx").on(table.vehicleId, table.performedAt),
    nextDueDateIdx: index("vehicle_maintenance_records_next_due_date_idx").on(table.nextDueDate),
    statusIdx: index("vehicle_maintenance_records_status_idx").on(table.status)
  })
);

export const vehicleAssetParts = sqliteTable(
  "vehicle_asset_parts",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "restrict" }),
    maintenanceRecordId: text("maintenance_record_id").references(() => vehicleMaintenanceRecords.id, { onDelete: "set null" }),
    partName: text("part_name").notNull(),
    category: text("category").notNull().default(""),
    partNumber: text("part_number").notNull().default(""),
    serialNumber: text("serial_number").notNull().default(""),
    manufacturer: text("manufacturer").notNull().default(""),
    installedAt: text("installed_at").notNull(),
    installedOdometerKm: integer("installed_odometer_km").notNull().default(0),
    cost: real("cost").notNull().default(0),
    supplier: text("supplier").notNull().default(""),
    warrantyUntil: text("warranty_until"),
    status: text("status").notNull().default("INSTALLED"),
    removedAt: text("removed_at"),
    removedOdometerKm: integer("removed_odometer_km"),
    removalReason: text("removal_reason").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    voidedAt: text("voided_at"),
    voidedBy: text("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason").notNull().default("")
  },
  (table) => ({
    vehicleStatusIdx: index("vehicle_asset_parts_vehicle_status_idx").on(table.vehicleId, table.status),
    serialIdx: index("vehicle_asset_parts_serial_idx").on(table.serialNumber),
    activeSerialUnique: uniqueIndex("vehicle_asset_parts_active_serial_unique")
      .on(table.serialNumber)
      .where("status = 'INSTALLED' AND serial_number <> ''" as never)
  })
);

export const vehicleDailyFuelEntries = sqliteTable(
  "vehicle_daily_fuel_entries",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "restrict" }),
    fuelDate: text("fuel_date").notNull(),
    distanceKm: real("distance_km").notNull().default(0),
    litersFilled: real("liters_filled").notNull().default(0),
    unitPrice: real("unit_price").notNull().default(0),
    totalCost: real("total_cost").notNull().default(0),
    notes: text("notes").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    status: text("status").notNull().default("ACTIVE"),
    voidedAt: text("voided_at"),
    voidedBy: text("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason").notNull().default(""),
    station: text("station").notNull().default(""),
    supplierName: text("supplier_name").notNull().default(""),
    invoiceNo: text("invoice_no").notNull().default(""),
    fuelType: text("fuel_type").notNull().default("DIESEL"),
    fueledByName: text("fueled_by_name").notNull().default(""),
    manualDistanceKm: real("manual_distance_km").notNull().default(0)
  },
  (table) => ({
    vehicleDateUnique: uniqueIndex("vehicle_daily_fuel_entries_vehicle_date_unique").on(table.vehicleId, table.fuelDate),
    dateIdx: index("vehicle_daily_fuel_entries_date_idx").on(table.fuelDate),
    vehicleDateIdx: index("vehicle_daily_fuel_entries_vehicle_date_idx").on(table.vehicleId, table.fuelDate),
    statusIdx: index("vehicle_daily_fuel_entries_status_idx").on(table.status, table.fuelDate)
  })
);

export const vehicleOdometerReadings = sqliteTable(
  "vehicle_odometer_readings",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "restrict" }),
    readingDate: text("reading_date").notNull(),
    odometerKm: integer("odometer_km").notNull(),
    source: text("source").notNull().default("MANUAL"),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    notes: text("notes").notNull().default(""),
    status: text("status").notNull().default("ACTIVE"),
    voidedAt: text("voided_at"),
    voidedBy: text("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason").notNull().default(""),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    vehicleDateIdx: index("vehicle_odometer_readings_vehicle_date_idx").on(table.vehicleId, table.readingDate)
  })
);

export const vehicleFleetAttachments = sqliteTable(
  "vehicle_fleet_attachments",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id").notNull().references(() => vehicles.id, { onDelete: "restrict" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    dataBase64: text("data_base64").notNull(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull()
  },
  (table) => ({
    entityIdx: index("vehicle_fleet_attachments_entity_idx").on(table.entityType, table.entityId),
    vehicleIdx: index("vehicle_fleet_attachments_vehicle_idx").on(table.vehicleId)
  })
);

export const fleetSettings = sqliteTable("fleet_settings", {
  id: text("id").primaryKey(),
  tripDistanceFactor: real("trip_distance_factor").notNull().default(1),
  updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: text("updated_at").notNull()
});

export type VehicleMaintenanceRecord = typeof vehicleMaintenanceRecords.$inferSelect;
export type VehicleAssetPart = typeof vehicleAssetParts.$inferSelect;
export type VehicleDailyFuelEntry = typeof vehicleDailyFuelEntries.$inferSelect;
export type VehicleOdometerReading = typeof vehicleOdometerReadings.$inferSelect;
export type VehicleFleetAttachment = typeof vehicleFleetAttachments.$inferSelect;
export type FleetSetting = typeof fleetSettings.$inferSelect;
