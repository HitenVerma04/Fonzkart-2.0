'use client';

import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
    X,
    Briefcase,
    Smartphone,
    ShoppingBag,
    ShoppingCart,
    Wrench,
    Mail,
    Phone,
    ShieldCheck,
    Recycle,
    Info,
    HelpCircle,
    LogOut,
    LayoutDashboard,
    User,
    MapPin
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { logout } from '@/actions/session';
import { COMPANY } from '@/lib/company';
import { useServicesOpen } from '@/components/nav/useServicesOpen';

interface SidebarSessionUser {
    id?: string | null;
    name?: string | null;
    role?: string | null;
}

interface SidebarDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    session?: { user?: SidebarSessionUser } | null;
    isAdminUser?: boolean;
}

const emptySubscribe = () => () => {};

function Section({ title, grid, className = '', children }: { title: string; grid?: boolean; className?: string; children: React.ReactNode }) {
    return (
        <div className={className}>
            <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
            <div className={grid ? 'grid grid-cols-2 gap-1' : 'space-y-0.5'}>{children}</div>
        </div>
    );
}

function Item({ href, label, icon: Icon, badge, small, className = '', onClose }: {
    href: string; label: string; icon?: React.ComponentType<{ className?: string }>; badge?: string; small?: boolean; className?: string; onClose: () => void;
}) {
    const pathname = usePathname();
    const active = pathname === href;
    return (
        <Link
            href={href}
            onClick={onClose}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl transition-colors ${small ? 'px-3 py-2 text-xs' : 'px-3 py-2.5 text-sm'} ${
                active ? 'bg-primary/10 font-semibold text-primary' : 'font-medium text-foreground/85 hover:bg-accent hover:text-foreground'
            } ${className}`}
        >
            {Icon ? <Icon className="h-4 w-4 shrink-0 text-muted-foreground" /> : null}
            <span className="flex-1">{label}</span>
            {badge ? (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{badge}</span>
            ) : null}
        </Link>
    );
}

export function SidebarDrawer({ isOpen, onClose, session, isAdminUser }: SidebarDrawerProps) {
    const pathname = usePathname();
    // Buy and Repair say "Soon" until they take orders (their admin switches).
    const open = useServicesOpen();
    const mounted = useSyncExternalStore(
        emptySubscribe,
        () => true,
        () => false
    );
    const closeBtnRef = useRef<HTMLButtonElement>(null);
    const pathnameRef = useRef(pathname);

    // Auto-close ONLY when user navigates to a new page (pathname changes)
    useEffect(() => {
        if (pathnameRef.current !== pathname) {
            pathnameRef.current = pathname;
            if (isOpen) {
                onClose();
            }
        }
    }, [pathname, isOpen, onClose]);

    // Handle ESC key and backdrop scroll lock
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };

        const timer = setTimeout(() => {
            closeBtnRef.current?.focus();
        }, 100);

        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', handleKeyDown);

        return () => {
            clearTimeout(timer);
            document.body.style.overflow = originalOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    if (!isOpen || !mounted) return null;


    const drawerContent = (
        <div
            className="fixed inset-0 z-[9999] flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation Menu"
        >
            {/* Backdrop Blur Overlay */}
            <div
                className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 animate-in fade-in"
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Slide-out Drawer Panel */}
            <div
                className="relative z-10 flex h-full w-full max-w-sm flex-col bg-background/98 backdrop-blur-2xl border-l border-border/60 shadow-2xl transition-transform duration-300 ease-out animate-in slide-in-from-right text-foreground overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Drawer Header */}
                <div className="shrink-0 z-20 flex items-center justify-between border-b border-border/40 bg-background/90 px-6 py-4 backdrop-blur-md">
                    <Link href="/" onClick={onClose} className="flex items-center gap-2" aria-label="Fonzkart Home">
                        <Logo wordmark cartSize={56} className="h-9 w-auto" />
                    </Link>
                    <button
                        ref={closeBtnRef}
                        onClick={onClose}
                        type="button"
                        className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
                        aria-label="Close navigation menu"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Drawer Body Content - Scrollable */}
                <div className="flex-1 px-6 py-6 space-y-7 overflow-y-auto overscroll-contain">
                    {/* User Quick Info */}
                    {session ? (
                        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-accent/40 border border-border/40">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
                                    {session.user?.name?.charAt(0).toUpperCase() || 'U'}
                                </div>
                                <div className="leading-tight">
                                    <p className="text-xs text-muted-foreground">Logged in as</p>
                                    <p className="text-sm font-semibold text-foreground truncate max-w-[140px]">
                                        {session.user?.name}
                                    </p>
                                </div>
                            </div>
                            <form action={logout}>
                                <button
                                    type="submit"
                                    className="text-xs font-medium text-muted-foreground hover:text-destructive flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-destructive/10 transition-colors"
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    Logout
                                </button>
                            </form>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <Link
                                href="/login"
                                onClick={onClose}
                                className="flex-1 text-center rounded-xl bg-primary text-primary-foreground py-2.5 text-sm font-semibold hover:bg-primary/90 transition-colors shadow-sm"
                            >
                                Login
                            </Link>
                            <Link
                                href="/signup"
                                onClick={onClose}
                                className="flex-1 text-center rounded-xl border border-input bg-card py-2.5 text-sm font-semibold hover:bg-accent transition-colors"
                            >
                                Sign Up
                            </Link>
                        </div>
                    )}

                    {session ? (
                        <Section title="Account">
                            <Item onClose={onClose} href="/profile" icon={User} label="Profile" />
                            {isAdminUser ? <Item onClose={onClose} href="/admin" icon={LayoutDashboard} label="Admin Panel" /> : null}
                        </Section>
                    ) : null}

                    {/* Main links. On wide screens they're in the header, and on phones Sell, My Orders and Careers are in
                        the bottom bar, so each shows here only where it isn't already on screen. */}
                    <Section title="Services" className="lg:hidden">
                        <Item onClose={onClose} href="/sell" icon={Smartphone} label="Sell" className="max-md:hidden" />
                        <Item onClose={onClose} href="/buy" icon={ShoppingCart} label="Buy" badge={open.buy ? undefined : 'Soon'} />
                        <Item onClose={onClose} href="/repair" icon={Wrench} label="Repair" badge={open.repair ? undefined : 'Soon'} />
                        <Item onClose={onClose} href="/screen-guard" icon={ShieldCheck} label="Screen Guards" />
                        <Item onClose={onClose} href="/orders" icon={ShoppingBag} label="My Orders" className="max-md:hidden" />
                    </Section>

                    <Section title="Sell by category" grid>
                        <Item onClose={onClose} href="/sell?category=smartphone" label="Smartphones" small />
                        <Item onClose={onClose} href="/sell?category=tablet" label="Tablets" small />
                        <Item onClose={onClose} href="/sell?category=laptop" label="Laptops" small />
                        <Item onClose={onClose} href="/sell?category=console" label="Consoles" small />
                        <Item onClose={onClose} href="/bulk" icon={Recycle} label="Fonzkart for Business" small className="col-span-2" />
                    </Section>

                    <Section title="Company">
                        <Item onClose={onClose} href="/about" icon={Info} label="About Us" />
                        <Item onClose={onClose} href="/how-it-works" icon={HelpCircle} label="How It Works" />
                        <Item onClose={onClose} href="/careers" icon={Briefcase} label="Careers" badge="Hiring" className="max-md:hidden" />
                        <Item onClose={onClose} href="/contact" icon={Mail} label="Contact Us" />
                    </Section>

                    <Section title="Policies" grid>
                        <Item onClose={onClose} href="/terms" label="Terms of Service" small />
                        <Item onClose={onClose} href="/privacy" label="Privacy Policy" small />
                        <Item onClose={onClose} href="/cancellation-policy" label="Cancellation" small />
                        <Item onClose={onClose} href="/refund-policy" label="Refunds" small />
                        <Item onClose={onClose} href="/return-policy" label="Returns & Exchange" small />
                        <Item onClose={onClose} href="/sitemap" label="Sitemap" small />
                    </Section>

                    {/* Direct Contact / Support Info */}
                    <div className="rounded-2xl border border-border/60 bg-card/60 p-4 space-y-2.5 text-xs text-muted-foreground">
                        <div className="flex items-center gap-2.5 text-foreground font-medium">
                            <Phone className="h-4 w-4 text-primary shrink-0" />
                            <span>+91 90603 36060</span>
                        </div>
                        <div className="flex items-center gap-2.5 text-foreground font-medium">
                            <Mail className="h-4 w-4 text-primary shrink-0" />
                            <span>connect@fonzkart.in</span>
                        </div>
                        <div className="flex items-start gap-2.5 pt-1">
                            <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            <span className="leading-tight">#69 8th cross Hegde Nagar, SRK Nagar Post, Bangalore - 560077</span>
                        </div>
                    </div>
                </div>

                {/* Sticky Drawer Footer */}
                <div className="shrink-0 border-t border-border/60 px-6 py-3 bg-background/95 backdrop-blur-xl">
                    <p className="text-[11px] font-medium text-muted-foreground leading-tight">
                        © {new Date().getFullYear()} {COMPANY.legalName}
                    </p>
                </div>
            </div>
        </div>
    );

    return createPortal(drawerContent, document.body);
}

export default SidebarDrawer;
