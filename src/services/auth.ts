// Pause Clerk for npm run dev. Run npm run dev:clerk with the Clerk API to restore staff sign-in through Clerk.
export const clerkPublishableKey = import.meta.env.MODE === 'legacy' ? '' : import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '';
export const clerkEnabled = Boolean(clerkPublishableKey);
let provider: (() => Promise<string | null>) | null = null;
let logout: (() => Promise<void>) | null = null;
export function setSignOutProvider(value: (() => Promise<void>) | null) { logout = value; }
export async function clerkSignOut() { if (logout) await logout(); }
export function setTokenProvider(value: (() => Promise<string | null>) | null) { provider = value; }
export async function sessionToken() { return provider ? provider() : null; }
