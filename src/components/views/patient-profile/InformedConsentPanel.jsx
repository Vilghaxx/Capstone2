"use client";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, FileCheck2, FileSignature, Lock, ShieldCheck } from "lucide-react";
import { useCountersignConsent, useSavePaperConsent, useSavePatientConsent } from "@/hooks";
import { toastError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { INFORMED_CONSENT_CLAUSES } from "@/lib/clinical-constants";
import { Badge } from "@/components/ui/badge";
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

function toArray(val) {
    if (Array.isArray(val)) return val.filter(Boolean);
    if (val && typeof val === "object") return Object.values(val).filter(Boolean);
    return [];
}

/**
 * Digital Informed Consent form digitized from Page 2 of dent chart.pdf.
 *
 * - `canSign`: true ONLY for the patient's own My Profile view (staff cannot sign as the patient).
 * - `isDentist`: enables Dentist Countersignature once the patient has signed.
 * - `canManagePaper`: allows staff (dentist/assistant) to separately record if a walk-in patient
 *   signed a physical paper consent booklet in the clinic.
 */
export function InformedConsentPanel({ patient, canSign = false, isDentist = false, canManagePaper = false }) {
    const saveConsent = useSavePatientConsent();
    const countersignConsent = useCountersignConsent();
    const savePaperConsent = useSavePaperConsent();

    const consent = patient.informedConsent ?? null;
    const paper = patient.paperConsent ?? null;

    const serverSig = JSON.stringify({ consent, paper });
    const [syncedSig, setSyncedSig] = useState(serverSig);
    const [acknowledged, setAcknowledged] = useState(() => toArray(consent?.acknowledgedClauses));
    const [signedBy, setSignedBy] = useState(() => consent?.signedBy ?? patient.name ?? "");
    const [relationship, setRelationship] = useState(() => consent?.relationship ?? "Patient");
    const [paperOnFile, setPaperOnFile] = useState(() => Boolean(paper?.onFile));
    const [paperDate, setPaperDate] = useState(() => paper?.signedDate ?? "");
    const [paperNotes, setPaperNotes] = useState(() => paper?.notes ?? "");

    if (serverSig !== syncedSig) {
        setSyncedSig(serverSig);
        setAcknowledged(toArray(consent?.acknowledgedClauses));
        setSignedBy(consent?.signedBy ?? patient.name ?? "");
        setRelationship(consent?.relationship ?? "Patient");
        setPaperOnFile(Boolean(paper?.onFile));
        setPaperDate(paper?.signedDate ?? "");
        setPaperNotes(paper?.notes ?? "");
    }

    const allIds = INFORMED_CONSENT_CLAUSES.map((c) => c.id);
    const allChecked = allIds.every((id) => acknowledged.includes(id));

    function toggleClause(id) {
        if (!canSign) return;
        setAcknowledged((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    }

    function toggleAll() {
        if (!canSign) return;
        setAcknowledged(allChecked ? [] : allIds);
    }

    async function handlePatientSign(e) {
        e.preventDefault();
        if (!canSign) return;
        if (!allChecked) {
            toast.error("Please acknowledge all 10 informed consent clauses before signing.");
            return;
        }
        if (signedBy.trim().length < 2) {
            toast.error("Please enter your full name as digital signature.");
            return;
        }
        try {
            await saveConsent.mutateAsync({
                id: patient.id,
                data: {
                    acknowledgedClauses: allIds,
                    signedBy: signedBy.trim(),
                    relationship,
                },
            });
            toast.success("Informed consent signed");
        } catch (err) {
            toastError(err, "Failed to save informed consent");
        }
    }

    async function handleDentistCountersign() {
        try {
            await countersignConsent.mutateAsync(patient.id);
            toast.success("Consent countersigned as attending dentist");
        } catch (err) {
            toastError(err, "Failed to countersign consent");
        }
    }

    async function handleSavePaper(e) {
        e.preventDefault();
        try {
            await savePaperConsent.mutateAsync({
                id: patient.id,
                data: {
                    onFile: paperOnFile,
                    signedDate: paperDate,
                    notes: paperNotes,
                },
            });
            toast.success("Paper consent record updated");
        } catch (err) {
            toastError(err, "Failed to update paper consent record");
        }
    }

    return (
        <div className="space-y-5">
            {/* Staff read-only notice */}
            {!canSign && (
                <div className="flex items-start gap-2.5 rounded-md border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                        <strong>Patient-only digital signature:</strong> Clinic staff cannot sign digital
                        informed consent on behalf of a patient. Patients sign from their own <em>My Profile</em>{" "}
                        account. For walk-in patients, record a physical paper consent below.
                    </span>
                </div>
            )}

            {/* Digital Consent Status Summary */}
            <div className="space-y-2 rounded-lg border border-border bg-muted/30 px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm">
                        {consent?.signedAt ? (
                            <>
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
                                <span>
                                    Digitally signed by{" "}
                                    <span className="font-semibold">{consent.signedBy}</span> (
                                    {consent.relationship || "Patient"}) on{" "}
                                    <span className="font-medium">{formatDate(consent.signedAt, true)}</span>
                                </span>
                            </>
                        ) : (
                            <>
                                <FileSignature className="h-4 w-4 shrink-0 text-amber-600" />
                                <span className="text-muted-foreground">
                                    Patient has not digitally signed informed consent yet.
                                </span>
                            </>
                        )}
                    </div>
                    <Badge variant={consent?.signedAt ? "default" : "outline"}>
                        {acknowledged.length} / {allIds.length} clauses acknowledged
                    </Badge>
                </div>

                {/* Dentist Countersignature Row (matches Page 2 "NAME & SIGNATURE OF THE DENTIST") */}
                {consent?.signedAt && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs">
                        {consent.dentistCountersignedAt ? (
                            <div className="flex items-center gap-1.5 text-green-700 dark:text-green-400">
                                <ShieldCheck className="h-4 w-4 shrink-0" />
                                <span>
                                    Countersigned by attending dentist{" "}
                                    <span className="font-semibold">{consent.dentistCountersignedBy}</span> on{" "}
                                    {formatDate(consent.dentistCountersignedAt, true)}
                                </span>
                            </div>
                        ) : (
                            <span className="text-muted-foreground">
                                Awaiting attending dentist countersignature.
                            </span>
                        )}
                        {isDentist && (
                            <Button
                                type="button"
                                size="sm"
                                variant={consent.dentistCountersignedAt ? "outline" : "default"}
                                onClick={handleDentistCountersign}
                                disabled={countersignConsent.isPending}
                            >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                {countersignConsent.isPending
                                    ? "Countersigning…"
                                    : consent.dentistCountersignedAt
                                        ? "Re-countersign"
                                        : "Countersign as Attending Dentist"}
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {/* Walk-in Physical Paper Consent Section (Staff only — completely separate from digital signature) */}
            {canManagePaper && (
                <form
                    onSubmit={handleSavePaper}
                    className="space-y-3 rounded-lg border border-border p-3.5"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <FileCheck2 className="h-4 w-4 text-primary" />
                            <h4 className="text-sm font-semibold">
                                Walk-In Physical Paper Consent
                            </h4>
                        </div>
                        {paper?.onFile && (
                            <Badge className="bg-green-600 text-white hover:bg-green-600">
                                Paper Consent on File
                            </Badge>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Use this only when a walk-in patient signed the printed Sonido Dental Clinic
                        consent booklet in person. This does not forge a digital patient signature.
                    </p>
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <Checkbox
                            checked={paperOnFile}
                            onCheckedChange={(checked) => setPaperOnFile(Boolean(checked))}
                        />
                        <span>Signed physical paper consent booklet is on file in the clinic</span>
                    </label>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="paper-date" className="text-xs">
                                Date Signed on Paper
                            </Label>
                            <Input
                                id="paper-date"
                                type="date"
                                value={paperDate}
                                onChange={(e) => setPaperDate(e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="paper-notes" className="text-xs">
                                Filing Notes (optional)
                            </Label>
                            <Input
                                id="paper-notes"
                                value={paperNotes}
                                onChange={(e) => setPaperNotes(e.target.value)}
                                placeholder="e.g. Folder #14, signed by parent"
                            />
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                            {paper?.recordedAt
                                ? `Recorded ${formatDate(paper.recordedAt)} by ${paper.recordedBy}`
                                : ""}
                        </span>
                        <Button type="submit" size="sm" variant="outline" disabled={savePaperConsent.isPending}>
                            {savePaperConsent.isPending ? "Saving…" : "Save Paper Consent Status"}
                        </Button>
                    </div>
                </form>
            )}

            {/* 10 Consent Clauses */}
            <form onSubmit={handlePatientSign} className="space-y-4">
                {canSign && (
                    <div className="flex items-center justify-end">
                        <Button type="button" variant="outline" size="sm" onClick={toggleAll}>
                            {allChecked ? "Uncheck All Clauses" : "Acknowledge All 10 Clauses"}
                        </Button>
                    </div>
                )}

                <div className="space-y-2.5">
                    {INFORMED_CONSENT_CLAUSES.map((clause, index) => {
                        const checked = acknowledged.includes(clause.id);
                        return (
                            <label
                                key={clause.id}
                                className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/80 p-3 text-xs leading-relaxed hover:bg-muted/30"
                            >
                                <Checkbox
                                    checked={checked}
                                    onCheckedChange={() => toggleClause(clause.id)}
                                    disabled={!canSign}
                                    className="mt-0.5"
                                />
                                <div className="space-y-1">
                                    <p className="font-semibold text-foreground">
                                        {index + 1}. {clause.title}
                                    </p>
                                    <p className="text-muted-foreground">{clause.body}</p>
                                </div>
                            </label>
                        );
                    })}
                </div>

                {/* Patient Digital Signature Box (interactive ONLY for the patient) */}
                {canSign && (
                    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                        <p className="text-xs leading-relaxed text-foreground/90">
                            I hereby authorize the dentist and dental auxiliaries of{" "}
                            <strong>Sonido Dental Clinic</strong> to proceed with and perform the dental
                            restorations and treatments explained to me. I understand that treatment plans
                            may be modified depending on conditions discovered during treatment, and that I
                            am responsible for the payment of agreed dental fees regardless of insurance
                            coverage.
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="space-y-1.5 sm:col-span-2">
                                <Label htmlFor="consent-sig">Full Name (Digital Signature)</Label>
                                <Input
                                    id="consent-sig"
                                    value={signedBy}
                                    onChange={(e) => setSignedBy(e.target.value)}
                                    placeholder="Type full name of Patient / Parent / Guardian"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="consent-rel">Signed As</Label>
                                <Select value={relationship} onValueChange={setRelationship}>
                                    <SelectTrigger id="consent-rel" className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Patient">Patient</SelectItem>
                                        <SelectItem value="Parent">Parent</SelectItem>
                                        <SelectItem value="Guardian">Guardian</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="flex justify-end pt-1">
                            <Button type="submit" disabled={saveConsent.isPending || !allChecked}>
                                <FileSignature className="h-4 w-4" />
                                {saveConsent.isPending
                                    ? "Saving…"
                                    : consent?.signedAt
                                        ? "Update Signed Consent"
                                        : "Sign Informed Consent"}
                            </Button>
                        </div>
                    </div>
                )}
            </form>
        </div>
    );
}
