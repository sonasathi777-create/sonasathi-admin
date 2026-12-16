// Demo fixtures are opt-in in development and are never a production fallback.
export const demoDashboard = import.meta.env.DEV && import.meta.env.VITE_DASHBOARD_DATA_MODE === 'demo';
