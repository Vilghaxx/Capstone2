"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Activity, Save } from "lucide-react";
import { useUpdatePatientVitals } from "@/hooks";
import { toastError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function initVitals(patient) {
    const v = patient.vitals ?? {};
    return {
        patientNo: patient.patientNo ?? "",
        temperature: v.temperature ?? "",
        bloodPressure: v.bloodPressure ?? "",
        pulse: v.pulse ?? "",
        oxygenSaturation: v.oxygenSaturation ?? "",
        bloodType: v.bloodType ?? "",
        bleedingTime: v.bleedingTime ?? "",
    };
}

/**
 * Staff-editable clinical vitals & Patient No. panel digitized from Page 2 of dent chart.pdf:
 * Patient No., Temp, BP, Pulse, O2, Blood Type, Bleeding Time.
 */
export function PatientVitalsPanel({ patient, canEdit }) {
    const updateVitals = useUpdatePatientVitals();
    const serverSig = JSON.stringify({ patientNo: patient.patientNo ?? "", vitals: patient.vitals ?? null });
    const [syncedSig, setSyncedSig] = useState(serverSig);
    const [draft, setDraft] = useState(() => initVitals(patient));

    if (serverSig !== syncedSig) {
        setSyncedSig(serverSig);
        setDraft(initVitals(patient));
    }

    function setField(key, value) {
        setDraft((prev) => ({ ...prev, [key]: value }));
    }

    async function handleSave(e) {
        e.preventDefault();
        try {
            await updateVitals.mutateAsync({ id: patient.id, data: draft });
            toast.success("Vitals and Patient No. saved");
        } catch (err) {
            toastError(err, "Failed to save vitals");
        }
    }

    return (
        <form onSubmit={handleSave} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Activity className="h-4 w-4 text-primary" />
                    <span>
                        Clinical baseline vitals &amp; chart identifier.
                        {patient.vitals?.updatedAt && (
                            <span className="ml-1">
                                Last recorded {formatDate(patient.vitals.updatedAt)}
                                {patient.vitals.updatedBy ? ` by ${patient.vitals.updatedBy}` : ""}.
                            </span>
                        )}
                    </span>
                </div>
                {canEdit && (
                    <Button type="submit" size="sm" disabled={updateVitals.isPending}>
                        <Save className="h-4 w-4" />
                        {updateVitals.isPending ? "Saving…" : "Save Vitals"}
                    </Button>
                )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                    <Label htmlFor="v-patient-no">Patient No.</Label>
                    <Input
                        id="v-patient-no"
                        value={draft.patientNo}
                        onChange={(e) => setField("patientNo", e.target.value)}
                        placeholder="e.g. SDC-2026-001"
                        readOnly={!canEdit}
                    />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="v-bp">Blood Pressure (BP)</Label>
                    <Input
                        id="v-bp"
                        value={draft.bloodPressure}
                        onChange={(e) => setField("bloodPressure", e.target.value)}
                        placeholder="e.g. 120/80 mmHg"
                        readOnly={!canEdit}
                    />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="v-temp">Temperature</Label>
                    <Input
                        id="v-temp"
                        value={draft.temperature}
                        onChange={(e) => setField("temperature", e.target.value)}
                        placeholder="e.g. 36.6 °C"
                        readOnly={!canEdit}
                    />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="v-pulse">Pulse</Label>
                    <Input
                        id="v-pulse"
                        value={draft.pulse}
                        onChange={(e) => setField("pulse", e.target.value)}
                        placeholder="e.g. 72 bpm"
                        readOnly={!canEdit}
                    />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="v-o2">Oxygen Saturation (O₂)</Label>
                    <Input
                        id="v-o2"
                        value={draft.oxygenSaturation}
                        onChange={(e) => setField("oxygenSaturation", e.target.value)}
                        placeholder="e.g. 98%"
                        readOnly={!canEdit}
                    />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="v-blood-type">Blood Type</Label>
                    <Select
                        value={draft.bloodType || "__none"}
                        onValueChange={(v) => setField("bloodType", v === "__none" ? "" : v)}
                        disabled={!canEdit}
                    >
                        <SelectTrigger id="v-blood-type" className="w-full">
                            <SelectValue placeholder="Unknown" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="__none">Unknown</SelectItem>
                            {BLOOD_TYPES.map((bt) => (
                                <SelectItem key={bt} value={bt}>
                                    {bt}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="v-bleeding-time">Bleeding Time</Label>
                    <Input
                        id="v-bleeding-time"
                        value={draft.bleedingTime}
                        onChange={(e) => setField("bleedingTime", e.target.value)}
                        placeholder="e.g. 2–5 min"
                        readOnly={!canEdit}
                    />
                </div>
            </div>
        </form>
    );
}
