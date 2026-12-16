import { APPOINTMENT_TYPE_META } from "@/lib/format";
import { formatAppointmentDateToYearMonthDay, formatDateToLocalYearMonthDay } from "@/lib/date-utils";
/* ------------------------------------------------------------------ */
/* Shared dashboard helpers                                            */
/* ------------------------------------------------------------------ */
/** Appointment statuses that count as "active" (still in the pipeline). */
export const ACTIVE_STATUSES = new Set(["pending", "scheduled"]);
/** Whether the given stored appointment date (UTC midnight) falls on today's calendar day. */
export function isToday(dateStr) {
    const apptYmd = formatAppointmentDateToYearMonthDay(dateStr);
    if (!apptYmd)
        return false;
    return apptYmd === formatDateToLocalYearMonthDay(new Date());
}
/** Capitalize a type key's display label (uses meta map when known). */
export function appointmentTypeLabel(type) {
    const fromMeta = APPOINTMENT_TYPE_META[type];
    if (fromMeta)
        return fromMeta;
    if (!type)
        return "—";
    return type.charAt(0).toUpperCase() + type.slice(1);
}
/** Filter + sort upcoming (active, today-or-later) appointments. */
export function getUpcomingAppointments(appointments) {
    if (!appointments)
        return [];
    const todayYmd = formatDateToLocalYearMonthDay(new Date());
    return appointments
        .filter((appointment) => {
            if (!ACTIVE_STATUSES.has(appointment.status))
                return false;
            const apptYmd = formatAppointmentDateToYearMonthDay(appointment.date);
            return Boolean(apptYmd) && apptYmd >= todayYmd;
        })
        .sort((a, b) => formatAppointmentDateToYearMonthDay(a.date).localeCompare(formatAppointmentDateToYearMonthDay(b.date)) ||
        (a.time || "").localeCompare(b.time || ""));
}
/** All appointments scheduled for today, sorted by time ascending. */
export function getTodaysAppointments(appointments) {
    if (!appointments)
        return [];
    return appointments
        .filter((appointment) => isToday(appointment.date))
        .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
}
/** Count appointments currently awaiting approval. */
export function countPendingAppointments(appointments) {
    if (!appointments)
        return 0;
    return appointments.filter((appointment) => appointment.status === "pending")
        .length;
}
