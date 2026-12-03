import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import { GET } from "./gold-rates.mjs";

export function createApi(env = process.env) {
  const app = express();
  app.use(createProxyMiddleware({
    pathFilter: "/api/v1",
    target: env.BACKEND_URL || "http://127.0.0.1:4000",
    changeOrigin: true,
  }));
  const rates = async (_req, res, next) => {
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
