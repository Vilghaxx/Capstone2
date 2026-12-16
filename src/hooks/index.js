/**
 * Barrel file — single import surface for all client-side hooks.
 *
 *   import { usePatients, usePatient, useAppointments } from "@/hooks";
 */
export { usePatients, usePatientDirectory, usePatient, useCreatePatient, useUpdatePatient, useUpdatePatientNotes, useUpdatePatientExam, useUpdatePatientVitals, useUpdatePatientIntake, useSavePatientConsent, useCountersignConsent, useSavePaperConsent, useDeletePatient, useSavePatientImage, useMyProfile, useUpdateMyProfile, } from "@/hooks/use-patients";
export { useTeeth, useUpdateTooth, useBulkUpdateTeeth } from "@/hooks/use-teeth";
export { useTreatments, useToothTreatments, useCreateTreatment, } from "@/hooks/use-treatments";
export { useAppointments, useCreateAppointment, useUpdateAppointment, useDeleteAppointment, useDeleteAppointments, useSchedule, } from "@/hooks/use-appointments";
export { useBilling, useBillingSummary, useRecordPayment, } from "@/hooks/use-billing";
export { useDebounce } from "@/hooks/use-debounce";
export { queryKeys } from "@/hooks/query-keys";
