'use client';

// Whether Buy and Repair take orders yet (actions/buyRepair.ts → servicesOpen: the admin's switches, and something to
// offer), asked once per page load. Until the answer arrives, and when it cannot be had, both read "Coming soon", as
// they do while their admin switch is off. Nothing is taken away: when a service opens, its labels go by themselves.
import { useEffect, useState } from 'react';
import { servicesOpen } from '@/actions/buyRepair';

export type ServicesOpen = { buy: boolean; repair: boolean };
const CLOSED: ServicesOpen = { buy: false, repair: false };

let known: ServicesOpen | null = null;
let asking: Promise<ServicesOpen> | null = null;

export function useServicesOpen(): ServicesOpen {
    const [open, setOpen] = useState<ServicesOpen>(CLOSED);
    useEffect(() => {
        if (known) {
            setOpen(known);
            return;
        }
        let live = true;
        asking ??= servicesOpen().catch(() => CLOSED);
        void asking.then(v => {
            known = v;
            if (live) setOpen(v);
        });
        return () => { live = false; };
    }, []);
    return open;
}
