"use client";
import { motion } from "framer-motion";
import { ToothFairyMascot } from "./ToothFairyMascot";
import { SparkleTransitionEffects } from "./SparkleTransitionEffects";

/**
 * Viewport-spanning overlay (`fixed inset-0 pointer-events-none z-50`) that hosts:
 * 1. The Tooth Fairy mascot anchored cleanly to its desktop/mobile stage ref
 *    (using an inner `-translate-x-1/2 -translate-y-1/2` wrapper so Framer Motion
 *    `x`/`y` transforms never conflict with percentage centering).
 * 2. The wand sparkle burst, card sparkle shower, and luminous role-tinted
 *    radial reveal ring (`SparkleTransitionEffects`).
 */
export function LoginTransitionOverlay({
    phase,
    role,
    geometry,
    ready,
    pupilX,
    pupilY,
    tiltRotate,
    wandRotate,
    driftX,
    driftY,
    revealRadius,
    reducedMotion,
}) {
    if (!ready) {
        return null;
    }

    const { isMobile, home, wandPoint, cardCenter } = geometry;
    const isTracking = !reducedMotion && (phase === "idle" || phase === "anticipation");
    const fairySizeClass = isMobile ? "h-32 w-40" : "h-48 w-60";

    return (
        <>
            <SparkleTransitionEffects
                phase={phase}
                role={role}
                wandPoint={wandPoint}
                cardCenter={cardCenter}
                revealRadius={revealRadius}
            />

            <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
                <motion.div
                    className="fixed left-0 top-0"
                    initial={false}
                    animate={{
                        x: home.x,
                        y: home.y,
                        opacity: phase === "reveal" || phase === "reduced-fade" ? 0 : 1,
                        scale: phase === "reveal" ? 1.1 : 1,
                    }}
                    transition={
                        phase === "reveal"
                            ? { type: "tween", duration: 0.45, ease: "easeOut" }
                            : { type: "spring", stiffness: 220, damping: 24 }
                    }
                >
                    <div className={`-translate-x-1/2 -translate-y-1/2 ${fairySizeClass}`}>
                        {/* Subtle cursor-follow parallax wrapper active only during idle/anticipation */}
                        <motion.div
                            className="h-full w-full"
                            style={{
                                x: isTracking ? driftX : 0,
                                y: isTracking ? driftY : 0,
                            }}
                        >
                            <ToothFairyMascot
                                phase={phase}
                                role={role}
                                pupilX={pupilX}
                                pupilY={pupilY}
                                tiltRotate={tiltRotate}
                                wandRotate={wandRotate}
                                reducedMotion={reducedMotion}
                                className="h-full w-full"
                            />
                        </motion.div>
                    </div>
                </motion.div>
            </div>
        </>
    );
}
