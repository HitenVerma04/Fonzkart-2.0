'use client';

import React from 'react';
import { motion } from 'framer-motion';

/** The brand cart's width : height (public/brand/fonzkart_cart.svg, drawn from mobile/brand/print/make_print_logo.py). */
export const CART_RATIO = 706 / 570;

/**
 * The Fonzkart cart: the brand cart full of devices, the same picture as in the apps (mobile/brand/fonzkart_cart_icon.png)
 * and the print logo. `size` is its width in pixels; with `animate` it bobs gently.
 */
export const FCartLogo = ({
    className = '',
    size = 100,
    animate = true,
}: {
    className?: string;
    size?: number;
    animate?: boolean;
}) => {
    const height = Math.round(size / CART_RATIO);
    const img = (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/brand/fonzkart_cart.svg" alt="" width={size} height={height} draggable={false} className="block h-full w-full" />
    );
    return (
        <div
            className={`relative inline-flex select-none items-center justify-center ${className}`}
            style={{ width: size, height }}
            role="img"
            aria-label="Fonzkart"
        >
            {animate ? (
                <motion.div className="h-full w-full" animate={{ y: [0, -2, 0] }} transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}>
                    {img}
                </motion.div>
            ) : (
                img
            )}
        </div>
    );
};

export default FCartLogo;
