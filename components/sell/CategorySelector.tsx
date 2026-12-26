'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { useFlyRouter } from '@/components/nav/nav-events';
import { useServicesOpen } from '@/components/nav/useServicesOpen';

interface CategorySelectorProps {
    onSelect: (category: string) => void;
}

// --- Cart Logo Badge Helper ---
const CartLogoBadge = ({ width = 20 }: { width?: number }) => {
    const height = Math.round(width * (579 / 713));
    return (
        <image x={-width / 2} y={-height / 2} width={width} height={height} href="/fonzkart_cart_exact_transparent.png" preserveAspectRatio="xMidYMid meet" />
    );
};

// --- How each drawing is framed (as the app frames it) ---
// Each drawing is 200 × 150. A card shows a window of it centred on (x, y), the main device: at size 1 the window
// is 150 × 132, so the device is drawn big and side pieces run off the card's edges; a smaller size shows more of
// the drawing (the sizes the team picked in the app, mobile/apps/customer/src/categoryArt/graphics.tsx).
const VIEW: Record<string, { x: number; y: number; size: number }> = {
    smartphone: { x: 100, y: 70, size: 0.7 },
    tablet: { x: 95, y: 78, size: 0.8 },
    camera: { x: 100, y: 80, size: 1 },
    laptop: { x: 100, y: 75, size: 0.8 },
    watch: { x: 92, y: 74, size: 0.8 },
    smarttv: { x: 100, y: 58, size: 0.8 },
    console: { x: 100, y: 62, size: 0.8 },
    desktop: { x: 105, y: 62, size: 0.66 },
    earbuds: { x: 100, y: 55, size: 0.9 },
    repair: { x: 96, y: 75, size: 0.9 },
    'unbreakable-screenguard': { x: 100, y: 72, size: 0.85 },
    'bulk-orders': { x: 104, y: 80, size: 0.82 },
};
const ArtView = createContext<string>('smartphone');

/** A drawing's svg, showing its card's window of the 200 × 150 artwork and filling the space it's given. */
const ArtSvg = ({ children }: { children: ReactNode }) => {
    const { x, y, size } = VIEW[useContext(ArtView)] ?? { x: 100, y: 75, size: 0.75 };
    const w = 150 / size;
    const h = 132 / size;
    return (
        <svg viewBox={`${x - w / 2} ${y - h / 2} ${w} ${h}`} preserveAspectRatio="xMidYMid slice" className="h-full w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            {children}
        </svg>
    );
};

// --- Animated SVG Components ---

