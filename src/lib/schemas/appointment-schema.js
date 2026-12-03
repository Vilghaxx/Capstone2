import { z } from "zod";
import { APPOINTMENT_STATUSES } from "@/lib/constants";

const appointmentStatusEnum = z.enum(Object.values(APPOINTMENT_STATUSES));

export const appointmentFormSchema = z.object({
    patientId: z.string().min(1, "Patient is required"),
    date: z.string().min(1, "Date is required"),
    time: z.string().min(1, "Time is required").refine(
        (t) => /^\d{2}:\d{2}$/.test(t) && Number(t.split(':')[0]) >= 9 && Number(t.split(':')[0]) < 17,
        "Appointments must be scheduled between 09:00 and 16:59"
    ),
    type: z.string().min(1, "Type is required"),
    notes: z.string().max(1000, "Notes must be under 1000 characters").optional().default(""),
    status: appointmentStatusEnum.optional().default("scheduled"),
    paymentMethod: z.enum(["pay", "hmo"]).optional().default("pay"),
    hmoCompany: z.string().max(200).optional().default(""),
    hmoProvider: z.string().max(200).optional().default(""),
    hmoInsuranceNo: z.string().max(100).optional().default(""),
    hmoAccountNo: z.string().max(100).optional().default(""),
    hmoBirthDate: z.string().optional().default(""),
}).refine(
    (d) => d.paymentMethod !== "hmo" || (d.hmoCompany && d.hmoProvider && d.hmoInsuranceNo && d.hmoAccountNo && d.hmoBirthDate),
    { message: "All HMO fields are required", path: ["hmoCompany"] }
);
export const appointmentStatusUpdateSchema = z.object({
    status: appointmentStatusEnum,
});
