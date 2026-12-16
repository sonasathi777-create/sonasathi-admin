import { createRoot } from "react-dom/client";
import App from "./App";
import "../app/globals.css";
import { lazy, Suspense } from 'react';
import { clerkPublishableKey } from './services/auth';

// Load the Clerk SDK only when the panel explicitly starts in Clerk mode.
const ClerkAccess = lazy(() => import('./components/auth/ClerkSessionBridge'));
createRoot(document.getElementById("root")!).render(
  clerkPublishableKey ? (
    <Suspense fallback={<p role="status">Loading account access…</p>}>
      <ClerkAccess publishableKey={clerkPublishableKey}><App /></ClerkAccess>
    </Suspense>
  ) : <App />
);
