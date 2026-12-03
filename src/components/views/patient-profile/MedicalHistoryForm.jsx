"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { useUpdatePatientIntake } from "@/hooks";
import { toastError } from "@/lib/api";
import { MEDICAL_CONDITIONS } from "@/lib/clinical-constants";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

function toArray(val) {
    if (Array.isArray(val)) return val.filter(Boolean);
    if (val && typeof val === "object") return Object.values(val).filter(Boolean);
    return [];
}

function initIntake(patient) {
    const mh = patient.medicalHistory ?? {};
    return {
        nickname: patient.nickname ?? "",
        sex: patient.sex ?? "",
        religion: patient.religion ?? "",
        nationality: patient.nationality ?? "",
        occupation: patient.occupation ?? "",
        homePhone: patient.homePhone ?? "",
        officeAddress: patient.officeAddress ?? "",
        officePhone: patient.officePhone ?? "",
        spouseName: patient.spouseName ?? "",
        spouseOccupation: patient.spouseOccupation ?? "",
        emergencyContactName: patient.emergencyContactName ?? "",
        emergencyContactPhone: patient.emergencyContactPhone ?? "",
        guardianName: patient.guardianName ?? "",
        guardianOccupation: patient.guardianOccupation ?? "",
        referredBy: patient.referredBy ?? "",
        medicalHistory: {
            previousDentist: mh.previousDentist ?? "",
            lastDentalVisit: mh.lastDentalVisit ?? "",
            consultationReason: mh.consultationReason ?? "",
            physicianName: mh.physicianName ?? "",
            physicianSpecialty: mh.physicianSpecialty ?? "",
            physicianAddress: mh.physicianAddress ?? "",
            physicianPhone: mh.physicianPhone ?? "",
            goodHealth: mh.goodHealth ?? null,
            goodHealthDetails: mh.goodHealthDetails ?? "",
            underTreatment: mh.underTreatment ?? null,
            treatmentCondition: mh.treatmentCondition ?? "",
            seriousIllness: mh.seriousIllness ?? null,
            seriousIllnessDetails: mh.seriousIllnessDetails ?? "",
            hospitalized: mh.hospitalized ?? null,
            hospitalizedDetails: mh.hospitalizedDetails ?? "",
            takingMedication: mh.takingMedication ?? null,
            medicationDetails: mh.medicationDetails ?? "",
            hasAllergies: mh.hasAllergies ?? null,
            allergyDetails: mh.allergyDetails ?? patient.allergies ?? "",
            consumesAlcohol: mh.consumesAlcohol ?? null,
            alcoholFrequency: mh.alcoholFrequency ?? "",
            smokes: mh.smokes ?? null,
            difficultExtraction: mh.difficultExtraction ?? null,
            pregnant: mh.pregnant ?? null,
            nursing: mh.nursing ?? null,
            birthControlPills: mh.birthControlPills ?? null,
            conditions: toArray(mh.conditions),
            otherCondition: mh.otherCondition ?? "",
        },
    };
}

function YesNoField({ label, value, onChange, detailValue, onDetailChange, detailPlaceholder, showDetailWhen = true, disabled }) {
    return (
        <div className="space-y-2 rounded-lg border border-border/70 p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm">{label}</span>
                <div className="flex shrink-0 gap-1.5">
                    {[
                        { label: "Yes", val: true },
                        { label: "No", val: false },
                    ].map((opt) => (
                        <Button
                            key={opt.label}
                            type="button"
                            size="sm"
                            variant={value === opt.val ? "default" : "outline"}
                            disabled={disabled}
                            onClick={() => onChange(value === opt.val ? null : opt.val)}
                            className="h-7 px-3 text-xs"
                        >
                            {opt.label}
                        </Button>
                    ))}
                </div>
            </div>
            {onDetailChange && value === showDetailWhen && (
                <Input
                    value={detailValue}
                    onChange={(e) => onDetailChange(e.target.value)}
                    placeholder={detailPlaceholder}
                    disabled={disabled}
                    className="h-8 text-xs"
                />
            )}
        </div>
    );
}

/**
 * Digitized Patient Information Record (Page 2) + Dental & Medical History Questionnaire (Page 3).
 * Used both in Patient "My Profile" (self-service) and Staff "Patient Profile".
 */
