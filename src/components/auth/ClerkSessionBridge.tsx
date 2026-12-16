import { ClerkProvider, useAuth, useClerk } from '@clerk/react';
import { useLayoutEffect, type ReactNode } from 'react';
import { setTokenProvider, setSignOutProvider } from '../../services/auth';

export default function ClerkAccess({ children, publishableKey }: { children: ReactNode; publishableKey: string }) {
  return <ClerkProvider publishableKey={publishableKey}><ClerkSessionBridge>{children}</ClerkSessionBridge></ClerkProvider>;
}

function ClerkSessionBridge({ children }: { children: ReactNode }) {
  const { getToken, isLoaded } = useAuth();
  const { signOut } = useClerk();
  useLayoutEffect(() => { setTokenProvider(getToken); setSignOutProvider(() => signOut()); return () => { setTokenProvider(null); setSignOutProvider(null); }; }, [getToken, signOut]);
  return isLoaded ? children : <main className="p-8" role="status">Loading account access…</main>;
}
