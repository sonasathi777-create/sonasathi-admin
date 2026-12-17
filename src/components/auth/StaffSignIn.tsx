import { prepareDashboard } from '../../services/dashboardDataService';
import { SignIn, SignOutButton, useAuth } from '@clerk/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type ApiUser } from '../../services/api';
import SignInProgress from './SignInProgress';

export default function StaffSignIn() {
  const { isSignedIn, isLoaded } = useAuth(), navigate = useNavigate();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!isSignedIn) return;
    const controller = new AbortController();
    void api<ApiUser>('/auth/me', { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (result.data.role === 'customer') setError('This account does not have dashboard access.');
      else { prepareDashboard(result.data); navigate(`/${result.data.role}/dashboard`, { replace: true }); }
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [isSignedIn, navigate]);
  if (!isLoaded) return <p role="status">Loading account access…</p>;
  if (!isSignedIn) return <SignIn routing="hash" fallbackRedirectUrl="/" />;
  return <div className="space-y-3"><p role={error ? 'alert' : 'status'}>{error || 'Opening your dashboard…'}</p>{error ? <SignOutButton>Sign out</SignOutButton> : <SignInProgress />}</div>;
}
