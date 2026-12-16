"use client";
import { motion, useTransform } from "framer-motion";
import { getRoleTheme } from "./role-themes";

const WAND_SPARKLES = [
    { angle: -135, dist: 74, size: 12, kind: "star", delay: 0 },
    { angle: -95, dist: 92, size: 14, kind: "star", delay: 0.03 },
    { angle: -52, dist: 105, size: 11, kind: "diamond", delay: 0.02 },
    { angle: -18, dist: 118, size: 15, kind: "star", delay: 0.04 },
    { angle: 16, dist: 96, size: 9, kind: "dot", delay: 0.05 },
    { angle: 55, dist: 84, size: 11, kind: "star", delay: 0.02 },
    { angle: 115, dist: 72, size: 8, kind: "diamond", delay: 0.06 },
    { angle: -165, dist: 68, size: 9, kind: "dot", delay: 0.04 },
];

const CARD_SPARKLES = [
    { ox: -155, oy: -72, dx: -34, dy: -46, size: 15, kind: "star", delay: 0.06 },
    { ox: -90, oy: -98, dx: -16, dy: -54, size: 12, kind: "star", delay: 0.09 },
    { ox: 0, oy: -108, dx: 4, dy: -62, size: 16, kind: "star", delay: 0.05 },
    { ox: 102, oy: -94, dx: 24, dy: -50, size: 13, kind: "diamond", delay: 0.08 },
    { ox: 164, oy: -58, dx: 40, dy: -42, size: 15, kind: "star", delay: 0.07 },
    { ox: -172, oy: 12, dx: -44, dy: -22, size: 11, kind: "diamond", delay: 0.11 },
    { ox: 178, oy: 18, dx: 46, dy: -20, size: 12, kind: "star", delay: 0.1 },
    { ox: -124, oy: 84, dx: -28, dy: 26, size: 13, kind: "star", delay: 0.12 },
    { ox: -32, oy: 98, dx: -8, dy: 34, size: 10, kind: "dot", delay: 0.14 },
    { ox: 58, oy: 96, dx: 18, dy: 30, size: 14, kind: "star", delay: 0.11 },
    { ox: 138, oy: 78, dx: 34, dy: 24, size: 11, kind: "diamond", delay: 0.13 },
    { ox: -56, oy: -28, dx: -14, dy: -44, size: 9, kind: "dot", delay: 0.15 },
    { ox: 64, oy: -24, dx: 18, dy: -48, size: 10, kind: "star", delay: 0.16 },
    { ox: 10, oy: 18, dx: 6, dy: -36, size: 12, kind: "star", delay: 0.12 },
];

function SparkleGlyph({ kind, size, color }) {
    if (kind === "star") {
        return (
            <svg width={size * 2} height={size * 2} viewBox="0 0 24 24" className="-translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_6px_rgba(255,255,255,0.65)]">
                <path d="M12 1 L15 9 L23 12 L15 15 L12 23 L9 15 L1 12 L9 9 Z" fill={color} />
            </svg>
        );
    }
    if (kind === "diamond") {
        return (
            <div
                className="-translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] shadow-[0_0_8px_rgba(255,255,255,0.6)]"
                style={{ width: size, height: size, backgroundColor: color }}
            />
        );
    }
    return (
        <div
            className="-translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.65)]"
            style={{ width: size, height: size, backgroundColor: color }}
        />
    );
}

/**
 * Viewport-spanning magical sparkle FX layer:
 * 1. Golden & role-tinted wand sparkle burst right around the Tooth Fairy's wand tip.
 * 2. Cascading sparkle shower blooming around & across the login card as it glows and lifts away.
 * 3. Soft role-tinted luminous radial ring expanding smoothly from the card center
 *    in lockstep with the backdrop's reveal hole to unveil the live dashboard underneath.
 */
