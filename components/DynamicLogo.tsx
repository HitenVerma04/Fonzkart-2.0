'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FCartLogo } from '@/components/FCartLogo';
import { HeroLogo } from '@/components/HeroLogo';

export const DynamicLogo = ({ className = "" }: { className?: string }) => {
    const [animationPhase, setAnimationPhase] = useState<'cart' | 'fonzkart'>('cart');

    useEffect(() => {
        const interval = setInterval(() => {
            setAnimationPhase((prev) => (prev === 'cart' ? 'fonzkart' : 'cart'));
        }, 5000); // 5s per cycle phase
        return () => clearInterval(interval);
    }, []);

    return (
        <div
            className={`relative flex items-center justify-center min-h-[110px] w-full max-w-[500px] mx-auto overflow-hidden select-none ${className}`}
            aria-label="Fonzkart"
        >
            <AnimatePresence mode="wait">
                {animationPhase === 'cart' ? (
                    /* PHASE 1: the cart holds in the centre, then moves right while it fades away gradually from its
                       right side to its left (a soft-edged mask sweeping right to left), gone well before the box's edge */
                    <motion.div
                        key="cart-phase"
                        className="flex items-center justify-center"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{
                            opacity: [1, 1, 1],
                            scale: [1, 1, 1],
                            x: [0, 0, 110],
                            maskImage: ['linear-gradient(90deg, rgba(0,0,0,1) 100%, rgba(0,0,0,0) 140%)', 'linear-gradient(90deg, rgba(0,0,0,1) 100%, rgba(0,0,0,0) 140%)', 'linear-gradient(90deg, rgba(0,0,0,1) -40%, rgba(0,0,0,0) 0%)'],
                        }}
                        exit={{ opacity: 0, transition: { duration: 0.2 } }}
                        transition={{ duration: 4.4, times: [0, 0.5, 1], ease: [0.45, 0, 0.55, 1] }}
                    >
                        <FCartLogo size={120} animate={true} />
                    </motion.div>
                ) : (
                    /* PHASE 2: WORDMARK APPEARS IN CENTER, HOLDS, THEN DISAPPEARS COMPLETELY (<0.5s GAP BEFORE CART) */
                    <motion.div
                        key="fonzkart-wordmark"
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.3 } }}
                        transition={{ duration: 0.4, ease: 'easeInOut' }}
                        className="flex items-center justify-center py-2"
                    >
                        <HeroLogo forceLight={false} />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default DynamicLogo;