const SmartphoneGraphic = () => (
    <ArtSvg>
        <defs>
            {/* Center Phone Wallpaper Gradients */}
            <linearGradient id="sp-hero-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#030712" />
                <stop offset="40%" stopColor="#082f49" />
                <stop offset="75%" stopColor="#064e3b" />
                <stop offset="100%" stopColor="#022c22" />
            </linearGradient>

            <linearGradient id="sp-hero-wave1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.85" />
                <stop offset="45%" stopColor="#3b82f6" stopOpacity="0.75" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.35" />
            </linearGradient>

            <linearGradient id="sp-hero-wave2" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#059669" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#047857" stopOpacity="0.2" />
            </linearGradient>

            <radialGradient id="sp-hero-glow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.3" />
                <stop offset="60%" stopColor="#0ea5e9" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>

            <linearGradient id="sp-glass-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
                <stop offset="35%" stopColor="#ffffff" stopOpacity="0.04" />
                <stop offset="60%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>

            {/* Left Phone Wallpaper Gradients */}
            <linearGradient id="sp-left-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#090514" />
                <stop offset="60%" stopColor="#1e1b4b" />
                <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
            <linearGradient id="sp-left-ribbon" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a855f7" stopOpacity="0.75" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.25" />
            </linearGradient>

            {/* Right Phone Wallpaper Gradients */}
            <linearGradient id="sp-right-bg" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#021a13" />
                <stop offset="60%" stopColor="#064e3b" />
                <stop offset="100%" stopColor="#065f46" />
            </linearGradient>
            <linearGradient id="sp-right-ribbon" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.75" />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.25" />
            </linearGradient>

            {/* Screen Clip Paths */}
            <clipPath id="sp-hero-screen-clip">
                <rect x="3.5" y="3.5" width="57" height="115" rx="11" />
            </clipPath>
            <clipPath id="sp-left-screen-clip">
                <rect x="2.5" y="2.5" width="41" height="91" rx="8" />
            </clipPath>
            <clipPath id="sp-right-screen-clip">
                <rect x="2.5" y="2.5" width="43" height="93" rx="8" />
            </clipPath>
        </defs>

        {/* Left Tilted Phone */}
        <motion.g
            animate={{ y: [0, -3, 0], rotate: [-16, -18, -16] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: '40px 90px' }}
        >
            <g transform="translate(25, 26)">
                {/* Phone Body */}
                <rect x="0" y="0" width="46" height="96" rx="11" className="fill-slate-900 stroke-slate-700/80" strokeWidth="1.5" />
                <g clipPath="url(#sp-left-screen-clip)">
                    {/* Screen Base */}
                    <rect x="2.5" y="2.5" width="41" height="91" rx="8" fill="url(#sp-left-bg)" />
                    {/* Curved Wallpaper Ribbon */}
                    <path d="M 0 35 Q 20 20 45 50 L 45 95 L 0 95 Z" fill="url(#sp-left-ribbon)" />
                    <circle cx="20" cy="50" r="14" fill="#a855f7" fillOpacity="0.25" />
                    {/* Camera Punchhole */}
                    <circle cx="23" cy="7" r="1.5" fill="#000000" />
                    {/* Glass Sheen */}
                    <polygon points="3,3 25,3 0,45 0,15" fill="url(#sp-glass-sheen)" />
                    {/* Mini Lockscreen Clock */}
                    <text x="23" y="24" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="5.5" fontWeight="700" fill="#ffffff" opacity="0.85">09:41</text>
                    {/* Mini Bottom Dock */}
                    <rect x="6" y="74" width="31" height="11" rx="3.5" fill="rgba(255, 255, 255, 0.12)" stroke="rgba(255, 255, 255, 0.15)" strokeWidth="0.5" />
                    <circle cx="12" cy="79.5" r="2.2" fill="#818cf8" />
                    <circle cx="21.5" cy="79.5" r="2.2" fill="#c084fc" />
                    <circle cx="31" cy="79.5" r="2.2" fill="#38bdf8" />
                </g>
            </g>
        </motion.g>

        {/* Right Tilted Phone */}
        <motion.g
            animate={{ y: [0, -4, 0], rotate: [16, 18, 16] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
            style={{ transformOrigin: '160px 90px' }}
        >
            <g transform="translate(130, 22)">
                {/* Phone Body */}
                <rect x="0" y="0" width="48" height="98" rx="11" className="fill-slate-900 stroke-slate-700/80" strokeWidth="1.5" />
                <g clipPath="url(#sp-right-screen-clip)">
                    {/* Screen Base */}
                    <rect x="2.5" y="2.5" width="43" height="93" rx="8" fill="url(#sp-right-bg)" />
                    {/* Curved Wallpaper Ribbon */}
                    <path d="M 0 45 Q 24 25 45 60 L 45 95 L 0 95 Z" fill="url(#sp-right-ribbon)" />
                    <circle cx="22" cy="55" r="16" fill="#10b981" fillOpacity="0.25" />
                    {/* Camera Punchhole */}
                    <circle cx="24" cy="7" r="1.5" fill="#000000" />
                    {/* Glass Sheen */}
                    <polygon points="3,3 25,3 0,45 0,15" fill="url(#sp-glass-sheen)" />
                    {/* Mini Lockscreen Clock */}
                    <text x="24" y="24" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="5.5" fontWeight="700" fill="#ffffff" opacity="0.85">09:41</text>
                    {/* Mini Bottom Dock */}
                    <rect x="7" y="76" width="33" height="11" rx="3.5" fill="rgba(255, 255, 255, 0.12)" stroke="rgba(255, 255, 255, 0.15)" strokeWidth="0.5" />
                    <circle cx="13" cy="81.5" r="2.2" fill="#34d399" />
                    <circle cx="23.5" cy="81.5" r="2.2" fill="#38bdf8" />
                    <circle cx="34" cy="81.5" r="2.2" fill="#fbbf24" />
                </g>
            </g>
        </motion.g>

        {/* Center Hero Flagship Smartphone */}
        <motion.g
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
        >
            <g transform="translate(68, 12)">
                {/* Premium Outer Titanium Frame */}
                <rect x="0" y="0" width="64" height="122" rx="15" className="fill-slate-950 stroke-slate-700/80 shadow-2xl" strokeWidth="1.8" />
                <rect x="2" y="2" width="60" height="118" rx="13" className="stroke-white/10" strokeWidth="0.8" />

                {/* OLED Screen with Silk Wave Wallpaper */}
                <g clipPath="url(#sp-hero-screen-clip)">
                    {/* Deep Midnight Blue/Green OLED Base */}
                    <rect x="3.5" y="3.5" width="57" height="115" rx="11" fill="url(#sp-hero-bg)" />

                    {/* Ambient Glow */}
                    <rect x="3.5" y="3.5" width="57" height="115" fill="url(#sp-hero-glow)" />

                    {/* Swirling Fluid Waves (Silk Wallpaper Art) */}
                    <motion.path
                        initial={{ d: "M 3 42 C 22 25, 38 65, 61 38 L 61 120 L 3 120 Z" }}
                        fill="url(#sp-hero-wave1)"
                        animate={{ d: [
                            "M 3 42 C 22 25, 38 65, 61 38 L 61 120 L 3 120 Z",
                            "M 3 48 C 24 35, 36 58, 61 45 L 61 120 L 3 120 Z",
                            "M 3 42 C 22 25, 38 65, 61 38 L 61 120 L 3 120 Z"
                        ] }}
                        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                    />
                    <motion.path
                        initial={{ d: "M 3 68 C 20 48, 42 82, 61 62 L 61 120 L 3 120 Z" }}
                        fill="url(#sp-hero-wave2)"
                        animate={{ d: [
                            "M 3 68 C 20 48, 42 82, 61 62 L 61 120 L 3 120 Z",
                            "M 3 62 C 22 55, 40 75, 61 58 L 61 120 L 3 120 Z",
                            "M 3 68 C 20 48, 42 82, 61 62 L 61 120 L 3 120 Z"
                        ] }}
                        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
                    />

                    {/* Subtle Pulsing Center Energy Orb */}
                    <motion.circle
                        cx="32" cy="58" r="20"
                        fill="#10b981" fillOpacity="0.2"
                        animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.35, 0.2] }}
                        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                    />

                    {/* Glass Sheen / Screen Reflection */}
                    <polygon points="4,4 42,4 4,80" fill="url(#sp-glass-sheen)" />

                    {/* Status Bar: Time + Icons */}
                    <text x="8.5" y="10.8" fontFamily="system-ui, sans-serif" fontSize="4.5" fontWeight="700" fill="#ffffff" opacity="0.95">9:41</text>
                    
                    {/* Status Icons: 5G / Wifi / Battery */}
                    <g transform="translate(43, 7.5)">
                        {/* Wifi Waves */}
                        <path d="M 0 3.5 Q 2.5 1.2 5 3.5" stroke="#ffffff" strokeWidth="0.6" strokeLinecap="round" fill="none" opacity="0.85" />
                        <path d="M 1 4.5 Q 2.5 3 4 4.5" stroke="#ffffff" strokeWidth="0.6" strokeLinecap="round" fill="none" opacity="0.85" />
                        {/* Battery Pill */}
                        <rect x="7" y="0.8" width="6" height="3.2" rx="1" stroke="#ffffff" strokeWidth="0.5" fill="none" opacity="0.85" />
                        <rect x="7.8" y="1.5" width="3.5" height="1.8" rx="0.5" fill="#10b981" />
                    </g>

                    {/* Dynamic Island */}
                    <rect x="22" y="6.5" width="20" height="5" rx="2.5" fill="#000000" />
                    <circle cx="37" cy="9" r="1" fill="#0284c7" opacity="0.8" />

                    {/* Centered Frosted Glass Cash Widget with Cart Badge */}
                    <g transform="translate(8, 20)">
                        <rect x="0" y="0" width="48" height="42" rx="8" fill="rgba(255, 255, 255, 0.09)" stroke="rgba(255, 255, 255, 0.2)" strokeWidth="0.8" />
                        
                        {/* Logo in Center */}
                        <g transform="translate(24, 18)">
                            <CartLogoBadge width={26} />
                        </g>

                        {/* Instant Payment Pill */}
                        <rect x="6" y="31.5" width="36" height="7.5" rx="3.75" fill="rgba(16, 185, 129, 0.25)" stroke="rgba(52, 211, 153, 0.5)" strokeWidth="0.6" />
                        <text x="24" y="36.8" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="3.6" fontWeight="800" fill="#34d399" letterSpacing="0.4">
                            INSTANT PAYMENT
                        </text>
                    </g>

                    {/* Quick App Grid / Widgets (Frosted Glass Dock) */}
                    <g transform="translate(8, 86)">
                        <rect x="0" y="0" width="48" height="19" rx="6" fill="rgba(255, 255, 255, 0.12)" stroke="rgba(255, 255, 255, 0.18)" strokeWidth="0.8" />
                        {/* 4 App Squircles */}
                        <rect x="4" y="4" width="8" height="8" rx="2.5" fill="#10b981" />
                        <rect x="15" y="4" width="8" height="8" rx="2.5" fill="#3b82f6" />
                        <rect x="26" y="4" width="8" height="8" rx="2.5" fill="#06b6d4" />
                        <rect x="37" y="4" width="8" height="8" rx="2.5" fill="#f59e0b" />
                    </g>

                    {/* iOS Home Indicator Bar */}
                    <rect x="22" y="112" width="20" height="1.8" rx="0.9" fill="#ffffff" opacity="0.85" />
                </g>
            </g>
        </motion.g>
    </ArtSvg>
);

const TabletGraphic = () => (
    <ArtSvg>
        <motion.g
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
            {/* Background Tablet Frame */}
            <g transform="translate(68, 20) rotate(10)">
                <rect x="0" y="0" width="92" height="118" rx="10" className="fill-slate-800/70 stroke-slate-700" strokeWidth="1.5" />
                <rect x="4" y="4" width="84" height="110" rx="7" className="fill-purple-950/40" />
            </g>

            {/* Front Tablet */}
            <g transform="translate(30, 26)">
                <rect x="0" y="0" width="124" height="96" rx="10" className="fill-slate-900 stroke-slate-700" strokeWidth="2" />
                <rect x="4" y="4" width="116" height="88" rx="7" className="fill-[#020617]" />

                {/* Creative Studio Canvas */}
                <g clipPath="url(#tablet-clip-screen)">
                    <clipPath id="tablet-clip-screen">
                        <rect x="4" y="4" width="116" height="88" rx="7" />
                    </clipPath>

                    {/* Ambient Art Gradient */}
                    <circle cx="60" cy="50" r="38" className="fill-purple-600/30" />
                    <circle cx="90" cy="58" r="28" className="fill-pink-500/25" />

                    {/* Vector Wave Graph */}
                    <motion.path
                        d="M 10 65 Q 40 25 70 50 T 114 35"
                        className="stroke-purple-400 fill-none" strokeWidth="2.5" strokeLinecap="round"
                        animate={{ pathLength: [0.3, 1, 0.3] }}
                        transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
                    />

                    {/* Tools Palette (Left) */}
                    <rect x="8" y="10" width="22" height="65" rx="4" className="fill-slate-800/80 stroke-slate-700" strokeWidth="1" />
                    <circle cx="19" cy="20" r="4" className="fill-purple-400" />
                    <circle cx="19" cy="32" r="4" className="fill-pink-400" />
                    <circle cx="19" cy="44" r="4" className="fill-blue-400" />
                    <rect x="13" y="54" width="12" height="3" rx="1.5" className="fill-emerald-400" />

                    {/* Logo in Corner (Top-Right of screen, shifted up & right) */}
                    <g transform="translate(105, 16)">
                        <CartLogoBadge width={22} />
                    </g>
                </g>

                {/* Magnetic Stylus Pen (Hovering Top). The place is on a plain group: an animated group's own
                    transform would replace it and draw the pen at the corner. */}
                <g transform="translate(45, -8) rotate(-15)">
                    <motion.g
                        animate={{ y: [0, -4, 0] }}
                        transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                    >
                        <rect x="0" y="0" width="55" height="5" rx="2.5" className="fill-white stroke-slate-300" strokeWidth="1" />
                        <polygon points="55,0 60,2.5 55,5" className="fill-slate-800" />
                    </motion.g>
                </g>
            </g>
        </motion.g>
    </ArtSvg>
);

