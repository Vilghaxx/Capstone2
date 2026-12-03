"use client";
import { useMemo, useState } from "react";
import { BookOpen, ChevronDown, ChevronUp } from "lucide-react";
import { PDA_LEGEND_CODES, resolveToothPdaCode, TOOTH_SURFACES } from "@/lib/clinical-constants";
import { cn } from "@/lib/utils";

const CATEGORIES = [
    "Condition",
    "Restoration & Prosthetics",
    "Surgery & Status",
];

/**
 * Compact 3-column PDA Clinical Legend + 5-surface reference panel, modeled on
 * Page 1 of dent chart.pdf. Highlights any PDA code currently assigned to the
 * patient's teeth with its count.
 */
export function PdaLegend({ teeth = [], defaultOpen = true }) {
    const [open, setOpen] = useState(defaultOpen);

    const codeCounts = useMemo(() => {
        const counts = new Map();
        for (const t of teeth) {
            if (t?.conditionCode || (t?.status && t.status !== "healthy")) {
                const code = resolveToothPdaCode(t);
                counts.set(code, (counts.get(code) ?? 0) + 1);
            }
        }
        return counts;
    }, [teeth]);

    return (
        <div className="mt-4 rounded-lg border border-border bg-muted/20">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
            >
                <span className="flex items-center gap-2">
                    <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    PDA Dental Chart Legend &amp; Surfaces
                </span>
                <span className="flex items-center gap-1.5 font-normal normal-case tracking-normal">
                    {codeCounts.size > 0 && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                            {codeCounts.size} code{codeCounts.size === 1 ? "" : "s"} marked
                        </span>
                    )}
                    {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
            </button>

            {open && (
                <div className="space-y-3 border-t border-border px-3.5 py-3">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        {CATEGORIES.map((category) => (
                            <div key={category} className="space-y-1.5">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    {category}
                                </p>
                                <ul className="space-y-1">
                                    {PDA_LEGEND_CODES.filter((item) => item.category === category).map((item) => {
                                        const count = codeCounts.get(item.code) ?? 0;
                                        return (
                                            <li
                                                key={item.code}
                                                className={cn(
                                                    "flex items-baseline gap-2 text-xs",
                                                    count > 0 ? "text-foreground font-medium" : "text-muted-foreground"
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        "inline-block w-8 shrink-0 rounded px-1 py-0.5 text-center font-mono text-[11px] font-bold",
                                                        count > 0
                                                            ? "bg-primary text-primary-foreground"
                                                            : "bg-muted text-foreground"
                                                    )}
                                                >
                                                    {item.code}
                                                </span>
                                                <span className="min-w-0 flex-1 leading-snug">
                                                    {item.label}
                                                    {count > 0 && (
                                                        <span className="ml-1 text-[11px] font-semibold text-primary">
                                                            (×{count})
                                                        </span>
                                                    )}
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
                        <span className="text-[11px] font-semibold uppercase tracking-wider">
                            Surfaces:
                        </span>
                        {TOOTH_SURFACES.map((surface) => (
                            <span key={surface.code} className="inline-flex items-center gap-1">
                                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold text-foreground">
                                    {surface.code}
                                </span>
                                <span>{surface.label}</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
