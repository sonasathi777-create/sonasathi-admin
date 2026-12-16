import { demoDashboard } from './dashboardMode';

// Password sign-in is temporary. Use --mode clerk to restore the Clerk sign-in widget.
export const requiresClerk = import.meta.env.MODE === 'clerk';
export const clerkPublishableKey = requiresClerk ? import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '' : '';
export const clerkEnabled = Boolean(clerkPublishableKey);
// Hosted jeweller invitations still use the backend's provisioning workflow.
export const usesInvitations = clerkEnabled || (import.meta.env.HOSTED_API && !demoDashboard);
let provider: (() => Promise<string | null>) | null = null;
let logout: (() => Promise<void>) | null = null;
export function setSignOutProvider(value: (() => Promise<void>) | null) { logout = value; }
export async function clerkSignOut() { if (logout) await logout(); }
export function setTokenProvider(value: (() => Promise<string | null>) | null) { provider = value; }
export async function sessionToken() { return provider ? provider() : null; }
