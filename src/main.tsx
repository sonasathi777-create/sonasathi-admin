import { createRoot } from "react-dom/client";
import App from "./App";
import "../app/globals.css";
import { ClerkProvider } from '@clerk/react';
import ClerkSessionBridge from './components/auth/ClerkSessionBridge';
import { clerkPublishableKey } from './services/auth';

createRoot(document.getElementById("root")!).render(clerkPublishableKey ? <ClerkProvider publishableKey={clerkPublishableKey}><ClerkSessionBridge><App /></ClerkSessionBridge></ClerkProvider> : <App />);