const WatchGraphic = () => (
    <ArtSvg>
        <motion.g
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
            {/* Left Fitness Tracker */}
            <g transform="translate(35, 25) rotate(-8)">
                <path d="M 20 0 V 22 M 20 78 V 100" stroke="#475569" strokeWidth="32" strokeLinecap="round" />
                <rect x="0" y="20" width="40" height="60" rx="10" className="fill-slate-900 stroke-slate-700" strokeWidth="2" />
                <rect x="4" y="24" width="32" height="52" rx="6" className="fill-black" />
                <circle cx="20" cy="50" r="10" className="stroke-orange-500" strokeWidth="2.5" fill="none" />
                <text x="20" y="53" textAnchor="middle" fill="#f97316" fontSize="5" fontWeight="bold" style={{ fontFamily: 'monospace' }}>8,420</text>
            </g>

            {/* Right Premium Smartwatch */}
            <g transform="translate(100, 20)">
                <path d="M 32 0 V 24 M 32 80 V 104" stroke="#ea580c" strokeWidth="36" strokeLinecap="round" />
                <rect x="2" y="20" width="60" height="64" rx="16" className="fill-slate-900 stroke-slate-700" strokeWidth="2.5" />
                <rect x="6" y="24" width="52" height="56" rx="12" className="fill-black" />

                {/* Digital Crown */}
                <rect x="62" y="34" width="4" height="14" rx="2" className="fill-slate-600" />

                {/* OLED Rings */}
                <circle cx="32" cy="52" r="18" className="stroke-red-500/40" strokeWidth="3" fill="none" />
                <circle cx="32" cy="52" r="14" className="stroke-emerald-500/40" strokeWidth="3" fill="none" />

                <motion.circle
                    cx="32" cy="52" r="18"
                    className="stroke-red-500" strokeWidth="3" fill="none"
                    strokeDasharray="60 120"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
                    style={{ transformOrigin: '32px 52px' }}
                />
                <motion.circle
                    cx="32" cy="52" r="14"
                    className="stroke-emerald-400" strokeWidth="3" fill="none"
                    strokeDasharray="45 100"
                    animate={{ rotate: -360 }}
                    transition={{ duration: 5, repeat: Infinity, ease: "linear" }}
                    style={{ transformOrigin: '32px 52px' }}
                />

                {/* Logo Badge inside watch face (optically balanced slightly right) */}
                <g transform="translate(31, 52)">
                    <CartLogoBadge width={18} />
                </g>
            </g>
        </motion.g>
    </ArtSvg>
);

const ConsoleGraphic = () => (
    <ArtSvg>
        <motion.g
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        >
            {/* Left Standing Console Tower */}
            <g transform="translate(14, 22) rotate(-10)">
                <path d="M 0 0 Q 4 42 0 84 H 18 Q 14 42 18 0 Z" className="fill-white stroke-slate-300" strokeWidth="1.2" />
                <rect x="3" y="4" width="12" height="76" rx="2" className="fill-slate-900" />
                <line x1="5" y1="10" x2="5" y2="72" className="stroke-cyan-400" strokeWidth="1.2" />
            </g>

            {/* Right Standing Console Tower */}
            <g transform="translate(170, 22) rotate(10)">
                <rect x="0" y="0" width="18" height="84" rx="4" className="fill-slate-900 stroke-slate-700" strokeWidth="1.5" />
                <circle cx="9" cy="14" r="3.5" className="fill-emerald-500 stroke-emerald-300" strokeWidth="1" />
                <line x1="4" y1="32" x2="14" y2="32" className="stroke-slate-600" strokeWidth="1.2" />
                <line x1="4" y1="46" x2="14" y2="46" className="stroke-slate-600" strokeWidth="1.2" />
            </g>

            {/* Left Handheld Console */}
            <g transform="translate(42, 36) rotate(-6)">
                <rect x="0" y="0" width="34" height="52" rx="6" className="fill-slate-800 stroke-slate-600" strokeWidth="1.2" />
                <rect x="3" y="10" width="28" height="32" rx="3" className="fill-[#020617]" />
                <circle cx="17" cy="26" r="8" className="fill-blue-500/30" />
            </g>

            {/* Right Handheld Console */}
            <g transform="translate(124, 36) rotate(6)">
                <rect x="0" y="0" width="34" height="52" rx="6" className="fill-slate-800 stroke-slate-600" strokeWidth="1.2" />
                <rect x="3" y="10" width="28" height="32" rx="3" className="fill-[#020617]" />
                <circle cx="17" cy="26" r="8" className="fill-pink-500/30" />
            </g>

            {/* Center Wireless Gaming Gamepad */}
            <g transform="translate(62, 38)">
                <path d="M 8 56 C 0 48 -4 22 4 10 C 10 0 24 -2 36 2 C 42 4 50 4 56 2 C 68 -2 82 0 88 10 C 96 22 92 48 84 56 C 74 64 64 46 54 36 C 50 32 42 32 38 36 C 28 46 18 64 8 56 Z" 
                      className="fill-slate-900 stroke-slate-700" strokeWidth="2" strokeLinejoin="round" />
                
                {/* Center Touchpad with Logo */}
                <rect x="33" y="4" width="26" height="15" rx="2" className="fill-slate-800 stroke-slate-600" strokeWidth="0.8" />
                <g transform="translate(46, 11)">
                    <CartLogoBadge width={15} />
                </g>

                {/* D-Pad (Left) */}
                <g transform="translate(20, 20)">
                    <rect x="-2" y="-6" width="4" height="12" rx="1" className="fill-slate-700" />
                    <rect x="-6" y="-2" width="12" height="4" rx="1" className="fill-slate-700" />
                </g>

                {/* Action Buttons (Right) */}
                <g transform="translate(72, 20)">
                    <circle cx="0" cy="-4" r="2" className="fill-emerald-500" />
                    <circle cx="4" cy="0" r="2" className="fill-red-500" />
                    <circle cx="0" cy="4" r="2" className="fill-blue-500" />
                    <circle cx="-4" cy="0" r="2" className="fill-amber-500" />
                </g>

                {/* Thumbsticks */}
                <g transform="translate(32, 30)">
                    <circle cx="0" cy="0" r="7" className="fill-slate-800 stroke-slate-600" strokeWidth="1.2" />
                    <circle cx="0" cy="0" r="3.5" className="fill-slate-900" />
                </g>
                <g transform="translate(60, 30)">
                    <circle cx="0" cy="0" r="7" className="fill-slate-800 stroke-slate-600" strokeWidth="1.2" />
                    <circle cx="0" cy="0" r="3.5" className="fill-slate-900" />
                </g>
            </g>
        </motion.g>
    </ArtSvg>
);

