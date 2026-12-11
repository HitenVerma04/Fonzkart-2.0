'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
    User,
    LogOut,
    Menu,
    Smartphone,
    ShoppingBag,
    ChevronDown,
    LayoutDashboard
} from 'lucide-react';
import { ThemeToggle } from './theme-toggle';
import { SidebarDrawer } from './SidebarDrawer';
import { logout } from '@/actions/session';
import { SiteNotifications } from './SiteNotifications';

interface HeaderSessionUser {
    id?: string | null;
    name?: string | null;
    email?: string | null;
    role?: string | null;
}

interface HeaderClientControlsProps {
    session: { user?: HeaderSessionUser } | null;
    isAdminUser: boolean;
}

export function HeaderClientControls({ session, isAdminUser }: HeaderClientControlsProps) {
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isAccountPopOpen, setIsAccountPopOpen] = useState(false);
    const accountPopRef = useRef<HTMLDivElement>(null);

    const handleCloseDrawer = useCallback(() => setIsDrawerOpen(false), []);

    // Close account pop-up on click outside or Escape
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (accountPopRef.current && !accountPopRef.current.contains(event.target as Node)) {
                setIsAccountPopOpen(false);
            }
        }
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                setIsAccountPopOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    const userInitial = session?.user?.name?.charAt(0).toUpperCase() || 'U';
    const userRoleDisplay = session?.user?.role?.replace('_', ' ') || 'Member';

    return (
        <div className="flex items-center gap-1 sm:gap-1.5">
            {/* Signed in: the notifications bell and the banner for new updates (one instance for every screen size). */}
            {session?.user ? <SiteNotifications isStaff={isAdminUser} /> : null}

            {/* Tablets (md to lg): no bottom bar and no links in the header yet, so Sell and My Orders sit here. */}
            <Link
                href="/sell"
                className="hidden md:inline-flex lg:hidden items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
                <Smartphone className="h-3.5 w-3.5" />
                Sell
            </Link>
            <Link
                href="/orders"
                className="hidden md:block lg:hidden rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                aria-label="My Orders"
            >
                <ShoppingBag className="h-4 w-4" />
            </Link>

            {/* The menu: everything that isn't in the header */}
            <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                aria-label="Open navigation sidebar"
                aria-expanded={isDrawerOpen}
                className="rounded-full p-2 text-foreground/80 transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
                <Menu className="h-5 w-5" />
            </button>

            {/* The theme switch and the account, together at the far right */}
            <ThemeToggle />
            {session ? (
                <div className="relative hidden md:block" ref={accountPopRef}>
                    <button
                        type="button"
                        onClick={() => setIsAccountPopOpen(!isAccountPopOpen)}
                        aria-expanded={isAccountPopOpen}
                        aria-haspopup="true"
                        aria-label="Account menu"
                        className={`inline-flex items-center gap-2 rounded-full border p-1 text-xs font-semibold transition-colors lg:pr-2.5 ${
                            isAccountPopOpen
                                ? 'border-primary/40 bg-accent text-foreground'
                                : 'border-border/70 bg-card/70 text-foreground hover:bg-accent'
                        }`}
                    >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 text-[11px] font-extrabold text-white">
                            {userInitial}
                        </span>
                        <span className="hidden max-w-[110px] truncate lg:inline">{session.user?.name || 'Account'}</span>
                        <ChevronDown className={`hidden h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 lg:block ${isAccountPopOpen ? 'rotate-180' : ''}`} />
                    </button>

                        {/* Interactive Pop-up Panel */}
                        {isAccountPopOpen && (
                            <div className="absolute right-0 mt-2.5 w-64 rounded-2xl border border-border/80 bg-background/98 backdrop-blur-2xl shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150 text-foreground">
                                {/* User Info Header */}
                                <div className="p-3 border-b border-border/60 bg-muted/40 rounded-xl mb-1.5">
                                    <div className="flex items-center gap-2.5">
                                        <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                                            {userInitial}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-foreground truncate">
                                                {session.user?.name || 'User'}
                                            </p>
                                            {session.user?.email && (
                                                <p className="text-[11px] text-muted-foreground truncate">
                                                    {session.user.email}
                                                </p>
                                            )}
                                            <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                                {userRoleDisplay}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Menu Links */}
                                <div className="space-y-0.5 text-xs">
                                    {isAdminUser && (
                                        <Link
                                            href="/admin"
                                            onClick={() => setIsAccountPopOpen(false)}
                                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-foreground font-semibold hover:bg-emerald-500/10 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                                        >
                                            <LayoutDashboard className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                            <span>Admin Workspace</span>
                                        </Link>
                                    )}

                                    <Link
                                        href="/orders"
                                        onClick={() => setIsAccountPopOpen(false)}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-foreground hover:bg-accent transition-colors"
                                    >
                                        <ShoppingBag className="h-4 w-4 text-primary shrink-0" />
                                        <span>My Orders</span>
                                    </Link>

                                    <Link
                                        href="/profile"
                                        onClick={() => setIsAccountPopOpen(false)}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-foreground hover:bg-accent transition-colors"
                                    >
                                        <User className="h-4 w-4 text-primary shrink-0" />
                                        <span>Profile Settings</span>
                                    </Link>
                                </div>

                                {/* Logout Action inside Pop-up */}
                                <div className="pt-1.5 border-t border-border/60 mt-1.5">
                                    <form action={logout}>
                                        <button
                                            type="submit"
                                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-destructive hover:bg-destructive/10 transition-colors"
                                        >
                                            <LogOut className="h-4 w-4 shrink-0" />
                                            <span>Log Out</span>
                                        </button>
                                    </form>
                                </div>
                            </div>
                        )}
                </div>
            ) : (
                <Link
                    href="/login"
                    className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/80 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-2xs transition-colors hover:bg-accent"
                >
                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                    Login
                </Link>
            )}

            {/* Slide-out Navigation Drawer */}
            <SidebarDrawer
                isOpen={isDrawerOpen}
                onClose={handleCloseDrawer}
                session={session}
                isAdminUser={isAdminUser}
            />
        </div>
    );
}

export default HeaderClientControls;
