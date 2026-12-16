import { z } from "zod";
export const paymentFormSchema = z.object({
    paymentMethod: z.string().min(1, "Payment method is required"),
    paidAmount: z.coerce
        .number()
        .min(0.01, "Amount must be greater than 0"),
});
