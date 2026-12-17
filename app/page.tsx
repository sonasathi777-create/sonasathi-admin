import { demoDashboard } from '../src/services/dashboardMode';
import { api, type ApiUser } from '../src/services/api';
import { prepareDashboard } from '../src/services/dashboardDataService';

import { lazy, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { DEMO_ACCOUNTS, signInDemoAccount, signInToDemo } from "../src/services/demoSession";
import SignInProgress from '../src/components/auth/SignInProgress';
import { clerkEnabled, requiresClerk } from '../src/services/auth';

const StaffSignIn = lazy(() => import('../src/components/auth/StaffSignIn'));

export default function Home() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function login(accountEmail: string, accountPassword: string) {
    if (!demoDashboard) {
      if (pending) return;
      setPending(true);
      try {
        const { data } = await api<ApiUser>('/auth/login', { method: 'POST', body: JSON.stringify({ email: accountEmail, password: accountPassword }) });
        if (data.role === "customer") throw new Error("Dashboard access required.");
        prepareDashboard(data);
        navigate(`/${data.role}/dashboard`);
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Sign in failed');
      } finally {
        setPending(false);
      }
      return;
    }
    const session = signInToDemo(accountEmail, accountPassword);
    if (!session) {
      setError("That email and password do not match a Sonasathi demo account.");
      return;
    }
    navigate(session.dashboard);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    login(email, password);
  }

  return (
    <main className="min-h-screen bg-[#f7f5f1] text-[#231f1a]">
      <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden overflow-hidden bg-[#201b16] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
          <div className="absolute -right-24 top-1/4 h-96 w-96 rounded-full border border-[#d8b675]/20" />
          <div className="absolute -right-8 top-[30%] h-64 w-64 rounded-full border border-[#d8b675]/25" />
          <div className="relative">
            <img src="/brand/sonasathi-logo.png" alt="Sonasathi" width={183} height={74} fetchPriority="high" className="h-auto w-[183px] max-w-full rounded-md" />
            <p className="mt-2 text-xs text-white/60">Jewellery business hub</p>
          </div>
          <div className="relative max-w-xl py-16">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.28em] text-[#d8b675]">Welcome back</p>
            <h1 className="text-4xl font-semibold leading-tight xl:text-5xl">Every detail of your jewellery business, in one place.</h1>
            <p className="mt-5 max-w-md text-sm leading-7 text-white/65">Sign in to manage your shop and keep your product catalogue up to date.</p>
          </div>
          <p className="relative text-xs text-white/45">{demoDashboard ? 'Local demo: data stays in this browser profile.' : 'Secure account access for your jewellery business.'}</p>
        </section>

        <section className="flex items-center justify-center px-5 py-12 sm:px-10">
          <div className="w-full max-w-md">
            <div className="mb-9 lg:hidden">
              <img src="/brand/sonasathi-logo.png" alt="Sonasathi" width={183} height={74} fetchPriority="high" className="mb-3 h-auto w-[183px] max-w-full rounded-md" />
              <p className="mt-1 text-xs text-gray-500">Jewellery business hub</p>
            </div>
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9a773e]">Account access</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight">Sign in</h2>
              <p className="mt-2 text-sm text-gray-600">Use your authorized account to continue to Sonasathi.</p>
            </div>

            {clerkEnabled ? <StaffSignIn /> : requiresClerk ? <p role="alert">Staff sign-in requires Clerk. Ask the administrator to configure the Clerk publishable key for this panel.</p> : <form onSubmit={submit} className="space-y-5 rounded-2xl border border-black/5 bg-white p-6 shadow-[0_18px_50px_-35px_rgba(35,31,26,0.45)] sm:p-8">
              <label className="block text-sm font-medium text-gray-800">
                Email address
                <input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="mt-2 block w-full rounded-lg border border-gray-300 px-3.5 py-3 font-normal outline-none transition focus:border-[#9a773e] focus:ring-2 focus:ring-[#d8b675]/30" />
              </label>
              <label className="block text-sm font-medium text-gray-800">
                Password
                <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" className="mt-2 block w-full rounded-lg border border-gray-300 px-3.5 py-3 font-normal outline-none transition focus:border-[#9a773e] focus:ring-2 focus:ring-[#d8b675]/30" />
              </label>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <div className="relative">
                <button disabled={pending} className="w-full rounded-lg bg-[#201b16] px-4 py-3 font-medium text-white transition hover:bg-[#393026] disabled:cursor-wait">
                  {pending ? 'Signing in…' : 'Sign in'}
                </button>
                {pending && <div className="absolute inset-x-0 top-full mt-2"><SignInProgress /></div>}
              </div>

              {demoDashboard && <>
              <div className="flex items-center gap-3 py-1 text-[11px] uppercase tracking-[0.16em] text-gray-400">
                <span className="h-px flex-1 bg-gray-200" />quick demo access<span className="h-px flex-1 bg-gray-200" />
              </div>
              <div className="grid gap-2">
                {(demoDashboard ? DEMO_ACCOUNTS : []).map((account) => (
                  <button key={account.id} type="button" onClick={() => { const session = signInDemoAccount(account.id); if (session) navigate(session.dashboard); else setError("This jeweller account is inactive."); }} className="flex items-center justify-between rounded-lg border border-gray-200 px-3.5 py-3 text-left text-sm transition hover:border-[#c4a66d] hover:bg-[#fbf8f1]">
                    <span className="font-medium text-gray-800">{account.name}</span>
                    <span className="text-xs text-gray-500">{account.role === "admin" ? "Admin" : "Jeweller"} →</span>
                  </button>
                ))}
              </div>
              <p className="text-center text-[11px] leading-5 text-gray-500">Demo sign-in only. This local browser flow is not production authentication.</p>
              </>}
              {!demoDashboard && <p className="text-center text-[11px] leading-5 text-gray-500">Use the email address and password for your administrator account.</p>}
            </form>}
          </div>
        </section>
      </div>
    </main>
  );
}
