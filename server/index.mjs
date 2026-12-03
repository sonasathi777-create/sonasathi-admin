import { config } from "dotenv";
import express from "express";
import { fileURLToPath } from "node:url";
import { createApi } from "./api.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
config({ path: root + ".env.local", quiet: true });
config({ path: root + ".env", quiet: true });
const app = express();
app.use(createApi());
app.use(express.static(root + "dist"));
app.get("/{*path}", (_req, res) => res.sendFile(root + "dist/index.html"));
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Sonasathi admin listening on http://localhost:${port}`));
