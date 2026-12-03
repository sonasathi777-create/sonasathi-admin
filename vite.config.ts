import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
// Shared server middleware never enters the browser bundle.
import { createApi } from "./server/api.mjs";

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  for (const key of ["METALS_DEV_API_KEY", "METALSDEV_API_KEY"]) {
    if (env[key]) process.env[key] = env[key];
  }
  return {
    plugins: [react(), tailwindcss(), {
      name: "sonasathi-api",
      configureServer(server) { server.middlewares.use(createApi(env)); },
      configurePreviewServer(server) { server.middlewares.use(createApi(env)); },
    }],
    resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
    server: { port: 3000 },
    preview: { port: 3000 },
  };
});
