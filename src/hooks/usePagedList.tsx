import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

const limit = 30;

export function MoreRows({ more, busy, error, load }: {
  more: boolean; busy: boolean; error?: string; load: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!button.current || busy || error || !more || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    }, { rootMargin: '250px' });
    observer.observe(button.current);
    return () => observer.disconnect();
  }, [busy, error, more, load]);
  if (!more && !error && !busy) return null;
  return <div className="py-3 text-center text-sm">
    {error && <p role="alert">{error}</p>}
    <button ref={button} type="button" className="rounded-lg border px-4 py-2" disabled={busy} onClick={load}>
      {busy ? 'Loading…' : error ? 'Retry' : 'Load more'}
    </button>
  </div>;
}

export function usePagedList<T extends { id: string }>(path: string | null) {
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(n => n + 1), []);
  const key = revision + ':' + path;
  const [result, setResult] = useState({ key, rows: [] as T[], total: 0, page: 0, error: '' });
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  if (result.key !== key) {
    setResult({ key, rows: [], total: 0, page: 0, error: '' });
    setPage(1);
  }

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const url = path + (path.includes('?') ? '&' : '?') + 'page=' + page + '&limit=' + limit;
        const { data, pagination } = await api<T[]>(url, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setResult(previous => {
          if (previous.key !== key) return previous;
          const byId = new Map(previous.rows.map(row => [row.id, row]));
          for (const row of data) byId.set(row.id, row);
          return { key, page, rows: [...byId.values()], total: pagination?.total ?? data.length, error: '' };
        });
      } catch (reason) {
        if (!controller.signal.aborted) setResult(previous => ({ ...previous, error: reason instanceof Error ? reason.message : 'Could not load records.' }));
      }
    }, page === 1 && path.includes('q=') ? 200 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [path, key, page, retry]);

  const busy = !!path && result.page !== page && !result.error;
  const load = () => {
    if (result.error) {
      setResult({ ...result, error: '' });
      setRetry(n => n + 1);
    } else if (!busy) setPage(result.page + 1);
  };
  return { rows: result.rows, total: result.total, reload, busy,
    footer: <MoreRows more={result.page * limit < result.total} busy={busy} error={result.error} load={load} /> };
}

export function useVisibleRows<T>(rows: T[]) {
  const [count, setCount] = useState(limit);
  return { visible: rows.slice(0, count), footer: <MoreRows more={rows.length > count} busy={false} load={() => setCount(n => n + limit)} /> };
}

export function listPath(path: string, search: string, status: string) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('q', search.trim());
  if (status !== 'all') params.set('status', status);
  if (path === 'visits') params.set('include', 'product');
  return '/manage/' + path + '?' + params;
}
