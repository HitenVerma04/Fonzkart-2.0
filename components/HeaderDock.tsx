'use client';

import { useEffect, useState, type ReactNode } from 'react';

/** The floating glass header: full width, rounded bottom corners, a beam of the theme's colour travelling along its
 *  rim (styles: .fz-dock in app/globals.css). It lifts a little once the page scrolls under it. */
export default function HeaderDock({ children }: { children: ReactNode }) {
    const [scrolled, setScrolled] = useState(false);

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
        </header>
    );
}
