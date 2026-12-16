import { Navigate } from 'react-router-dom';
import { demoDashboard } from '../../src/services/dashboardMode';

import { lazy, useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from "react-router-dom";
import { api, ApiError, type ApiUser } from '../../src/services/api';
import { clerkEnabled, requiresClerk, usesInvitations } from '../../src/services/auth';

const SignIn = lazy(() => import('@clerk/react').then(module => ({ default: module.SignIn })));
const SignOutButton = lazy(() => import('@clerk/react').then(module => ({ default: module.SignOutButton })));

type Product = { id: string; jewellerId: string; name: string; category: string; actualPrice: number; status: string };
type Visit = { id: string; customerName: string; mobile: string; date: string; time: string; status: string };
const field = 'block w-full rounded-lg border border-gray-300 bg-white px-3 py-2';
const button = 'rounded-lg bg-[#201b16] px-4 py-2 text-white disabled:opacity-50';

function LegacyManagePage() {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const reload = useCallback(async () => {
    const current = (await api<ApiUser>('/auth/me')).data;
    if (current.role === 'customer') throw new ApiError('Use a jeweller or admin account to manage the catalogue.', 403);
    setUser(current);
    const [catalogue, appointments, accounts] = await Promise.all([
      api<Product[]>(`/manage/products?page=${page}`), api<Visit[]>('/manage/visits?limit=100'),
      current.role === 'admin' ? api<ApiUser[]>('/manage/users?limit=100') : Promise.resolve({ data: [] as ApiUser[] }),
    ]);
    setProducts(catalogue.data); setTotal(catalogue.pagination?.total || 0); setVisits(appointments.data); setUsers(accounts.data);
  }, [page]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => { void reload().catch(error => { if (active && (!(error instanceof ApiError) || error.status !== 401)) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [reload]);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true); setMessage('');
    try { await action(); await reload(); setMessage(success); }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) { setUser(null); setProducts([]); setVisits([]); setUsers([]); }
      setMessage(error instanceof Error ? error.message : 'Request failed');
    } finally { setBusy(false); }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run(() => api('/auth/login', { method: 'POST', body: JSON.stringify({ email: data.get('email'), password: data.get('password') }) }), 'Signed in');
  }

  function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      await api('/manage/products', { method: 'POST', body: JSON.stringify({ name: data.get('name'), category: data.get('category'), actualPrice: Number(data.get('actualPrice')), status: 'draft', ...(user?.role === 'admin' ? { jewellerId: data.get('jewellerId') } : {}) }) });
      form.reset();
    }, 'Product saved as draft');
  }

  if (loading) return <main className="p-8">Connecting to Sonasathi…</main>;
  return <main className="min-h-screen bg-[#f7f5f1] p-5 text-gray-900 sm:p-10">
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm text-[#9a773e]">SONASATHI</p><h1 className="text-3xl font-semibold">Catalogue management</h1><p className="mt-2 text-sm text-gray-600">{user ? `${user.name} · ${user.role}` : 'Sign in with your backend account.'}</p></div>{user && (clerkEnabled ? <SignOutButton redirectUrl="/"><button className={button}>Sign out</button></SignOutButton> : <button className={button} disabled={busy} onClick={async () => {
        setBusy(true);
        try { await api('/auth/logout', { method: 'POST' }); setUser(null); setProducts([]); setVisits([]); setUsers([]); setMessage('Signed out'); }
        catch (error) { setMessage(error instanceof Error ? error.message : 'Sign out failed'); }
        finally { setBusy(false); }
      }}>Sign out</button>)}</header>
      {message && <p role="status" className="rounded-lg border border-[#d8b675] bg-white p-4">{message}</p>}
      {!user ? (clerkEnabled ? <SignIn routing="hash" fallbackRedirectUrl="/manage" /> : requiresClerk ? <p role="alert">Staff sign-in requires Clerk. Ask the administrator to configure the Clerk publishable key for this panel.</p> : <form onSubmit={login} className="max-w-md space-y-4 rounded-xl bg-white p-6 shadow-sm"><label className="block">Email<input name="email" type="email" required autoComplete="username" className={field} /></label><label className="block">Password<input name="password" type="password" required autoComplete="current-password" className={field} /></label><button className={button} disabled={busy}>Sign in</button><p className="text-sm text-gray-500">An administrator creates jeweller accounts. Demo credentials do not grant API access.</p><Link to="/" className="text-sm underline">Open the local demo</Link></form>) : <>
        {user.role === 'admin' && <section className="rounded-xl bg-white p-6 shadow-sm"><h2 className="mb-4 text-xl font-semibold">Create a jeweller account</h2><form className="grid gap-3 sm:grid-cols-4" onSubmit={event => {
          event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
          void run(async () => { await api('/manage/jewellers', { method: 'POST', body: JSON.stringify(Object.fromEntries(data)) }); form.reset(); }, 'Jeweller account created');
        }}><input className={field} name="name" aria-label="Jeweller name" placeholder="Name" required /><input className={field} name="email" type="email" aria-label="Jeweller email" placeholder="Email" required />{!usesInvitations && <input className={field} name="password" type="password" aria-label="Initial password" placeholder="Initial password" minLength={8} maxLength={128} autoComplete="new-password" required />}<button className={button} disabled={busy}>Create account</button></form></section>}
        <section className="rounded-xl bg-white p-6 shadow-sm"><h2 className="mb-4 text-xl font-semibold">Shop profile</h2><p className="mb-3 text-sm text-gray-600">An active shop profile is required for published products to appear publicly. Saving replaces the profile fields.</p><form className="grid gap-3 sm:grid-cols-3" onSubmit={event => {
          event.preventDefault(); const data = new FormData(event.currentTarget); const jewellerId = user.role === 'admin' ? data.get('jewellerId') : user.id; data.delete('jewellerId');
          void run(() => api(`/manage/shops/${jewellerId}`, { method: 'PUT', body: JSON.stringify(Object.fromEntries(data)) }), 'Shop profile saved');
        }}>{user.role === 'admin' && <select className={field} name="jewellerId" aria-label="Shop owner" required><option value="">Choose jeweller</option>{users.filter(u => u.role === 'jeweller').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}{['shopName', 'slug', 'city', 'address', 'phone'].map(name => <input key={name} name={name} aria-label={name} placeholder={name} required className={field} />)}<button className={button} disabled={busy}>Save shop</button></form></section>
        <section className="rounded-xl bg-white p-6 shadow-sm"><h2 className="mb-4 text-xl font-semibold">Add a product</h2><form className="grid gap-3 sm:grid-cols-4" onSubmit={createProduct}><input className={field} name="name" aria-label="Product name" placeholder="Product name" required /><input className={field} name="category" aria-label="Category" placeholder="Category" required /><input className={field} name="actualPrice" type="number" min="0" step="0.01" aria-label="Price in INR" placeholder="Price in INR" required />{user.role === 'admin' && <select className={field} name="jewellerId" aria-label="Product owner" required><option value="">Choose jeweller</option>{users.filter(u => u.role === 'jeweller' && u.status === 'active').map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}<button className={button} disabled={busy}>Save draft</button></form></section>
        <section className="overflow-x-auto rounded-xl bg-white p-6 shadow-sm"><h2 className="mb-4 text-xl font-semibold">Products ({total})</h2><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Product</th><th className="p-2">Category</th><th className="p-2">Price</th><th className="p-2">Visibility</th></tr></thead><tbody>{products.map(product => <tr key={product.id} className="border-t border-gray-100"><td className="p-2">{product.name}</td><td className="p-2">{product.category}</td><td className="p-2">₹{product.actualPrice.toLocaleString('en-IN')}</td><td className="p-2"><select aria-label={`Visibility for ${product.name}`} className={field} disabled={busy} value={product.status} onChange={event => void run(() => api(`/manage/products/${product.id}`, { method: 'PATCH', body: JSON.stringify({ status: event.target.value }) }), 'Visibility updated')}>{['draft', 'published', 'unpublished'].map(status => <option key={status}>{status}</option>)}</select></td></tr>)}</tbody></table>{!products.length && <p className="py-4 text-gray-500">No products yet.</p>}<div className="mt-4 flex items-center gap-4"><button disabled={page === 1 || busy} className={button} onClick={() => setPage(p => p - 1)}>Previous</button><span>Page {page}</span><button disabled={page * 20 >= total || busy} className={button} onClick={() => setPage(p => p + 1)}>Next</button></div></section>
        <section className="overflow-x-auto rounded-xl bg-white p-6 shadow-sm"><h2 className="mb-4 text-xl font-semibold">Latest visit requests (up to 100)</h2>{!visits.length && <p className="text-gray-500">No visit requests yet.</p>}{visits.map(visit => <div key={visit.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 py-3"><div><p>{visit.customerName} · {visit.mobile}</p><p className="text-sm text-gray-500">{visit.date} at {visit.time}</p></div><select className={field + ' sm:max-w-48'} aria-label={`Status for ${visit.customerName}`} disabled={busy} value={visit.status} onChange={event => void run(() => api(`/manage/visits/${visit.id}`, { method: 'PATCH', body: JSON.stringify({ status: event.target.value }) }), 'Visit updated')}>{['New', 'Contacted', 'Confirmed', 'Visited', 'Completed', 'Cancelled'].map(status => <option key={status}>{status}</option>)}</select></div>)}</section>
      </>}
    </div>
  </main>;
}

export default function ManagePage() { return demoDashboard ? <LegacyManagePage /> : <Navigate to="/" replace />; }
