"use client";
import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/layout/AppShell";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";
import { useAuth } from "@/lib/auth-store";
import { useNav } from "@/lib/nav";
import LoginView from "@/components/views/LoginView";
import DashboardView from "@/components/views/DashboardView";
import PatientsView from "@/components/views/PatientsView";
import PatientProfileView from "@/components/views/PatientProfileView";
import AppointmentsView from "@/components/views/AppointmentsView";
import BillingView from "@/components/views/BillingView";
import PatientBookView from "@/components/views/PatientBookView";
import MyAppointmentsView from "@/components/views/MyAppointmentsView";
import PatientProfileEditView from "@/components/views/patient-profile/PatientProfileEditView";
/** Views that require the user to be authenticated. */
const AUTHED_VIEWS = [
    "dashboard",
    "patients",
    "patient-profile",
    "appointments",
    "billing",
    "book",
    "my-appointments",
    "my-profile",
];
/** Map nav view name → component. */
function renderView(view) {
    switch (view) {
        case "dashboard":
            return <DashboardView />;
        case "patients":
            return <PatientsView />;
        case "patient-profile":
            return <PatientProfileView />;
        case "appointments":
            return <AppointmentsView />;
        case "billing":
            return <BillingView />;
        case "book":
            return <PatientBookView />;
        case "my-appointments":
            return <MyAppointmentsView />;
        case "my-profile":
            return <PatientProfileEditView />;
        default:
            return <LoginView />;
    }
}
function renderAuthenticatedApp(user, view, navigate) {
    // Authenticated on a non-authed view → go to dashboard.
    if (!AUTHED_VIEWS.includes(view)) {
        return (<AppShell>
        <ViewTransition view="dashboard">
          <DashboardView />
        </ViewTransition>
      </AppShell>);
    }
    // Role-gate staff-only views.
    if (user.role === "patient" && (view === "patients" || view === "appointments" || view === "billing" || view === "patient-profile")) {
        return (<AppShell>
        <ViewTransition view={view}>
          <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2 text-center">
            <p className="text-lg font-semibold">Access denied</p>
            <p className="text-sm text-muted-foreground">
              You don&apos;t have permission to view this page.
            </p>
            <button className="mt-2 text-sm font-medium text-primary hover:underline" onClick={() => navigate("dashboard")}>
              Go to dashboard
            </button>
          </div>
        </ViewTransition>
      </AppShell>);
    }
    // Role-gate patient-only views (book + my-appointments + my-profile) — staff cannot
    // access them because they have no patient profile to book against.
    if ((user.role === "dentist" || user.role === "assistant") &&
        (view === "book" || view === "my-appointments" || view === "my-profile")) {
        return (<AppShell>
        <ViewTransition view={view}>
          <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2 text-center">
            <p className="text-lg font-semibold">Access denied</p>
            <p className="text-sm text-muted-foreground">
              Only patient accounts can access this page.
            </p>
            <button className="mt-2 text-sm font-medium text-primary hover:underline" onClick={() => navigate("dashboard")}>
              Go to dashboard
            </button>
          </div>
        </ViewTransition>
      </AppShell>);
    }
    return (<AppShell>
      <ViewTransition view={view}>{renderView(view)}</ViewTransition>
    </AppShell>);
}
function AppContent() {
    const { user, initialized, loading, loginTransitionActive } = useAuth();
    const { view, navigate, init } = useNav();
    // Initialise the hash router once.
    useEffect(() => {
        const cleanup = init();
        return cleanup;
    }, [init]);
    // While the session is being restored on first mount, show a loader.
    if (!initialized || loading) {
        return (<div className="flex min-h-screen items-center justify-center">
        <LoadingSpinner text="Starting Dental System…" size="lg"/>
      </div>);
    }
    const showApp = Boolean(user);
    const showLogin = !user || loginTransitionActive;
    // Keep the login overlay at a stable Fragment index so LoginView stays
    // mounted seamlessly across user: null -> user: {...} while the Tooth Fairy
    // punch & shockwave transition reveals the live AppShell underneath.
    return (<>
      {showApp ? renderAuthenticatedApp(user, view, navigate) : null}
      {showLogin ? (<div className={showApp ? "fixed inset-0 z-50 overflow-hidden" : "relative min-h-screen w-full"}>
          <LoginView />
        </div>) : null}
    </>);
}
/** Wraps a view with a smooth fade/slide transition keyed on the view name. */
function ViewTransition({ view, children, }) {
    return (<AnimatePresence mode="wait">
      <motion.div key={view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22, ease: "easeOut" }}>
        {children}
      </motion.div>
    </AnimatePresence>);
}
export default function Home() {
    return (<Providers>
      <AppContent />
    </Providers>);
}
