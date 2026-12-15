export function storefrontUrl(path: string) {
  const base = import.meta.env.VITE_STOREFRONT_URL || (import.meta.env.DEV ? 'http://localhost:5173' : '');
  if (!base) return null;
  const url = new URL(path, base);
  return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
}
