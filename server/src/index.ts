
import path from "node:path";
import fs from "node:fs";

import { createApp } from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";

fs.mkdirSync(config.uploadDir, { recursive: true });

try {
  await pool.query("SELECT 1");
} catch (e) {
  console.error(
    `Could not reach MySQL at ${config.db.host}:${config.db.port} (database "${config.db.database}"): ${
      e instanceof Error ? e.message : e
    }`
  );

  console.error(
    "Check the DB_* environment variables and run: npm run migrate"
  );

  process.exit(1);
}

// Create Express application
const app = createApp();

// React frontend build directory
const clientDistPath = path.resolve(
  process.cwd(),
  "../client/dist"
);

// Serve React static files
app.use((await import("express")).default.static(clientDistPath));

// React SPA fallback
app.get("/{*splat}", (req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return next();
  }

  res.sendFile(path.join(clientDistPath, "index.html"));
});

// Start server
app.listen(config.port, () => {
  console.log(`Scamenu running on port ${config.port}`);
});
