"use client";
import { useState } from "react";
import { ArrowLeft, AlertTriangle, HeartPulse, Layers } from "lucide-react";
import { toast } from "sonner";
import { useIsDentist, useIsStaff } from "@/lib/auth-store";
import { useNav } from "@/lib/nav";
import { useDeletePatient, usePatient, useTeeth, useTreatments, } from "@/hooks";
import { toastError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { EmptyState } from "@/components/common/EmptyState";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { OralCavityChart } from "@/components/common/OralCavityChart";
import { PrimaryTeethChart } from "@/components/common/PrimaryTeethChart";
import { PdaLegend } from "@/components/common/PdaLegend";
import { PatientInfoCard } from "@/components/views/patient-profile/PatientInfoCard";
import { NotesDialog } from "@/components/views/patient-profile/EditPatientDialog";
import { ToothModal } from "@/components/views/patient-profile/ToothModal";
import { TreatmentHistoryTable } from "@/components/views/patient-profile/TreatmentHistoryTable";
import { TreatmentPlan } from "@/components/views/patient-profile/TreatmentPlan";
import { BulkToothUpdateDialog } from "@/components/views/patient-profile/BulkToothUpdateDialog";
import { IntraoralExamCard } from "@/components/views/patient-profile/IntraoralExamCard";
import { PatientVitalsPanel } from "@/components/views/patient-profile/PatientVitalsPanel";
import { MedicalHistoryForm } from "@/components/views/patient-profile/MedicalHistoryForm";
import { InformedConsentPanel } from "@/components/views/patient-profile/InformedConsentPanel";
import { TOOTH_STATUS_META } from "@/lib/format";
import { toothName } from "@/lib/teeth";
import { HIGH_RISK_MEDICAL_CONDITIONS, PDA_LEGEND_MAP } from "@/lib/clinical-constants";

function extractClinicalAlerts(patient) {
    const mh = patient.medicalHistory ?? {};
    const conditions = Array.isArray(mh.conditions)
        ? mh.conditions
        : mh.conditions && typeof mh.conditions === "object"
            ? Object.values(mh.conditions)
            : [];
    const highRiskConditions = conditions.filter((c) => HIGH_RISK_MEDICAL_CONDITIONS.has(c));
    const allergyText = mh.allergyDetails || patient.allergies || "";
    const flags = [];
    if (allergyText && allergyText.toLowerCase() !== "none") {
        flags.push({ kind: "amber", label: "Allergies", detail: allergyText });
    }
    if (patient.specialCondition && patient.specialCondition.toLowerCase() !== "none") {
        flags.push({ kind: "blue", label: "Special Condition", detail: patient.specialCondition });
    }
    if (highRiskConditions.length > 0) {
        flags.push({ kind: "rose", label: "High-Risk Medical History", detail: highRiskConditions.join(", ") });
    }
    if (mh.takingMedication && mh.medicationDetails) {
        flags.push({ kind: "amber", label: "Current Medications", detail: mh.medicationDetails });
    }
    if (mh.pregnant) {
        flags.push({ kind: "rose", label: "Pregnancy Alert", detail: "Patient indicated pregnancy" });
    }
    if (mh.difficultExtraction) {
        flags.push({ kind: "amber", label: "Extraction Caution", detail: "History of difficult tooth extraction" });
    }
    return flags;
}
/** Patient profile view — composes the info card, dental chart, treatment history, and edit/delete/tooth dialogs. */
export default function PatientProfileView() {
    var _a, _b, _c;
    const params = useNav((s) => s.params);
    const navigate = useNav((s) => s.navigate);
    const isDentist = useIsDentist();
    const canManage = useIsStaff();
    const patientId = (_a = params.id) !== null && _a !== void 0 ? _a : null;
    const patientQuery = usePatient(patientId);
    const teethQuery = useTeeth(patientId);
    const treatmentsQuery = useTreatments(patientId);
    const [isNotesDialogOpen, setIsNotesDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [selectedToothNumber, setSelectedToothNumber] = useState(null);
    const [isBulkToothOpen, setIsBulkToothOpen] = useState(false);
    const deletePatient = useDeletePatient();
    if (!patientId) {
        return (<EmptyState title="No patient selected" message="Pick a patient from the list to view their profile and dental chart." action={<Button onClick={() => navigate("patients")}>
            <ArrowLeft className="h-4 w-4"/>
            Back to Patients
          </Button>}/>);
    }
    if (patientQuery.isLoading) {
        return (<div className="space-y-6">
        <Skeleton className="h-9 w-40"/>
        <Skeleton className="h-32 w-full rounded-xl"/>
        <Skeleton className="h-72 w-full rounded-xl"/>
      </div>);
    }
    if (patientQuery.isError || !patientQuery.data) {
        return (<EmptyState title="Patient not found" message="This patient record may have been deleted or you don't have access." action={<Button onClick={() => navigate("patients")}>
            <ArrowLeft className="h-4 w-4"/>
            Back to Patients
          </Button>}/>);
    }
    const patient = patientQuery.data;
    const teeth = (_b = teethQuery.data) !== null && _b !== void 0 ? _b : [];
    const treatments = (_c = treatmentsQuery.data) !== null && _c !== void 0 ? _c : [];
    async function onConfirmDelete() {
        if (!patientId)
            return;
        try {
            await deletePatient.mutateAsync(patientId);
            toast.success("Patient deleted");
            navigate("patients");
        }
        catch (err) {
            toastError(err, "Failed to delete patient");
            // Re-throw so ConfirmDialog keeps the dialog open for retry.
            throw err;
        }
    }
    return (<div className="mx-auto max-w-7xl space-y-6 2xl:max-w-[1400px]">
      {/* Back button */}
      <Button variant="ghost" size="sm" onClick={() => navigate("patients")} className="-ml-2 text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4"/>
        Back to Patients
      </Button>

      {/* Patient info */}
      <PatientInfoCard patient={patient} canManage={canManage} isDentist={isDentist} onNotes={() => setIsNotesDialogOpen(true)} onDelete={() => setIsDeleteDialogOpen(true)}/>

      {/* Dental chart */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Dental Chart</CardTitle>
            <p className="text-sm text-muted-foreground">
              FDI notation. {isDentist
              ? "Click any tooth to view its timeline or update its status."
              : "Click any tooth to view its treatment timeline."}
            </p>
          </div>
          {isDentist && (<Button size="sm" variant="outline" onClick={() => setIsBulkToothOpen(true)}>
              <Layers className="h-4 w-4"/>
              Bulk Update / Treatment
            </Button>)}
        </CardHeader>
        <CardContent>
          {(() => {
            const alerts = extractClinicalAlerts(patient);
            if (alerts.length === 0) return null;
            return (<div className="mb-4 flex flex-col gap-2">
                {alerts.map((alert) => (<div key={alert.label} className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${alert.kind === "rose"
                    ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200"
                    : alert.kind === "blue"
                        ? "border-blue-300 bg-blue-50 text-blue-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-200"
                        : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"}`}>
                    {alert.kind === "blue"
                    ? <HeartPulse className="h-4 w-4 shrink-0" aria-hidden="true"/>
                    : <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true"/>}
                    <span><span className="font-semibold">{alert.label}:</span> {alert.detail}</span>
                  </div>))}
              </div>);
        })()}
          {teethQuery.isLoading ? (<LoadingSpinner text="Loading dental chart…"/>) : teethQuery.isError ? (<EmptyState title="Could not load dental chart" message="Please try again later."/>) : (<>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <section aria-label="Permanent dentition chart">
                <p className="mb-2 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Permanent · 32 teeth · FDI 11–48
                </p>
                <OralCavityChart teeth={teeth} onSelectTooth={setSelectedToothNumber} selectedTooth={selectedToothNumber}/>
              </section>
              <section aria-label="Primary dentition chart">
                <p className="mb-2 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Primary · 20 teeth · FDI 51–85
                </p>
                <PrimaryTeethChart teeth={teeth} onSelectTooth={setSelectedToothNumber} selectedTooth={selectedToothNumber}/>
              </section>
            </div>
            <PdaLegend teeth={teeth}/>
            </>)}
          {!teethQuery.isLoading && !teethQuery.isError && (() => {
            const groups = { treated: [], "needs-attention": [], missing: [], extracted: [] };
            for (const t of teeth)
                if (t.status in groups)
                    groups[t.status].push(t);
            const entries = Object.entries(groups).filter(([, arr]) => arr.length > 0);
            if (entries.length === 0)
                return null;
            return (<div className="mt-4 rounded-lg border border-border bg-muted/30 p-4">
              <p className="mb-2 text-sm font-medium">Chart Summary</p>
              <div className="flex flex-col gap-2">
                {entries.map(([status, items]) => (<div key={status} className="flex items-start gap-2 text-sm">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${TOOTH_STATUS_META[status].color}`}/>
                  <div>
                    <span className="font-medium">{items.length}</span>{" "}
                    <span className="text-muted-foreground">{TOOTH_STATUS_META[status].label}</span>
                    <ul className="mt-0.5 list-none space-y-0.5">
                      {items.map((t) => {
                            const pda = t.conditionCode ? PDA_LEGEND_MAP[t.conditionCode] : null;
                            const surfaces = Array.isArray(t.surfaces) ? t.surfaces : t.surfaces && typeof t.surfaces === "object" ? Object.values(t.surfaces) : [];
                            return (<li key={t.toothNumber} className="text-muted-foreground">
                          <span className="font-medium text-foreground">{t.toothNumber}</span>
                          {pda && <span className="ml-1.5 rounded bg-primary/10 px-1 py-0.5 text-[10px] font-semibold text-primary">{pda.code}</span>}
                          <span className="text-xs"> {toothName(t.toothNumber)}</span>
                          {surfaces.length > 0 && <span className="text-xs"> [{surfaces.join(",")}]</span>}
                          {t.notes && <span className="text-xs"> — {t.notes}</span>}
                        </li>);
                        })}
                    </ul>
                  </div>
                </div>))}
              </div>
            </div>);
        })()}
        </CardContent>
      </Card>

      {/* Intraoral Examination Screening */}
      <IntraoralExamCard patient={patient} isDentist={isDentist}/>

      {/* Patient Record: Vitals, Medical/Dental History & Informed Consent */}
      <Card>
        <CardHeader>
          <CardTitle>Clinical Intake, Vitals &amp; Informed Consent</CardTitle>
          <CardDescription>
            Vitals, patient information record, medical/dental history questionnaire, and signed consent.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="vitals" className="w-full">
            <TabsList className="flex w-full overflow-x-auto sm:w-auto">
              <TabsTrigger value="vitals">Vitals &amp; Patient No.</TabsTrigger>
              <TabsTrigger value="history">Intake &amp; Medical History</TabsTrigger>
              <TabsTrigger value="consent">Informed Consent</TabsTrigger>
            </TabsList>
            <TabsContent value="vitals" className="mt-4">
              <PatientVitalsPanel patient={patient} canEdit={canManage}/>
            </TabsContent>
            <TabsContent value="history" className="mt-4">
              <MedicalHistoryForm patient={patient} canEdit={canManage}/>
            </TabsContent>
            <TabsContent value="consent" className="mt-4">
              <InformedConsentPanel patient={patient} canSign={false} isDentist={isDentist} canManagePaper={canManage}/>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Treatment Plan */}
      <Card>
        <CardHeader>
          <CardTitle>Treatment Plan</CardTitle>
        </CardHeader>
        <CardContent>
          <TreatmentPlan patientId={patientId}/>
        </CardContent>
      </Card>

      {/* Treatment history */}
      <Card>
        <CardHeader>
          <CardTitle>Treatment History</CardTitle>
          <p className="text-sm text-muted-foreground">
            All procedures for this patient, newest first. Click a tooth on the chart for single-tooth treatments, or use Bulk Update / Treatment for full-mouth and arch procedures.
          </p>
        </CardHeader>
        <CardContent>
          <TreatmentHistoryTable treatments={treatments} isLoading={treatmentsQuery.isLoading}/>
        </CardContent>
      </Card>

      {/* Dialogs */}
      <NotesDialog patient={patient} open={isNotesDialogOpen} onOpenChange={setIsNotesDialogOpen}/>
      <BulkToothUpdateDialog patientId={patientId} open={isBulkToothOpen} onOpenChange={setIsBulkToothOpen}/>
      <ConfirmDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen} title="Delete patient?" message={`This will permanently remove ${patient.name} and all related teeth, treatments, and appointments. This cannot be undone.`} confirmLabel="Delete patient" destructive onConfirm={onConfirmDelete}/>
      <ToothModal patientId={patientId} toothNumber={selectedToothNumber} open={selectedToothNumber !== null} onOpenChange={(open) => {
            if (!open)
                setSelectedToothNumber(null);
        }}/>
    </div>);
}