const TvGraphic = () => (
    <ArtSvg>
        <motion.g
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        >
            {/* Left Angled TV */}
            <g transform="translate(15, 34) rotate(-12)">
                <path d="M 28 42 V 50 M 20 50 H 36" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
                <rect x="0" y="0" width="56" height="34" rx="2" className="fill-slate-900 stroke-slate-700" strokeWidth="1.5" />
                <rect x="2" y="2" width="52" height="30" rx="1.5" className="fill-[#020617]" />
                <circle cx="28" cy="17" r="10" className="fill-blue-500/30" />
                <polygon points="25,14 33,17 25,20" className="fill-white" />
            </g>

            {/* Right Angled TV */}
            <g transform="translate(130, 34) rotate(12)">
                <path d="M 28 42 V 50 M 20 50 H 36" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
                <rect x="0" y="0" width="56" height="34" rx="2" className="fill-slate-900 stroke-slate-700" strokeWidth="1.5" />
                <rect x="2" y="2" width="52" height="30" rx="1.5" className="fill-[#020617]" />
                <circle cx="28" cy="17" r="10" className="fill-purple-500/30" />
                <polygon points="25,14 33,17 25,20" className="fill-white" />
            </g>

            {/* Center Hero Cinema TV */}
            <g transform="translate(48, 18)">
                {/* Stand Base */}
                <path d="M 35 72 L 69 72 L 75 80 H 29 Z" className="fill-slate-700" />
                <rect x="49" y="60" width="6" height="12" className="fill-slate-600" />

                {/* TV Frame */}
                <rect x="0" y="0" width="104" height="62" rx="3" className="fill-slate-900 stroke-slate-700" strokeWidth="2" />
                <rect x="2.5" y="2.5" width="99" height="57" rx="2" className="fill-[#020617]" />

                {/* Ambient Screen Light */}
                <circle cx="52" cy="30" r="28" className="fill-emerald-500/20" />

                {/* Featured Video Row */}
                <rect x="8" y="8" width="26" height="18" rx="2" className="fill-red-500/40 stroke-red-400" strokeWidth="0.6" />
                <polygon points="19,17 23,19 19,21" className="fill-white" />

                {/* Featured Logo Stream Channel */}
                <g transform="translate(50, 18)">
                    <CartLogoBadge width={22} />
                </g>

                <rect x="70" y="8" width="26" height="18" rx="2" className="fill-emerald-500/40 stroke-emerald-400" strokeWidth="0.6" />

                {/* App Icons Row */}
                <rect x="8" y="32" width="14" height="8" rx="1.5" className="fill-slate-800" />
                <rect x="26" y="32" width="14" height="8" rx="1.5" className="fill-slate-800" />
                <rect x="44" y="32" width="14" height="8" rx="1.5" className="fill-slate-800" />
                <rect x="62" y="32" width="14" height="8" rx="1.5" className="fill-slate-800" />
                <rect x="80" y="32" width="14" height="8" rx="1.5" className="fill-slate-800" />
            </g>

            {/* Smart Remote */}
            <g transform="translate(172, 32) rotate(14)">
                <rect x="0" y="0" width="12" height="46" rx="5" className="fill-slate-900 stroke-slate-700" strokeWidth="1.2" />
                <circle cx="6" cy="6" r="2" className="fill-red-500" />
                <circle cx="6" cy="16" r="4" className="fill-slate-800 stroke-slate-600" strokeWidth="0.8" />
                <rect x="2.5" y="26" width="7" height="2.5" rx="1" className="fill-emerald-500" />
                <rect x="2.5" y="31" width="7" height="2.5" rx="1" className="fill-blue-500" />
            </g>
        </motion.g>
    </ArtSvg>
);

