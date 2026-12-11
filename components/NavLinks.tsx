'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useServicesOpen } from '@/components/nav/useServicesOpen';

/** The main links, set close together in one group in the middle of the header (wide screens). Everything else
 *  (company, careers, policies, sell by category) is in the menu, so nothing shows twice. */
export function NavLinks({ className = '' }: { className?: string }) {
    const pathname = usePathname();
    // Buy and Repair say "Soon" until they take orders (their admin switches).
    const open = useServicesOpen();
    const links: { href: string; label: string; soon?: boolean }[] = [
        { href: '/sell', label: 'Sell' },
        { href: '/buy', label: 'Buy', soon: !open.buy },
        { href: '/repair', label: 'Repair', soon: !open.repair },
        { href: '/screen-guard', label: 'Screen Guards' },
        { href: '/orders', label: 'My Orders' },
    ];

    return (
        <nav aria-label="Main Navigation" className={`items-center gap-0.5 rounded-full bg-foreground/[0.035] p-1 dark:bg-white/[0.04] ${className}`}>
            {links.map(link => {
                const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                    <Link
                        key={link.href}
                        href={link.href}
                        aria-current={active ? 'page' : undefined}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                            active
                                ? 'bg-background text-primary shadow-xs dark:bg-white/10'
                                : 'text-muted-foreground hover:bg-background/70 hover:text-foreground dark:hover:bg-white/[0.06]'
                        }`}
                    >
                        {link.label}
                        {link.soon ? (
                            <span className="rounded-full bg-primary/12 px-1.5 py-px text-[10px] font-semibold text-primary">Soon</span>
                        ) : null}
                    </Link>
                );
            })}
        </nav>
    );
}

export default NavLinks;
