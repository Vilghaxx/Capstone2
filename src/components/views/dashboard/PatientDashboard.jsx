"use client";
import { useMemo } from "react";
import { CalendarDays, CalendarPlus, CheckCircle, Clock, Info, } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent, CardDescription, } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useNav } from "@/lib/nav";
import { useAppointments, useMyProfile } from "@/hooks";
import { getMissingProfileRequirements } from "@/lib/clinical-constants";
import { formatDate } from "@/lib/format";
import { StatCard } from "./StatCard";
import { AppointmentListCard } from "./AppointmentListCard";
import { getUpcomingAppointments } from "./dashboard-helpers";
/* ------------------------------------------------------------------ */
/* Patient dashboard (self-service)                                    */
/* ------------------------------------------------------------------ */
export function PatientDashboard() {
    var _a, _b;
    const navigate = useNav((s) => s.navigate);
    // API auto-filters to this patient's appointments.
    const apptsQuery = useAppointments();
    const { data: profileData } = useMyProfile();
    const missingProfile = useMemo(
        () => (profileData?.patient ? getMissingProfileRequirements(profileData.patient) : []),
        [profileData]
    );
    const upcoming = useMemo(() => getUpcomingAppointments(apptsQuery.data).slice(0, 5), [apptsQuery.data]);
    const upcomingCount = useMemo(() => getUpcomingAppointments(apptsQuery.data).length, [apptsQuery.data]);
    const nextAppointmentDate = useMemo(() => {
        const list = getUpcomingAppointments(apptsQuery.data);
        if (list.length === 0)
            return "None scheduled";
        if (list[0].status === "pending")
            return "Pending";
        return formatDate(list[0].date);
    }, [apptsQuery.data]);
    const totalVisits = useMemo(() => {
        var _a;
        return ((_a = apptsQuery.data) !== null && _a !== void 0 ? _a : []).filter((appointment) => appointment.status === "completed").length;
    }, [apptsQuery.data]);
    const loading = apptsQuery.isLoading;
    return (<div className="space-y-6">
      {missingProfile.length > 0 && (<div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/50 dark:bg-amber-950/30">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"/>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                Complete your profile to book appointments
              </p>
              <p className="text-xs text-amber-800/80 dark:text-amber-200/80">
                Missing: {missingProfile.map((m) => m.label).join(" · ")}
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => navigate("my-profile", { tab: missingProfile[0].tab })} className="shrink-0 bg-amber-600 text-white hover:bg-amber-700">
            Complete Profile
          </Button>
        </div>)}

      {/* Welcome / hero card with primary CTAs */}
      <Card className="bg-gradient-to-br from-blue-500/10 via-sky-500/5 to-transparent">
        <CardHeader>
          <CardTitle className="text-lg">
            Your dental health at a glance
          </CardTitle>
          <CardDescription>
            Track upcoming visits, review past treatments, and book new
            appointments.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => navigate("book")} className="gap-1">
              <CalendarPlus className="h-4 w-4"/>
              Book Appointment
            </Button>
            <Button variant="outline" onClick={() => navigate("my-appointments")}>
              View My Appointments
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 xs:gap-4 lg:gap-5">
        <StatCard label="Upcoming Appointments" value={upcomingCount} icon={CalendarDays} accent="bg-blue-500" hint="Pending or scheduled" loading={loading} onClick={() => navigate("my-appointments")}/>
        <StatCard label="Next Appointment" value={nextAppointmentDate} icon={Clock} accent="bg-sky-500" hint={((_a = upcoming[0]) === null || _a === void 0 ? void 0 : _a.status) !== "pending" && ((_b = upcoming[0]) === null || _b === void 0 ? void 0 : _b.time) ? `at ${upcoming[0].time}` : undefined} loading={loading} onClick={() => navigate("my-appointments")}/>
        <StatCard label="Total Visits" value={totalVisits} icon={CheckCircle} accent="bg-amber-500" hint="Completed appointments" loading={loading}/>
      </div>

      {/* Upcoming appointments */}
      <AppointmentListCard title="Upcoming Appointments" description={upcoming.length > 0
            ? `You have ${upcoming.length} upcoming visit${upcoming.length === 1 ? "" : "s"}.`
            : "Your upcoming visits will appear here."} appointments={upcoming} loading={loading} emptyTitle="No upcoming appointments" emptyMessage="Book a visit to see it appear here." viewAllOnClick={() => navigate("my-appointments")}/>
    </div>);
}
