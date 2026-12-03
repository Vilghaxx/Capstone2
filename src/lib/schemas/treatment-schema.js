import { z } from "zod";
import { isValidToothNumber } from "@/lib/teeth";

const validToothNumber = z.coerce.number().int().refine(isValidToothNumber, "Invalid tooth number");
const treatmentScopeEnum = z.enum([
    "full-mouth",
    "upper-permanent",
    "lower-permanent",
    "upper-primary",
    "lower-primary",
]);

export const treatmentFormSchema = z.object({
    patientId: z.string().min(1, "Patient is required"),
    // null = full-mouth procedure (e.g. cleaning).
    toothNumber: z.union([validToothNumber, z.null()]).optional().default(null),
    toothNumbers: z.array(validToothNumber).max(52).optional(),
    scope: treatmentScopeEnum.nullable().optional(),
    updateTeethStatus: z.boolean().optional(),
    procedure: z.string().min(2, "Procedure is required"),
    medicines: z.string().max(500, "Medicines must be under 500 characters").optional().default(""),
    notes: z.string().max(1000, "Notes must be under 1000 characters").optional().default(""),
    cost: z.coerce.number().min(0, "Cost must be a positive number"),
    followUpDate: z.string().nullable().optional(),
});
export const treatmentUpdateSchema = z.object({
    procedure: z.string().min(2).optional(),
    medicines: z.string().max(500).optional(),
    notes: z.string().max(1000).optional(),
    cost: z.coerce.number().min(0).optional(),
    followUpDate: z.string().nullable().optional(),
});
