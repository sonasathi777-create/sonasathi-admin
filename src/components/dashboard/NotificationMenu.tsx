import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { api } from '../../services/api';
import { demoDashboard } from '../../services/dashboardMode';

type Notice = { id: string; type: string; readAt?: string; createdAt: string; data?: { productName?: string; status?: string } };
export default function NotificationMenu() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notice[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (demoDashboard) return;
    const controller = new AbortController();
    const refresh = () => { void api<Notice[]>('/users/me/notifications?limit=50', { signal: controller.signal }).then(result => { setItems(result.data); setError(''); }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Notifications could not be loaded.'); }); };
    refresh(); const timer = window.setInterval(refresh, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);
  const unread = items.filter(item => !item.readAt).length;
  async function read(item: Notice) {
    try { await api(`/users/me/notifications/${item.id}`, { method: 'PATCH' }); setItems(current => current.map(value => value.id === item.id ? { ...value, readAt: new Date().toISOString() } : value)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Notification could not be updated.'); }
  }
  return <div className="relative">
    <button aria-label={`${unread} unread notifications`} aria-expanded={open} onClick={() => setOpen(value => !value)} className="relative rounded-full p-2 text-slate-500 hover:bg-gray-100"><Bell size={18} />{unread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#c49d4b]" />}</button>
    {open && <section aria-label="Notifications" className="absolute right-0 top-11 max-h-96 w-72 overflow-auto rounded-xl border border-gray-200 bg-white p-4 shadow-xl">
      <h2 className="font-semibold">Notifications</h2>
      {error && <p role="alert" className="my-2 text-sm text-red-700">{error}</p>}
      {!items.length && <p className="mt-3 text-sm text-slate-500">No notifications yet.</p>}
      {items.map(item => <article key={item.id} className="border-t border-gray-100 py-3 text-sm"><p>{item.type.replaceAll('.', ' ')}</p><p className="text-slate-500">{[item.data?.productName, item.data?.status].filter(Boolean).join(' ? ')}</p><time className="text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</time>{!item.readAt && <button onClick={() => void read(item)} className="mt-1 block text-xs underline">Mark as read</button>}</article>)}
    </section>}
  </div>;
}