const RepairGraphic = () => (
    <ArtSvg>
        <motion.g
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
            {/* Phone Base Chassis */}
            <g transform="translate(50, 20)">
                <rect x="0" y="0" width="68" height="110" rx="12" className="fill-slate-900 stroke-slate-700" strokeWidth="2" />
                <rect x="4" y="4" width="60" height="102" rx="9" className="fill-[#020617]" />
                
                {/* Internal Circuit Board Elements with Logo */}
                <rect x="10" y="15" width="48" height="40" rx="4" className="fill-emerald-950/60 stroke-emerald-600/40" strokeWidth="1" />
                <g transform="translate(34, 35)">
                    <CartLogoBadge width={22} />
                </g>

                {/* Diagnostic Scanning Laser Beam */}
                <motion.line
                    x1="4" y1="20" x2="64" y2="20"
                    className="stroke-cyan-400" strokeWidth="2"
                    animate={{ y: [0, 80, 0] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                />
            </g>

            {/* Precision Repair Screwdriver, beside the phone (placed by a plain group: an animated group's own
                transform would replace the place and draw it at the card's edge). */}
            <g transform="translate(134, 24) rotate(28)">
                <motion.g
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                >
                    <rect x="-4" y="0" width="8" height="28" rx="2" className="fill-orange-600 stroke-orange-700" strokeWidth="1" />
                    <rect x="-2" y="28" width="4" height="35" className="fill-slate-300 stroke-slate-400" strokeWidth="1" />
                    <polygon points="-3,63 3,63 0,72" className="fill-slate-700" />
                </motion.g>
            </g>
        </motion.g>
    </ArtSvg>
);

const LaptopGraphic = () => (
    <ArtSvg>
        <motion.g
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        >
            <g transform="translate(28, 22)">
                {/* Laptop Base Deck */}
                <path d="M 5 82 L 139 82 L 148 98 H -4 Z" className="fill-slate-800 stroke-slate-600" strokeWidth="1.5" />
                <rect x="52" y="86" width="40" height="5" rx="2" className="fill-slate-600" />

                {/* Display Screen Frame */}
                <rect x="18" y="8" width="108" height="74" rx="6" className="fill-slate-900 stroke-slate-700" strokeWidth="2" />
                <rect x="22" y="12" width="100" height="66" rx="3" className="fill-[#020617]" />

                {/* Screen Content: Modern IDE / Code Editor */}
                <g clipPath="url(#laptop-clip-web)">
                    <clipPath id="laptop-clip-web">
                        <rect x="22" y="12" width="100" height="66" rx="3" />
                    </clipPath>

                    {/* Window Header */}
                    <rect x="22" y="12" width="100" height="10" className="fill-slate-900" />
                    <circle cx="28" cy="17" r="2" className="fill-red-500" />
                    <circle cx="34" cy="17" r="2" className="fill-amber-500" />
                    <circle cx="40" cy="17" r="2" className="fill-emerald-500" />

                    {/* Code Syntax Lines */}
                    <motion.rect x="30" y="28" height="4" rx="2" className="fill-emerald-400" initial={{ width: 20 }} animate={{ width: [20, 38, 20] }} transition={{ duration: 3, repeat: Infinity }} />
                    <motion.rect x="30" y="36" height="4" rx="2" className="fill-cyan-400" initial={{ width: 25 }} animate={{ width: [25, 45, 25] }} transition={{ duration: 3.5, repeat: Infinity, delay: 0.3 }} />
                    <motion.rect x="30" y="44" height="4" rx="2" className="fill-blue-400" initial={{ width: 20 }} animate={{ width: [20, 40, 20] }} transition={{ duration: 4, repeat: Infinity, delay: 0.6 }} />
                    <motion.rect x="30" y="52" height="4" rx="2" className="fill-purple-400" initial={{ width: 30 }} animate={{ width: [30, 48, 30] }} transition={{ duration: 4.5, repeat: Infinity, delay: 0.9 }} />

                    {/* Logo Badge in IDE Editor */}
                    <g transform="translate(96, 44)">
                        <CartLogoBadge width={24} />
                    </g>
                </g>
            </g>
        </motion.g>
    </ArtSvg>
);

const DesktopGraphic = () => (
    <ArtSvg>
        <motion.g animate={{ y: [0, -4, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}>
            {/* Left Angled Monitor */}
            <g transform="translate(18, 38) rotate(-10)">
                <path d="M 28 36 V 46 M 18 46 H 38" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
                <rect x="0" y="0" width="56" height="36" rx="3" className="fill-slate-900 stroke-slate-700" strokeWidth="1.2" />
                <rect x="2" y="2" width="52" height="32" rx="1.5" className="fill-[#020617]" />
                <circle cx="20" cy="18" r="9" className="fill-blue-600/30 stroke-blue-500/50" strokeWidth="1" />
                <circle cx="20" cy="18" r="4" className="fill-blue-500" />
                <line x1="20" y1="18" x2="44" y2="14" className="stroke-emerald-400" strokeWidth="1.2" />
            </g>

            {/* Right Background Monitor */}
            <g transform="translate(126, 40) rotate(8)">
                <path d="M 28 36 V 46 M 18 46 H 38" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
                <rect x="0" y="0" width="56" height="36" rx="3" className="fill-slate-900 stroke-slate-700" strokeWidth="1.2" />
                <rect x="2" y="2" width="52" height="32" rx="1.5" className="fill-[#020617]" />
                <circle cx="36" cy="18" r="9" className="stroke-emerald-400/60" strokeWidth="1" strokeDasharray="2 2" fill="none" />
            </g>

            {/* Center Hero Monitor with Green Border and Cart Logo inside Radar */}
            <g transform="translate(52, 26)">
                {/* Stand Neck & Base */}
                <path d="M 44 50 V 62 M 32 62 H 56" stroke="#475569" strokeWidth="3" strokeLinecap="round" />

                {/* Monitor Frame with Emerald Green Border */}
                <rect x="0" y="0" width="88" height="52" rx="4" className="fill-slate-900 stroke-emerald-500" strokeWidth="1.8" />
                <rect x="2.5" y="2.5" width="83" height="47" rx="2" className="fill-[#020617]" />

                {/* Radar Grid & Node Line */}
                <circle cx="25" cy="26" r="12" className="fill-blue-900/40 stroke-blue-600" strokeWidth="1.2" />
                <circle cx="25" cy="26" r="6" className="fill-blue-500" />
                <line x1="25" y1="26" x2="63" y2="20" className="stroke-emerald-400" strokeWidth="1.8" />
                <circle cx="44" cy="23" r="2" className="fill-emerald-400" />

                {/* Radar Outer Orbit with Logo */}
                <motion.circle
                    cx="63" cy="20" r="14"
                    className="stroke-emerald-400" strokeWidth="1.2" strokeDasharray="3 3" fill="none"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                    style={{ transformOrigin: '63px 20px' }}
                />
                <g transform="translate(63, 20)">
                    <CartLogoBadge width={18} />
                </g>
            </g>

            {/* Right PC Tower 1 (Standing near center monitor with green border) */}
            <g transform="translate(138, 28)">
                <rect x="0" y="0" width="22" height="58" rx="3" className="fill-slate-900 stroke-emerald-500" strokeWidth="1.5" />
                <circle cx="11" cy="14" r="4.5" className="fill-blue-500 stroke-cyan-400" strokeWidth="1" />
                <line x1="6" y1="28" x2="16" y2="28" className="stroke-slate-600" strokeWidth="1" />
                <line x1="6" y1="32" x2="16" y2="32" className="stroke-slate-600" strokeWidth="1" />
                <line x1="6" y1="36" x2="16" y2="36" className="stroke-slate-600" strokeWidth="1" />
                <circle cx="11" cy="48" r="1.5" className="fill-emerald-400" />
            </g>

            {/* Right PC Tower 2 (Far Right Standing Tower) */}
            <g transform="translate(174, 40) rotate(6)">
                <rect x="0" y="0" width="18" height="54" rx="3" className="fill-slate-900 stroke-slate-700" strokeWidth="1.2" />
                <circle cx="9" cy="13" r="3.5" className="fill-blue-500 stroke-cyan-400" strokeWidth="0.8" />
                <line x1="5" y1="26" x2="13" y2="26" className="stroke-slate-600" strokeWidth="0.8" />
                <line x1="5" y1="30" x2="13" y2="30" className="stroke-slate-600" strokeWidth="0.8" />
            </g>
        </motion.g>
    </ArtSvg>
);

const CameraGraphic = () => (
    <ArtSvg>
        <motion.g animate={{ y: [0, -5, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
            <g transform="translate(45, 40)">
                <rect x="0" y="10" width="110" height="70" rx="8" className="fill-slate-800 stroke-slate-600" strokeWidth="2" />
                <rect x="20" y="0" width="30" height="10" rx="2" className="fill-slate-700 stroke-slate-500" strokeWidth="2" />
                {/* Optical concentric lens */}
                <circle cx="55" cy="45" r="25" className="fill-slate-900 stroke-slate-500" strokeWidth="4" />
                <circle cx="55" cy="45" r="16" className="fill-black stroke-slate-700" strokeWidth="1.5" />
                <circle cx="55" cy="45" r="10" className="fill-slate-900 stroke-blue-600" strokeWidth="1.2" />
                <circle cx="55" cy="45" r="5" className="fill-black" />
                <circle cx="50" cy="40" r="4" className="fill-white/30" />
                {/* Red Tally Lamp (Top-Left) */}
                <circle cx="15" cy="24" r="4" className="fill-red-500" />
                {/* Logo Badge in Corner of Camera Body (Top-Right) */}
                <g transform="translate(94, 24)">
                    <CartLogoBadge width={22} />
                </g>
            </g>
        </motion.g>
    </ArtSvg>
);

const EarbudsGraphic = () => (
    <ArtSvg>
        <motion.g animate={{ y: [0, -4, 0] }} transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}>
            {/* Left Matte Black Case with Both Buds */}
            <g transform="translate(24, 48) rotate(-12)">
                <g transform="translate(8, -12)">
                    <rect x="-1.5" y="0" width="3" height="12" rx="1.5" className="fill-slate-800 stroke-slate-600" strokeWidth="0.8" />
                    <circle cx="0" cy="0" r="3.5" className="fill-slate-800 stroke-slate-600" strokeWidth="0.8" />
                </g>
                <g transform="translate(22, -12)">
                    <rect x="-1.5" y="0" width="3" height="12" rx="1.5" className="fill-slate-800 stroke-slate-600" strokeWidth="0.8" />
                    <circle cx="0" cy="0" r="3.5" className="fill-slate-800 stroke-slate-600" strokeWidth="0.8" />
                </g>
                <rect x="0" y="0" width="30" height="24" rx="8" className="fill-slate-900 stroke-slate-700" strokeWidth="1.2" />
                <path d="M 0 8 Q 15 12 30 8" stroke="#334155" strokeWidth="1" fill="none" />
                <circle cx="15" cy="16" r="1.5" className="fill-cyan-400" />
            </g>

            {/* Right Midnight Blue Case with Both Buds */}
            <g transform="translate(144, 42) rotate(12)">
                <g transform="translate(8, -12)">
                    <rect x="-1.5" y="0" width="3" height="12" rx="1.5" className="fill-slate-700 stroke-slate-500" strokeWidth="0.8" />
                    <circle cx="0" cy="0" r="3.5" className="fill-slate-700 stroke-slate-500" strokeWidth="0.8" />
                </g>
                <g transform="translate(22, -12)">
                    <rect x="-1.5" y="0" width="3" height="12" rx="1.5" className="fill-slate-700 stroke-slate-500" strokeWidth="0.8" />
                    <circle cx="0" cy="0" r="3.5" className="fill-slate-700 stroke-slate-500" strokeWidth="0.8" />
                </g>
                <rect x="0" y="0" width="30" height="24" rx="8" className="fill-slate-800 stroke-slate-600" strokeWidth="1.2" />
                <path d="M 0 8 Q 15 12 30 8" stroke="#475569" strokeWidth="1" fill="none" />
                <circle cx="15" cy="16" r="1.5" className="fill-emerald-400" />
            </g>

            {/* Center Hero White Case with Both Buds & Centered Logo (Replaces green dot) */}
            <g transform="translate(74, 28)">
                {/* Left Earbud */}
                <g transform="translate(12, 6)">
                    <rect x="2" y="6" width="5" height="18" rx="2.5" className="fill-white stroke-slate-300 dark:stroke-slate-500" strokeWidth="1.2" />
                    <circle cx="4.5" cy="6" r="5.5" className="fill-white stroke-slate-300 dark:stroke-slate-500" strokeWidth="1.2" />
                    <circle cx="4.5" cy="6" r="2" className="fill-slate-900" />
                </g>

                {/* Right Earbud */}
                <g transform="translate(36, 6)">
                    <rect x="2" y="6" width="5" height="18" rx="2.5" className="fill-white stroke-slate-300 dark:stroke-slate-500" strokeWidth="1.2" />
                    <circle cx="4.5" cy="6" r="5.5" className="fill-white stroke-slate-300 dark:stroke-slate-500" strokeWidth="1.2" />
                    <circle cx="4.5" cy="6" r="2" className="fill-slate-900" />
                </g>

                {/* Charging Case Body */}
                <rect x="0" y="24" width="54" height="42" rx="14" className="fill-white dark:fill-slate-100 stroke-slate-300 dark:stroke-slate-400 shadow-lg" strokeWidth="1.8" />
                <path d="M 0 38 Q 27 44 54 38" stroke="#e2e8f0" strokeWidth="1.2" fill="none" />
                
                {/* Logo Centered on Case Body (Replaces green dot) */}
                <g transform="translate(27, 50)">
                    <CartLogoBadge width={18} />
                </g>
            </g>
        </motion.g>
    </ArtSvg>
);

/** A small four-point sparkle centred on (x, y). */
const Sparkle = ({ x, y, r, color }: { x: number; y: number; r: number; color: string }) => (
    <path d={`M ${x} ${y - r} Q ${x} ${y} ${x + r} ${y} Q ${x} ${y} ${x} ${y + r} Q ${x} ${y} ${x - r} ${y} Q ${x} ${y} ${x} ${y - r} Z`} fill={color} />
);

const LOOP = { repeat: Infinity, ease: 'easeInOut' } as const;

// One phone, and in front of it a sheet of tempered glass: it tilts down and lands on the screen, a glint sweeps
// across the glass as it settles, then it lifts off again. The 9H shield badge rides on the glass. (As the app draws it.)
const ScreenGuardGraphic = () => (
    <ArtSvg>
        <defs>
            <linearGradient id="sg-screen" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#022c22" />
                <stop offset="1" stopColor="#064e3b" />
            </linearGradient>
            <linearGradient id="sg-glass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ecfeff" stopOpacity={0.55} />
                <stop offset="0.45" stopColor="#67e8f9" stopOpacity={0.18} />
                <stop offset="1" stopColor="#a7f3d0" stopOpacity={0.35} />
            </linearGradient>
            <clipPath id="sg-glass-clip">
                <rect x="68" y="16" width="64" height="114" rx="13" />
            </clipPath>
        </defs>
        <motion.g animate={{ y: [0, -3, 0] }} transition={{ duration: 4, ...LOOP }}>
            {/* the phone */}
            <rect x="70" y="18" width="60" height="110" rx="12" fill="#0f172a" stroke="#334155" strokeWidth="1.6" />
            <rect x="73.5" y="21.5" width="53" height="103" rx="9" fill="url(#sg-screen)" />
            <rect x="92" y="25" width="16" height="4" rx="2" fill="#000000" />
            <g transform="translate(100, 66)"><CartLogoBadge width={26} /></g>
            <rect x="84" y="88" width="32" height="5" rx="2.5" fill="#34d399" fillOpacity={0.7} />
            <rect x="88" y="97" width="24" height="3.5" rx="1.75" fill="#ffffff" fillOpacity={0.35} />
            {/* the glass's shadow on the screen, darker as it lands */}
            <motion.rect x="73.5" y="21.5" width="53" height="103" rx="9" fill="#000000"
                animate={{ opacity: [0.12, 0.37, 0.12] }} transition={{ duration: 3.2, ...LOOP }} />
            {/* the screen guard */}
            <motion.g style={{ transformOrigin: '100px 72px', transformBox: 'view-box' }}
                animate={{ rotate: [9, 0, 9], y: [-14, 0, -14] }} transition={{ duration: 3.2, ...LOOP }}>
                <rect x="69.5" y="18" width="64" height="114" rx="13" fill="none" stroke="#0891b2" strokeOpacity={0.55} strokeWidth="2.4" />
                <rect x="68" y="16" width="64" height="114" rx="13" fill="url(#sg-glass)" stroke="#ffffff" strokeOpacity={0.95} strokeWidth="1.4" />
                <g clipPath="url(#sg-glass-clip)">
                    <path d="M 60 70 L 104 16 L 116 16 L 60 84 Z" fill="#ffffff" fillOpacity={0.22} />
                    <path d="M 60 96 L 128 16 L 133 16 L 60 102 Z" fill="#ffffff" fillOpacity={0.14} />
                    <g transform="matrix(1 0 -0.55 1 0 0)">
                        <motion.rect y="0" width="14" height="140" fill="#ffffff" fillOpacity={0.55}
                            initial={{ x: -50 }} animate={{ x: [-50, 120] }} transition={{ duration: 3.2, repeat: Infinity, ease: 'linear' }} />
                    </g>
                </g>
                {/* the 9H badge */}
                <circle cx="128" cy="22" r="11" fill="#10b981" stroke="#ffffff" strokeWidth="1.6" />
                <path d="M 128 15 L 122.5 17.2 V 21.5 C 122.5 25.2 125 27.6 128 28.6 C 131 27.6 133.5 25.2 133.5 21.5 V 17.2 Z" fill="#ffffff" fillOpacity={0.25} />
                <text x="128" y="25" textAnchor="middle" fill="#ffffff" fontSize="7.5" fontWeight="900">9H</text>
            </motion.g>
            <motion.g animate={{ opacity: [0.35, 1, 0.35] }} transition={{ duration: 1.6, ...LOOP }}>
                <Sparkle x={52} y={40} r={5} color="#22d3ee" />
                <Sparkle x={148} y={104} r={6} color="#34d399" />
                <Sparkle x={58} y={112} r={3.5} color="#6ee7b7" />
            </motion.g>
        </motion.g>
    </ArtSvg>
);

// Kraft cardboard and pallet wood for the bulk drawing.
const kraft = { front: '#e2b373', top: '#efca94', side: '#c7965a', edge: '#a87a43', inside: '#9c6c35', tape: '#f6e2b8' };
const wood = { plank: '#c98f4e', edge: '#94622c', block: '#a9733a' };
const BOX_DEPTH = 6;

/** A closed shipping carton in light 3D: its front at (x, y), the top and right side receding up and right. */
const Carton = ({ x, y, w, h, logo }: { x: number; y: number; w: number; h: number; logo?: boolean }) => {
    const k = BOX_DEPTH;
    return (
        <g>
            <path d={`M ${x} ${y} L ${x + k} ${y - k} L ${x + w + k} ${y - k} L ${x + w} ${y} Z`} fill={kraft.top} stroke={kraft.edge} strokeWidth="1" strokeLinejoin="round" />
            <path d={`M ${x + w} ${y} L ${x + w + k} ${y - k} L ${x + w + k} ${y + h - k} L ${x + w} ${y + h} Z`} fill={kraft.side} stroke={kraft.edge} strokeWidth="1" strokeLinejoin="round" />
            <rect x={x} y={y} width={w} height={h} rx="1.5" fill={kraft.front} stroke={kraft.edge} strokeWidth="1.1" />
            <path d={`M ${x + w / 2 - 4} ${y} L ${x + w / 2 - 4 + k} ${y - k} L ${x + w / 2 + 4 + k} ${y - k} L ${x + w / 2 + 4} ${y} Z`} fill={kraft.tape} />
            <rect x={x + w / 2 - 4} y={y} width="8" height={Math.min(12, h / 3)} fill={kraft.tape} />
            <rect x={x + 5} y={y + h - 17} width="20" height="12" rx="1.5" fill="#ffffff" stroke={kraft.edge} strokeOpacity={0.5} strokeWidth="0.6" />
            {logo ? <g transform={`translate(${x + 15}, ${y + h - 11})`}><CartLogoBadge width={14} /></g> : (
                <g>
                    <rect x={x + 8} y={y + h - 14} width="14" height="2" rx="1" fill="#94a3b8" />
                    <rect x={x + 8} y={y + h - 10} width="10" height="2" rx="1" fill="#cbd5e1" />
                </g>
            )}
            <path d={`M ${x + w - 14} ${y + h - 6} L ${x + w - 14} ${y + h - 14} M ${x + w - 17} ${y + h - 11} L ${x + w - 14} ${y + h - 14} L ${x + w - 11} ${y + h - 11}`}
                fill="none" stroke={kraft.edge} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            <path d={`M ${x + w - 7} ${y + h - 6} L ${x + w - 7} ${y + h - 14} M ${x + w - 10} ${y + h - 11} L ${x + w - 7} ${y + h - 14} L ${x + w - 4} ${y + h - 11}`}
                fill="none" stroke={kraft.edge} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
    );
};

/** A phone standing in the open carton, rotated `tilt` degrees around its bottom centre. */
const CratePhone = ({ x, y, tilt }: { x: number; y: number; tilt: number }) => (
    <g transform={`rotate(${tilt}, ${x + 7}, ${y + 30})`}>
        <rect x={x} y={y} width="14" height="30" rx="3" fill="#0f172a" stroke="#10b981" strokeWidth="1.1" />
        <rect x={x + 1.6} y={y + 1.6} width="10.8" height="26.8" rx="2" fill="url(#bulk-screen)" />
        <rect x={x + 5} y={y + 3} width="4" height="1.4" rx="0.7" fill="#000000" />
    </g>
);

// Bulk orders: a pallet stacked with shipping cartons. Every few seconds an open carton full of phones drops onto the
// stack with a small bounce, stays, and fades out for the next one; a "BULK ORDER" badge pulses beside it. (As the app.)
const BulkOrdersGraphic = () => (
    <ArtSvg>
        <defs>
            <linearGradient id="bulk-screen" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#022c22" />
                <stop offset="1" stopColor="#059669" />
            </linearGradient>
        </defs>
        <motion.g animate={{ y: [0, -2.5, 0] }} transition={{ duration: 4, ...LOOP }}>
            {/* floor shadow and the pallet */}
            <rect x="30" y="139" width="140" height="7" rx="3.5" fill="#000000" fillOpacity={0.08} />
            <rect x="36" y="124" width="128" height="6" rx="1.5" fill={wood.plank} stroke={wood.edge} strokeWidth="1" />
            <rect x="40" y="130" width="13" height="7" fill={wood.block} stroke={wood.edge} strokeWidth="0.8" />
            <rect x="93.5" y="130" width="13" height="7" fill={wood.block} stroke={wood.edge} strokeWidth="0.8" />
            <rect x="147" y="130" width="13" height="7" fill={wood.block} stroke={wood.edge} strokeWidth="0.8" />
            <rect x="36" y="136" width="128" height="4" rx="1" fill={wood.plank} stroke={wood.edge} strokeWidth="0.8" />
            <Carton x={40} y={88} w={56} h={36} logo />
            <Carton x={100} y={88} w={56} h={36} />
            {/* the open carton of phones that lands on top */}
            <motion.g
                initial={{ y: -44, opacity: 0 }}
                animate={{ y: [-44, -37, 0, -4, 0, 0, 0], opacity: [0, 1, 1, 1, 1, 1, 0] }}
                transition={{ duration: 3.8, repeat: Infinity, times: [0, 0.104, 0.26, 0.31, 0.36, 0.84, 1], ease: ['easeIn', 'easeIn', 'easeOut', 'easeIn', 'linear', 'linear'] }}
            >
                <path d="M 68 54 L 74 48 L 132 48 L 126 54 Z" fill={kraft.inside} stroke={kraft.edge} strokeWidth="1" strokeLinejoin="round" />
                <path d="M 68 54 L 56 44 L 66 40 L 74 48 Z" fill={kraft.top} stroke={kraft.edge} strokeWidth="1" strokeLinejoin="round" />
                <path d="M 132 48 L 142 39 L 146 46 L 132 54 Z" fill={kraft.top} stroke={kraft.edge} strokeWidth="1" strokeLinejoin="round" />
                <CratePhone x={76} y={30} tilt={-10} />
                <CratePhone x={91} y={26} tilt={0} />
                <CratePhone x={106} y={30} tilt={10} />
                <path d="M 126 54 L 132 48 L 132 82 L 126 88 Z" fill={kraft.side} stroke={kraft.edge} strokeWidth="1" strokeLinejoin="round" />
                <rect x="68" y="54" width="58" height="34" rx="1.5" fill={kraft.front} stroke={kraft.edge} strokeWidth="1.1" />
                <g transform="translate(97, 71)"><CartLogoBadge width={20} /></g>
            </motion.g>
            {/* quantity badge */}
            <motion.g style={{ transformOrigin: '160px 38px', transformBox: 'view-box' }}
                animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.8, ...LOOP }}>
                <circle cx="160" cy="38" r="17" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                <text x="160" y="39.5" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="900">BULK</text>
                <text x="160" y="47" textAnchor="middle" fill="#ffffff" opacity={0.9} fontSize="5.2" fontWeight="800">ORDER</text>
            </motion.g>
            <motion.g animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.4, ...LOOP }}>
                <Sparkle x={40} y={62} r={5} color="#34d399" />
                <Sparkle x={178} y={70} r={4} color="#f59e0b" />
                <Sparkle x={146} y={14} r={3} color="#6ee7b7" />
            </motion.g>
        </motion.g>
    </ArtSvg>
);

// --- Data ---
// The cards as the customer app draws them (mobile/apps/customer/src/categoryArt/CategoryCard.tsx): a portrait card
// (height 1.4 × width) with the name at the top, the drawing in the middle and a small caption at the bottom, pastel
// in light mode and a deep shade of the same hue in dark mode, with a glossy highlight. Everything scales with the
// card's width (container units), as the app scales from its 112 dp reference card.
type Card = {
    id: string;
    name: string;
    caption: string;
    art: React.ReactNode;
    light: { bg: string; text: string };
    dark: { bg: string; text: string };
};

const SELL: Card[] = [
    { id: 'smartphone', name: 'Smartphones', caption: 'Instant payment for your phone', art: <SmartphoneGraphic />, light: { bg: '#eff6ff', text: '#1e3a8a' }, dark: { bg: '#0f1d3a', text: '#bfdbfe' } },
    { id: 'tablet', name: 'Tablets', caption: 'Instant payment for your tablet', art: <TabletGraphic />, light: { bg: '#faf5ff', text: '#581c87' }, dark: { bg: '#22123a', text: '#e9d5ff' } },
    { id: 'laptop', name: 'Laptops', caption: 'Upgrade today, highest payouts', art: <LaptopGraphic />, light: { bg: '#ecfeff', text: '#164e63' }, dark: { bg: '#0b2630', text: '#a5f3fc' } },
    { id: 'smarttv', name: 'Smart TVs', caption: 'Best value for your television', art: <TvGraphic />, light: { bg: '#ecfdf5', text: '#064e3b' }, dark: { bg: '#0a2a1f', text: '#a7f3d0' } },
    { id: 'desktop', name: 'Desktops', caption: 'Sell your old PC, get paid instantly', art: <DesktopGraphic />, light: { bg: '#f0fdf4', text: '#064e3b' }, dark: { bg: '#0c2416', text: '#bbf7d0' } },
    { id: 'console', name: 'Consoles', caption: 'Instant payment for your console', art: <ConsoleGraphic />, light: { bg: '#eef2ff', text: '#312e81' }, dark: { bg: '#171a3d', text: '#c7d2fe' } },
    { id: 'earbuds', name: 'Earbuds', caption: 'Instant quote and fast money', art: <EarbudsGraphic />, light: { bg: '#fdf4ff', text: '#701a75' }, dark: { bg: '#2a1030', text: '#f5d0fe' } },
    { id: 'watch', name: 'Smartwatches', caption: 'Top market prices guaranteed', art: <WatchGraphic />, light: { bg: '#fff7ed', text: '#7c2d12' }, dark: { bg: '#2e1a0c', text: '#fed7aa' } },
    { id: 'camera', name: 'Cameras', caption: 'Premium value for your gear', art: <CameraGraphic />, light: { bg: '#fff1f2', text: '#881337' }, dark: { bg: '#2d1018', text: '#fecdd3' } },
];

const PROTECT: Card[] = [
    { id: 'repair', name: 'Repair', caption: 'Quick, reliable, affordable', art: <RepairGraphic />, light: { bg: '#fef2f2', text: '#7f1d1d' }, dark: { bg: '#2e1111', text: '#fecaca' } },
    { id: 'unbreakable-screenguard', name: 'Screen Guard', caption: 'Doorstep fitting · coming soon', art: <ScreenGuardGraphic />, light: { bg: '#f0fdfa', text: '#083344' }, dark: { bg: '#082a28', text: '#99f6e4' } },
];

const BULK: Card[] = [
    { id: 'bulk-orders', name: 'Bulk Orders', caption: 'Sell business devices in bulk', art: <BulkOrdersGraphic />, light: { bg: '#fff8eb', text: '#78350f' }, dark: { bg: '#2e1f08', text: '#fde68a' } },
];

// Three cards a row on phones (as the app), four on tablets, five on wider screens; the block is centred and
// sized so a card is about 190px wide there.
const GRID = 'grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-4 lg:grid-cols-5';

/** How quickly a card lifts and tilts under the mouse: a quick spring that settles in about a fifth of a second. */
const LIFT_SPRING = { stiffness: 420, damping: 30, mass: 0.5 };

function CategoryCard({ card, index, badge, caption, onClick }: {
    card: Card;
    index: number;
    badge?: string;
    caption?: string;
    onClick: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const colors = {
        '--card-bg': card.light.bg, '--card-text': card.light.text,
        '--card-bg-dark': card.dark.bg, '--card-text-dark': card.dark.text,
    } as React.CSSProperties;
    // Hovered with a mouse, the card rises towards the viewer and tilts after the pointer (its 3D lift). lift is 0 at
    // rest and 1 hovered; px / py are the pointer's place over the card, -0.5 to 0.5.
    const lift = useSpring(0, LIFT_SPRING);
    const px = useMotionValue(0);
    const py = useMotionValue(0);
    const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [10, -10]), LIFT_SPRING);
    const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-12, 12]), LIFT_SPRING);
    const y = useTransform(lift, [0, 1], [0, -10]);
    const z = useTransform(lift, [0, 1], [0, 36]);
    const boxShadow = useTransform(lift, v =>
        `0 ${2 + 22 * v}px ${6 + 34 * v}px -${4 * v}px rgba(15, 23, 42, ${0.1 + 0.22 * v})`);
    const tilts = !reduceMotion;
    const follow = (e: React.PointerEvent<HTMLButtonElement>) => {
        if (!tilts || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set(Math.min(0.5, Math.max(-0.5, (e.clientX - r.left) / r.width - 0.5)));
        py.set(Math.min(0.5, Math.max(-0.5, (e.clientY - r.top) / r.height - 0.5)));
    };
    const rest = () => {
        lift.set(0);
        px.set(0);
        py.set(0);
    };
    return (
        // The entrance (fade and grow in) is on this wrapper, apart from the hover lift, so the lift never waits for
        // the entrance's delay; the wrapper also gives the card its 3D depth.
        <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ delay: (index % 6) * 0.08, duration: 0.4 }}
            className="[perspective:900px]"
        >
            <motion.button
                type="button"
                onClick={onClick}
                aria-label={card.name}
                onPointerEnter={e => { if (tilts && e.pointerType === 'mouse') { lift.set(1); follow(e); } }}
                onPointerMove={follow}
                onPointerLeave={rest}
                onBlur={rest}
                whileTap={{ scale: 0.96 }}
                style={{ ...colors, y, z, rotateX, rotateY, boxShadow }}
                className="group relative flex aspect-[1/1.4] w-full flex-col overflow-hidden rounded-2xl border border-black/[0.08] bg-[var(--card-bg)] text-[var(--card-text)] will-change-transform [container-type:inline-size] dark:border-white/10 dark:bg-[var(--card-bg-dark)] dark:text-[var(--card-text-dark)]"
            >
                {/* Glossy highlight, as on the app. */}
                <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(150deg,rgba(255,255,255,0.7)_0%,rgba(255,255,255,0)_40%)] dark:bg-[linear-gradient(150deg,rgba(255,255,255,0.1)_0%,rgba(255,255,255,0)_40%)]" />
                {badge ? (
                    <span className="absolute z-20 rounded-full bg-[#16a34a] font-black leading-none text-white shadow"
                        style={{ bottom: '27cqw', right: '5.4cqw', fontSize: '7.6cqw', padding: '1.8cqw 5.4cqw', letterSpacing: '0.04em' }}>
                        {badge}
                    </span>
                ) : null}
                <span className="relative z-10 block w-full truncate text-center font-black"
                    style={{ height: '25cqw', padding: '7.1cqw 5.4cqw 0', fontSize: card.name.length > 10 ? '12cqw' : '13.4cqw', lineHeight: '17.9cqw', letterSpacing: '-0.02em' }}>
                    {card.name}
                </span>
                {/* The drawing fills the space between name and caption; it tilts slowly in 3D, as on the app. */}
                <span aria-hidden className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden [perspective:600px]">
                    <motion.span
                        className="absolute inset-0 block"
                        style={{ rotateX: 6 }}
                        animate={reduceMotion ? undefined : { rotateY: [-9, 9, -9] }}
                        transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut', delay: (index % 3) * 0.6 }}
                    >
                        <ArtView.Provider value={card.id}>{card.art}</ArtView.Provider>
                    </motion.span>
                </span>
                <span className="relative z-10 line-clamp-2 block w-full text-center font-bold uppercase opacity-80"
                    style={{ height: '25cqw', padding: '1.8cqw 7.1cqw 0', fontSize: '7.1cqw', lineHeight: '8.9cqw', letterSpacing: '0.05em' }}>
                    {caption ?? card.caption}
                </span>
            </motion.button>
        </motion.div>
    );
}

