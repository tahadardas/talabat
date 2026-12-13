import { z } from "zod";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ يجب أن يكون بصيغة YYYY-MM-DD.");

export const createLeasedOutTicketSchema = z.object({
  ticketDate: isoDateSchema,
  vehicleId: z.string().uuid(),
  customerName: z.string().trim().min(1).max(200),
  deliveredQuantityM3: z.number().nonnegative("الكمية المنقولة لا يمكن أن تكون سالبة."),
  fuelConsumedLiters: z.number().nonnegative("كمية المازوت لا يمكن أن تكون سالبة."),
  notes: z.string().trim().max(2000).optional().default("")
});

export type CreateLeasedOutTicketInput = z.infer<typeof createLeasedOutTicketSchema>;
