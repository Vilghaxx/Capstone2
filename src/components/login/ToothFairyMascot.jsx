"use client";
import { motion } from "framer-motion";
import { getRoleTheme } from "./role-themes";

/**
 * Cute minimalist chibi / geometric inline SVG Tooth Fairy mascot.
 *
 * States:
 * - "idle"         : gentle float, wing flutter, cursor-tracking eyes/head/wand
 * - "anticipation" : perks up toward the login card, wide sparkly eyes, excited wings
 * - "error"        : cute dizzy X eyes, blue sweat-drop, droopy wings & wand
 * - "sparkle"      : beaming happy eyes (^ ^), joyful twirl/hop, glowing wand wave + role aura
 * - "reveal"       : radiant follow-through as sparkles and luminous ring reveal the dashboard
 *
 * Note: Any multi-keyframe animation uses `type: "tween"` (never `type: "spring"`),
 * because Framer Motion only supports 2 keyframes for spring animations.
 */
export function ToothFairyMascot({
    phase = "idle",
    role = "patient",
    pupilX,
    pupilY,
    tiltRotate,
    wandRotate,
    reducedMotion = false,
    className = "",
}) {
    const theme = getRoleTheme(role);
    const isCelebrating = phase === "sparkle" || phase === "reveal";
    const isError = phase === "error";
    const isAnticipating = phase === "anticipation";

    // Body float / joyful hop / dizzy wobble (multi-keyframe animations strictly use tween)
    const bodyFloatAnimate = reducedMotion
        ? { y: 0, scale: 1, rotate: 0 }
        : phase === "idle"
            ? { y: [0, -7, 0], scale: 1, rotate: 0 }
            : isAnticipating
                ? { y: [0, -10, -4], scale: 1.05, rotate: 0 }
                : isError
                    ? { y: [0, 5, 2], rotate: [0, -6, 6, -4, 0], scale: 0.96 }
                    : phase === "sparkle"
                        ? { y: [0, -16, -8], scale: [1, 1.12, 1.06], rotate: [0, -12, 14, 0] }
                        : { y: -10, scale: 1.08, rotate: 0 };

    const bodyFloatTransition =
        phase === "idle"
            ? { type: "tween", duration: 2.8, repeat: Infinity, ease: "easeInOut" }
            : isAnticipating
                ? { type: "tween", duration: 0.9, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }
                : isError
                    ? { type: "tween", duration: 0.6, ease: "easeOut" }
                    : phase === "sparkle"
                        ? { type: "tween", duration: 0.42, ease: "easeInOut" }
                        : { type: "spring", stiffness: 280, damping: 20 };

    // Wing flap keyframes (strictly tween)
    const leftWingAnimate = reducedMotion
        ? { rotate: 0, y: 0 }
        : isError
            ? { rotate: -26, y: 8 }
            : isCelebrating
                ? { rotate: [-16, 20, -16], y: 0 }
                : isAnticipating
                    ? { rotate: [-12, 16, -12], y: 0 }
                    : { rotate: [-8, 10, -8], y: 0 };

    const rightWingAnimate = reducedMotion
        ? { rotate: 0, y: 0 }
        : isError
            ? { rotate: 26, y: 8 }
            : isCelebrating
                ? { rotate: [16, -20, 16], y: 0 }
                : isAnticipating
                    ? { rotate: [12, -16, 12], y: 0 }
                    : { rotate: [8, -10, 8], y: 0 };

    const wingTransition = isError
        ? { type: "tween", duration: 0.24, ease: "easeOut" }
        : {
            type: "tween",
            duration: isCelebrating ? 0.24 : isAnticipating ? 0.35 : 0.72,
            repeat: Infinity,
            ease: "easeInOut",
        };

    // Track cursor smoothly only during idle / anticipation
    const trackCursor = !reducedMotion && (phase === "idle" || isAnticipating);

    return (
        <motion.div
            className={`relative select-none ${className}`}
            animate={bodyFloatAnimate}
            transition={bodyFloatTransition}
            style={{
                rotate: trackCursor && tiltRotate ? tiltRotate : undefined,
            }}
        >
            <svg
                viewBox="0 0 280 230"
                className="h-full w-full overflow-visible drop-shadow-[0_10px_22px_rgba(15,23,42,0.22)]"
                aria-hidden="true"
            >
                <defs>
                    <linearGradient id="tf-tooth-grad" x1="0" y1="0" x2="0.2" y2="1">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="68%" stopColor="#f1f7ff" />
                        <stop offset="100%" stopColor="#dbeafe" />
                    </linearGradient>
                    <linearGradient id="tf-wing-grad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                        <stop offset="55%" stopColor="#bae6fd" stopOpacity="0.72" />
                        <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.45" />
                    </linearGradient>
                    <linearGradient id="tf-gold-grad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="55%" stopColor="#fbbf24" />
                        <stop offset="100%" stopColor="#d97706" />
                    </linearGradient>
                    <radialGradient id="tf-magic-aura" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#fef08a" stopOpacity="0.7" />
                        <stop offset="50%" stopColor={theme.glow} stopOpacity="0.42" />
                        <stop offset="100%" stopColor={theme.primary} stopOpacity="0" />
                    </radialGradient>
                </defs>

                {/* Soft role-tinted & golden magical halo when celebrating login */}
                {isCelebrating && (
                    <motion.g
                        initial={{ opacity: 0, scale: 0.45 }}
                        animate={{
                            opacity: [0, 0.95, 0.75],
                            scale: [0.5, 1.24, 1.12],
                            rotate: [0, 28],
                        }}
                        transition={{ type: "tween", duration: 0.45, ease: "easeOut" }}
                        style={{ transformOrigin: "140px 116px" }}
                    >
                        <circle cx="140" cy="116" r="88" fill="url(#tf-magic-aura)" />
                        <circle
                            cx="140"
                            cy="116"
                            r="72"
                            fill="none"
                            stroke="#fef08a"
                            strokeWidth="2"
                            strokeDasharray="6 10"
                            strokeOpacity="0.85"
                        />
                        <circle
                            cx="140"
                            cy="116"
                            r="84"
                            fill="none"
                            stroke={theme.glow}
                            strokeWidth="1.8"
                            strokeOpacity="0.65"
                        />
                    </motion.g>
                )}

                {/* Ambient floating geometric sparkles around fairy */}
                {!isError && (
                    <g>
                        <motion.path
                            d="M 62 56 L 65 64 L 73 67 L 65 70 L 62 78 L 59 70 L 51 67 L 59 64 Z"
                            fill="#fef08a"
                            animate={
                                reducedMotion
                                    ? { opacity: 0.85 }
                                    : {
                                        opacity: isCelebrating || isAnticipating ? [0.65, 1, 0.65] : [0.3, 0.95, 0.3],
                                        scale: isCelebrating ? [0.95, 1.5, 1] : isAnticipating ? [0.9, 1.35, 0.9] : [0.75, 1.1, 0.75],
                                    }
                            }
                            transition={{
                                type: "tween",
                                duration: isCelebrating ? 0.45 : isAnticipating ? 0.7 : 1.9,
                                repeat: Infinity,
                                ease: "easeInOut",
                            }}
                            style={{ transformOrigin: "62px 67px" }}
                        />
                        <motion.path
                            d="M 216 48 L 218.5 55 L 225.5 57.5 L 218.5 60 L 216 67 L 213.5 60 L 206.5 57.5 L 213.5 55 Z"
                            fill={isCelebrating ? theme.glow : "#e0f2fe"}
                            animate={
                                reducedMotion
                                    ? { opacity: 0.8 }
                                    : {
                                        opacity: isCelebrating || isAnticipating ? [0.7, 1, 0.7] : [0.25, 0.9, 0.25],
                                        scale: isCelebrating ? [0.9, 1.45, 0.95] : isAnticipating ? [0.85, 1.3, 0.85] : [0.7, 1.05, 0.7],
                                    }
                            }
                            transition={{
                                type: "tween",
                                duration: isCelebrating ? 0.42 : isAnticipating ? 0.6 : 2.3,
                                delay: 0.2,
                                repeat: Infinity,
                                ease: "easeInOut",
                            }}
                            style={{ transformOrigin: "216px 57.5px" }}
                        />
                        <motion.circle
                            cx="224"
                            cy="144"
                            r="3.2"
                            fill={isCelebrating ? theme.primary : "#fde047"}
                            animate={
                                reducedMotion
                                    ? { opacity: 0.75 }
                                    : { opacity: [0.25, 1, 0.25], y: [0, -7, 0] }
                            }
                            transition={{ type: "tween", duration: isCelebrating ? 0.55 : 2.1, delay: 0.4, repeat: Infinity, ease: "easeInOut" }}
                        />
                    </g>
                )}

                {/* Translucent geometric fairy wings (behind body) */}
                <motion.g
                    animate={leftWingAnimate}
                    transition={wingTransition}
                    style={{ transformOrigin: "108px 112px" }}
                >
                    <path
                        d="M 108 112 C 74 72, 34 74, 42 106 C 48 124, 78 128, 108 122 Z"
                        fill="url(#tf-wing-grad)"
                        stroke="#0f172a"
                        strokeOpacity="0.28"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M 108 122 C 78 124, 58 144, 70 156 C 82 166, 100 150, 110 134 Z"
                        fill="url(#tf-wing-grad)"
                        stroke="#0f172a"
                        strokeOpacity="0.24"
                        strokeWidth="2"
                        strokeLinejoin="round"
                    />
                    <path d="M 96 112 L 62 96" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.7" />
                </motion.g>

                <motion.g
                    animate={rightWingAnimate}
                    transition={wingTransition}
                    style={{ transformOrigin: "172px 112px" }}
                >
                    <path
                        d="M 172 112 C 206 72, 246 74, 238 106 C 232 124, 202 128, 172 122 Z"
                        fill="url(#tf-wing-grad)"
                        stroke="#0f172a"
                        strokeOpacity="0.28"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M 172 122 C 202 124, 222 144, 210 156 C 198 166, 180 150, 170 134 Z"
                        fill="url(#tf-wing-grad)"
                        stroke="#0f172a"
                        strokeOpacity="0.24"
                        strokeWidth="2"
                        strokeLinejoin="round"
                    />
                    <path d="M 184 112 L 218 96" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.7" />
                </motion.g>

                {/* Cute chibi tooth body (molar silhouette with two stubby rounded roots) */}
                <g>
                    <path
                        d="
                            M 140 72
                            C 154 62, 182 68, 182 100
                            C 182 126, 174 146, 169 166
                            C 166 178, 152 179, 148 166
                            C 145 157, 143 151, 140 151
                            C 137 151, 135 157, 132 166
                            C 128 179, 114 178, 111 166
                            C 106 146, 98 126, 98 100
                            C 98 68, 126 62, 140 72
                            Z
                        "
                        fill="url(#tf-tooth-grad)"
                        stroke="#1e293b"
                        strokeWidth="3.6"
                        strokeLinejoin="round"
                    />
                    {/* Glossy tooth enamel highlight */}
                    <path
                        d="M 111 86 C 113 78, 121 75, 127 77"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                    />
                    <circle cx="110" cy="96" r="2.2" fill="#ffffff" />
                </g>

                {/* Tiny golden fairy crown perched on the top bump */}
                <motion.g
                    animate={
                        isError
                            ? { rotate: -22, x: -6, y: 4, scale: 1 }
                            : isCelebrating
                                ? { rotate: 6, x: 0, y: -4, scale: 1.1 }
                                : { rotate: -8, x: 0, y: 0, scale: 1 }
                    }
                    transition={{ type: "spring", stiffness: 320, damping: 18 }}
                    style={{ transformOrigin: "136px 68px" }}
                >
                    <path
                        d="M 122 69 L 119 52 L 130 60 L 138 47 L 146 60 L 157 52 L 154 69 Z"
                        fill="url(#tf-gold-grad)"
                        stroke="#1e293b"
                        strokeWidth="2.6"
                        strokeLinejoin="round"
                    />
                    <circle cx="138" cy="46" r="2.8" fill="#fef08a" stroke="#1e293b" strokeWidth="1.6" />
                </motion.g>

                {/* Cute rosy cheeks */}
                <ellipse
                    cx="114"
                    cy="118"
                    rx="7.5"
                    ry="4.2"
                    fill={isCelebrating ? theme.glow : "#fda4af"}
                    fillOpacity={isCelebrating ? 0.85 : isAnticipating ? 0.8 : 0.6}
                />
                <ellipse
                    cx="166"
                    cy="118"
                    rx="7.5"
                    ry="4.2"
                    fill={isCelebrating ? theme.glow : "#fda4af"}
                    fillOpacity={isCelebrating ? 0.85 : isAnticipating ? 0.8 : 0.6}
                />

                {/* Expressive chibi face */}
                {isError ? (
                    /* Dizzy X eyes + sweat-drop + wobbly mouth */
                    <g>
                        <path d="M 118 103 L 128 113 M 128 103 L 118 113" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
                        <path d="M 152 103 L 162 113 M 162 103 L 152 113" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
                        <path
                            d="M 131 124 Q 135.5 119, 140 124 T 149 124"
                            fill="none"
                            stroke="#1e293b"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                        />
                        <motion.path
                            d="M 173 84 C 173 84, 180 94, 176 99 C 173 102, 169 100, 170 95 C 170.5 91, 173 84, 173 84 Z"
                            fill="#38bdf8"
                            stroke="#0369a1"
                            strokeWidth="1.6"
                            initial={{ y: -5, opacity: 0 }}
                            animate={{ y: [0, 8, 12], opacity: [1, 1, 0] }}
                            transition={{ type: "tween", duration: 0.9, repeat: Infinity, ease: "easeIn" }}
                        />
                    </g>
                ) : isCelebrating ? (
                    /* Joyful smiling (^ ^) eyes + radiant open smile */
                    <g>
                        <path
                            d="M 115 110 Q 123 99, 131 110"
                            fill="none"
                            stroke="#1e293b"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                        />
                        <path
                            d="M 149 110 Q 157 99, 165 110"
                            fill="none"
                            stroke="#1e293b"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                        />
                        <path
                            d="M 130 118 Q 140 133, 150 118 Z"
                            fill="#fb7185"
                            stroke="#1e293b"
                            strokeWidth="2.5"
                            strokeLinejoin="round"
                        />
                    </g>
                ) : (
                    /* Live cursor-tracking eyes */
                    <g>
                        <motion.g
                            animate={{ scale: isAnticipating ? 1.12 : 1 }}
                            transition={{ type: "spring", stiffness: 360, damping: 18 }}
                            style={{ transformOrigin: "123px 107px" }}
                        >
                            <circle cx="123" cy="107" r="7.2" fill="#1e293b" />
                            <motion.g
                                style={{
                                    x: trackCursor && pupilX ? pupilX : 0,
                                    y: trackCursor && pupilY ? pupilY : 0,
                                }}
                            >
                                <circle cx="124.8" cy="105" r="2.6" fill="#ffffff" />
                                <circle cx="121.2" cy="109.5" r="1.15" fill="#ffffff" fillOpacity="0.85" />
                            </motion.g>
                        </motion.g>

                        <motion.g
                            animate={{ scale: isAnticipating ? 1.12 : 1 }}
                            transition={{ type: "spring", stiffness: 360, damping: 18 }}
                            style={{ transformOrigin: "157px 107px" }}
                        >
                            <circle cx="157" cy="107" r="7.2" fill="#1e293b" />
                            <motion.g
                                style={{
                                    x: trackCursor && pupilX ? pupilX : 0,
                                    y: trackCursor && pupilY ? pupilY : 0,
                                }}
                            >
                                <circle cx="158.8" cy="105" r="2.6" fill="#ffffff" />
                                <circle cx="155.2" cy="109.5" r="1.15" fill="#ffffff" fillOpacity="0.85" />
                            </motion.g>
                        </motion.g>

                        {isAnticipating ? (
                            <path
                                d="M 132 119 Q 140 131, 148 119 Z"
                                fill="#fb7185"
                                stroke="#1e293b"
                                strokeWidth="2.4"
                                strokeLinejoin="round"
                            />
                        ) : (
                            <path
                                d="M 133 121 Q 140 127.5, 147 121"
                                fill="none"
                                stroke="#1e293b"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                            />
                        )}
                    </g>
                )}

                {/* Cute chibi arms + glowing star-tipped fairy wand */}
                <g>
                    {/* Left stub arm — raises cheerfully when celebrating */}
                    <motion.path
                        d="M 101 119 C 90 123, 88 133, 97 134"
                        fill="url(#tf-tooth-grad)"
                        stroke="#1e293b"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        animate={isCelebrating ? { rotate: 42 } : { rotate: 0 }}
                        transition={{ type: "spring", stiffness: 320, damping: 16 }}
                        style={{ transformOrigin: "101px 124px" }}
                    />

                    {/* Right stub arm + star wand — sweeps joyfully during sparkle celebration */}
                    <motion.g
                        animate={
                            isError
                                ? { rotate: 42 }
                                : isCelebrating
                                    ? { rotate: [-28, 18, -22] }
                                    : isAnticipating
                                        ? { rotate: -18 }
                                        : { rotate: 0 }
                        }
                        style={{
                            transformOrigin: "179px 122px",
                            rotate: trackCursor && wandRotate ? wandRotate : undefined,
                        }}
                        transition={
                            isCelebrating
                                ? { type: "tween", duration: 0.42, ease: "easeInOut" }
                                : { type: "spring", stiffness: 280, damping: 18 }
                        }
                    >
                        {/* Wand shaft */}
                        <line
                            x1="184"
                            y1="126"
                            x2="213"
                            y2="88"
                            stroke="#1e293b"
                            strokeWidth="4.2"
                            strokeLinecap="round"
                        />
                        <line
                            x1="184"
                            y1="126"
                            x2="213"
                            y2="88"
                            stroke="#fde68a"
                            strokeWidth="2"
                            strokeLinecap="round"
                        />
                        {/* Glowing halo around wand tip during sparkle wave */}
                        {isCelebrating && (
                            <motion.circle
                                cx="215"
                                cy="87"
                                r="20"
                                fill={theme.glow}
                                fillOpacity="0.45"
                                initial={{ scale: 0.3, opacity: 0 }}
                                animate={{ scale: [0.4, 1.5, 1.15], opacity: [0.2, 0.9, 0.5] }}
                                transition={{ type: "tween", duration: 0.42, ease: "easeOut" }}
                                style={{ transformOrigin: "215px 87px" }}
                            />
                        )}
                        {/* Wand star tip */}
                        <motion.path
                            d="M 215 74 L 219 83 L 229 84 L 221 90 L 223 100 L 215 94.5 L 207 100 L 209 90 L 201 84 L 211 83 Z"
                            fill="url(#tf-gold-grad)"
                            stroke="#1e293b"
                            strokeWidth="2.2"
                            strokeLinejoin="round"
                            animate={
                                reducedMotion
                                    ? { scale: 1 }
                                    : isCelebrating
                                        ? { scale: [1, 1.45, 1.15], rotate: [0, 36, 0] }
                                        : isAnticipating
                                            ? { scale: [1, 1.24, 1], rotate: [0, 15, -15, 0] }
                                            : { scale: [1, 1.08, 1] }
                            }
                            transition={{
                                type: "tween",
                                duration: isCelebrating ? 0.4 : isAnticipating ? 0.55 : 1.8,
                                repeat: isCelebrating ? 1 : Infinity,
                                ease: "easeInOut",
                            }}
                            style={{ transformOrigin: "215px 87px" }}
                        />
                        {/* Tiny right hand gripping wand */}
                        <path
                            d="M 179 119 C 190 121, 193 130, 184 133"
                            fill="url(#tf-tooth-grad)"
                            stroke="#1e293b"
                            strokeWidth="3.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </motion.g>
                </g>
            </svg>
        </motion.div>
    );
}
