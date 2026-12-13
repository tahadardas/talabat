import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ يجب أن يكون بصيغة YYYY-MM-DD");
const optionalIsoDate = z.preprocess((value) => (value === "" ? null : value), isoDate.nullable().optional());
const optionalOdometer = z.preprocess(
  (value) => (value === "" || value == null ? null : value),
  z.number().int().nonnegative().nullable().optional()
);

export const fleetMaintenanceTypes = [
  "PREVENTIVE",
  "REPAIR",
  "INSPECTION",
  "TIRES",
  "BATTERY",
  "ACCIDENT",
  "OIL_CHANGE",
  "OTHER"
] as const;

export const fleetFuelTypes = ["DIESEL", "GASOLINE", "OTHER"] as const;

const odometerKm = z.number().int().nonnegative().max(5_000_000);

export const createFleetPartSchema = z.object({
  vehicleId: z.string().uuid(),
  partName: z.string().trim().min(1).max(200),
  category: z.string().trim().max(120).optional().default(""),
  partNumber: z.string().trim().max(120).optional().default(""),
  serialNumber: z.string().trim().max(160).optional().default(""),
  manufacturer: z.string().trim().max(160).optional().default(""),
  installedAt: isoDate,
  installedOdometerKm: z.number().int().nonnegative().max(5_000_000).default(0),
  cost: z.number().nonnegative().default(0),
  supplier: z.string().trim().max(200).optional().default(""),
  warrantyUntil: optionalIsoDate,
  maintenanceRecordId: z.preprocess((value) => (value === "" ? null : value), z.string().uuid().nullable().optional()),
  notes: z.string().trim().max(2000).optional().default("")
});

export const updateFleetPartSchema = createFleetPartSchema.omit({ vehicleId: true });

export const removeFleetPartSchema = z.object({
  removedAt: isoDate,
  removedOdometerKm: z.number().int().nonnegative().default(0),
  removalReason: z.string().trim().min(1).max(1000)
});

export const createFleetMaintenanceSchema = z.object({
  vehicleId: z.string().uuid(),
  maintenanceType: z.enum(fleetMaintenanceTypes),
  title: z.string().trim().min(1).max(200),
  performedAt: isoDate,
  odometerKm: z.number().int().nonnegative().max(5_000_000).default(0),
  workshop: z.string().trim().max(200).optional().default(""),
  invoiceNo: z.string().trim().max(120).optional().default(""),
  cost: z.number().nonnegative().default(0),
  description: z.string().trim().max(4000).optional().default(""),
  nextDueDate: optionalIsoDate,
  nextDueOdometerKm: optionalOdometer
});

export const updateFleetMaintenanceSchema = createFleetMaintenanceSchema.omit({ vehicleId: true });

export const voidFleetRecordSchema = z.object({
  voidReason: z.string().trim().min(1).max(1000)
});

export const fleetFuelEntrySchema = z
  .object({
    vehicleId: z.string().uuid(),
    fuelDate: isoDate,
    manualDistanceKm: z.number().nonnegative().max(5000).default(0),
    litersFilled: z.number().nonnegative().max(5000),
    unitPrice: z.number().nonnegative().max(1_000_000),
    station: z.string().trim().max(200).optional().default(""),
    supplierName: z.string().trim().max(200).optional().default(""),
    invoiceNo: z.string().trim().max(120).optional().default(""),
    fuelType: z.enum(fleetFuelTypes).optional().default("DIESEL"),
    fueledByName: z.string().trim().max(200).optional().default(""),
    expectedVersion: z.number().int().nonnegative().default(0),
    notes: z.string().trim().max(1000).optional().default("")
  })
  .refine(
    (entry) => entry.manualDistanceKm > 0 || entry.litersFilled > 0 || entry.notes.length > 0,
    { message: "يجب إدخال المسافة اليدوية أو كمية المازوت أو ملاحظة" }
  );

export const saveFleetFuelLedgerSchema = z
  .object({
    fuelDate: isoDate,
    entries: z.array(fleetFuelEntrySchema).max(1000)
  })
  .superRefine((value, context) => {
    const seen = new Set<string>();
    value.entries.forEach((entry, index) => {
      if (entry.fuelDate !== value.fuelDate) {
        context.addIssue({ code: "custom", path: ["entries", index, "fuelDate"], message: "تاريخ السطر لا يطابق تاريخ الدفتر" });
      }
      if (seen.has(entry.vehicleId)) {
        context.addIssue({ code: "custom", path: ["entries", index, "vehicleId"], message: "لا يمكن تكرار السيارة في دفتر اليوم نفسه" });
      }
      seen.add(entry.vehicleId);
    });
  });

export const fleetFuelReportFiltersSchema = z
  .object({
    fromDate: isoDate,
    toDate: isoDate,
    vehicleType: z.string().trim().max(120).optional().default("")
  })
  .refine((value) => value.fromDate <= value.toDate, { message: "تاريخ البداية يجب ألا يتجاوز تاريخ النهاية" });

export const fleetCostReportFiltersSchema = fleetFuelReportFiltersSchema;

export const fleetAlertsFilterSchema = z
  .object({
    withinDays: z.number().int().min(0).max(365).default(30),
    withinKm: z.number().int().min(0).max(100_000).default(1000)
  })
  .default({ withinDays: 30, withinKm: 1000 });

export const createOdometerReadingSchema = z.object({
  vehicleId: z.string().uuid(),
  readingDate: isoDate,
  odometerKm,
  notes: z.string().trim().max(1000).optional().default("")
});

export const voidOdometerReadingSchema = z.object({
  voidReason: z.string().trim().min(1).max(1000)
});

export const fleetAttachmentMimeTypes = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf"
] as const;

export const fleetAttachmentSchema = z.object({
  vehicleId: z.string().uuid(),
  entityType: z.enum(["MAINTENANCE", "PART"]),
  entityId: z.string().min(1),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(fleetAttachmentMimeTypes),
  sizeBytes: z.number().int().positive().max(1_572_864),
  dataBase64: z.string().min(1)
});

export const fleetSettingsSchema = z.object({
  tripDistanceFactor: z.number().min(1, "المعامل لا يمكن أن يقل عن 1").max(5, "المعامل لا يمكن أن يتجاوز 5")
});

export type CreateFleetPartInput = z.infer<typeof createFleetPartSchema>;
export type UpdateFleetPartInput = z.infer<typeof updateFleetPartSchema>;
export type RemoveFleetPartInput = z.infer<typeof removeFleetPartSchema>;
export type CreateFleetMaintenanceInput = z.infer<typeof createFleetMaintenanceSchema>;
export type UpdateFleetMaintenanceInput = z.infer<typeof updateFleetMaintenanceSchema>;
export type VoidFleetRecordInput = z.infer<typeof voidFleetRecordSchema>;
export type FleetFuelEntryInput = z.infer<typeof fleetFuelEntrySchema>;
export type SaveFleetFuelLedgerInput = z.infer<typeof saveFleetFuelLedgerSchema>;
export type FleetFuelReportFilters = z.infer<typeof fleetFuelReportFiltersSchema>;
export type FleetCostReportFilterInput = z.infer<typeof fleetCostReportFiltersSchema>;
export type FleetAlertsFilter = z.infer<typeof fleetAlertsFilterSchema>;
export type CreateOdometerReadingInput = z.infer<typeof createOdometerReadingSchema>;
export type VoidOdometerReadingInput = z.infer<typeof voidOdometerReadingSchema>;
export type FleetAttachmentInput = z.infer<typeof fleetAttachmentSchema>;
export type FleetSettingsInput = z.infer<typeof fleetSettingsSchema>;
