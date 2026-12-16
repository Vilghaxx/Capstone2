/**
 * Role visual themes matching `RoleBadge.jsx` and `globals.css`
 * (where Tailwind `blue-*` is mapped to Sonido Clinic's signature magenta).
 */
export const ROLE_THEMES = {
    dentist: {
        role: "dentist",
        label: "Dentist",
        primary: "#c51b91",
        secondary: "#a01574",
        glow: "#f472b6",
        softGlow: "rgba(197, 27, 145, 0.32)",
        ringShadow: "rgba(244, 114, 182, 0.65)",
        pillClass:
            "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/50 dark:text-blue-200 dark:border-blue-700",
        dotClass: "bg-blue-500",
        tagline: "Clinical Charting & Patient Care",
    },
    assistant: {
        role: "assistant",
        label: "Assistant",
        primary: "#f59e0b",
        secondary: "#d97706",
        glow: "#fde047",
        softGlow: "rgba(245, 158, 11, 0.32)",
        ringShadow: "rgba(253, 224, 71, 0.65)",
        pillClass:
            "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700",
        dotClass: "bg-amber-500",
        tagline: "Scheduling, Triage & Billing",
    },
    patient: {
        role: "patient",
        label: "Patient",
        primary: "#0ea5e9",
        secondary: "#0284c7",
        glow: "#7dd3fc",
        softGlow: "rgba(14, 165, 233, 0.32)",
        ringShadow: "rgba(125, 211, 252, 0.65)",
        pillClass:
            "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-700",
        dotClass: "bg-sky-500",
        tagline: "Appointments, Records & Smile Care",
    },
};

export function getRoleTheme(role) {
    return ROLE_THEMES[role] ?? ROLE_THEMES.patient;
}
