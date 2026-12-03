"use client";
import { useState } from "react";
import { toast } from "sonner";
import { ClipboardCheck, Lock, Save } from "lucide-react";
import { useUpdatePatientExam } from "@/hooks";
import { toastError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import {
    APPLIANCE_OPTIONS,
    MOLAR_CLASS_OPTIONS,
    OCCLUSION_OPTIONS,
    PERIODONTAL_OPTIONS,
    TMD_OPTIONS,
} from "@/lib/clinical-constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

function toArray(val) {
    if (Array.isArray(val)) return val.filter(Boolean);
    if (val && typeof val === "object") return Object.values(val).filter(Boolean);
    return [];
}

function examSignature(exam) {
    return JSON.stringify(exam ?? null);
}

function initExamState(exam) {
    return {
        periodontalScreening: toArray(exam?.periodontalScreening),
        occlusionClass: exam?.occlusionClass ?? "",
        occlusionFindings: toArray(exam?.occlusionFindings),
        appliances: toArray(exam?.appliances),
        appliancesOther: exam?.appliancesOther ?? "",
        tmd: toArray(exam?.tmd),
        examNotes: exam?.examNotes ?? "",
    };
}

/**
 * Intraoral Examination screening checklists digitized from Page 1 of dent chart.pdf:
 * Periodontal Screening, Occlusion, Appliances, and TMD.
 * Dentist-editable; read-only for assistants.
 */
export function IntraoralExamCard({ patient, isDentist }) {
    const updateExam = useUpdatePatientExam();
    const serverSig = examSignature(patient.intraoralExam);
    const [syncedSig, setSyncedSig] = useState(serverSig);
    const [draft, setDraft] = useState(() => initExamState(patient.intraoralExam));

    if (serverSig !== syncedSig) {
        setSyncedSig(serverSig);
        setDraft(initExamState(patient.intraoralExam));
    }

    function toggleItem(field, item) {
        if (!isDentist) return;
        setDraft((prev) => {
            const list = prev[field];
            const next = list.includes(item)
                ? list.filter((x) => x !== item)
                : [...list, item];
            return { ...prev, [field]: next };
        });
    }

    async function handleSave() {
        try {
            await updateExam.mutateAsync({
                id: patient.id,
                data: draft,
            });
            toast.success("Intraoral examination saved");
        } catch (err) {
            toastError(err, "Failed to save intraoral examination");
        }
    }

    const updatedAt = patient.intraoralExam?.updatedAt;
    const updatedBy = patient.intraoralExam?.updatedBy;

    return (
        <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <CardTitle className="flex items-center gap-2">
                        <ClipboardCheck className="h-5 w-5 text-primary" />
                        Intraoral Examination Screening
                    </CardTitle>
                    <CardDescription>
                        Periodontal screening, occlusion, appliances, and TMD findings.
                        {updatedAt && (
                            <span className="ml-1">
                                Last updated {formatDate(updatedAt)}
                                {updatedBy ? ` by ${updatedBy}` : ""}.
                            </span>
                        )}
                    </CardDescription>
                </div>
                {isDentist ? (
                    <Button size="sm" onClick={handleSave} disabled={updateExam.isPending}>
                        <Save className="h-4 w-4" />
                        {updateExam.isPending ? "Saving…" : "Save Screening"}
                    </Button>
                ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-300">
                        <Lock className="h-3.5 w-3.5" />
                        Dentist only
                    </span>
                )}
            </CardHeader>
            <CardContent className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {/* Periodontal Screening */}
                    <div className="space-y-2.5 rounded-lg border border-border p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Periodontal Screening
                        </p>
                        <div className="space-y-2">
                            {PERIODONTAL_OPTIONS.map((option) => (
                                <label
                                    key={option}
                                    className="flex cursor-pointer items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={draft.periodontalScreening.includes(option)}
                                        onCheckedChange={() => toggleItem("periodontalScreening", option)}
                                        disabled={!isDentist}
                                    />
                                    <span>{option}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Occlusion */}
                    <div className="space-y-2.5 rounded-lg border border-border p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Occlusion
                        </p>
                        <div className="space-y-1.5">
                            <Label htmlFor="molar-class" className="text-xs text-muted-foreground">
                                Class (Molar)
                            </Label>
                            <Select
                                value={draft.occlusionClass || "__none"}
                                onValueChange={(v) =>
                                    setDraft((prev) => ({
                                        ...prev,
                                        occlusionClass: v === "__none" ? "" : v,
                                    }))
                                }
                                disabled={!isDentist}
                            >
                                <SelectTrigger id="molar-class" size="sm" className="w-full">
                                    <SelectValue placeholder="Not specified" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="__none">Not specified</SelectItem>
                                    {MOLAR_CLASS_OPTIONS.map((cls) => (
                                        <SelectItem key={cls} value={cls}>
                                            {cls}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2 pt-1">
                            {OCCLUSION_OPTIONS.map((option) => (
                                <label
                                    key={option}
                                    className="flex cursor-pointer items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={draft.occlusionFindings.includes(option)}
                                        onCheckedChange={() => toggleItem("occlusionFindings", option)}
                                        disabled={!isDentist}
                                    />
                                    <span>{option}</span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Appliances */}
                    <div className="space-y-2.5 rounded-lg border border-border p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Appliances
                        </p>
                        <div className="space-y-2">
                            {APPLIANCE_OPTIONS.map((option) => (
                                <label
                                    key={option}
                                    className="flex cursor-pointer items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={draft.appliances.includes(option)}
                                        onCheckedChange={() => toggleItem("appliances", option)}
                                        disabled={!isDentist}
                                    />
                                    <span>{option}</span>
                                </label>
                            ))}
                        </div>
                        {draft.appliances.includes("Others") && (
                            <Input
                                value={draft.appliancesOther}
                                onChange={(e) =>
                                    setDraft((prev) => ({ ...prev, appliancesOther: e.target.value }))
                                }
                                placeholder="Specify other appliance…"
                                disabled={!isDentist}
                                className="h-8 text-xs"
                            />
                        )}
                    </div>

                    {/* TMD */}
                    <div className="space-y-2.5 rounded-lg border border-border p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            TMD
                        </p>
                        <div className="space-y-2">
                            {TMD_OPTIONS.map((option) => (
                                <label
                                    key={option}
                                    className="flex cursor-pointer items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={draft.tmd.includes(option)}
                                        onCheckedChange={() => toggleItem("tmd", option)}
                                        disabled={!isDentist}
                                    />
                                    <span>{option}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Additional exam notes */}
                <div className="space-y-1.5">
                    <Label htmlFor="intraoral-notes" className="text-xs text-muted-foreground">
                        Examination Notes (optional)
                    </Label>
                    <Textarea
                        id="intraoral-notes"
                        rows={2}
                        value={draft.examNotes}
                        onChange={(e) =>
                            setDraft((prev) => ({ ...prev, examNotes: e.target.value }))
                        }
                        placeholder={
                            isDentist
                                ? "Additional intraoral examination findings…"
                                : "No examination notes recorded."
                        }
                        readOnly={!isDentist}
                    />
                </div>
            </CardContent>
        </Card>
    );
}
