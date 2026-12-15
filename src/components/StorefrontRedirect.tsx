import { useEffect } from 'react';
import { storefrontUrl } from '../services/storefront';

export default function StorefrontRedirect({ path }: { path: string }) {
  const url = storefrontUrl(path);
  useEffect(() => { if (url) window.location.replace(url); }, [url]);
  return <main className="p-8"><p role={url ? 'status' : 'alert'}>{url ? 'Opening the SonaSathi storefront…' : 'The storefront URL is not configured.'}</p>{url && <a href={url}>Continue to the storefront</a>}</main>;
}
