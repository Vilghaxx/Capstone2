'use client';
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarCheck2, CalendarClock, CalendarPlus, CalendarX2, Clock, Loader2, Pencil, StickyNote, Trash2, XCircle, } from "lucide-react";
import { useAppointments, useDeleteAppointment, useDeleteAppointments, useUpdateAppointment, } from "@/hooks";
import { useNav } from "@/lib/nav";
import { toastError } from "@/lib/api";
import { formatAppointmentDateToYearMonthDay, formatDateToLocalYearMonthDay } from "@/lib/date-utils";
import { APPOINTMENT_TYPE_META, APPOINTMENT_TIME_SLOTS } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger, } from "@/components/ui/alert-dialog";
import { CharCount } from "@/components/common/CharCount";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { EmptyState } from "@/components/common/EmptyState";
import { AppointmentStatusBadge } from "@/components/common/StatusBadge";
import { cn } from "@/lib/utils";
/** Format a stored appointment date (UTC midnight) with weekday, timezone-safe. */
function formatWithWeekday(value) {
    const ymd = formatAppointmentDateToYearMonthDay(value);
    if (!ymd)
        return "—";
    const [year, month, day] = ymd.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-PH", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}
/**
 * An appointment is "upcoming" if it is pending/scheduled AND its calendar day
 * is today or later. Everything else falls into history.
 */
function isUpcoming(a) {
    const todayYmd = formatDateToLocalYearMonthDay(new Date());
    const apptYmd = formatAppointmentDateToYearMonthDay(a.date);
    if (!apptYmd || apptYmd < todayYmd)
        return false;
    return a.status === "pending" || a.status === "scheduled";
}
/** Format a stored appointment date (UTC midnight) as YYYY-MM-DD for input[type=date]. */
function toDateInputValue(date) {
    return formatAppointmentDateToYearMonthDay(date);
}
/** Patients can cancel up to 2 hours before the appointment start (clinic time, UTC+8). */
const CANCELLATION_CUTOFF_MS = 2 * 60 * 60 * 1000;
/** Absolute start time of an appointment. The stored date is UTC midnight. */
function appointmentStart(appointment) {
    const date = new Date(appointment.date);
    if (isNaN(date.getTime()))
        return new Date(NaN);
    return new Date(`${date.toISOString().slice(0, 10)}T${appointment.time}:00+08:00`);
}
/** Format a duration in ms as "5d 3h", "3h 05m" or "12m" (minutes rounded up). */
function formatCountdown(ms) {
    const totalMinutes = Math.max(0, Math.ceil(ms / 60_000));
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    if (days > 0)
        return `${days}d ${hours}h`;
    return hours > 0 ? `${hours}h ${String(minutes).padStart(2, "0")}m` : `${minutes}m`;
}
function AppointmentCard({ appointment }) {
    var _a, _b;
    const updateAppt = useUpdateAppointment();
    const deleteAppt = useDeleteAppointment();
    const upcoming = isUpcoming(appointment);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!upcoming)
            return;
        const id = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(id);
    }, [upcoming]);
    const cancelDeadline = appointmentStart(appointment).getTime() - CANCELLATION_CUTOFF_MS;
    const cancellationClosed = now >= cancelDeadline;
    const canEdit = upcoming && appointment.status === "pending";
    const canCancel = upcoming && !cancellationClosed && (appointment.status === "pending" || appointment.status === "scheduled");
    const canDelete = !upcoming;
    // Edit dialog state
    const [editOpen, setEditOpen] = useState(false);
    const [editDate, setEditDate] = useState(toDateInputValue(appointment.date));
    const [editTime, setEditTime] = useState(appointment.time);
    const [editType, setEditType] = useState(appointment.type);
    const [editNotes, setEditNotes] = useState((_a = appointment.notes) !== null && _a !== void 0 ? _a : "");
    // Cancel & delete dialog state
    const [cancelOpen, setCancelOpen] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    function resetEditForm() {
        var _a;
        setEditDate(toDateInputValue(appointment.date));
        setEditTime(appointment.time);
        setEditType(appointment.type);
        setEditNotes((_a = appointment.notes) !== null && _a !== void 0 ? _a : "");
    }
    function handleEditOpenChange(open) {
        setEditOpen(open);
        if (open)
            resetEditForm();
    }
    async function handleCancel(e) {
        e.preventDefault();
        setCancelling(true);
        try {
            await updateAppt.mutateAsync({
                id: appointment.id,
                data: { status: "cancelled" },
            });
            toast.success("Appointment cancelled.");
            setCancelOpen(false);
        }
        catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to cancel appointment.");
        }
        finally {
            setCancelling(false);
        }
    }
    async function handleEditSubmit(e) {
        e.preventDefault();
        if (!editDate || !editTime || !editType) {
            toast.error("Date, time, and type are required.");
            return;
        }
        try {
            await updateAppt.mutateAsync({
                id: appointment.id,
                data: {
                    date: editDate,
                    time: editTime,
                    type: editType,
                    notes: editNotes || "",
                },
            });
            toast.success("Appointment updated.");
            setEditOpen(false);
        }
        catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update appointment.");
        }
    }
    const accentClass = upcoming
        ? appointment.status === "pending"
            ? "border-l-4 border-l-amber-400"
            : "border-l-4 border-l-sky-400"
        : "";
    return (<>
      <Card className={cn("p-3 xs:p-4", accentClass)}>
        <CardContent className="space-y-2 px-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground">
              {(_b = APPOINTMENT_TYPE_META[appointment.type]) !== null && _b !== void 0 ? _b : appointment.type}
            </h3>
            <AppointmentStatusBadge status={appointment.status}/>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4 text-blue-600" aria-hidden="true"/>
              <span>{formatWithWeekday(appointment.date)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-blue-600" aria-hidden="true"/>
              <span>{appointment.time || "—"}</span>
            </span>
          </div>

          {upcoming && (appointment.status === "pending" || appointment.status === "scheduled") && (<p className={cn("flex items-center gap-1.5 text-xs", cancellationClosed ? "text-muted-foreground" : "text-amber-600")}>
              <Clock className="h-3.5 w-3.5" aria-hidden="true"/>
              {cancellationClosed
            ? "Cancellation closed — within 2 hours of the appointment."
            : `Cancellation closes in ${formatCountdown(cancelDeadline - now)}.`}
            </p>)}

          {appointment.notes && (<div className="flex items-start gap-1.5 rounded-md bg-muted/50 px-3 py-2 text-sm">
              <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true"/>
              <span className="text-muted-foreground">
                <span className="font-medium text-foreground/80">Notes: </span>
                {appointment.notes}
              </span>
            </div>)}

          {(canEdit || canCancel || canDelete) && (<div className="flex flex-wrap gap-2 pt-1">
              {canEdit && (<Dialog open={editOpen} onOpenChange={handleEditOpenChange}>
                <DialogTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="gap-1.5">
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true"/>
                    Edit
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <form onSubmit={handleEditSubmit}>
                    <DialogHeader>
                      <DialogTitle>Edit Appointment</DialogTitle>
                      <DialogDescription>
                        Update your preferred date, time, or notes.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      {/* Type */}
                      <div className="space-y-2">
                        <Label htmlFor="edit-type">Type</Label>
                        <Select value={editType} onValueChange={setEditType}>
                          <SelectTrigger id="edit-type" className="w-full">
                            <SelectValue placeholder="Select type"/>
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(APPOINTMENT_TYPE_META).map(([value, label]) => (<SelectItem key={value} value={value}>
                                  {label}
                                </SelectItem>))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Date + Time */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="edit-date">Date</Label>
                          <Input id="edit-date" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)}/>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="edit-time">Time</Label>
                          <Select value={editTime} onValueChange={setEditTime}>
                            <SelectTrigger id="edit-time" className="w-full">
                              <SelectValue placeholder="Select time"/>
                            </SelectTrigger>
                            <SelectContent>
                              {APPOINTMENT_TIME_SLOTS.map((slot) => (<SelectItem key={slot} value={slot}>
                                  {slot}
                                </SelectItem>))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* Notes */}
                      <div className="space-y-2">
                        <Label htmlFor="edit-notes">Notes</Label>
                        <Textarea id="edit-notes" placeholder="Anything else?" rows={3} value={editNotes} onChange={(e) => setEditNotes(e.target.value)}/>
                        <CharCount current={editNotes.length}/>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={updateAppt.isPending} className="bg-blue-600 text-white hover:bg-blue-700">
                        {updateAppt.isPending && (<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>)}
                        Save Changes
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>)}

              {canCancel && (<AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="gap-1.5 text-rose-600 hover:text-rose-700">
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true"/>
                    Cancel
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancel this appointment?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This action cannot be undone. The appointment will be
                      marked as cancelled.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={cancelling}>
                      Keep It
                    </AlertDialogCancel>
                    <AlertDialogAction onClick={handleCancel} disabled={cancelling} className="bg-rose-600 text-white hover:bg-rose-700">
                      {cancelling && (<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>)}
                      Yes, Cancel It
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>)}

              {canDelete && (<AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true"/>
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this appointment?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently remove this past appointment from your history.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={deleteAppt.isPending}>Keep It</AlertDialogCancel>
                    <AlertDialogAction onClick={async (e) => {
                        e.preventDefault();
                        try {
                            await deleteAppt.mutateAsync(appointment.id);
                            toast.success("Appointment removed from history.");
                            setDeleteOpen(false);
                        }
                        catch (err) {
                            toastError(err, "Failed to delete appointment.");
                        }
                    }} disabled={deleteAppt.isPending} className="bg-rose-600 text-white hover:bg-rose-700">
                      {deleteAppt.isPending && (<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>)}
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>)}
            </div>)}
        </CardContent>
      </Card>
    </>);
}
export default function MyAppointmentsView() {
    const navigate = useNav((s) => s.navigate);
    const { data: appointments, isLoading, isError } = useAppointments();
    const deleteAll = useDeleteAppointments();
    const [deleteAllOpen, setDeleteAllOpen] = useState(false);
    const { upcoming, history } = useMemo(() => {
        const all = appointments !== null && appointments !== void 0 ? appointments : [];
        const up = [];
        const hist = [];
        for (const a of all) {
            if (isUpcoming(a))
                up.push(a);
            else
                hist.push(a);
        }
        up.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        hist.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        return { upcoming: up, history: hist };
    }, [appointments]);
    return (<div className="mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-blue-700 dark:text-blue-300">
            My Appointments
          </h1>
          <p className="text-sm text-muted-foreground">
            View your upcoming visits and history.
          </p>
        </div>
        <Button type="button" onClick={() => navigate("book")} className="bg-blue-600 text-white hover:bg-blue-700">
          <CalendarPlus className="h-4 w-4" aria-hidden="true"/>
          Book New
        </Button>
      </header>

      {isLoading ? (<LoadingSpinner text="Loading your appointments…"/>) : isError ? (<EmptyState title="Couldn't load appointments" message="Something went wrong while fetching your appointments. Please try again later."/>) : (<div className="space-y-8">
          {/* Upcoming */}
          <section className="space-y-3" aria-labelledby="upcoming-heading">
            <h2 id="upcoming-heading" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <CalendarCheck2 className="h-4 w-4" aria-hidden="true"/>
              Upcoming
            </h2>
            {upcoming.length === 0 ? (<EmptyState title="No upcoming appointments" message="When you request a visit, it'll show up here." action={<Button type="button" variant="outline" onClick={() => navigate("book")}>
                    <CalendarPlus className="h-4 w-4" aria-hidden="true"/>
                    Book one now
                  </Button>}/>) : (<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {upcoming.map((a) => (<AppointmentCard key={a.id} appointment={a}/>))}
              </div>)}
          </section>

          {/* History */}
          <section className="space-y-3" aria-labelledby="history-heading">
            <div className="flex items-center justify-between">
              <h2 id="history-heading" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <CalendarX2 className="h-4 w-4" aria-hidden="true"/>
                History
              </h2>
              {history.length > 0 && (<AlertDialog open={deleteAllOpen} onOpenChange={setDeleteAllOpen}>
                  <AlertDialogTrigger asChild>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5 text-muted-foreground">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true"/>
                      Delete All
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete all history?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently remove all {history.length} past
                        appointments from your history.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={deleteAll.isPending}>Keep Them</AlertDialogCancel>
                      <AlertDialogAction onClick={async (e) => {
                        e.preventDefault();
                        try {
                            await deleteAll.mutateAsync();
                            toast.success("Appointment history cleared.");
                            setDeleteAllOpen(false);
                        }
                        catch (err) {
                            toastError(err, "Failed to clear appointment history.");
                        }
                    }} disabled={deleteAll.isPending} className="bg-rose-600 text-white hover:bg-rose-700">
                        {deleteAll.isPending && (<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true"/>)}
                        Delete All
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>)}
            </div>
            {history.length === 0 ? (<EmptyState title="No appointment history" message="Your past appointments will appear here."/>) : (<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {history.map((a) => (<AppointmentCard key={a.id} appointment={a}/>))}
              </div>)}
          </section>
        </div>)}
    </div>);
}
