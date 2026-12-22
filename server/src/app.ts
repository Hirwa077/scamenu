import fs from "node:fs";
import path from "node:path";

import cors from "cors";
import express from "express";
import helmet from "helmet";

import { config } from "./config.js";
import { errorHandler } from "./http.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { businessRouter } from "./routes/business.js";
import { notificationsRouter } from "./routes/notifications.js";
import { publicRouter } from "./routes/public.js";
import { supportRouter } from "./routes/support.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
  app.use(cors({ origin: config.clientUrl }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/health", (_req, res) => void res.json({ ok: true }));
  app.use("/api/auth", authRouter);
  app.use("/api", publicRouter);
  app.use("/api", notificationsRouter);
  app.use("/api", supportRouter);
  app.use("/api", adminRouter);
  app.use("/api", businessRouter);
  app.use("/api", (_req, res) => void res.status(404).json({ error: "Not found." }));

  // Uploaded menu photos. Only images are ever written here, and browsers are told not to guess other types.
  app.use("/uploads", express.static(config.uploadDir, { fallthrough: false, maxAge: "7d", setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff") }));

  // In production the same server also serves the built website.
  if (fs.existsSync(path.join(config.clientDist, "index.html"))) {
    app.use(express.static(config.clientDist, { index: false, maxAge: "1h" }));
    app.get(/^(?!\/api\/|\/uploads\/).*/, (_req, res) => void res.sendFile(path.join(config.clientDist, "index.html")));
  }

  app.use(errorHandler);
  return app;
}
