import { z } from "zod";

export const createDeliveryTicketSchema = z.object({
  orderId: z.string().uuid(),
  ticketDate: z.string().min(1),
  departureTime: z.string().min(1),
  vehicleId: z.string().uuid(),
  vehicleOwnership: z.enum(["owned", "rented"]).optional().default("owned"),
  driverId: z.string().uuid(),
  deliveredQuantityM3: z.number().positive()
});

export type CreateDeliveryTicketInput = z.infer<typeof createDeliveryTicketSchema>;
