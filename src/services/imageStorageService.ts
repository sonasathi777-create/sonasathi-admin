import * as demo from './demoImageStorageService';
import { demoDashboard } from './dashboardMode';
import { api, upload } from './api';
export type { JewelleryImage, ImageStorageMode } from './demoImageStorageService';
import type { JewelleryImage } from './demoImageStorageService';

type Asset = { id: string; productId?: string; jewellerId?: string; secureUrl: string; altText?: string; isPrimary: boolean; sortOrder: number; createdAt: string; status: string };
let assets: Asset[] = [];
let sharedCatalogueImages: Asset[] = [];
export function registerCatalogueImages(products: { id: string; jewellerId: string; images?: string[]; isDemo?: boolean; createdAt?: string }[]) {
  sharedCatalogueImages = products.filter(p => p.isDemo).flatMap(p => (p.images || []).filter(url => !assets.some(a => a.productId === p.id && a.secureUrl === url)).map((url, index) => ({ id: `shared-demo:${p.id}:${index}`, productId: p.id, jewellerId: p.jewellerId, secureUrl: url, altText: 'Shared demo catalogue image (read-only)', isPrimary: index === 0, sortOrder: index, createdAt: p.createdAt || new Date(0).toISOString(), status: 'active' })));
}
export async function loadGallery(productId: string) {
  if (demoDashboard || !/^[a-f\d]{24}$/i.test(productId)) return;
  const [product] = await Promise.all([
    api<{ id: string; jewellerId: string; images?: string[]; isDemo?: boolean }>('/manage/products/' + productId),
    refreshMediaInventory(productId),
  ]);
  const others = sharedCatalogueImages.filter(image => image.productId !== productId);
  registerCatalogueImages([product.data]);
  sharedCatalogueImages.push(...others);
}
const galleryAssets = () => [...assets, ...sharedCatalogueImages];
const asImage = (asset: Asset): JewelleryImage => ({ id: asset.id, productId: asset.productId || '', jewellerId: asset.jewellerId || '', name: asset.altText || 'Jewellery image', mimeType: 'image/webp', isPrimary: asset.isPrimary, order: asset.sortOrder, createdAt: new Date(asset.createdAt).getTime() });
export async function refreshMediaInventory(productId?: string) {
  if (demoDashboard) return;
  const values: Asset[] = [];
  for (let page = 1; ; page++) {
    const result = await api<Asset[]>(`/manage/media?${productId ? "productId=" + productId + "&" : ""}page=${page}&limit=100`);
    values.push(...result.data);
    if (!result.pagination || values.length >= result.pagination.total || !result.data.length) break;
  }
  const active = values.filter(a => a.status === 'active');
  assets = productId ? [...assets.filter(a => a.productId !== productId), ...active] : active;
}
export function getImageStorageMode() { return demoDashboard ? demo.getImageStorageMode() : 'cloudinary'; }
export function setImageStorageMode(mode: demo.ImageStorageMode) { if (demoDashboard) demo.setImageStorageMode(mode); }
export function listJewelleryImages(productId: string, jewellerId: string) { return demoDashboard ? demo.listJewelleryImages(productId, jewellerId) : galleryAssets().filter(a => a.productId === productId && a.jewellerId === jewellerId).map(asImage).sort((a, b) => a.order - b.order); }
export function listAllJewelleryImages() { return demoDashboard ? demo.listAllJewelleryImages() : galleryAssets().filter(a => a.productId).map(asImage); }
export async function getJewelleryImageUrl(id: string) { return demoDashboard ? demo.getJewelleryImageUrl(id) : galleryAssets().find(a => a.id === id)?.secureUrl || null; }
export async function saveJewelleryImage(input: Parameters<typeof demo.saveJewelleryImage>[0] & { onProgress?: (percent: number) => void }) {
  if (demoDashboard) return demo.saveJewelleryImage(input);
  if (!/^[a-f\d]{24}$/i.test(input.productId)) throw new Error('Save the product before uploading images.');
  const body = new FormData(); body.append('images', input.blob, input.name.replace(/\.[^.]+$/, '') + '.webp');
  const result = await upload<Asset[]>(`/manage/media/upload?kind=product&targetId=${input.productId}${input.replaceId ? `&replaceId=${input.replaceId}` : ''}`, body, input.onProgress);
  await refreshMediaInventory(input.productId);
  return asImage(result.data[0]);
}
export async function deleteJewelleryImage(id: string, owner: string) {
  if (demoDashboard) return demo.deleteJewelleryImage(id, owner);
  if (id.startsWith('shared-demo:')) throw new Error('Shared demo imagery is read-only. Add store-specific images using the uploader.');
  const asset = assets.find(a => a.id === id);
  if (!asset || asset.jewellerId !== owner) throw new Error('Image not found in your media inventory.');
  if (asset.productId) {
    const remaining = assets.filter(a => a.productId === asset.productId && a.id !== id).map(a => a.id);
    await api(`/manage/products/${asset.productId}`, { method: 'PATCH', body: JSON.stringify({ mediaAssetIds: remaining }) });
  }
  await api(`/manage/media/${id}`, { method: 'DELETE' }); await refreshMediaInventory(asset.productId);
}
export async function updateJewelleryImages(productId: string, owner: string, ordered: string[], primary: string) {
  if (demoDashboard) return demo.updateJewelleryImages(productId, owner, ordered, primary);
  if (ordered.some(id => !assets.some(a => a.id === id && a.productId === productId && a.jewellerId === owner))) throw new Error('Image selection is invalid.');
  for (const [sortOrder, id] of ordered.entries()) await api(`/manage/media/${id}`, { method: 'PATCH', body: JSON.stringify({ sortOrder, isPrimary: id === primary }) });
  await refreshMediaInventory(productId);
}
export async function deleteProductJewelleryImages(productId: string, owner: string) { if (demoDashboard) return demo.deleteProductJewelleryImages(productId, owner); for (const asset of [...assets].filter(a => a.productId === productId && a.jewellerId === owner)) await deleteJewelleryImage(asset.id, owner); }
export async function deleteAllJewelleryImages() { if (demoDashboard) return demo.deleteAllJewelleryImages(); throw new Error('Bulk live media deletion requires an individually reviewed operation.'); }
export async function deleteJewellerJewelleryImages(owner: string) { if (demoDashboard) return demo.deleteJewellerJewelleryImages(owner); throw new Error('Use individual image deletion to preserve live product references.'); }
