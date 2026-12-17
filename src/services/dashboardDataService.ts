import * as demo from './demoDashboardDataService';
import type { DemoData, Jeweller, ShopProfile, Product, Category, StoreVisit, VisitStatus, VisitingHours } from './demoDashboardDataService';
import { api, type ApiUser } from './api';
import { demoDashboard } from './dashboardMode';
import { refreshMediaInventory, registerCatalogueImages } from './imageStorageService';
import { usesInvitations } from './auth';
export type * from './demoDashboardDataService';
export { listJewelleryImages as getProductImages, saveJewelleryImage as saveProductImage, deleteJewelleryImage as deleteProductImage, updateJewelleryImages as updateProductImages, listJewelleryImages, getJewelleryImageUrl } from './imageStorageService';

let cache: DemoData | null = null;
let cacheAt = 0;
let pendingLoad: Promise<DemoData> | null = null;
export let currentDashboardUser: ApiUser | null = null;
let sequence = 0;
type ShopRecord = ShopProfile & { id: string; jewellerId: string; slug: string; logoUrl?: string; bannerUrl?: string };
export async function pages<T>(path: string, signal?: AbortSignal) {
  const values: T[] = [];
  for (let page = 1; ; page++) {
    const response = await api<T[]>(`${path}${path.includes('?') ? '&' : '?'}page=${page}&limit=100`, { signal });
    values.push(...response.data);
    if (!response.pagination || values.length >= response.pagination.total || !response.data.length) return values;
  }
}
let signedInUser: ApiUser | null = null;
export function prepareDashboard(user: ApiUser) {
  clearDashboardData();
  signedInUser = user;
}
export async function openDashboard() {
  const user = signedInUser;
  signedInUser = null;
  currentDashboardUser = user ?? (await api<ApiUser>('/auth/me')).data;
  if (currentDashboardUser.role === 'jeweller') await loadDashboardData();
}

export type AdminSummary = { products: number; visits: number; images: number; jewellers: number; productsByJeweller: Record<string, number> };
export async function adminSummary() {
  const { data } = await api<AdminSummary>('/manage/dashboard');
  if (!data.productsByJeweller) throw new Error('Admin totals require the updated dashboard API.');
  return data;
}

export type OwnerProfile = ApiUser & { shops: ShopRecord[] };
export function fromProfile(profile: OwnerProfile) {
  return mapJewellers([profile], profile.shops)[0];
}
function mapJewellers(users: ApiUser[], shops: ShopRecord[]) {
  const byOwner = new Map<string, ShopRecord[]>();
  for (const shop of shops) {
    const group = byOwner.get(shop.jewellerId) ?? [];
    group.push(shop);
    byOwner.set(shop.jewellerId, group);
  }
  const jewellers: Jeweller[] = users.filter(u => u.role === 'jeweller').map(u => {
    const branches = byOwner.get(u.id) ?? [];
    const shop = branches[0];
    return { shops: branches.map(s => ({ ...s, logoData: s.logoUrl, bannerData: s.bannerUrl })), profileImage: ('profileImage' in u ? String(u.profileImage || '') : ''), isDemo: ('isDemo' in u ? Boolean(u.isDemo) : false), id: u.id, name: u.name, email: u.email, provisioningStatus: u.provisioningStatus, phone: ('phone' in u ? String(u.phone || '') : ''), status: u.status, createdAt: ('createdAt' in u ? String(u.createdAt) : ''), shop: shop ? { ...shop, logoData: shop.logoUrl, bannerData: shop.bannerUrl } : { shopName: '', ownerName: u.name, address: '', city: '', pin: '', phone: '', whatsapp: '', email: u.email, description: '' } };
  });
  return jewellers;
}

export async function loadAccounts() {
  if (demoDashboard) {
    const { jewellers, products } = demo.getDashboardData();
    const counts: Record<string, number> = {};
    for (const product of products) counts[product.jewellerId] = (counts[product.jewellerId] ?? 0) + 1;
    return { jewellers, counts };
  }
  const [profiles, summary] = await Promise.all([
    pages<OwnerProfile>('/manage/users?role=jeweller&include=shops'), adminSummary(),
  ]);
  return { jewellers: profiles.map(fromProfile), counts: summary.productsByJeweller };
}

