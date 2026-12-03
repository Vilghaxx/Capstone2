"use client";
import { useMemo, useState, useEffect } from "react";
import { TOOTH_PATHS } from "@/lib/tooth-paths";
import { TOOTH_STATUS_COLORS, TOOTH_STATUS_META, } from "@/lib/format";
import { toothName } from "@/lib/teeth";
import { PDA_LEGEND_MAP, resolveToothPdaCode } from "@/lib/clinical-constants";
import { MouthAnatomy } from "@/components/common/MouthAnatomy";
import { ToothStatusLegend } from "@/components/common/ToothStatusLegend";
/**
 * Oral Cavity Dental Chart
 *
 * Renders a clinically-detailed illustration of the oral cavity (lips,
 * gums, palate, tongue) with all 32 permanent FDI-numbered teeth
 * (codes 11-48) overlaid as interactive, color-coded SVG paths. Each tooth
 * is clickable and tints according to its clinical status. Primary teeth
 * are rendered separately by {@link PrimaryTeethChart}.
 *
 * The chart is composed of three SVG layers, back to front:
 *  1. **Base illustration** — fetched from `/charts/oral-cavity-base.svg`
 *     (≈400 gradient-shaded paths) and injected as native markup so CSS
 *     classes and gradients render correctly.
 *  2. **Anatomical overlay** — {@link MouthAnatomy} adds the lip rim,
 *     palatal rugae, gum highlights, tongue, and depth vignette.
 *  3. **Interactive teeth** — 32 paths from {@link TOOTH_PATHS}, each
 *     hoverable / keyboard-focusable, color-coded via
 *     {@link TOOTH_STATUS_COLORS}.
 *
 * Below the chart a legend summarizes the count of teeth in each status.
 *
 * @example
 * ```tsx
 * <OralCavityChart
 *   teeth={patient.teeth}
 *   selectedTooth={selectedToothNumber}
 *   onSelectTooth={setSelectedToothNumber}
 * />
 * ```
 */
export function OralCavityChart({ teeth, onSelectTooth, selectedTooth, }) {
    const [hoveredTooth, setHoveredTooth] = useState(null);
    const hoveredToothNumber = hoveredTooth?.number ?? null;
    const [baseSvg, setBaseSvg] = useState("");
    // Fetch the base oral cavity SVG and extract its inner content for inline
    // rendering. This ensures CSS classes + gradients render correctly (unlike
    // <image href> which rasterizes and loses styling).
    useEffect(() => {
        let cancelled = false;
        fetch("/charts/oral-cavity-base.svg")
            .then((r) => r.text())
            .then((text) => {
            if (cancelled)
                return;
            // Extract inner content between <svg ...> and </svg>
            const inner = text.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
            setBaseSvg(inner);
        })
            .catch(() => { });
        return () => {
            cancelled = true;
        };
    }, []);
    const teethByToothNumber = useMemo(() => {
        const map = new Map();
        for (const t of teeth)
            map.set(t.toothNumber, t);
        return map;
    }, [teeth]);
    return (<div className="space-y-4">
      {/* Orientations */}
      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-primary/40"/>
          Patient&apos;s Right
        </span>
        <span className="text-muted-foreground/70">Upper / Lower</span>
        <span className="flex items-center gap-1">
          Patient&apos;s Left
          <span className="inline-block h-2 w-2 rounded-full bg-primary/40"/>
        </span>
      </div>

      {/* The chart itself */}
      <div className="relative mx-auto w-full max-w-[520px]">
        <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-rose-50/40 to-background p-2 shadow-inner dark:from-rose-950/10">
          <svg viewBox="0 0 400 400" className="h-full w-full" role="img" aria-label="Interactive dental chart showing the 32 permanent teeth (FDI 11–48) color-coded by status">
            {/* Base oral cavity illustration (400 gradient-shaded paths) —
            injected as native SVG markup so CSS classes render correctly */}
            {baseSvg && (<g dangerouslySetInnerHTML={{ __html: baseSvg }}/>)}

            {/* Added anatomical details (tongue, rugae, highlights, depth) */}
            <MouthAnatomy />

            {/* Teeth overlay */}
            <g>
              {Object.entries(TOOTH_PATHS).map(([toothNumberString, toothPathData]) => {
            var _a, _b;
            const toothNumber = Number(toothNumberString);
            const tooth = teethByToothNumber.get(toothNumber);
            const status = (_a = tooth === null || tooth === void 0 ? void 0 : tooth.status) !== null && _a !== void 0 ? _a : "healthy";
            const statusColors = (_b = TOOTH_STATUS_COLORS[status]) !== null && _b !== void 0 ? _b : { fill: "#1f2937", stroke: "#111827" };
            const isHovered = hoveredToothNumber === toothNumber;
            const isSelected = selectedTooth === toothNumber;
            const statusDisplayInfo = TOOTH_STATUS_META[status];
            return (<g key={toothNumber}>
                      {/* Soft glow / selection ring */}
                      {(isHovered || isSelected) && (<path d={toothPathData} fill="none" stroke={isSelected ? "#0f172a" : statusColors.stroke} strokeWidth={isSelected ? 2.5 : 2} strokeLinejoin="round" opacity={0.9} style={{ filter: "blur(1px)" }}/>)}
                      <path d={toothPathData} fill={statusColors.fill} fillOpacity={isHovered ? 0.95 : 0.85} stroke={statusColors.stroke} strokeWidth={isSelected ? 2.2 : isHovered ? 1.8 : 1} strokeLinejoin="round" className="cursor-pointer transition-all duration-150" style={{
                    filter: isHovered
                        ? "drop-shadow(0 1px 2px rgba(0,0,0,0.35))"
                        : "drop-shadow(0 1px 1px rgba(0,0,0,0.2))",
                }} onClick={() => onSelectTooth(toothNumber)} onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectTooth(toothNumber);
                    }
                }} onMouseEnter={(e) => {
                    const box = e.currentTarget.getBBox();
                    setHoveredTooth({
                        number: toothNumber,
                        cx: box.x + box.width / 2,
                        cy: box.y + box.height / 2,
                    });
                }} onMouseLeave={() => setHoveredTooth(null)} role="button" tabIndex={0} aria-label={`Tooth ${toothNumber}, ${toothName(toothNumber)}, ${statusDisplayInfo.label}`}>
                        <title>{`Tooth ${toothNumber} [${resolveToothPdaCode(tooth)}] — ${toothName(toothNumber)} · ${statusDisplayInfo.label}`}</title>
                      </path>
                    </g>);
        })}
            </g>

            {/* Hover PDA letter overlay directly on the hovered tooth */}
            {hoveredTooth != null && (() => {
            const hoveredRec = teethByToothNumber.get(hoveredTooth.number);
            const code = resolveToothPdaCode(hoveredRec);
            return (<g pointerEvents="none">
                  <rect x={hoveredTooth.cx - 11} y={hoveredTooth.cy - 8} width={22} height={16} rx={4} fill="#0f172a" fillOpacity={0.88} stroke="#ffffff" strokeWidth={0.9}/>
                  <text x={hoveredTooth.cx} y={hoveredTooth.cy + 0.5} textAnchor="middle" dominantBaseline="central" fill="#ffffff" fontSize={code.length > 2 ? 8 : 9.5} fontWeight="700" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">
                    {code}
                  </text>
                </g>);
        })()}

            {/* Quadrant divider (subtle vertical midline) */}
            <line x1={200} y1={20} x2={200} y2={380} stroke="#ffffff" strokeWidth={0.5} strokeDasharray="3 3" opacity={0.2}/>
          </svg>

          {/* Hover tooltip */}
          {hoveredToothNumber != null && (<ToothTooltip toothNumber={hoveredToothNumber} toothRecord={teethByToothNumber.get(hoveredToothNumber)}/>)}
        </div>
      </div>

      {/* Legend */}
      <ToothStatusLegend teeth={teeth} codes={Object.keys(TOOTH_PATHS).map(Number)}/>
    </div>);
}
/**
 * Floating tooltip shown above the chart while the cursor hovers over a
 * tooth. Displays the tooth number, its status label, and (if known) the
 * most recent treatment applied to it.
 */
