import { useState } from 'react';
import { api } from '../../services/api';
import { saveJewelleryImage } from '../../services/imageStorageService';
import { getDemoSession } from '../../services/demoSession';
import { Panel, ActionButton } from './SharedUI';
import type { Jeweller } from '../../services/dashboardDataService';

type Backup = { data?: { products?: Record<string, unknown>[] }; products?: Record<string, unknown>[]; images?: { productId: string; jewellerId: string; name: string; imageData: string }[] };
type Report = { sourceHash: string; validProducts: number; rejected: {legacyId: string; reason: string}[]; imageCount: number; publication: string };
export default function BrowserMigrationPanel({ jewellers }: { jewellers: Jeweller[] }) {
  const [backup, setBackup] = useState<Backup | null>(null), [source, setSource] = useState(''), [target, setTarget] = useState(''), [report, setReport] = useState<Report | null>(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const [payload, setPayload] = useState('');
  async function preview() {
    if (!backup) return;
    setBusy(true); setMessage(''); setReport(null);
    try {
      const products = (backup.data?.products || backup.products || []).filter(p => p.jewellerId === source).map(p => Object.fromEntries(Object.entries(p).filter(([key]) => !/password|token|secret|imageData/i.test(key))));
      const images = [];
      for (const image of backup.images || []) {
        if (image.jewellerId !== source || !image.imageData.startsWith('data:image/webp;base64,')) continue;
        const blob = await fetch(image.imageData).then(r => r.blob());
        const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))).map(b => b.toString(16).padStart(2,'0')).join('');
        images.push({ productId: image.productId, name: image.name, bytes: blob.size, sha256 });
      }
      const body = JSON.stringify({ sourceJewellerId: source, ...(getDemoSession()?.role === 'admin' ? { targetJewellerId: target } : {}), products, images });
      if (new TextEncoder().encode(body).length > 250000) throw new Error('Split the backup into smaller per-owner product batches before previewing.');
      const result = await api<Report>('/manage/migrations/browser-preview', { method: 'POST', body }); setPayload(body); setReport(result.data);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Preview failed'); } finally { setBusy(false); }
  }
  async function apply() {
    if (!report || !backup) return;
    setBusy(true); setMessage('');
    try {
      const result = await api<{ mapping: {sourceId:string;productId:string;jewellerId:string}[]; inserted:string[]; skipped:string[] }>('/manage/migrations/browser-apply', { method: 'POST', headers: { 'X-Approved-Preview': report.sourceHash }, body: payload });
      let uploaded = 0;
      for (const image of backup.images || []) {
        const mapped = result.data.mapping.find(m => m.sourceId === image.productId);
        if (!mapped || image.jewellerId !== source || !image.imageData.startsWith('data:image/webp;base64,')) continue;
        const blob = await fetch(image.imageData).then(r => r.blob());
        await saveJewelleryImage({ productId: mapped.productId, jewellerId: mapped.jewellerId, blob, name: image.name }); uploaded++;
      }
      setMessage(`Imported ${result.data.inserted.length} demo drafts; preserved ${result.data.skipped.length} existing records; uploaded ${uploaded} images. Original browser backups were kept.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Import incomplete; inspect migration and media status before retrying'); } finally { setBusy(false); }
  }
  return <Panel title="Migrate a browser backup" description="Preview one source owner at a time. Passwords and account roles are never imported. Records remain demo drafts until reviewed."><input type="file" accept="application/json,.json" onChange={event => { const file = event.target.files?.[0]; setReport(null); if (!file) return; if (file.size > 25 * 1024 * 1024) { setMessage('Backup exceeds 25 MB; split it before importing.'); return; } void file.text().then(text => setBackup(JSON.parse(text))).catch(() => setMessage('Invalid JSON backup')); }} /><label className="mt-3 block text-sm">Source jeweller ID<input value={source} onChange={event => { setSource(event.target.value); setReport(null); }} className="block rounded border p-2" /></label>{getDemoSession()?.role === 'admin' && <label className="mt-3 block text-sm">Target jeweller<select value={target} onChange={event => { setTarget(event.target.value); setReport(null); }} className="block rounded border p-2"><option value="">Select an account</option>{jewellers.map(j => <option key={j.id} value={j.id}>{j.shop.shopName || j.name}</option>)}</select></label>}<div className="mt-4 flex gap-3"><ActionButton disabled={!backup || !source || busy} onClick={() => void preview()}>Preview import</ActionButton>{report && <ActionButton disabled={busy || !report.validProducts} onClick={() => void apply()}>Apply reviewed drafts and upload {report.imageCount} images</ActionButton>}</div>{report && <div className="mt-3 text-sm"><p>{report.validProducts} valid products; {report.rejected.length} rejected; {report.imageCount} source images.</p><p>{report.publication}</p>{report.rejected.map(r => <p key={r.legacyId}>{r.legacyId}: {r.reason}</p>)}</div>}{message && <p role="status" className="mt-3 text-sm">{message}</p>}</Panel>;
}
