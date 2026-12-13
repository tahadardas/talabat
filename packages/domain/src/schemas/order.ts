import { z } from "zod";
import { postingStatuses } from "../types/enums";

export const orderFieldsSchema = z.object({
  orderDate: z.string().min(1, "التاريخ مطلوب"),
  customerId: z.string().trim().min(1, "الزبون مطلوب"),
  projectId: z.string().trim().min(1, "المشروع مطلوب"),
  concreteGradeId: z.preprocess((val) => (val === "" ? null : val), z.string().trim().min(1, "العيار غير صالح").nullable().optional()),
  mixtureId: z.preprocess((val) => (val === "" ? null : val), z.string().trim().min(1, "الخلطة غير صالحة").nullable().optional()),
  requestedQuantityM3: z.coerce
    .number({ message: "الكمية المطلوبة مطلوبة" })
    .positive("الكمية المطلوبة يجب أن تكون أكبر من صفر"),
  distanceKm: z.coerce
    .number({ message: "المسافة مطلوبة" })
    .positive("المسافة يجب أن تكون أكبر من صفر"),
  pumpType: z.string().trim().max(120).optional().default(""),
  pumpTypeId: z.preprocess((val) => (val === "" ? null : val), z.string().trim().min(1).nullable().optional()),
  delegateId: z.preprocess((val) => (val === "" ? null : val), z.string().trim().min(1).nullable().optional()),
  castElementId: z.preprocess((val) => (val === "" ? null : val), z.string().trim().min(1).nullable().optional()),
  pumpOwnership: z.enum(["owned", "rented"], {
    message: "ملكية المضخة مطلوبة"
  })
});

export const createOrderSchema = orderFieldsSchema.refine((data) => {
  // Either concreteGradeId or mixtureId must be provided, but not both
  const hasGrade = !!data.concreteGradeId;
  const hasMixture = !!data.mixtureId;
  return (hasGrade || hasMixture) && !(hasGrade && hasMixture);
}, {
  message: "يجب تحديد إما العيار أو الخلطة، وليس كلاهما معاً",
  path: ["concreteGradeId"]
});

export const updateOrderSchema = orderFieldsSchema.partial().extend({
  id: z.string().trim().min(1, "معرف الطلبية مطلوب"),
  postingStatus: z.enum(postingStatuses).optional()
}).refine((data) => {
  // If both are provided in the input, they cannot be both set.
  if (data.concreteGradeId && data.mixtureId) {
    return false;
  }
  return true;
}, {
  message: "لا يمكن تحديد العيار والخلطة معاً",
  path: ["concreteGradeId", "mixtureId"]
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;

