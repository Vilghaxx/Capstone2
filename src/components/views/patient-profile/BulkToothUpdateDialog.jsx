"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Layers, Sparkles } from "lucide-react";
import { useBulkUpdateTeeth, useCreateTreatment } from "@/hooks";
import { toastError } from "@/lib/api";
import { TOOTH_STATUS_META, TOOTH_STATUSES } from "@/lib/format";
import { PERMANENT_TEETH, PRIMARY_TEETH } from "@/lib/teeth";
import { PDA_LEGEND_CODES, PDA_LEGEND_MAP } from "@/lib/clinical-constants";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const ALL_TOOTH_STATUSES = Object.values(TOOTH_STATUSES);
const PDA_CATEGORIES = ["Condition", "Restoration & Prosthetics", "Surgery & Status"];

const UPPER_PERMANENT = PERMANENT_TEETH.filter((n) => n < 30);
const LOWER_PERMANENT = PERMANENT_TEETH.filter((n) => n >= 30);
const UPPER_PRIMARY = PRIMARY_TEETH.filter((n) => n < 70);
const LOWER_PRIMARY = PRIMARY_TEETH.filter((n) => n >= 70);

const ARCH_PRESETS = [
    { id: "perm-upper", label: "Upper Permanent", range: "FDI 11–18, 21–28", teeth: UPPER_PERMANENT },
    { id: "perm-lower", label: "Lower Permanent", range: "FDI 31–38, 41–48", teeth: LOWER_PERMANENT },
    { id: "perm-all", label: "All Permanent", range: "FDI 11–48", teeth: PERMANENT_TEETH },
    { id: "prim-upper", label: "Upper Primary", range: "FDI 51–55, 61–65", teeth: UPPER_PRIMARY },
    { id: "prim-lower", label: "Lower Primary", range: "FDI 71–75, 81–85", teeth: LOWER_PRIMARY },
    { id: "prim-all", label: "All Primary", range: "FDI 51–85", teeth: PRIMARY_TEETH },
];

const TREATMENT_SCOPES = [
    { id: "full-mouth", label: "Full Mouth", detail: "All teeth (cleaning, whitening)", teeth: [] },
    { id: "upper-permanent", label: "Upper Permanent", detail: "16 teeth · FDI 11–28", teeth: UPPER_PERMANENT },
    { id: "lower-permanent", label: "Lower Permanent", detail: "16 teeth · FDI 31–48", teeth: LOWER_PERMANENT },
    { id: "upper-primary", label: "Upper Primary", detail: "10 teeth · FDI 51–65", teeth: UPPER_PRIMARY },
    { id: "lower-primary", label: "Lower Primary", detail: "10 teeth · FDI 71–85", teeth: LOWER_PRIMARY },
];

const QUICK_PROCEDURES = [
    "Teeth Cleaning (Oral Prophylaxis)",
    "Scaling & Polishing",
    "Teeth Whitening",
    "Fluoride Treatment",
    "Braces Adjustment",
];

/**
 * Dentist QOL dialog on the Dental Chart combining:
 *  1. Bulk Arch Status — set the same status & PDA code across Upper/Lower/All teeth.
 *  2. Arch / Full-Mouth Treatment — record procedures like cleaning or whitening across
 *     Full Mouth or Upper/Lower arches without clicking every tooth.
 */
