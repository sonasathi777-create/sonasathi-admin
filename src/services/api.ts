import axios from 'axios';
export type ApiUser = { id: string; name: string; email: string; role: 'admin' | 'jeweller' | 'customer'; status: 'active' | 'inactive'; provisioningStatus?: 'pending' | 'ready' | 'failed' };
export type ApiResponse<T> = { data: T; pagination?: { page: number; limit: number; total: number } };
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  if (path === '/auth/login' && import.meta.env.HOSTED_API) {
    const { data } = await api<{ authProvider: string; adminPasswordEnabled?: boolean }>('/ready');
    if (data.authProvider !== 'legacy' && !data.adminPasswordEnabled) {
      throw new Error('Administrator password sign-in is disabled on the connected API.');
    }
  }
  const token = await sessionToken();
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await axios.request({
    url: `${import.meta.env.VITE_API_BASE_URL || '/api/v1'}${path}`,
    method: options.method ?? 'GET', headers: Object.fromEntries(headers),
    data: options.body, withCredentials: true, timeout: 20000,
    signal: options.signal ?? undefined, validateStatus: () => true,
  });
  if (response.status === 204) return { data: undefined as T };
  if (response.status < 200 || response.status >= 300) {
    throw new ApiError(response.data?.error?.message || `API request failed (${response.status})`, response.status);
  }
  return response.data;
}
export async function upload<T>(path: string, body: FormData, onProgress?: (percent: number) => void): Promise<ApiResponse<T>> {
  const token = await sessionToken();
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${import.meta.env.VITE_API_BASE_URL || '/api/v1'}${path}`);
    request.withCredentials = true; request.timeout = 60000;
    if (token) request.setRequestHeader('Authorization', `Bearer ${token}`);
    request.upload.onprogress = event => { if (event.lengthComputable) onProgress?.(Math.round(event.loaded * 100 / event.total)); };
    request.onerror = () => reject(new ApiError('Image upload connection failed', 0));
    request.ontimeout = () => reject(new ApiError('Image upload timed out; check media status before retrying', 0));
    request.onload = () => { try { const result = JSON.parse(request.responseText); if (request.status >= 200 && request.status < 300) resolve(result); else reject(new ApiError(result?.error?.message || 'Upload failed', request.status)); } catch { reject(new ApiError('Invalid upload response', request.status)); } };
    request.send(body);
  });
}
import { sessionToken } from './auth';
