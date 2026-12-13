import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { RecordStatus } from "@ready-mix/domain";
import { users } from "./auth";

export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    address: text("address").notNull().default(""),
    taxNumber: text("tax_number").notNull().default(""),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    legacySource: text("legacy_source"),
    importedAt: text("imported_at"),
    searchName: text("search_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    nameIdx: index("customers_name_idx").on(table.name),
    searchNameIdx: index("customers_search_name_idx").on(table.searchName)
  })
);

export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    area: text("area").notNull().default(""),
    address: text("address").notNull().default(""),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    legacySource: text("legacy_source"),
    importedAt: text("imported_at"),
    searchName: text("search_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    customerIdx: index("projects_customer_idx").on(table.customerId),
    customerNameUnique: uniqueIndex("projects_customer_name_unique").on(table.customerId, table.name),
    searchNameIdx: index("projects_search_name_idx").on(table.searchName)
  })
);

export const drivers = sqliteTable("drivers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  licenseNo: text("license_no").notNull().default(""),
  status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  legacySource: text("legacy_source"),
  importedAt: text("imported_at"),
  searchName: text("search_name"),
  usageCount: integer("usage_count").notNull().default(0),
  lastUsedAt: text("last_used_at")
});

export const vehicles = sqliteTable(
  "vehicles",
  {
    id: text("id").primaryKey(),
    vehicleNo: text("vehicle_no").notNull(),
    plateNo: text("plate_no").notNull(),
    modelName: text("model_name").notNull().default(""),
    type: text("type").notNull().default(""),
    ownership: text("ownership").notNull().default("owned"),
    rentalOwnerName: text("rental_owner_name").notNull().default(""),
    rentalStartDate: text("rental_start_date").notNull().default(""),
    rentalEndDate: text("rental_end_date").notNull().default(""),
    defaultDriverId: text("default_driver_id").references(() => drivers.id, { onDelete: "set null" }),
    pumpTypeId: text("pump_type_id").references(() => pumpTypes.id, { onDelete: "set null" }),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    legacySource: text("legacy_source"),
    importedAt: text("imported_at"),
    searchVehicleNo: text("search_vehicle_no"),
    searchPlateNo: text("search_plate_no"),
    searchModelName: text("search_model_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    vehicleNoUnique: uniqueIndex("vehicles_vehicle_no_unique").on(table.vehicleNo),
    plateNoIdx: index("vehicles_plate_no_idx").on(table.plateNo),
    searchVehicleNoIdx: index("vehicles_search_no_idx").on(table.searchVehicleNo),
    searchPlateNoIdx: index("vehicles_search_plate_idx").on(table.searchPlateNo),
    searchModelNameIdx: index("vehicles_search_model_name_idx").on(table.searchModelName)
  })
);

export const vehicleOilChanges = sqliteTable(
  "vehicle_oil_changes",
  {
    id: text("id").primaryKey(),
    vehicleId: text("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    changedAt: text("changed_at").notNull(),
    odometerKm: integer("odometer_km").notNull().default(0),
    notes: text("notes").notNull().default(""),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull()
  },
  (table) => ({
    vehicleChangedAtIdx: index("vehicle_oil_changes_vehicle_changed_idx").on(table.vehicleId, table.changedAt)
  })
);

export const concreteGrades = sqliteTable(
  "concrete_grades",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    cementKgPerM3: integer("cement_kg_per_m3").notNull(),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    legacySource: text("legacy_source"),
    importedAt: text("imported_at"),
    searchName: text("search_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    nameUnique: uniqueIndex("concrete_grades_name_unique").on(table.name),
    searchNameIdx: index("concrete_grades_search_name_idx").on(table.searchName)
  })
);

export const pumpTypes = sqliteTable(
  "pump_types",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    searchName: text("search_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    nameUnique: uniqueIndex("pump_types_name_unique").on(table.name),
    searchNameIdx: index("pump_types_search_name_idx").on(table.searchName)
  })
);

export const delegates = sqliteTable(
  "delegates",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    searchName: text("search_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    nameUnique: uniqueIndex("delegates_name_unique").on(table.name),
    searchNameIdx: index("delegates_search_name_idx").on(table.searchName)
  })
);

export const castElements = sqliteTable(
  "cast_elements",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    searchName: text("search_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    nameUnique: uniqueIndex("cast_elements_name_unique").on(table.name),
    searchNameIdx: index("cast_elements_search_name_idx").on(table.searchName)
  })
);

export const mixtures = sqliteTable(
  "mixtures",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    cementKgPerM3: integer("cement_kg_per_m3").notNull(),
    status: text("status").$type<RecordStatus>().notNull().default("ACTIVE"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    searchName: text("search_name"),
    usageCount: integer("usage_count").notNull().default(0),
    lastUsedAt: text("last_used_at")
  },
  (table) => ({
    nameUnique: uniqueIndex("mixtures_name_unique").on(table.name),
    searchNameIdx: index("mixtures_search_name_idx").on(table.searchName)
  })
);

export type Customer = typeof customers.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Driver = typeof drivers.$inferSelect;
export type Vehicle = typeof vehicles.$inferSelect;
export type VehicleOilChange = typeof vehicleOilChanges.$inferSelect;
export type ConcreteGrade = typeof concreteGrades.$inferSelect;
export type PumpType = typeof pumpTypes.$inferSelect;
export type Delegate = typeof delegates.$inferSelect;
export type CastElement = typeof castElements.$inferSelect;
export type Mixture = typeof mixtures.$inferSelect;
