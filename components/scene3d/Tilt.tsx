'use client';

// Around a card with a 3D picture: the picture leans towards the mouse (see .fz-piece in globals.css). It only writes
// two CSS variables, so nothing renders again while the mouse moves.
import type { PointerEvent, ReactNode } from 'react';

export function Tilt({ children, className = '' }: { children: ReactNode; className?: string }) {
    const set = (el: HTMLElement, x: number, y: number, near: number) => {
        el.style.setProperty('--lean-x', x.toFixed(3));
        el.style.setProperty('--lean-y', y.toFixed(3));
        el.style.setProperty('--near', String(near));
    };
    const move = (e: PointerEvent<HTMLDivElement>) => {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        set(e.currentTarget, ((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1, 1);
    };
    return <div className={className} onPointerMove={move} onPointerLeave={e => set(e.currentTarget, 0, 0, 0)}>{children}</div>;
}