export type Section = 'shops' | 'products' | 'images' | 'visits' | 'categories' | 'gold' | 'hours' | 'settings' | 'all';

export async function fetchDashboardData(section: Section = 'all', signal?: AbortSignal) {
  const full = section === 'all';
  const owners = section !== 'categories' && section !== 'settings' && !(section === 'shops' && currentDashboardUser?.role === 'admin');
  const gold = full || section === 'gold' || section === 'products';
  const hoursNeeded = full || section === 'hours';
  const categoriesNeeded = full || ['products', 'categories', 'shops'].includes(section);
  const rates = full || section === 'gold';
  const request = <T>(path: string) => api<T>(path, { signal });
  const collect = <T>(path: string) => pages<T>(path, signal);
  if (demoDashboard) return demo.getDashboardData();
  const version = ++sequence;
  const user = currentDashboardUser ?? (await request<ApiUser>('/auth/me')).data;
  if (user.role === 'customer') throw new Error('An administrator or jeweller account is required.');
  signal?.throwIfAborted();
  currentDashboardUser = user;
  const joined = owners && !full && user.role === 'admin';
  const [users, separateShops, products, visits, categories, reference, overrides, settings, schedules, hours, holidaysResponse] = await Promise.all([
    joined ? collect<OwnerProfile>('/manage/users?role=jeweller&include=shops') :
    owners && user.role === 'admin' ? collect<ApiUser & { phone?: string; createdAt?: string }>('/manage/users?role=jeweller') : Promise.resolve([user]),
    owners && !joined ? collect<ShopRecord>('/manage/shops') : [],
    full ? collect<Product>('/manage/products') : [],
    full ? collect<StoreVisit>('/manage/visits') : [],
    categoriesNeeded ? collect<Category>(section === 'categories' ? '/manage/categories?include=counts' : '/manage/categories') : [],
    gold ? request<{ ratePaise: number; purity: string; source: string; providerAt: string; retrievedAt: string } | null>('/manage/gold-rates') : { data: null },
    gold ? collect<{ id: string; jewellerId: string; purity: string; ratePaise: number; startsAt: string; expiresAt: string; status: string }>(section === 'products' ? '/manage/gold-rates/overrides?active=true' : '/manage/gold-rates/overrides') : [],
    full || section === 'settings' ? request<Partial<DemoData['settings']>>('/manage/settings') : { data: {} },
    rates && user.role === 'admin' ? request<{ times: string[] } | null>('/manage/gold-rates/schedules') : Promise.resolve({ data: null }),
    hoursNeeded ? request<(VisitingHours & { shopId: string })[] | (VisitingHours & { shopId: string }) | null>('/manage/visiting-hours') : { data: null },
    hoursNeeded ? request<{ shopId: string; localDate: string; label?: string; closed: boolean; intervals: {open: string; close: string}[] }[]>('/manage/holiday-exceptions') : { data: [] },
  ]);
  const shops = joined ? (users as OwnerProfile[]).flatMap(owner => owner.shops) : separateShops;
  const jewellers = mapJewellers(users, shops);
  const rate = reference.data;
  const hoursList = Array.isArray(hours.data) ? hours.data : hours.data ? [hours.data] : [];
  const allHolidays = holidaysResponse.data;
  const visitingHours = hoursList.map(h => {
    const holidays = allHolidays.filter(e => e.shopId === h.shopId);
    return { ...h, holidays: holidays.filter(e => e.closed).map(e => e.localDate), specialDates: holidays.map(e => ({ date: e.localDate, label: e.label || '', closed: e.closed, intervals: e.intervals })) };
  });
  const next: DemoData = { version: 1, shops: shops.map(s => ({ ...s, logoData: s.logoUrl, bannerData: s.bannerUrl })), jewellers, products, visits, categories,
    visitingHours, activity: [], settings: { currency: 'INR', timezone: 'Asia/Kolkata', compactTables: false, notifications: true, ...settings.data },
    gold: { referenceRate24k: rate ? rate.ratePaise / 100 : 0, referencePurityKarat: rate ? Number(rate.purity.replace('K', '')) : 24, source: rate?.source || 'No gold quotation available', lastFetchedAt: rate?.retrievedAt || '', sourceTimestamp: rate?.providerAt || '', currency: 'INR', unit: 'g', fetchTimes: [schedules.data?.times[0] || '', schedules.data?.times[1] || ''], history: [], overrides: overrides.map(o => ({ id: o.id, jewellerId: o.jewellerId, purity: o.purity, rate24k: o.ratePaise / 100, updatedAt: o.startsAt, expiresAt: o.expiresAt, status: o.status === 'active' && new Date(o.expiresAt).getTime() > Date.now() ? 'active' : 'expired' })) },
  };
  if (full && user.role === 'admin') {
    const history = await collect<{id:string;ratePaise?:number;source?:string;status:string;createdAt:string;providerAt?:string;lastError?:string}>('/manage/gold-rates/history');
    next.gold.history = history.map(run => ({id:run.id,rate24k:run.ratePaise === undefined ? null : run.ratePaise/100,source:run.source || 'Gold rate worker',success:run.status === 'succeeded',message:run.lastError || run.status,fetchedAt:run.createdAt,sourceTimestamp:run.providerAt}));
  }
  if (full) { await refreshMediaInventory(); registerCatalogueImages(products); }
  signal?.throwIfAborted();
  if (full && version === sequence) { cache = next; cacheAt = Date.now(); }
  return next;
}
export async function loadDashboardData(force = false): Promise<DemoData> {
  if (demoDashboard) return demo.getDashboardData();
  if (pendingLoad) { const result = await pendingLoad; if (!force) return result; }
  if (cache && !force && Date.now() - cacheAt < 2000) return cache;
  const request = fetchDashboardData();
  pendingLoad = request;
  try { return await request; } finally { if (pendingLoad === request) pendingLoad = null; }
}
export function getDashboardData() { if (demoDashboard) return demo.getDashboardData(); if (!cache) throw new Error('Dashboard data is still loading.'); return cache; }
async function changed<T>(action: Promise<T>) {
  try { return await action; } finally { cacheAt = 0; }
}
export const getJewellers = () => getDashboardData().jewellers;
export const getProducts = () => getDashboardData().products;
export const getCategories = () => getDashboardData().categories;
export const getStoreVisits = () => getDashboardData().visits;
export const getVisitingHours = () => getDashboardData().visitingHours;
export const getGoldRates = () => getDashboardData().gold;
const mongoId = (value: string) => /^[a-f\d]{24}$/i.test(value);
export async function saveJeweller(record: Jeweller, original?: Jeweller) {
  if (demoDashboard) return demo.saveJeweller(record);
  if (mongoId(record.id)) {
    if (original?.email !== record.email) throw new Error('Change verified identity email through Clerk; account email cannot be reassigned here.');
    cacheAt = 0;
    return api(`/manage/users/${record.id}`, { method: 'PATCH', body: JSON.stringify({ status: record.status, name: record.name, phone: record.phone }) });
  }
  cacheAt = 0;
  const created = await api<{ id: string }>('/manage/jewellers', { method: 'POST', body: JSON.stringify({ name: record.name, email: record.email, ...(usesInvitations ? { phone: record.phone } : { password: record.password }) }) });
  if (record.shop.shopName && record.shop.city) await writeShopProfile(created.data.id, record.shop);
  return created;
}
export async function saveShopProfile(jewellerId: string, shop: ShopProfile) {
  if (demoDashboard) return demo.saveShopProfile(jewellerId, shop);
  return changed(writeShopProfile(jewellerId, shop));
}
async function writeShopProfile(jewellerId: string, shop: ShopProfile) {
  const existing = shop.id ? shop : undefined;
  const body = { shopName: shop.shopName, slug: existing?.slug || `${shop.shopName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${jewellerId.slice(-6)}`, ownerName: shop.ownerName, address: shop.address, city: shop.city, state: shop.state || '', pin: shop.pin, phone: shop.phone, whatsapp: shop.whatsapp, ...(shop.email ? { email: shop.email } : {}), description: shop.description, status: shop.status, productCategories: shop.productCategories };
  const saved = await api<{ id: string }>(shop.id ? `/manage/shops/by-id/${shop.id}` : '/manage/shops', { method: shop.id ? 'PATCH' : 'POST', body: JSON.stringify({ ...body, ...(!shop.id && currentDashboardUser?.role === 'admin' ? { jewellerId } : {}) }) });
  for (const [value, kind] of [[shop.logoData, 'shopLogo'], [shop.bannerData, 'shopCover']]) {
    if (!value?.startsWith('data:image/')) continue;
    const blob = await fetch(value).then(response => response.blob()), form = new FormData();
    form.append('images', blob, `branding.${blob.type.split('/')[1] === 'jpeg' ? 'jpg' : blob.type.split('/')[1]}`);
    await api(`/manage/media/upload?kind=${kind}&targetId=${saved.data.id}`, { method: 'POST', body: form });
  }
  return saved;
}
export async function saveProduct(product: Product) {
  if (demoDashboard) { demo.saveProduct(product); return product; }
  const fields = ['shopId','name','category','purity','metal','weight','actualPrice','offerAmount','status','description','huid','huid2','netGoldWeight','grossWeight','stoneName','stoneDetails','stoneCharges','fixedDiscount','makingChargePercentage','makingChargeDiscountPercentage','breakdownDiscount','gstPercentage','pricingMode','productAttributes'];
  const body: Record<string, unknown> = Object.fromEntries(fields.filter(k => product[k as keyof Product] !== undefined).map(k => [k, product[k as keyof Product]]));
  if (product.pricingMode === 'breakdown') body.taxConfig = { enabled: true, percentage: product.gstPercentage, estimated: true, label: 'Jeweller configured tax estimate' };
  if (!mongoId(product.id) && currentDashboardUser?.role === 'admin') body.jewellerId = product.jewellerId;
  const result = await changed(api<Product>(mongoId(product.id) ? `/manage/products/${product.id}` : '/manage/products', { method: mongoId(product.id) ? 'PATCH' : 'POST', body: JSON.stringify(body) }));
  return result.data;
}
export async function deleteProduct(id: string, owner: string) { if (demoDashboard) return demo.deleteProduct(id, owner); return changed(api(`/manage/products/${id}`, { method: 'DELETE' })); }
export async function saveCategory(category: Category) {
  if (demoDashboard) return demo.saveCategory(category);
  const { name, description, active } = category;
  return changed(api(mongoId(category.id) ? `/manage/categories/${category.id}` : '/manage/categories', { method: mongoId(category.id) ? 'PATCH' : 'POST', body: JSON.stringify({ name, description, active }) }));
}
export async function deleteCategory(id: string) { if (demoDashboard) return demo.deleteCategory(id); return changed(api(`/manage/categories/${id}`, { method: 'PATCH', body: JSON.stringify({ active: false }) })); }
export async function updateVisitStatus(id: string, status: VisitStatus) { if (demoDashboard) return demo.updateVisitStatus(id, status); return changed(api(`/manage/visits/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) })); }
export async function saveStoreVisit(visit: StoreVisit) {
  if (demoDashboard) return demo.saveStoreVisit(visit);
  return changed(api('/manage/visits', { method: 'POST', headers: { 'Idempotency-Key': visit.id }, body: JSON.stringify({ customerName: visit.customerName, mobile: visit.mobile, email: visit.email, productId: visit.productId, date: visit.date, time: visit.time, message: visit.message }) }));
}
export async function saveGoldRateOverride(owner: string, purityOrRate: string | number, customRate?: number) { if (demoDashboard) return demo.saveGoldRateOverride(owner, purityOrRate, customRate); return changed(api('/manage/gold-rates/overrides', { method: 'POST', body: JSON.stringify({ ...(currentDashboardUser?.role === 'admin' ? { jewellerId: owner } : {}), purity: typeof purityOrRate === 'string' ? purityOrRate : '24K', ratePerGram: typeof purityOrRate === 'number' ? purityOrRate : customRate }) })); }
export async function saveGoldFetchTimes(times: [string, string]) { if (demoDashboard) return demo.saveGoldFetchTimes(times); return changed(api('/manage/gold-rates/schedules', { method: 'PUT', body: JSON.stringify({ times, enabled: true }) })); }
export async function refreshServerGoldRate() { return changed(api('/manage/gold-rates/refresh', { method: 'POST' })); }
export function refreshGoldOverrideExpiry(at?: number) { return demoDashboard ? demo.refreshGoldOverrideExpiry(at) : false; }
export function getActiveGoldRateOverride(owner: string, purity: string, at = Date.now()) { return getGoldRates().overrides.find(o => o.jewellerId === owner && o.purity === purity && new Date(o.expiresAt).getTime() > at) || null; }
export async function saveReferenceGoldRate(rate: number, source?: string) { if (demoDashboard) return demo.saveReferenceGoldRate(rate, source); return changed(api('/manage/gold-rates/reference', { method: 'POST', body: JSON.stringify({ ratePerGram: rate, purity: '24K' }) })); }
export function recordGoldFetch(result: Parameters<typeof demo.recordGoldFetch>[0]) { if (demoDashboard) return demo.recordGoldFetch(result); throw new Error('Gold fetch history is managed by the backend.'); }
export async function saveVisitingHours(hours: VisitingHours) {
  if (demoDashboard) return demo.saveVisitingHours(hours);
  for (const field of ['slotDuration', 'capacity', 'leadTime', 'horizon', 'cancellationLeadTime'] as const) if (hours[field] === undefined) throw new Error('Configure the booking policy before saving live hours.');
  return changed((async () => {
    const { week, slotDuration, capacity, leadTime, horizon, cancellationLeadTime } = hours;
    await api('/manage/visiting-hours', { method: 'PUT', body: JSON.stringify({ shopId: hours.shopId, week: week.map(({ day, closed, intervals }) => ({ day, closed, intervals: closed ? [] : intervals.map(({ open, close }) => ({ open, close })) })), slotDuration, capacity, leadTime, horizon, cancellationLeadTime, ...(currentDashboardUser?.role === 'admin' ? { jewellerId: hours.jewellerId } : {}) }) });
    const existing = (await api<{id: string; localDate: string}[]>(`/manage/holiday-exceptions?${hours.shopId ? `shopId=${hours.shopId}` : `jewellerId=${hours.jewellerId}`}`)).data;
    const desired = new Map(hours.specialDates.map(d => [d.date, d]));
    for (const date of hours.holidays) desired.set(date, { date, label: desired.get(date)?.label || 'Holiday', closed: true, intervals: [] });
    for (const [date, value] of desired) {
      const previous = existing.find(e => e.localDate === date);
      const body = { label: value.label, closed: value.closed, intervals: value.closed ? [] : value.intervals };
      await api(previous ? `/manage/holiday-exceptions/${previous.id}` : '/manage/holiday-exceptions', { method: previous ? 'PATCH' : 'POST', body: JSON.stringify(previous ? body : { ...body, shopId: hours.shopId, localDate: date, ...(currentDashboardUser?.role === 'admin' ? { jewellerId: hours.jewellerId } : {}) }) });
    }
    for (const previous of existing) if (!desired.has(previous.localDate)) await api(`/manage/holiday-exceptions/${previous.id}`, { method: 'DELETE' });
  })());
}
export async function saveSettings(settings: DemoData['settings']) { if (demoDashboard) return demo.saveSettings(settings); return changed(api('/manage/settings', { method: 'PATCH', body: JSON.stringify(settings) })); }
export async function createExport() { if (demoDashboard) return demo.createExport(); return JSON.stringify({ version: 1, data: await loadDashboardData(true) }, null, 2); }
export async function importData(json: string) { if (demoDashboard) return demo.importData(json); throw new Error('Live imports require an authenticated migration manifest and review. Browser backups are preserved.'); }
export function restoreSeedData() { if (demoDashboard) return demo.restoreSeedData(); throw new Error('Live database records cannot be replaced by browser seed data.'); }
export function clearDashboardData() { if (demoDashboard) return demo.clearDashboardData(); sequence++; pendingLoad = null; signedInUser = null; cache = null; cacheAt = 0; currentDashboardUser = null; }
export function getStorageUsage() { return demoDashboard ? demo.getStorageUsage() : 0; }
export function saveDashboardData(data: DemoData) { if (demoDashboard) return demo.saveDashboardData(data); throw new Error('Use the protected domain API to change business records.'); }