export function BulkToothUpdateDialog({ patientId, open, onOpenChange }) {
    const bulkUpdate = useBulkUpdateTeeth();
    const createTreatment = useCreateTreatment();
    const [activeTab, setActiveTab] = useState("status");

    // Tab 1: Bulk arch status state
    const [archId, setArchId] = useState("perm-upper");
    const [status, setStatus] = useState(TOOTH_STATUSES.HEALTHY);
    const [conditionCode, setConditionCode] = useState("");
    const [statusNotes, setStatusNotes] = useState("");

    // Tab 2: Arch / Full-mouth treatment state
    const [txScopeId, setTxScopeId] = useState("full-mouth");
    const [procedure, setProcedure] = useState("");
    const [medicines, setMedicines] = useState("");
    const [cost, setCost] = useState("");
    const [followUpDate, setFollowUpDate] = useState("");
    const [txNotes, setTxNotes] = useState("");
    const [markTreated, setMarkTreated] = useState(false);

    const selectedArch = ARCH_PRESETS.find((a) => a.id === archId) ?? ARCH_PRESETS[0];
    const selectedTxScope = TREATMENT_SCOPES.find((s) => s.id === txScopeId) ?? TREATMENT_SCOPES[0];

    function reset() {
        setActiveTab("status");
        setArchId("perm-upper");
        setStatus(TOOTH_STATUSES.HEALTHY);
        setConditionCode("");
        setStatusNotes("");
        setTxScopeId("full-mouth");
        setProcedure("");
        setMedicines("");
        setCost("");
        setFollowUpDate("");
        setTxNotes("");
        setMarkTreated(false);
    }

    function handleCodeChange(val) {
        const next = val === "__none" ? "" : val;
        setConditionCode(next);
        if (next && PDA_LEGEND_MAP[next]?.suggestedStatus) {
            setStatus(PDA_LEGEND_MAP[next].suggestedStatus);
        }
    }

    async function handleApplyStatus() {
        try {
            const payload = {
                toothNumbers: selectedArch.teeth,
                status,
                conditionCode: conditionCode || null,
            };
            if (statusNotes.trim()) {
                payload.notes = statusNotes.trim();
            }
            const res = await bulkUpdate.mutateAsync({ patientId, data: payload });
            toast.success(
                `Updated ${res.updatedCount} ${selectedArch.label.toLowerCase()} teeth to "${TOOTH_STATUS_META[status].label}"`
            );
            reset();
            onOpenChange(false);
        } catch (err) {
            toastError(err, "Failed to bulk update teeth");
        }
    }

    async function handleRecordTreatment(e) {
        e.preventDefault();
        if (procedure.trim().length < 2) {
            toast.error("Procedure is required");
            return;
        }
        const amount = Number(cost);
        if (!Number.isFinite(amount) || amount < 0) {
            toast.error("Enter a valid cost");
            return;
        }
        const isFullMouth = selectedTxScope.id === "full-mouth";
        const teethForTx = isFullMouth
            ? (markTreated ? PERMANENT_TEETH : [])
            : selectedTxScope.teeth;
        try {
            await createTreatment.mutateAsync({
                patientId,
                scope: selectedTxScope.id,
                toothNumber: isFullMouth ? null : selectedTxScope.teeth[0],
                toothNumbers: teethForTx.length > 0 ? teethForTx : undefined,
                updateTeethStatus: markTreated,
                procedure: procedure.trim(),
                medicines: medicines.trim(),
                notes: txNotes.trim(),
                cost: amount,
                followUpDate: followUpDate || null,
            });
            toast.success(`${selectedTxScope.label} treatment recorded`);
            reset();
            onOpenChange(false);
        } catch (err) {
            toastError(err, "Failed to record treatment");
        }
    }

    const isBusy = bulkUpdate.isPending || createTreatment.isPending;

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) reset();
                onOpenChange(next);
            }}
        >
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Layers className="h-5 w-5 text-primary" />
                        Bulk Arch Update &amp; Treatment
                    </DialogTitle>
                    <DialogDescription>
                        Update an entire upper/lower arch status or record full-mouth / arch treatments like cleaning or whitening.
                    </DialogDescription>
                </DialogHeader>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="status" className="gap-1.5">
                            <Layers className="h-3.5 w-3.5" />
                            Arch Status
                        </TabsTrigger>
                        <TabsTrigger value="treatment" className="gap-1.5">
                            <Sparkles className="h-3.5 w-3.5" />
                            Arch / Full-Mouth Treatment
                        </TabsTrigger>
                    </TabsList>

                    {/* Tab 1: Bulk Arch Status */}
                    <TabsContent value="status" className="mt-4 space-y-4">
                        <div className="space-y-1.5">
                            <Label>Select Arch</Label>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                {ARCH_PRESETS.map((preset) => {
                                    const active = preset.id === archId;
                                    return (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => setArchId(preset.id)}
                                            className={cn(
                                                "flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors",
                                                active
                                                    ? "border-primary bg-primary/10 text-foreground"
                                                    : "border-border bg-card hover:bg-muted/50 text-muted-foreground"
                                            )}
                                        >
                                            <span className="text-xs font-semibold text-foreground">
                                                {preset.label}
                                            </span>
                                            <span className="text-[11px] text-muted-foreground">
                                                {preset.teeth.length} teeth · {preset.range}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="bulk-pda">PDA Legend Code (optional)</Label>
                                <Select value={conditionCode || "__none"} onValueChange={handleCodeChange}>
                                    <SelectTrigger id="bulk-pda" className="w-full">
                                        <SelectValue placeholder="Default for status" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__none">Default for status</SelectItem>
                                        {PDA_CATEGORIES.map((category) => (
                                            <SelectGroup key={category}>
                                                <SelectLabel>{category}</SelectLabel>
                                                {PDA_LEGEND_CODES.filter((c) => c.category === category).map((item) => (
                                                    <SelectItem key={item.code} value={item.code}>
                                                        {item.code} — {item.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectGroup>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="bulk-status">Chart Color Status</Label>
                                <Select value={status} onValueChange={setStatus}>
                                    <SelectTrigger id="bulk-status" className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {ALL_TOOTH_STATUSES.map((s) => (
                                            <SelectItem key={s} value={s}>
                                                <span className="flex items-center gap-2">
                                                    <span className={cn("h-2.5 w-2.5 rounded-full", TOOTH_STATUS_META[s].color)} />
                                                    {TOOTH_STATUS_META[s].label}
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="bulk-notes">Progress Note (optional)</Label>
                            <Textarea
                                id="bulk-notes"
                                rows={2}
                                value={statusNotes}
                                onChange={(e) => setStatusNotes(e.target.value)}
                                placeholder="Leave blank to keep each tooth's existing notes…"
                            />
                        </div>

                        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                            Will update{" "}
                            <span className="font-semibold text-foreground">
                                {selectedArch.teeth.length} teeth ({selectedArch.label})
                            </span>{" "}
                            to{" "}
                            <span className="font-semibold text-foreground">
                                {TOOTH_STATUS_META[status].label}
                                {conditionCode ? ` [${conditionCode}]` : ""}
                            </span>
                            . Existing treatment plans are preserved.
                        </div>

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
                                Cancel
                            </Button>
                            <Button type="button" onClick={handleApplyStatus} disabled={isBusy}>
                                {bulkUpdate.isPending ? "Updating…" : `Apply to ${selectedArch.teeth.length} Teeth`}
                            </Button>
                        </DialogFooter>
                    </TabsContent>

                    {/* Tab 2: Arch / Full-Mouth Treatment */}
                    <TabsContent value="treatment" className="mt-4">
                        <form onSubmit={handleRecordTreatment} className="space-y-3.5">
                            <div className="space-y-1.5">
                                <Label>Treatment Area</Label>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                    {TREATMENT_SCOPES.map((scope) => {
                                        const active = scope.id === txScopeId;
                                        return (
                                            <button
                                                key={scope.id}
                                                type="button"
                                                onClick={() => setTxScopeId(scope.id)}
                                                className={cn(
                                                    "flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors",
                                                    active
                                                        ? "border-primary bg-primary/10 text-foreground"
                                                        : "border-border bg-card hover:bg-muted/50 text-muted-foreground"
                                                )}
                                            >
                                                <span className="text-xs font-semibold text-foreground">
                                                    {scope.label}
                                                </span>
                                                <span className="text-[11px] text-muted-foreground">
                                                    {scope.detail}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="bulk-tx-proc">Procedure</Label>
                                <Input
                                    id="bulk-tx-proc"
                                    value={procedure}
                                    onChange={(e) => setProcedure(e.target.value)}
                                    placeholder="e.g. Teeth Cleaning, Scaling & Polishing, Whitening…"
                                    required
                                />
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {QUICK_PROCEDURES.map((preset) => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setProcedure(preset)}
                                            className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="bulk-tx-meds">Medicines / Prescription (optional)</Label>
                                <Input
                                    id="bulk-tx-meds"
                                    value={medicines}
                                    onChange={(e) => setMedicines(e.target.value)}
                                    placeholder="e.g. Chlorhexidine mouthwash, Mefenamic Acid PRN"
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="bulk-tx-cost">Amount Charge (₱)</Label>
                                    <Input
                                        id="bulk-tx-cost"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={cost}
                                        onChange={(e) => setCost(e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="bulk-tx-followup">Follow-up Schedule (optional)</Label>
                                    <Input
                                        id="bulk-tx-followup"
                                        type="date"
                                        value={followUpDate}
                                        onChange={(e) => setFollowUpDate(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="bulk-tx-notes">Notes (optional)</Label>
                                <Textarea
                                    id="bulk-tx-notes"
                                    rows={2}
                                    value={txNotes}
                                    onChange={(e) => setTxNotes(e.target.value)}
                                    placeholder="Clinical notes about this procedure…"
                                />
                            </div>

                            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border/70 px-3 py-2 text-xs text-muted-foreground">
                                <Checkbox
                                    checked={markTreated}
                                    onCheckedChange={(checked) => setMarkTreated(Boolean(checked))}
                                />
                                <span>
                                    Also mark {selectedTxScope.id === "full-mouth" ? "all 32 permanent teeth" : `${selectedTxScope.label.toLowerCase()} teeth`} as &ldquo;Treated&rdquo; on the chart (leave unchecked for routine cleaning to preserve existing tooth statuses)
                                </span>
                            </label>

                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={isBusy}>
                                    {createTreatment.isPending
                                        ? "Recording…"
                                        : `Record ${selectedTxScope.label} Treatment`}
                                </Button>
                            </DialogFooter>
                        </form>
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}
