import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import { GET } from "./gold-rates.mjs";

export const hostedBackend = "https://sonasathi-backend.vercel.app";

export function createApi(env = process.env) {
  const app = express();
  app.use(createProxyMiddleware({
    pathFilter: "/api/v1",
    target: env.BACKEND_URL || hostedBackend,
    changeOrigin: true,
  }));
  const rates = async (_req, res, next) => {
    if (env.NODE_ENV === 'production' || env.VITE_DASHBOARD_DATA_MODE !== 'demo') return res.status(410).json({ error: { message: 'Use the protected backend gold-rate service' } });
    try {
      const response = await GET();
      res.status(response.status).type("json").send(await response.text());
    } catch (error) { next(error); }
  };
  app.get("/api/gold-rates/ibja", rates);
  app.post("/api/gold-rate", rates);
  app.use("/api", (_req, res) => res.status(404).json({ message: "API endpoint not found" }));
  return app;
}
