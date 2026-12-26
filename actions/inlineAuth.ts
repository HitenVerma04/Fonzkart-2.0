
'use server';

import { db } from '@/lib/store';
import { login } from '@/lib/session';
import { SUPER_ADMIN_EMAILS, SUPER_ADMIN_NEEDS_CODE } from '@/lib/auth-utils';
import bcrypt from 'bcryptjs';
import { backendAction, usesApi } from '@/lib/backend';
import * as attempts from '@/lib/attempt-limits';
import { claimForSignup, takeOverUnconfirmed } from '@/lib/signup-claim';

// With USE_API_AUTH=1 these are done by the backend (as the apps), which sets the session cookie.
const fields = (formData: FormData, ...names: string[]) => Object.fromEntries(names.map(n => [n, formData.get(n)]));

export async function quickRegister(formData: FormData) {
    if (usesApi('AUTH')) return backendAction('/api/auth/quick-register', fields(formData, 'name', 'email', 'phone', 'password'));
    const name = formData.get('name') as string;
    const email = formData.get('email') as string;
    const phone = formData.get('phone') as string; // Optional in schema but we want to save it
    const password = formData.get('password') as string;

    if (!email || !password || !name) {
        return { error: 'Please fill name, email and password' };
    }
    if (SUPER_ADMIN_EMAILS.includes(email.toLowerCase())) return { error: SUPER_ADMIN_NEEDS_CODE }; // no code is sent here

    // A sign-up never confirmed with its email code holding this email or phone is taken over (lib/signup-claim.ts).
    const claim = await claimForSignup(email, phone || null);
    if (claim.emailTaken) {
        return { error: 'Email already registered. Please sign in instead.' };
    }

    let id: string = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = {
        id,
        email,
        passwordHash,
        name,
        phone: phone || null,
        role: 'USER'
    };

    if (claim.phoneTaken) {
        return { error: 'Phone number already registered' };
    }

    try {
        if (claim.reuseId) id = await takeOverUnconfirmed(claim, newUser);
        else await db.addUser(newUser);
    } catch (error: any) {
        if (error.code === 'P2002') {
            return { error: 'Phone number or email already registered' };
        }
        return { error: 'An error occurred during registration' };
    }

    // Create session
    await login({ id, email, name, role: 'USER' });

    return { success: true, user: { id, email, name, role: 'USER', phone } };
}

export async function quickLogin(formData: FormData) {
    if (usesApi('AUTH')) return backendAction('/api/auth/quick-login', fields(formData, 'email', 'password'));
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    if (!email || !password) {
        return { error: 'Please fill email and password' };
    }

    const user = await db.findUserByEmail(email);
    // Guessing limit per account, shared with the sign-in page (lib/attempt-limits.ts).
    const account = user?.id ?? email;
    if (attempts.blocked('SIGNIN', account)) {
        return { error: attempts.TOO_MANY_SIGNINS };
    }
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        attempts.failed('SIGNIN', account);
        return { error: 'Invalid email or password' };
    }
    attempts.reset('SIGNIN', account);
    if (user.role === 'UNVERIFIED' && SUPER_ADMIN_EMAILS.includes(user.email.toLowerCase())) return { error: SUPER_ADMIN_NEEDS_CODE };

    await login({ id: user.id, email: user.email, name: user.name, role: user.role });

    return { success: true, user: { id: user.id, email: user.email, name: user.name, role: user.role, phone: user.phone } };
}
