"use client";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Calendar as CalendarIcon, CheckCircle2, Circle, Info, Loader2, Plus } from "lucide-react";
import { useAuth } from "@/lib/auth-store";
import { useNav } from "@/lib/nav";
import { APPOINTMENT_TIME_SLOTS, APPOINTMENT_TYPES, APPOINTMENT_TYPE_META, } from "@/lib/format";
import { getMissingProfileRequirements } from "@/lib/clinical-constants";
import { useCreateAppointment, useMyProfile, useSchedule } from "@/hooks";
import { formatYearMonthDayForDisplay, formatDateToLocalYearMonthDay } from "@/lib/date-utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, } from "@/components/ui/dialog";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { EmptyState } from "@/components/common/EmptyState";
import { AppointmentStatusBadge } from "@/components/common/StatusBadge";
/** Insurance companies accepted for patient bookings. */
const INSURANCE_COMPANIES = [
    "Health Partners",
    "Filipino Doctors",
    "Intellicare",
    "Avega",
    "(DNC) Dental Network Company",
    "Hive Health",
    "Reliant Health",
    "Value Care",
];
/** HMO partners accepted for patient bookings. */
const HMO_COMPANIES = [
    "iCare",
    "Intellicare",
    "Avega",
    "Etiqa",
    "Kaiser",
    "PhilCare",
    "Maxicare",
    "Medicare Plus",
    "HMI Members",
    "Responsive Brokers Inc.",
];
/** Today's date as a YYYY-MM-DD string. */
function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}
/** Date 30 days from now as YYYY-MM-DD. */
function oneMonthFromToday() {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}
export default function PatientBookView() {
    const user = useAuth((s) => s.user);
    const navigate = useNav((s) => s.navigate);
    const createAppt = useCreateAppointment();
    const { data: profile, isLoading: profileLoading, isError: profileError, refetch: refetchProfile } = useMyProfile();
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [submitting, setSubmitting] = useState(false);
    // Booking dialog state
    const [dialogOpen, setDialogOpen] = useState(false);
    const [bookTime, setBookTime] = useState("");
    const [bookType, setBookType] = useState("");
    const [bookNotes, setBookNotes] = useState("");
    const [bookPayMethod, setBookPayMethod] = useState("pay");
    const [hmoCompany, setHmoCompany] = useState("");
    const [hmoProvider, setHmoProvider] = useState("");
    const [hmoInsuranceNo, setHmoInsuranceNo] = useState("");
    const [hmoAccountNo, setHmoAccountNo] = useState("");
    const [hmoBirthDate, setHmoBirthDate] = useState("");
    const selectedDateStr = formatDateToLocalYearMonthDay(selectedDate);
    const { data: scheduleData, isLoading: loading, isError: error, refetch: refetchSchedule } = useSchedule(selectedDateStr);
    const slots = useMemo(() => scheduleData?.appointments ?? [], [scheduleData]);
    const blockedSlots = useMemo(() => scheduleData?.blockedSlots ?? [], [scheduleData]);
    // Map time -> schedule slot
    const slotByTime = useMemo(() => {
        const map = new Map();
        for (const s of slots) {
            map.set(s.time, s);
        }
        return map;
    }, [slots]);
    const blockedSet = useMemo(() => new Set(blockedSlots), [blockedSlots]);
    const typeValues = Object.values(APPOINTMENT_TYPES);
    function handleOpenBooking(time) {
        setBookTime(time);
        setBookType("");
        setBookNotes("");
        setBookPayMethod("pay");
        setHmoCompany("");
        setHmoProvider("");
        setHmoInsuranceNo("");
        setHmoAccountNo("");
        setHmoBirthDate("");
        setDialogOpen(true);
    }
    async function handleSubmitBooking() {
        if (!bookType) {
            toast.error("Please select an appointment type.");
            return;
        }
        if (bookPayMethod === "hmo" && (!hmoCompany || !hmoProvider || !hmoInsuranceNo || !hmoAccountNo || !hmoBirthDate)) {
            toast.error("Please fill in all HMO details.");
            return;
        }
        if (!(user === null || user === void 0 ? void 0 : user.patientRef)) {
            toast.error("No patient profile linked to your account.");
            return;
        }
        setSubmitting(true);
        try {
            await createAppt.mutateAsync({
                patientId: user.patientRef,
                date: selectedDateStr,
                time: bookTime,
                type: bookType,
                notes: bookNotes || "",
                paymentMethod: bookPayMethod,
                hmoCompany: bookPayMethod === "hmo" ? hmoCompany : "",
                hmoProvider: bookPayMethod === "hmo" ? hmoProvider : "",
                hmoInsuranceNo: bookPayMethod === "hmo" ? hmoInsuranceNo : "",
                hmoAccountNo: bookPayMethod === "hmo" ? hmoAccountNo : "",
                hmoBirthDate: bookPayMethod === "hmo" ? hmoBirthDate : "",
            });
            toast.success("Appointment requested!");
            setDialogOpen(false);
            await refetchSchedule();
        }
        catch (err) {
            const message = err instanceof Error
                ? err.message
                : "Failed to submit your request. Please try again.";
            toast.error(message);
        }
        finally {
            setSubmitting(false);
        }
    }
    const today = todayStr();
    const maxDate = oneMonthFromToday();
    // Guard: no patientRef
    if (!(user === null || user === void 0 ? void 0 : user.patientRef)) {
        return (<div className="mx-auto max-w-2xl px-4 py-10">
        <EmptyState title="Cannot book appointments" message="Your account is not linked to a patient record."/>
      </div>);
    }
    // Guard: loading profile
    if (profileLoading) {
        return (<div className="mx-auto max-w-4xl px-4 py-8">
        <Skeleton className="mb-6 h-8 w-48"/>
        <Skeleton className="h-72 w-full rounded-xl"/>
      </div>);
    }
    // Guard: profile fetch error (do not fall through to booking form)
    if (profileError || !profile?.patient) {
        return (<div className="mx-auto max-w-2xl px-4 py-10">
        <EmptyState title="Could not verify your profile" message="We couldn't load your profile details right now. Please try again." action={<Button type="button" variant="outline" onClick={() => refetchProfile()}>
              Retry
            </Button>}/>
      </div>);
    }
    // Guard: important profile, medical history, and consent info required before booking
    const missingRequirements = getMissingProfileRequirements(profile.patient);
    if (missingRequirements.length > 0) {
        const firstTab = missingRequirements[0].tab;
        const tabSections = [
            { tab: "basic", title: "1. Basic Info", items: missingRequirements.filter((m) => m.tab === "basic") },
            { tab: "history", title: "2. Dental & Medical History", items: missingRequirements.filter((m) => m.tab === "history") },
            { tab: "consent", title: "3. Informed Consent", items: missingRequirements.filter((m) => m.tab === "consent") },
        ];
        return (<div className="mx-auto max-w-2xl px-4 py-10">
        <Card className="border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/30">
          <CardContent className="flex flex-col items-center gap-5 px-6 py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-900/60 dark:text-amber-300">
              <Info className="h-8 w-8" aria-hidden="true"/>
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold text-amber-900 dark:text-amber-100">
                Complete your profile before booking
              </h2>
              <p className="mx-auto max-w-md text-sm text-amber-800/80 dark:text-amber-200/80">
                To keep your dental care safe and accurate, please fill out the required
                information in My Profile first.
              </p>
            </div>

            <div className="w-full space-y-2 text-left">
              {tabSections.map((section) => {
                const done = section.items.length === 0;
                return (<div key={section.tab} className="flex flex-col gap-2 rounded-lg border border-amber-200/80 bg-background/90 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/50">
                    <div className="space-y-1">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        {done ? (<CheckCircle2 className="h-4 w-4 text-green-600"/>) : (<Circle className="h-4 w-4 text-amber-600"/>)}
                        {section.title}
                      </p>
                      {done ? (<p className="pl-6 text-xs text-green-700 dark:text-green-400">
                          Completed
                        </p>) : (<ul className="list-disc pl-10 text-xs text-muted-foreground space-y-0.5">
                          {section.items.map((item) => (<li key={item.key}>{item.label}</li>))}
                        </ul>)}
                    </div>
                    {!done && (<Button type="button" size="sm" variant="outline" onClick={() => navigate("my-profile", { tab: section.tab })} className="shrink-0">
                        Fill Out
                      </Button>)}
                  </div>);
            })}
            </div>

            <Button type="button" onClick={() => navigate("my-profile", { tab: firstTab })} className="bg-amber-600 text-white hover:bg-amber-700">
              Go to My Profile
            </Button>
          </CardContent>
        </Card>
      </div>);
    }
    return (<div className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-blue-700 dark:text-blue-300">
          Book an Appointment
        </h1>
        <p className="text-sm text-muted-foreground">
          Pick an available time slot. Requests are subject to approval.
        </p>
      </header>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        {/* Calendar */}
        <Card className="w-full lg:w-fit">
          <CardHeader className="pb-0">
            <CardTitle className="flex items-center gap-2 text-sm">
              <CalendarIcon className="h-4 w-4 text-muted-foreground"/>
              {formatYearMonthDayForDisplay(selectedDateStr)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Calendar mode="single" selected={selectedDate} onSelect={(date) => date && setSelectedDate(date)} className="mx-auto"/>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Tap a date to view available slots.
            </p>
          </CardContent>
        </Card>

        {/* Time slots */}
        <div className="flex-1">
          {loading ? (<LoadingSpinner text="Loading schedule…"/>) : error ? (<EmptyState title="Could not load schedule" message="Something went wrong. Please try again later."/>) : (<div className="flex flex-col gap-2">
              {APPOINTMENT_TIME_SLOTS.map((time) => {
                if (blockedSet.has(time)) {
                    return null;
                }
                var _a;
                const booked = slotByTime.get(time);
                const disabled = selectedDateStr < today || selectedDateStr > maxDate;
                return (<div key={time} className="flex gap-3 rounded-lg border border-border bg-card/30 p-2 xs:p-3 lg:p-4">
                    <div className="w-16 shrink-0 pt-0.5 text-sm font-medium text-muted-foreground">
                      {time}
                    </div>
                    <div className="flex flex-1 flex-col gap-2">
                      {booked ? (<div className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2">
                          <div className="flex flex-col">
                            <span className="text-sm font-medium">
                              {(_a = APPOINTMENT_TYPE_META[booked.type]) !== null && _a !== void 0 ? _a : booked.type}
                            </span>
                          </div>
                          <AppointmentStatusBadge status={booked.status}/>
                        </div>) : (<button type="button" disabled={disabled} onClick={() => handleOpenBooking(time)} className="flex items-center gap-1.5 self-start rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-30 disabled:cursor-not-allowed">
                          <Plus className="h-4 w-4"/> Available
                        </button>)}
                    </div>
                  </div>);
            })}
            </div>)}
        </div>
      </div>

      {/* Info note */}
      <div className="mt-6 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"/>
        <span>
          Appointments are subject to approval. You&apos;ll see the status
          update in My Appointments.
        </span>
      </div>

      {/* Booking dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Book Appointment</DialogTitle>
            <DialogDescription>
              {selectedDateStr} at {bookTime}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="book-type">Appointment Type</Label>
              <Select value={bookType} onValueChange={setBookType}>
                <SelectTrigger id="book-type" className="w-full">
                  <SelectValue placeholder="Select a type"/>
                </SelectTrigger>
                <SelectContent>
                  {typeValues.map((v) => {
            var _a;
            return (<SelectItem key={v} value={v}>
                      {(_a = APPOINTMENT_TYPE_META[v]) !== null && _a !== void 0 ? _a : v}
                    </SelectItem>);
        })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="book-notes">Complaint</Label>
              <Textarea id="book-notes" placeholder="What brings you in?" rows={3} value={bookNotes} onChange={(e) => setBookNotes(e.target.value)}/>
            </div>
            <div className="space-y-2">
              <Label>Payment Method</Label>
              <Select value={bookPayMethod} onValueChange={setBookPayMethod}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select payment method"/>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pay">Pay (Out of Pocket)</SelectItem>
                  <SelectItem value="hmo">HMO</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {bookPayMethod === "hmo" && (<div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
              <p className="text-sm font-medium">HMO Details</p>
              <div className="space-y-2">
                <Label htmlFor="hmo-company">Insurance Company</Label>
                <Select value={hmoCompany} onValueChange={setHmoCompany}>
                  <SelectTrigger id="hmo-company" className="w-full">
                    <SelectValue placeholder="Select insurance company"/>
                  </SelectTrigger>
                  <SelectContent>
                    {INSURANCE_COMPANIES.map((company) => (<SelectItem key={company} value={company}>
                        {company}
                      </SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="hmo-provider">HMO Company</Label>
                <Select value={hmoProvider} onValueChange={setHmoProvider}>
                  <SelectTrigger id="hmo-provider" className="w-full">
                    <SelectValue placeholder="Select HMO company"/>
                  </SelectTrigger>
                  <SelectContent>
                    {HMO_COMPANIES.map((company) => (<SelectItem key={company} value={company}>
                        {company}
                      </SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="hmo-insurance">Insurance No.</Label>
                <Input id="hmo-insurance" placeholder="Insurance number" value={hmoInsuranceNo} onChange={(e) => setHmoInsuranceNo(e.target.value)}/>
              </div>
              <div className="space-y-2">
                <Label htmlFor="hmo-account">Account No.</Label>
                <Input id="hmo-account" placeholder="Account number" value={hmoAccountNo} onChange={(e) => setHmoAccountNo(e.target.value)}/>
              </div>
              <div className="space-y-2">
                <Label htmlFor="hmo-birthdate">Birth Date</Label>
                <Input id="hmo-birthdate" type="date" value={hmoBirthDate} onChange={(e) => setHmoBirthDate(e.target.value)}/>
              </div>
            </div>)}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSubmitBooking} disabled={submitting} className="bg-blue-600 text-white hover:bg-blue-700">
              {submitting && (<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>)}
              {submitting ? "Booking…" : "Request Appointment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>);
}