export function MedicalHistoryForm({ patient, canEdit = true }) {
    const updateIntake = useUpdatePatientIntake();
    const serverSig = JSON.stringify({
        nickname: patient.nickname ?? "",
        sex: patient.sex ?? "",
        emergencyContactName: patient.emergencyContactName ?? "",
        medicalHistory: patient.medicalHistory ?? null,
    });
    const [syncedSig, setSyncedSig] = useState(serverSig);
    const [draft, setDraft] = useState(() => initIntake(patient));

    if (serverSig !== syncedSig) {
        setSyncedSig(serverSig);
        setDraft(initIntake(patient));
    }

    function setDemo(key, value) {
        setDraft((prev) => ({ ...prev, [key]: value }));
    }

    function setMh(key, value) {
        setDraft((prev) => ({
            ...prev,
            medicalHistory: { ...prev.medicalHistory, [key]: value },
        }));
    }

    function toggleCondition(cond) {
        if (!canEdit) return;
        setDraft((prev) => {
            const list = prev.medicalHistory.conditions;
            const next = list.includes(cond)
                ? list.filter((c) => c !== cond)
                : [...list, cond];
            return {
                ...prev,
                medicalHistory: { ...prev.medicalHistory, conditions: next },
            };
        });
    }

    async function handleSave(e) {
        e.preventDefault();
        try {
            await updateIntake.mutateAsync({ id: patient.id, data: draft });
            toast.success("Intake and medical history saved");
        } catch (err) {
            toastError(err, "Failed to save medical history");
        }
    }

    const mh = draft.medicalHistory;

    return (
        <form onSubmit={handleSave} className="space-y-6">
            {/* Additional Demographics & Emergency Contact */}
            <section className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    Patient Information &amp; Emergency Contact
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="in-nickname">Nickname</Label>
                        <Input id="in-nickname" value={draft.nickname} onChange={(e) => setDemo("nickname", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-sex">Sex <span className="text-destructive">*</span></Label>
                        <Select value={draft.sex || "__none"} onValueChange={(v) => setDemo("sex", v === "__none" ? "" : v)} disabled={!canEdit}>
                            <SelectTrigger id="in-sex" className="w-full">
                                <SelectValue placeholder="Select" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__none">Not specified</SelectItem>
                                <SelectItem value="Female">Female</SelectItem>
                                <SelectItem value="Male">Male</SelectItem>
                                <SelectItem value="Other">Other</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-nationality">Nationality</Label>
                        <Input id="in-nationality" value={draft.nationality} onChange={(e) => setDemo("nationality", e.target.value)} placeholder="e.g. Filipino" disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-religion">Religion</Label>
                        <Input id="in-religion" value={draft.religion} onChange={(e) => setDemo("religion", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-occupation">Occupation</Label>
                        <Input id="in-occupation" value={draft.occupation} onChange={(e) => setDemo("occupation", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-home-phone">Home Phone</Label>
                        <Input id="in-home-phone" value={draft.homePhone} onChange={(e) => setDemo("homePhone", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="in-office-addr">Office Address</Label>
                        <Input id="in-office-addr" value={draft.officeAddress} onChange={(e) => setDemo("officeAddress", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-office-phone">Office Phone</Label>
                        <Input id="in-office-phone" value={draft.officePhone} onChange={(e) => setDemo("officePhone", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-emergency-name">In Case of Emergency (Name) <span className="text-destructive">*</span></Label>
                        <Input id="in-emergency-name" value={draft.emergencyContactName} onChange={(e) => setDemo("emergencyContactName", e.target.value)} placeholder="Contact person" disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-emergency-phone">Emergency Mobile No. <span className="text-destructive">*</span></Label>
                        <Input id="in-emergency-phone" value={draft.emergencyContactPhone} onChange={(e) => setDemo("emergencyContactPhone", e.target.value)} placeholder="+639171234567" disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-referred">Referred By</Label>
                        <Input id="in-referred" value={draft.referredBy} onChange={(e) => setDemo("referredBy", e.target.value)} placeholder="Whom shall we thank?" disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-spouse">Spouse Name (optional)</Label>
                        <Input id="in-spouse" value={draft.spouseName} onChange={(e) => setDemo("spouseName", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-guardian">Parent / Guardian Name (for Minors)</Label>
                        <Input id="in-guardian" value={draft.guardianName} onChange={(e) => setDemo("guardianName", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="in-guardian-occ">Parent / Guardian Occupation</Label>
                        <Input id="in-guardian-occ" value={draft.guardianOccupation} onChange={(e) => setDemo("guardianOccupation", e.target.value)} disabled={!canEdit} />
                    </div>
                </div>
            </section>

            <Separator />

            {/* Dental History & Physician */}
            <section className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    Dental History &amp; Attending Physician
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="mh-prev-dentist">Previous Dentist</Label>
                        <Input id="mh-prev-dentist" value={mh.previousDentist} onChange={(e) => setMh("previousDentist", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="mh-last-visit">Last Dental Visit</Label>
                        <Input id="mh-last-visit" type="date" value={mh.lastDentalVisit} onChange={(e) => setMh("lastDentalVisit", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                        <Label htmlFor="mh-reason">Reason for Consultation</Label>
                        <Input id="mh-reason" value={mh.consultationReason} onChange={(e) => setMh("consultationReason", e.target.value)} placeholder="Chief complaint" disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="mh-phys-name">Name of Physician</Label>
                        <Input id="mh-phys-name" value={mh.physicianName} onChange={(e) => setMh("physicianName", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="mh-phys-spec">Specialist / Designation</Label>
                        <Input id="mh-phys-spec" value={mh.physicianSpecialty} onChange={(e) => setMh("physicianSpecialty", e.target.value)} disabled={!canEdit} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="mh-phys-phone">Physician Contact No.</Label>
                        <Input id="mh-phys-phone" value={mh.physicianPhone} onChange={(e) => setMh("physicianPhone", e.target.value)} disabled={!canEdit} />
                    </div>
                </div>
            </section>

            <Separator />

            {/* 9 Screening Questions */}
            <section className="space-y-3">
                <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        Medical History Screening <span className="text-destructive">*</span>
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Please answer all 9 Yes/No questions below before booking an appointment.
                    </p>
                </div>
                <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                    <YesNoField
                        label="1. Are you in good health?"
                        value={mh.goodHealth}
                        onChange={(v) => setMh("goodHealth", v)}
                        showDetailWhen={false}
                        detailValue={mh.goodHealthDetails}
                        onDetailChange={(v) => setMh("goodHealthDetails", v)}
                        detailPlaceholder="If no, please explain why…"
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="2. Are you under medical treatment?"
                        value={mh.underTreatment}
                        onChange={(v) => setMh("underTreatment", v)}
                        detailValue={mh.treatmentCondition}
                        onDetailChange={(v) => setMh("treatmentCondition", v)}
                        detailPlaceholder="What condition is being treated?"
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="3. Serious illness or previous surgical procedure?"
                        value={mh.seriousIllness}
                        onChange={(v) => setMh("seriousIllness", v)}
                        detailValue={mh.seriousIllnessDetails}
                        onDetailChange={(v) => setMh("seriousIllnessDetails", v)}
                        detailPlaceholder="Please specify illness or surgery…"
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="4. Have you ever been hospitalized?"
                        value={mh.hospitalized}
                        onChange={(v) => setMh("hospitalized", v)}
                        detailValue={mh.hospitalizedDetails}
                        onDetailChange={(v) => setMh("hospitalizedDetails", v)}
                        detailPlaceholder="When and why?"
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="5. Taking prescription / non-prescription medications?"
                        value={mh.takingMedication}
                        onChange={(v) => setMh("takingMedication", v)}
                        detailValue={mh.medicationDetails}
                        onDetailChange={(v) => setMh("medicationDetails", v)}
                        detailPlaceholder="List medications (e.g., blood thinners, maintenance meds)…"
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="6. Do you have any allergies?"
                        value={mh.hasAllergies}
                        onChange={(v) => setMh("hasAllergies", v)}
                        detailValue={mh.allergyDetails}
                        onDetailChange={(v) => setMh("allergyDetails", v)}
                        detailPlaceholder="e.g. Penicillin, Latex, Anesthesia, Food…"
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="7. Do you consume alcohol?"
                        value={mh.consumesAlcohol}
                        onChange={(v) => setMh("consumesAlcohol", v)}
                        detailValue={mh.alcoholFrequency}
                        onDetailChange={(v) => setMh("alcoholFrequency", v)}
                        detailPlaceholder="How often?"
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="8. Are you smoking?"
                        value={mh.smokes}
                        onChange={(v) => setMh("smokes", v)}
                        disabled={!canEdit}
                    />
                    <YesNoField
                        label="9. Previous difficult tooth extraction?"
                        value={mh.difficultExtraction}
                        onChange={(v) => setMh("difficultExtraction", v)}
                        disabled={!canEdit}
                    />
                </div>

                {/* For Women Only */}
                {draft.sex !== "Male" && (
                    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            For Women Only
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <YesNoField label="Pregnant?" value={mh.pregnant} onChange={(v) => setMh("pregnant", v)} disabled={!canEdit} />
                            <YesNoField label="Nursing?" value={mh.nursing} onChange={(v) => setMh("nursing", v)} disabled={!canEdit} />
                            <YesNoField label="Birth control pills?" value={mh.birthControlPills} onChange={(v) => setMh("birthControlPills", v)} disabled={!canEdit} />
                        </div>
                    </div>
                )}
            </section>

            <Separator />

            {/* 33-Item Medical Conditions Checklist */}
            <section className="space-y-3">
                <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        Medical Conditions Checklist
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        Check all conditions the patient has or has ever had.
                    </p>
                </div>
                <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {MEDICAL_CONDITIONS.map((cond) => (
                        <label
                            key={cond}
                            className="flex cursor-pointer items-center gap-2 rounded-md border border-border/60 px-2.5 py-2 text-xs hover:bg-muted/40"
                        >
                            <Checkbox
                                checked={mh.conditions.includes(cond)}
                                onCheckedChange={() => toggleCondition(cond)}
                                disabled={!canEdit}
                            />
                            <span>{cond}</span>
                        </label>
                    ))}
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="mh-other-cond">Other Medical Condition (specify)</Label>
                    <Input
                        id="mh-other-cond"
                        value={mh.otherCondition}
                        onChange={(e) => setMh("otherCondition", e.target.value)}
                        placeholder="Any condition not listed above…"
                        disabled={!canEdit}
                    />
                </div>
            </section>

            {canEdit && (
                <div className="flex justify-end pt-2">
                    <Button type="submit" disabled={updateIntake.isPending}>
                        <Save className="h-4 w-4" />
                        {updateIntake.isPending ? "Saving…" : "Save Intake & Medical History"}
                    </Button>
                </div>
            )}
        </form>
    );
}
