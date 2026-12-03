"use client";
import { useMemo } from "react";
import { formatCurrency, formatDate } from "@/lib/format";
import { toothName } from "@/lib/teeth";
import { Badge } from "@/components/ui/badge";
import { LoadingSpinner } from "@/components/common/LoadingSpinner";

const SCOPE_LABELS = {
    "full-mouth": "Full mouth",
    "upper-permanent": "Upper Permanent",
    "lower-permanent": "Lower Permanent",
    "upper-primary": "Upper Primary",
    "lower-primary": "Lower Primary",
};

function treatmentTeethList(t) {
    if (Array.isArray(t.toothNumbers) && t.toothNumbers.length > 0) return t.toothNumbers;
    if (t.toothNumbers && typeof t.toothNumbers === "object") {
        const vals = Object.values(t.toothNumbers).filter((v) => v != null);
        if (vals.length > 0) return vals;
    }
    return t.toothNumber != null ? [t.toothNumber] : [];
}

/**
 * Treatment Record ledger matching Page 1 of dent chart.pdf:
 * Date | Tooth No./s | Procedure, Medicines, Follow-up | Dentist | Charge | Paid | Balance
 */
export function TreatmentHistoryTable({ treatments, isLoading }) {
    const sortedTreatments = useMemo(
        () => [...treatments].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
        [treatments]
    );
    if (isLoading) {
        return <LoadingSpinner size="sm" />;
    }
    if (sortedTreatments.length === 0) {
        return (
            <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No treatments recorded yet.
            </p>
        );
    }
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-xs xs:text-sm">
                <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 pr-3 font-medium">Tooth No./s</th>
                        <th className="py-2 pr-3 font-medium">Procedure / Medicines / Follow-up</th>
                        <th className="py-2 pr-3 font-medium">Dentist</th>
                        <th className="py-2 pr-3 text-right font-medium">Charge</th>
                        <th className="py-2 pr-3 text-right font-medium">Paid</th>
                        <th className="py-2 pl-3 text-right font-medium">Balance</th>
                    </tr>
                </thead>
                <tbody>
                    {sortedTreatments.map((treatment) => {
                        const teeth = treatmentTeethList(treatment);
                        const cost = typeof treatment.cost === "number" ? treatment.cost : 0;
                        const paid = typeof treatment.paidAmount === "number"
                            ? treatment.paidAmount
                            : treatment.paid ? cost : 0;
                        const balance = Math.max(0, Math.round((cost - paid) * 100) / 100);
                        return (
                            <tr key={treatment.id} className="border-b last:border-0 hover:bg-muted/40">
                                <td className="py-2.5 pr-3 align-top text-muted-foreground whitespace-nowrap">
                                    {formatDate(treatment.date)}
                                </td>
                                <td className="py-2.5 pr-3 align-top">
                                    {treatment.scope && SCOPE_LABELS[treatment.scope] ? (
                                        <Badge variant="outline" title={teeth.length > 0 ? `Teeth: ${teeth.join(", ")}` : "All teeth"}>
                                            {SCOPE_LABELS[treatment.scope]}
                                        </Badge>
                                    ) : teeth.length === 0 ? (
                                        <Badge variant="outline" title="All teeth">
                                            Full mouth
                                        </Badge>
                                    ) : (
                                        <div className="flex flex-wrap gap-1">
                                            {teeth.map((num) => (
                                                <Badge key={num} variant="outline" title={toothName(num)}>
                                                    {num}
                                                </Badge>
                                            ))}
                                        </div>
                                    )}
                                </td>
                                <td className="py-2.5 pr-3 align-top">
                                    <p className="font-medium">{treatment.procedure}</p>
                                    {treatment.medicines && (
                                        <p className="mt-0.5 text-xs text-foreground/80">
                                            <span className="font-medium">Rx:</span> {treatment.medicines}
                                        </p>
                                    )}
                                    {treatment.followUpDate && (
                                        <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                                            Follow-up: {formatDate(treatment.followUpDate)}
                                        </p>
                                    )}
                                    {treatment.notes && (
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            {treatment.notes}
                                        </p>
                                    )}
                                </td>
                                <td className="py-2.5 pr-3 align-top text-muted-foreground">
                                    {treatment.dentistName}
                                </td>
                                <td className="py-2.5 pr-3 align-top text-right font-medium">
                                    {formatCurrency(cost)}
                                </td>
                                <td className="py-2.5 pr-3 align-top text-right text-muted-foreground">
                                    {formatCurrency(paid)}
                                </td>
                                <td className="py-2.5 pl-3 align-top text-right">
                                    {treatment.paid || balance === 0 ? (
                                        <Badge className="bg-blue-600 text-white hover:bg-blue-600">
                                            Paid
                                        </Badge>
                                    ) : (
                                        <div className="flex flex-col items-end gap-0.5">
                                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                                                {formatCurrency(balance)}
                                            </span>
                                            <Badge variant="outline" className="text-[10px] text-amber-700 dark:text-amber-400">
                                                {paid > 0 ? "Partial" : "Unpaid"}
                                            </Badge>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
