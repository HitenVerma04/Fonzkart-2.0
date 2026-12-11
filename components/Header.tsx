import Link from 'next/link';
import { Suspense } from 'react';
import { Logo } from './Logo';
import HeaderActions, { HeaderActionsSkeleton } from './HeaderActions';
import HeaderDock from './HeaderDock';
import { NavLinks } from './NavLinks';

// The floating glass header (./HeaderDock), the full width of the window: the Fonzkart logo at the far left, the main
// links grouped in the middle (wide screens), and the menu, the theme switch and the account at the far right.
export default function Header() {
    return (
        <HeaderDock>
            {/* Accessible Skip Link */}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-xl focus:shadow-lg focus:outline-none"
            >
                Skip to main content
            </a>

            <div className="page-x relative z-10 flex h-16 items-center justify-between gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr]">
                <Link
                    href="/"
                    className="flex shrink-0 items-center gap-2 justify-self-start transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                    aria-label="Fonzkart Home"
                >
                    <Logo wordmark className="w-auto h-11 sm:h-12 py-0.5 text-primary" />
                </Link>

                <NavLinks className="hidden lg:flex" />

                <div className="flex items-center justify-self-end">
                    <Suspense fallback={<HeaderActionsSkeleton />}>
                        <HeaderActions />
                    </Suspense>
                </div>
            </div>
        </HeaderDock>
    );
}
