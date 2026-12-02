export type ApiUser = { id: string; name: string; email: string; role: 'admin' | 'jeweller' | 'customer'; status: 'active' | 'inactive' };
export type ApiResponse<T> = { data: T; pagination?: { page: number; limit: number; total: number } };
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const response = await fetch(`/api/v1${path}`, { ...options, credentials: 'include', cache: 'no-store', headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  if (response.status === 204) return { data: undefined as T };
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(body?.error?.message || `API request failed (${response.status})`, response.status);
  return body;
}