function SectionHeader({ title, subtitle }: { title: string; subtitle: string }) {
    return (
        <div className="mb-3 sm:mb-4">
            <h3 className="text-xl font-black tracking-tight dark:text-white sm:text-2xl">{title}</h3>
            <p className="text-sm text-muted-foreground dark:text-slate-400">{subtitle}</p>
        </div>
    );
}

export default function CategorySelector({ onSelect }: CategorySelectorProps) {
    const router = useFlyRouter();
    // Repair reads "coming soon" (like Screen Guard) until the admin switches it on.
    const repairOpen = useServicesOpen().repair;

    const handleClick = (id: string) => {
        if (id === 'bulk-orders') {
            router.push('/bulk');
            return;
        }
        onSelect(id);
    };

    return (
        <div className="space-y-8">
            <div className="mb-8 space-y-2 text-center sm:mb-10">
                <h2 className="text-3xl font-bold tracking-tight dark:text-white md:text-5xl">What would you like to sell?</h2>
                <p className="text-lg text-muted-foreground dark:text-slate-400">Select a category to proceed</p>
            </div>

            <div className="mx-auto w-full space-y-8 lg:max-w-[1014px]">
                <section>
                    <SectionHeader title="Sell Your Device" subtitle="Choose a category to see your price" />
                    <div className={GRID}>
                        {SELL.map((card, index) => (
                            <CategoryCard key={card.id} card={card} index={index} onClick={() => handleClick(card.id)} />
                        ))}
                    </div>
                </section>

                <section>
                    <SectionHeader title="Bulk Orders" subtitle="For businesses: sell your company's devices in bulk" />
                    <div className={GRID}>
                        {BULK.map((card, index) => (
                            <CategoryCard key={card.id} card={card} index={index} onClick={() => handleClick(card.id)} />
                        ))}
                    </div>
                </section>

                <section>
                    <SectionHeader title="Repair & Protect" subtitle="Fix, guard or extend your device life" />
                    <div className={GRID}>
                        {PROTECT.map((card, index) => (
                            <CategoryCard key={card.id} card={card} index={index} onClick={() => handleClick(card.id)}
                                {...(card.id === 'unbreakable-screenguard' ? { badge: 'SOON' } : {})}
                                {...(card.id === 'repair' && !repairOpen ? { badge: 'SOON', caption: 'Doorstep repairs · coming soon' } : {})} />
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
}
