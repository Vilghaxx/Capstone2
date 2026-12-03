"use client";
import { useMemo } from "react";
import { usePatientDirectory } from "@/hooks";
/**
 * Build a `Map<patientId, name>` from the lightweight patient directory.
 *
 * Used by the List, Schedule, and Requests tabs to resolve patient names
 * without an extra round-trip per appointment row or a 200-patient cap.
 */
export function usePatientNameById() {
    const { data } = usePatientDirectory();
    return useMemo(() => {
        const patientNameById = new Map();
        const patients = data?.data ?? [];
        for (const patient of patients) {
            patientNameById.set(patient.id, patient.name);
        }
        return patientNameById;
    }, [data]);
}
