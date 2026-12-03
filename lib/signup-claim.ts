import { prisma } from '@/lib/db';
import { db } from '@/lib/store';

// A sign-up saves the account straight away as UNVERIFIED and emails a code; the account becomes real once the code is
// entered. An attempt abandoned before that (a mistyped or made-up email, say) used to keep its email and phone number
// for good, so the person's next attempt was refused with "Phone number already registered". Now a new sign-up takes
// over an account that was never confirmed and holds the same email or phone; confirmed accounts stay protected. The
// backend does the same (AuthService.claimForSignup).

const UNCONFIRMED = 'UNVERIFIED';

export type SignupClaim = {
    /** A confirmed account already has this email / phone: refuse. */
    emailTaken: boolean;
    phoneTaken: boolean;
    /** The never-confirmed account to take over (by email, else by phone), if any. */
    reuseId: string | null;
    /** A second never-confirmed account holding the phone, which gives it up. */
    releasePhoneOf: string | null;
};

export async function claimForSignup(email: string, phone: string | null | undefined): Promise<SignupClaim> {
    const byEmail = await db.findUserByEmail(email);
    const byPhone = phone ? await prisma.user.findUnique({ where: { phone } }) : null;
    const reuse = (byEmail && byEmail.role === UNCONFIRMED ? byEmail : null) ?? (byPhone && byPhone.role === UNCONFIRMED ? byPhone : null);
    return {
        emailTaken: !!byEmail && byEmail.role !== UNCONFIRMED,
        phoneTaken: !!byPhone && byPhone.role !== UNCONFIRMED,
        reuseId: reuse?.id ?? null,
        releasePhoneOf: byPhone && byPhone.role === UNCONFIRMED && reuse && byPhone.id !== reuse.id ? byPhone.id : null,
    };
}

/**
 * Gives a never-confirmed account the new sign-up's details (and a fresh start: no code yet). Throws like a unique
 * violation (P2002) if the account was confirmed or removed meanwhile, so callers keep their "already registered" path.
 */
export async function takeOverUnconfirmed(claim: SignupClaim, data: { name: string; email: string; phone: string | null; passwordHash: string; role: string }) {
    if (!claim.reuseId) throw new Error('Nothing to take over');
    if (claim.releasePhoneOf) {
        await prisma.user.updateMany({ where: { id: claim.releasePhoneOf, role: UNCONFIRMED }, data: { phone: null } });
    }
    // Only these fields: the account keeps its id (callers may pass an object that has a new one).
    const { name, email, phone, passwordHash, role } = data;
    const changed = await prisma.user.updateMany({
        where: { id: claim.reuseId, role: UNCONFIRMED },
        data: { name, email, phone, passwordHash, role, resetToken: null, resetTokenExpiry: null },
    });
    if (!changed.count) throw Object.assign(new Error('Account changed meanwhile'), { code: 'P2002' });
    return claim.reuseId;
}
