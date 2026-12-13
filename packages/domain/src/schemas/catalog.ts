import { z } from "zod";

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(80).optional().default(""),
  address: z.string().trim().max(500).optional().default(""),
  taxNumber: z.string().trim().max(100).optional().default("")
});

export const createProjectSchema = z.object({
  customerId: z.string().trim().min(1, "الزبون مطلوب"),
  name: z.string().trim().min(1).max(200),
  area: z.string().trim().max(200).optional().default(""),
  address: z.string().trim().max(500).optional().default("")
});

export const createVehicleSchema = z.object({
  vehicleNo: z.string().trim().min(1).max(80),
  plateNo: z.string().trim().min(1).max(80),
  modelName: z.string().trim().max(160).optional().default(""),
  type: z.string().trim().max(120).optional().default(""),
  ownership: z.preprocess((value) => (value === "" || value == null ? "owned" : value), z.enum(["owned", "rented"])).default("owned"),
  rentalOwnerName: z.string().trim().max(200).optional().default(""),
  rentalStartDate: z.string().trim().max(20).optional().default(""),
  rentalEndDate: z.string().trim().max(20).optional().default(""),
  defaultDriverId: z.preprocess((val) => (val === "" ? null : val), z.string().trim().min(1).nullable().optional()),
  pumpTypeId: z.preprocess((val) => (val === "" ? null : val), z.string().trim().min(1).nullable().optional())
});

export const createDriverSchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(80).optional().default(""),
  licenseNo: z.string().trim().max(100).optional().default("")
});

export const createConcreteGradeSchema = z.object({
  name: z.string().trim().min(1).max(80),
  cementKgPerM3: z.number().positive()
});

export const createPumpTypeSchema = z.object({
  name: z.string().trim().min(1).max(80)
});

export const createDelegateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(80).optional().default("")
});

export const createCastElementSchema = z.object({
  name: z.string().trim().min(1).max(80)
});

export const createMixtureSchema = z.object({
  name: z.string().trim().min(1).max(80),
  cementKgPerM3: z.number().positive()
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type CreateDelegateInput = z.infer<typeof createDelegateSchema>;
export type CreateDriverInput = z.infer<typeof createDriverSchema>;
export type CreateConcreteGradeInput = z.infer<typeof createConcreteGradeSchema>;
export type CreatePumpTypeInput = z.infer<typeof createPumpTypeSchema>;
export type CreateCastElementInput = z.infer<typeof createCastElementSchema>;
export type CreateMixtureInput = z.infer<typeof createMixtureSchema>;
