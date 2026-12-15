import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { ActionButton, EmptyState, Modal, Panel, Table, type FormValues } from './SharedUI';

type Region = { id: string; name: string; code: string; kind: 'state' | 'unionTerritory'; active: boolean };
type City = { id: string; stateId: string; name: string; active: boolean; location?: { coordinates: number[] } };
export default function LocationsPage() {
  const [states, setStates] = useState<Region[]>([]), [cities, setCities] = useState<City[]>([]);
  const [stateId, setStateId] = useState('');
  const [editingState, setEditingState] = useState<Region | null | false>(false);
  const [editingCity, setEditingCity] = useState<City | null | false>(false);
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const loadStates = useCallback(async (signal?: AbortSignal) => {
    const result = await api<Region[]>('/manage/locations/states', { signal });
    setStates(result.data); setStateId(previous => result.data.some(s => s.id === previous) ? previous : result.data[0]?.id || '');
  }, []);
  useEffect(() => { const abort = new AbortController(); const timer = window.setTimeout(() => { void loadStates(abort.signal).catch(e => { if (!abort.signal.aborted) setError(e.message); }); }, 0); return () => { window.clearTimeout(timer); abort.abort(); }; }, [loadStates]);
  useEffect(() => {
    if (!stateId) return;
    const abort = new AbortController();
    void api<City[]>(`/manage/locations/cities?stateId=${stateId}`, { signal: abort.signal }).then(result => setCities(result.data)).catch(e => { if (!abort.signal.aborted) setError(e.message); });
    return () => abort.abort();
  }, [stateId]);
  async function refresh() { await loadStates(); if (stateId) setCities((await api<City[]>(`/manage/locations/cities?stateId=${stateId}`)).data); }
  async function importDefaults() {
    setBusy(true); setError('');
    try { const result = await api<{ statesAdded: number; citiesAdded: number }>('/manage/locations/import-india', { method: 'POST' }); await refresh(); setMessage(`Added ${result.data.statesAdded} regions and ${result.data.citiesAdded} cities. Existing entries were preserved.`); }
    catch (e) { setError(e instanceof Error ? e.message : 'Import failed.'); } finally { setBusy(false); }
  }
  async function remove(kind: 'states' | 'cities', item: Region | City) {
    if (!window.confirm(`Delete ${item.name}? Locations used by shops cannot be deleted.`)) return;
    setError('');
    try { await api(`/manage/locations/${kind}/${item.id}`, { method: 'DELETE' }); await refresh(); setMessage(`${item.name} deleted.`); }
    catch (e) { setError(e instanceof Error ? e.message : 'Delete failed.'); }
  }
  async function saveState(values: FormValues) {
    await api(`/manage/locations/states${editingState ? `/${editingState.id}` : ''}`, { method: editingState ? 'PUT' : 'POST', body: JSON.stringify({ name: values.name, code: values.code, kind: values.kind, active: values.active === 'true' }) });
    await refresh(); setMessage('State saved.');
  }
  async function saveCity(values: FormValues) {
    const hasCoordinates = String(values.latitude ?? '') !== '' || String(values.longitude ?? '') !== '';
    if (hasCoordinates && (String(values.latitude ?? '') === '' || String(values.longitude ?? '') === '')) throw new Error('Provide both latitude and longitude.');
    await api(`/manage/locations/cities${editingCity ? `/${editingCity.id}` : ''}`, { method: editingCity ? 'PUT' : 'POST', body: JSON.stringify({ stateId: values.stateId, name: values.name, active: values.active === 'true', ...(hasCoordinates ? { latitude: Number(values.latitude), longitude: Number(values.longitude) } : {}) }) });
    await refresh(); setMessage('City saved.');
  }
  const activeField = { key: 'active', label: 'Visible in storefront', type: 'select' as const, options: [{ label: 'Yes', value: 'true' }, { label: 'No', value: 'false' }] };
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-semibold">States & Cities</h1><p className="mt-2 text-sm text-slate-500">Super Admin only. Manage the locations customers can explore. City coordinates are approximate centres for nearby matching.</p></div>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="rounded bg-green-50 p-3 text-sm text-green-800">{message}</p>}
    <Panel title="Location directory" description="Import all 28 states, 8 union territories and 78 representative cities without overwriting existing entries." action={<ActionButton disabled={busy} onClick={() => void importDefaults()}>{busy ? 'Importing…' : 'Import India locations'}</ActionButton>}>
      <p className="text-sm">{states.filter(s => s.kind === 'state').length} states · {states.filter(s => s.kind === 'unionTerritory').length} union territories</p>
    </Panel>
    <Panel title="States & Union territories" action={<ActionButton onClick={() => setEditingState(null)}>Add state</ActionButton>}>
      {states.length ? <Table headings={['Name', 'Code', 'Type', 'Visible', 'Actions']}>{states.map(region => <tr key={region.id}><td className="p-3">{region.name}</td><td className="p-3">{region.code}</td><td className="p-3">{region.kind === 'state' ? 'State' : 'Union territory'}</td><td className="p-3">{region.active ? 'Yes' : 'No'}</td><td className="p-3"><ActionButton variant="quiet" onClick={() => setEditingState(region)}>Edit {region.name}</ActionButton><ActionButton variant="danger" onClick={() => void remove('states', region)}>Delete {region.name}</ActionButton></td></tr>)}</Table> : <EmptyState message="Import India locations or add your first state." />}
    </Panel>
    <Panel title="Cities" action={<ActionButton disabled={!stateId} onClick={() => setEditingCity(null)}>Add city</ActionButton>}>
      <label className="mb-4 block text-sm">State / Union territory<select aria-label="City state" value={stateId} onChange={e => { setCities([]); setStateId(e.target.value); }} className="ml-3 max-w-full rounded border p-2">{states.map(region => <option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
      {stateId && cities.length ? <Table headings={['City', 'Latitude', 'Longitude', 'Visible', 'Actions']}>{cities.map(city => <tr key={city.id}><td className="p-3">{city.name}</td><td className="p-3">{city.location?.coordinates[1] ?? 'Not set'}</td><td className="p-3">{city.location?.coordinates[0] ?? 'Not set'}</td><td className="p-3">{city.active ? 'Yes' : 'No'}</td><td className="p-3"><ActionButton variant="quiet" onClick={() => setEditingCity(city)}>Edit {city.name}</ActionButton><ActionButton variant="danger" onClick={() => void remove('cities', city)}>Delete {city.name}</ActionButton></td></tr>)}</Table> : <EmptyState message="No cities in this state yet." />}
    </Panel>
    {editingState !== false && <Modal title={editingState ? 'Edit state' : 'Add state'} initial={{ name: editingState?.name || '', code: editingState?.code || '', kind: editingState?.kind || 'state', active: String(editingState?.active ?? true) }} fields={[{ key: 'name', label: 'State name', required: true }, { key: 'code', label: 'Unique code', required: true, placeholder: 'e.g. west-bengal' }, { key: 'kind', label: 'Region type', type: 'select', options: [{ label: 'State', value: 'state' }, { label: 'Union territory', value: 'unionTerritory' }] }, activeField]} onClose={() => setEditingState(false)} onSave={saveState} />}
    {editingCity !== false && <Modal title={editingCity ? 'Edit city' : 'Add city'} initial={{ name: editingCity?.name || '', stateId: editingCity?.stateId || stateId, active: String(editingCity?.active ?? true), latitude: editingCity?.location?.coordinates[1] ?? '', longitude: editingCity?.location?.coordinates[0] ?? '' }} fields={[{ key: 'name', label: 'City name', required: true }, { key: 'stateId', label: 'State', type: 'select', options: states.map(s => ({ label: s.name, value: s.id })) }, { key: 'latitude', label: 'Latitude', type: 'number', step: 'any' }, { key: 'longitude', label: 'Longitude', type: 'number', step: 'any' }, activeField]} onClose={() => setEditingCity(false)} onSave={saveCity} />}
  </div>;
}