function ToothTooltip({ toothNumber, toothRecord }) {
    var _a;
    const status = (_a = toothRecord === null || toothRecord === void 0 ? void 0 : toothRecord.status) !== null && _a !== void 0 ? _a : "healthy";
    const statusDisplayInfo = TOOTH_STATUS_META[status];
    const statusColors = TOOTH_STATUS_COLORS[status];
    const pdaCode = resolveToothPdaCode(toothRecord);
    const pdaInfo = PDA_LEGEND_MAP[pdaCode] ?? null;
    const surfaces = Array.isArray(toothRecord?.surfaces)
        ? toothRecord.surfaces
        : toothRecord?.surfaces && typeof toothRecord.surfaces === "object"
            ? Object.values(toothRecord.surfaces)
            : [];
    return (<div className="pointer-events-none absolute left-1/2 top-2 z-10 -translate-x-1/2 rounded-lg border border-border bg-popover/95 px-3 py-2 text-center shadow-lg backdrop-blur">
      <div className="flex items-center justify-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: statusColors.fill }}/>
        <span className="text-sm font-semibold">Tooth {toothNumber}</span>
        <span className="rounded bg-primary px-1.5 py-0.5 font-mono text-xs font-bold text-primary-foreground" title={pdaInfo?.label ?? pdaCode}>
          {pdaCode}
        </span>
        {surfaces.length > 0 && (<span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
            {surfaces.join("")}
          </span>)}
      </div>
      <p className="text-[11px] text-muted-foreground">{toothName(toothNumber)}</p>
      <p className="text-xs text-muted-foreground">
        {statusDisplayInfo.label}
        {pdaInfo ? ` · ${pdaInfo.label}` : ""}
      </p>
      {(toothRecord === null || toothRecord === void 0 ? void 0 : toothRecord.lastTreatment) && (<p className="mt-0.5 max-w-[200px] truncate text-[11px] text-muted-foreground/80">
          {toothRecord.lastTreatment}
        </p>)}
      {(toothRecord === null || toothRecord === void 0 ? void 0 : toothRecord.notes) && (<p className="mt-0.5 max-w-[200px] truncate text-[11px] italic text-muted-foreground/60">
          {toothRecord.notes}
        </p>)}
    </div>);
}