export function SparkleTransitionEffects({
    phase,
    role,
    wandPoint,
    cardCenter,
    revealRadius,
}) {
    const theme = getRoleTheme(role);
    const showSparkles = phase === "sparkle" || phase === "reveal";
    const showRing = phase === "reveal";

    const ringDiameter = useTransform(revealRadius, (r) => Math.max(0, r * 2));
    const ringOpacity = useTransform(revealRadius, [0, 70, 900, 1800], [0, 0.95, 0.65, 0]);

    return (
        <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
            {/* 1. Wand sparkle burst at the fairy's wand tip */}
            {showSparkles && (
                <div
                    style={{
                        position: "fixed",
                        left: wandPoint.x,
                        top: wandPoint.y,
                    }}
                >
                    {/* Soft central magic flash */}
                    <motion.div
                        className="h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full"
                        style={{
                            background: `radial-gradient(circle, rgba(254,240,138,0.9) 0%, ${theme.softGlow} 55%, transparent 100%)`,
                        }}
                        initial={{ scale: 0.2, opacity: 0 }}
                        animate={{ scale: [0.3, 1.45, 0.9], opacity: [0, 1, 0] }}
                        transition={{ type: "tween", duration: 0.65, ease: "easeOut" }}
                    />

                    {WAND_SPARKLES.map((p, idx) => {
                        const rad = (p.angle * Math.PI) / 180;
                        const tx = Math.cos(rad) * p.dist;
                        const ty = Math.sin(rad) * p.dist;
                        const color = idx % 3 === 0 ? "#fef08a" : idx % 3 === 1 ? theme.glow : "#ffffff";
                        return (
                            <motion.div
                                key={`wand-${idx}`}
                                className="absolute left-0 top-0"
                                initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: 0 }}
                                animate={{
                                    x: tx,
                                    y: ty,
                                    scale: [0.2, 1.25, 0],
                                    opacity: [0, 1, 0],
                                    rotate: idx % 2 === 0 ? 90 : -90,
                                }}
                                transition={{
                                    type: "tween",
                                    duration: 0.72,
                                    delay: p.delay,
                                    ease: [0.16, 1, 0.3, 1],
                                }}
                            >
                                <SparkleGlyph kind={p.kind} size={p.size} color={color} />
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* 2. Role-tinted & golden sparkle shower across the login card */}
            {showSparkles && (
                <div
                    style={{
                        position: "fixed",
                        left: cardCenter.x,
                        top: cardCenter.y,
                    }}
                >
                    {CARD_SPARKLES.map((p, idx) => {
                        const color = idx % 3 === 0 ? "#fef08a" : idx % 3 === 1 ? theme.glow : theme.primary;
                        return (
                            <motion.div
                                key={`card-${idx}`}
                                className="absolute left-0 top-0"
                                initial={{ x: p.ox, y: p.oy, scale: 0, opacity: 0, rotate: 0 }}
                                animate={{
                                    x: p.ox + p.dx,
                                    y: p.oy + p.dy,
                                    scale: [0, 1.3, 0],
                                    opacity: [0, 1, 0],
                                    rotate: idx % 2 === 0 ? 110 : -110,
                                }}
                                transition={{
                                    type: "tween",
                                    duration: 0.82,
                                    delay: p.delay,
                                    ease: [0.16, 1, 0.3, 1],
                                }}
                            >
                                <SparkleGlyph kind={p.kind} size={p.size} color={color} />
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* 3. Luminous role-tinted radial ring riding the edge of the reveal hole */}
            {showRing && (
                <motion.div
                    style={{
                        position: "fixed",
                        left: cardCenter.x,
                        top: cardCenter.y,
                        width: ringDiameter,
                        height: ringDiameter,
                        x: "-50%",
                        y: "-50%",
                        opacity: ringOpacity,
                        borderColor: "#fef08a",
                        boxShadow: `0 0 0 4px ${theme.glow}, 0 0 36px 8px ${theme.ringShadow}, inset 0 0 28px 4px ${theme.softGlow}`,
                    }}
                    className="rounded-full border-[3px]"
                />
            )}
        </div>
    );
}
