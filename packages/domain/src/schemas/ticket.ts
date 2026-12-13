import { z } from "zod";

export const createDeliveryTicketSchema = z.object({
  orderId: z.string().trim().min(1, "الطلبية مطلوبة"),
  ticketDate: z.string().min(1, "التاريخ مطلوب"),
  departureTime: z.string().min(1, "وقت المغادرة مطلوب"),
  vehicleId: z.string().trim().min(1, "السيارة مطلوبة"),
  vehicleOwnership: z.enum(["owned", "rented"]).optional().default("owned"),
  driverId: z.string().trim().min(1, "السائق مطلوب"),
  deliveredQuantityM3: z.number().positive("الكمية يجب أن تكون أكبر من صفر")
});

export type CreateDeliveryTicketInput = z.infer<typeof createDeliveryTicketSchema>;
