# Sonasathi admin

This is a Vite React TypeScript app using React Router.

- `src/main.tsx` is the browser entry point; `src/App.tsx` defines routes.
- Existing screen components and styles live in `app/` and `src/components/`. The `app/` directory is ordinary source, not a file-based router.
- `server/api.mjs` supplies the Express backend proxy and gold-rate endpoints for Vite development, preview, and the production server.
- Keep `BACKEND_URL` and Metals.Dev credentials server-only. Never expose them through `VITE_` variables or browser bundles.
- Run `npm run build`, `npm run lint`, and the existing Playwright suite after significant changes.
