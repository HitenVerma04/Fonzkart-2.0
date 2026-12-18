// Hands an email or phone number from one account screen to the next (Create account → "Sign in instead" or "Forgot
// your password?") in memory, so it never lands in a web address. Read once, then forgotten.
let pending: string | null = null;

export function prefillSignIn(id: string) {
  pending = id.trim() || null;
}

export function takeSignInPrefill(): string {
  const id = pending ?? '';
  pending = null;
  return id;
}
