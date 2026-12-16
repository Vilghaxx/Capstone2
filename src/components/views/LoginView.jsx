"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    animate,
    motion,
    useMotionTemplate,
    useMotionValue,
    useReducedMotion,
    useSpring,
} from "framer-motion";
import { toast } from "sonner";
import { GoogleLogin } from "@react-oauth/google";
import { useAuth } from "@/lib/auth-store";
import { useNav } from "@/lib/nav";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { LoginTransitionOverlay } from "@/components/login/LoginTransitionOverlay";
import { getRoleTheme } from "@/components/login/role-themes";

const DEFAULT_GEOMETRY = {
    isMobile: false,
    home: { x: 280, y: 300 },
    wandPoint: { x: 344, y: 274 },
    cardCenter: { x: 960, y: 400 },
    maxRevealRadius: 1800,
};

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export default function LoginView() {
    const googleLogin = useAuth((state) => state.googleLogin);
    const finishLoginTransition = useAuth((state) => state.finishLoginTransition);
    const navigate = useNav((state) => state.navigate);
    const reducedMotion = Boolean(useReducedMotion());

    // State machine: "idle" | "anticipation" | "error" | "sparkle" | "reveal" | "reduced-fade"
    const [phase, setPhase] = useState("idle");
    const [activeRole, setActiveRole] = useState("patient");
    const [geometry, setGeometry] = useState(DEFAULT_GEOMETRY);
    const [geometryReady, setGeometryReady] = useState(false);

    // Refs for live DOM coordinate measurement
    const desktopAnchorRef = useRef(null);
    const mobileAnchorRef = useRef(null);
    const cardRef = useRef(null);
    const homeRef = useRef(DEFAULT_GEOMETRY.home);
    const phaseRef = useRef("idle");
    const timersRef = useRef([]);
    const revealAnimRef = useRef(null);
    const isBusyRef = useRef(false);
    const loginInFlightRef = useRef(false);

    // 60fps cursor tracking via Framer Motion values (zero React re-renders per mousemove)
    const rawPupilX = useMotionValue(0);
    const rawPupilY = useMotionValue(0);
    const rawTilt = useMotionValue(0);
    const rawWand = useMotionValue(0);
    const rawDriftX = useMotionValue(0);
    const rawDriftY = useMotionValue(0);

    const springCfg = { stiffness: 220, damping: 24, mass: 0.6 };
    const pupilX = useSpring(rawPupilX, springCfg);
    const pupilY = useSpring(rawPupilY, springCfg);
    const tiltRotate = useSpring(rawTilt, { stiffness: 180, damping: 22 });
    const wandRotate = useSpring(rawWand, { stiffness: 240, damping: 20 });
    const driftX = useSpring(rawDriftX, { stiffness: 140, damping: 22 });
    const driftY = useSpring(rawDriftY, { stiffness: 140, damping: 22 });

    // Expanding luminous radial reveal mask centered on the login card
    const revealRadius = useMotionValue(0);
    const revealCenterX = useMotionValue(DEFAULT_GEOMETRY.cardCenter.x);
    const revealCenterY = useMotionValue(DEFAULT_GEOMETRY.cardCenter.y);
    const backdropMask = useMotionTemplate`radial-gradient(circle ${revealRadius}px at ${revealCenterX}px ${revealCenterY}px, transparent 94%, black 100%)`;

    const clearScheduledTimers = useCallback(() => {
        timersRef.current.forEach((id) => window.clearTimeout(id));
        timersRef.current = [];
        if (revealAnimRef.current) {
            revealAnimRef.current.stop();
            revealAnimRef.current = null;
        }
    }, []);

    const schedule = useCallback((fn, delayMs) => {
        const id = window.setTimeout(fn, delayMs);
        timersRef.current.push(id);
        return id;
    }, []);

    const updatePhase = useCallback((nextPhase) => {
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
    }, []);

    const measureGeometry = useCallback(() => {
        if (typeof window === "undefined") return DEFAULT_GEOMETRY;
        const isMobile = window.innerWidth < 1024;
        const anchorEl = isMobile ? mobileAnchorRef.current : desktopAnchorRef.current;
        const cardEl = cardRef.current;

        const home = anchorEl
            ? (() => {
                const r = anchorEl.getBoundingClientRect();
                return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            })()
            : {
                x: isMobile ? window.innerWidth / 2 : window.innerWidth * 0.25,
                y: isMobile ? 160 : window.innerHeight * 0.42,
            };

        const wandPoint = {
            x: home.x + (isMobile ? 42 : 64),
            y: home.y - (isMobile ? 18 : 26),
        };

        const cardCenter = cardEl
            ? (() => {
                const r = cardEl.getBoundingClientRect();
                return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            })()
            : {
                x: isMobile ? window.innerWidth / 2 : window.innerWidth * 0.75,
                y: window.innerHeight * 0.5,
            };

        const maxRevealRadius =
            Math.hypot(
                Math.max(cardCenter.x, window.innerWidth - cardCenter.x),
                Math.max(cardCenter.y, window.innerHeight - cardCenter.y)
            ) + 80;

        const next = {
            isMobile,
            home,
            wandPoint,
            cardCenter,
            maxRevealRadius,
        };
        homeRef.current = home;
        revealCenterX.set(cardCenter.x);
        revealCenterY.set(cardCenter.y);
        setGeometry(next);
        setGeometryReady(true);
        return next;
    }, [revealCenterX, revealCenterY]);

    // Measure initial anchor geometry + keep synced on resize
    useEffect(() => {
        const rafId = window.requestAnimationFrame(() => {
            measureGeometry();
        });
        const handleResize = () => {
            if (!isBusyRef.current) {
                measureGeometry();
            }
        };
        window.addEventListener("resize", handleResize);
        return () => {
            window.cancelAnimationFrame(rafId);
            window.removeEventListener("resize", handleResize);
        };
    }, [measureGeometry]);

    // Clean up any timers or running motion animations on unmount
    useEffect(() => {
        return () => {
            clearScheduledTimers();
        };
    }, [clearScheduledTimers]);

    // 60fps pointer tracking listener
    useEffect(() => {
        if (reducedMotion) {
            rawPupilX.set(0);
            rawPupilY.set(0);
            rawTilt.set(0);
            rawWand.set(0);
            rawDriftX.set(0);
            rawDriftY.set(0);
            return undefined;
        }

        const handlePointerMove = (e) => {
            const current = phaseRef.current;
            if (current !== "idle" && current !== "anticipation") {
                rawDriftX.set(0);
                rawDriftY.set(0);
                return;
            }
            const origin = homeRef.current;
            const dx = e.clientX - origin.x;
            const dy = e.clientY - origin.y;
            const dist = Math.hypot(dx, dy) || 1;
            const nx = dx / Math.max(dist, 220);
            const ny = dy / Math.max(dist, 220);

            rawPupilX.set(clamp(nx * 3.4, -3.2, 3.2));
            rawPupilY.set(clamp(ny * 3.0, -2.8, 2.8));
            rawTilt.set(clamp(nx * 10, -10, 10));
            rawWand.set(clamp(ny * 18 - nx * 8, -20, 20));
            rawDriftX.set(clamp(nx * 14, -14, 14));
            rawDriftY.set(clamp(ny * 10, -10, 10));
        };

        const handlePointerLeave = () => {
            rawPupilX.set(0);
            rawPupilY.set(0);
            rawTilt.set(0);
            rawWand.set(0);
            rawDriftX.set(0);
            rawDriftY.set(0);
        };

        window.addEventListener("pointermove", handlePointerMove, { passive: true });
        window.addEventListener("pointerleave", handlePointerLeave);
        return () => {
            window.removeEventListener("pointermove", handlePointerMove);
            window.removeEventListener("pointerleave", handlePointerLeave);
        };
    }, [reducedMotion, rawPupilX, rawPupilY, rawTilt, rawWand, rawDriftX, rawDriftY]);

    const triggerErrorReaction = useCallback(
        (message) => {
            if (isBusyRef.current) return;
            clearScheduledTimers();
            if (message) {
                toast.error(message);
            }
            if (reducedMotion) return;
            updatePhase("error");
            schedule(() => {
                if (phaseRef.current === "error") {
                    updatePhase("idle");
                }
            }, 1150);
        },
        [clearScheduledTimers, reducedMotion, schedule, updatePhase]
    );

    const runSparkleSequence = useCallback(
        ({ role, userName }) => {
            if (isBusyRef.current) return;
            isBusyRef.current = true;
            clearScheduledTimers();

            const liveGeo = measureGeometry();
            setActiveRole(role);
            revealRadius.set(0);
            rawDriftX.set(0);
            rawDriftY.set(0);

            // Accessible reduced-motion fallback: clean 200ms cross-fade straight into dashboard
            if (reducedMotion) {
                updatePhase("reduced-fade");
                schedule(() => {
                    finishLoginTransition();
                    if (userName) {
                        toast.success(`Welcome back, ${userName}`);
                    }
                    isBusyRef.current = false;
                }, 220);
                return;
            }

            // Phase 1: Magical wand-wave, happy twirl & golden/role-tinted sparkle burst (~420ms)
            updatePhase("sparkle");

            // Phase 2: Card glows & lifts away while luminous radial ring reveals dashboard (~680ms)
            schedule(() => {
                updatePhase("reveal");
                revealAnimRef.current = animate(revealRadius, liveGeo.maxRevealRadius, {
                    duration: 0.66,
                    ease: [0.22, 1, 0.36, 1],
                });
            }, 420);

            // Phase 3: Complete cleanly (~1.12s total)
            schedule(() => {
                finishLoginTransition();
                if (userName) {
                    toast.success(`Welcome back, ${userName}`);
                }
                isBusyRef.current = false;
            }, 1120);
        },
        [
            clearScheduledTimers,
            finishLoginTransition,
            measureGeometry,
            rawDriftX,
            rawDriftY,
            reducedMotion,
            revealRadius,
            schedule,
            updatePhase,
        ]
    );

    async function handleGoogleLogin(response) {
        if (!response.credential || isBusyRef.current || loginInFlightRef.current) return;
        loginInFlightRef.current = true;
        try {
            const user = await googleLogin(response.credential, { withTransition: true });
            navigate("dashboard");
            runSparkleSequence({
                role: user.role ?? "patient",
                userName: user.name,
            });
        } catch (err) {
            loginInFlightRef.current = false;
            triggerErrorReaction(err instanceof Error ? err.message : "Google sign in failed");
        }
    }

    const handleCardEngage = () => {
        if (phaseRef.current === "idle") {
            updatePhase("anticipation");
        }
    };

    const handleCardDisengage = () => {
        if (phaseRef.current === "anticipation") {
            updatePhase("idle");
        }
    };

    const handleCardBlur = (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
            handleCardDisengage();
        }
    };

    const roleTheme = getRoleTheme(activeRole);
    const isSparkling = phase === "sparkle";
    const isRevealing = phase === "reveal";
    const isLocked =
        phase === "sparkle" ||
        phase === "reveal" ||
        phase === "reduced-fade";

    return (
        <div className="relative min-h-screen w-full overflow-hidden">
            {/* Reduced-motion cross-fade wrapper */}
            <motion.div
                className="relative z-10 min-h-screen w-full"
                animate={{ opacity: phase === "reduced-fade" ? 0 : 1 }}
                transition={{ type: "tween", duration: 0.2, ease: "easeOut" }}
            >
                {/* Masked split-screen backdrop + hero copy — opens radially with luminous ring */}
                <motion.div
                    className="absolute inset-0 z-10 flex min-h-screen w-full bg-background"
                    style={
                        isRevealing
                            ? {
                                WebkitMaskImage: backdropMask,
                                maskImage: backdropMask,
                            }
                            : {
                                WebkitMaskImage: "none",
                                maskImage: "none",
                            }
                    }
                >
                    {/* Desktop left brand hero panel — hosts the Tooth Fairy's anchor stage */}
                    <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-600 via-sky-600 to-blue-700 p-12 lg:flex">
                        <div
                            className="absolute inset-0 opacity-10"
                            style={{
                                backgroundImage:
                                    "radial-gradient(circle at 20% 80%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)",
                                backgroundSize: "48px 48px",
                            }}
                        />

                        <motion.div
                            initial={{ opacity: 0, y: -12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5 }}
                            className="relative flex items-center gap-3 text-white"
                        >
                            <img src="/sonido.png" alt="Sonido Dental Clinic" className="h-11 w-auto object-contain" />
                            <div>
                                <p className="text-xl font-bold leading-tight">Dental System</p>
                                <p className="text-sm leading-tight text-white/70">Patient Portal</p>
                            </div>
                        </motion.div>

                        {/* Dedicated open stage for the Tooth Fairy mascot */}
                        <div className="relative flex flex-col gap-6 text-white">
                            <div
                                ref={desktopAnchorRef}
                                className="relative flex h-44 w-56 items-center justify-center self-center"
                                aria-hidden="true"
                            />
                            <motion.div
                                initial={{ opacity: 0, y: 16 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.5, delay: 0.15 }}
                                className="space-y-4"
                            >
                                <h1 className="text-4xl font-bold leading-tight tracking-tight">
                                    Your dental care, simplified.
                                </h1>
                                <p className="max-w-md text-lg text-white/80">
                                    Schedule visits, track treatments, and stay on top of your oral
                                    health — all in one place.
                                </p>
                            </motion.div>
                        </div>

                        <p className="relative text-sm text-white/50">
                            &copy; {new Date().getFullYear()} Dental System. All rights reserved.
                        </p>
                    </div>

                    {/* Right soft-gradient backdrop (full-width on mobile) */}
                    <div className="w-full bg-gradient-to-br from-blue-50 via-background to-sky-50 dark:from-blue-950/20 dark:via-background dark:to-sky-950/20 lg:w-1/2" />
                </motion.div>

                {/* Theme toggle stays clickable above the foreground centering wrapper */}
                <motion.div
                    className="absolute right-4 top-4 z-30"
                    animate={{ opacity: isRevealing ? 0 : 1 }}
                    transition={{ type: "tween", duration: 0.18 }}
                >
                    <ThemeToggle />
                </motion.div>

                {/* Unmasked foreground login card layer — glows with sparkles & lifts cleanly away */}
                <div className="pointer-events-none relative z-20 flex min-h-screen w-full items-center justify-center p-4 lg:ml-auto lg:w-1/2">
                    <div className={`w-full max-w-[90vw] sm:max-w-md ${isRevealing ? "pointer-events-none" : "pointer-events-auto"}`}>
                        <motion.div
                            className="mb-4 flex items-center justify-center gap-2.5 lg:hidden"
                            animate={{ opacity: isRevealing ? 0 : 1 }}
                            transition={{ type: "tween", duration: 0.2 }}
                        >
                            <img src="/sonido.png" alt="Sonido Dental Clinic" className="h-10 w-auto object-contain" />
                            <div>
                                <p className="text-lg font-bold leading-tight">Dental System</p>
                                <p className="text-xs leading-tight text-muted-foreground">Patient Portal</p>
                            </div>
                        </motion.div>

                        {/* Mobile anchor: Tooth Fairy peeks centered right above the login card */}
                        <div
                            ref={mobileAnchorRef}
                            className="mx-auto -mb-5 h-32 w-40 lg:hidden"
                            aria-hidden="true"
                        />

                        {/* Login card — softly glows on sparkle, then lifts & dissolves upward */}
                        <motion.div
                            ref={cardRef}
                            initial={{ opacity: 0, y: 12, scale: 0.98 }}
                            animate={
                                isRevealing
                                    ? {
                                        y: -28,
                                        scale: 1.04,
                                        opacity: 0,
                                    }
                                    : isSparkling
                                        ? {
                                            y: -4,
                                            scale: 1.02,
                                            opacity: 1,
                                        }
                                        : { y: 0, scale: 1, opacity: 1 }
                            }
                            transition={
                                isRevealing
                                    ? { type: "tween", duration: 0.42, ease: [0.22, 1, 0.36, 1] }
                                    : { type: "spring", stiffness: 260, damping: 22 }
                            }
                            onMouseEnter={handleCardEngage}
                            onMouseLeave={handleCardDisengage}
                            onFocus={handleCardEngage}
                            onBlur={handleCardBlur}
                        >
                            <Card
                                className="border-border/60 shadow-xl transition-shadow duration-300"
                                style={
                                    isSparkling || isRevealing
                                        ? {
                                            borderColor: roleTheme.glow,
                                            boxShadow: `0 0 0 2px ${roleTheme.glow}, 0 18px 42px -8px ${roleTheme.ringShadow}`,
                                        }
                                        : undefined
                                }
                            >
                                <CardHeader className="items-center gap-2 text-center">
                                    <CardTitle className="text-2xl">Welcome back</CardTitle>
                                    <CardDescription>Sign in with your Google account</CardDescription>
                                </CardHeader>
                                <CardContent className="flex justify-center p-4 xs:p-6 sm:p-8">
                                    <div className={isLocked ? "pointer-events-none opacity-80" : ""}>
                                        <GoogleLogin
                                            onSuccess={handleGoogleLogin}
                                            onError={() => triggerErrorReaction("Google sign in failed")}
                                            size="large"
                                            theme="outline"
                                        />
                                    </div>
                                </CardContent>
                            </Card>
                        </motion.div>
                    </div>
                </div>
            </motion.div>

            {/* Unclipped viewport-spanning Tooth Fairy + Sparkle & Luminous Reveal FX layer */}
            <LoginTransitionOverlay
                phase={phase}
                role={activeRole}
                geometry={geometry}
                ready={geometryReady}
                pupilX={pupilX}
                pupilY={pupilY}
                tiltRotate={tiltRotate}
                wandRotate={wandRotate}
                driftX={driftX}
                driftY={driftY}
                revealRadius={revealRadius}
                reducedMotion={reducedMotion}
            />
        </div>
    );
}
