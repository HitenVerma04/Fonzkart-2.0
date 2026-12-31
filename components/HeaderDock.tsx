'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState, type ReactNode } from 'react';
import { useFestive } from '@/components/festive/festive-client';

const HeaderLights = dynamic(() => import('@/components/festive/NewYear').then(m => m.HeaderLights), { ssr: false });

/** The floating glass header: full width, rounded bottom corners, a beam of the theme's colour travelling along its
 *  rim (styles: .fz-dock in app/globals.css). It lifts a little once the page scrolls under it. Little lights hang
 *  under it while the New Year theme is on. */
export default function HeaderDock({ children }: { children: ReactNode }) {
    const [scrolled, setScrolled] = useState(false);
    const newYear = useFestive() === 'newyear';

    useEffect(() => {
        const update = () => setScrolled(was => (was ? window.scrollY > 4 : window.scrollY > 16));
        update();
        window.addEventListener('scroll', update, { passive: true });
        return () => window.removeEventListener('scroll', update);
    }, []);

    return (
        <header className="fz-dock sticky top-0 z-50 w-full" data-scrolled={scrolled ? '' : undefined}>
            <div className="fz-dock-glass" aria-hidden />
            {children}
            {newYear ? <HeaderLights /> : null}
        </header>
    );
}
