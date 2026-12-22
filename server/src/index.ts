import fs from "node:fs";

import { createApp } from "./app.js";
import { config } from "./config.js";
import { pool } from "./db.js";

fs.mkdirSync(config.uploadDir, { recursive: true });

try {
  await pool.query("SELECT 1");
} catch (e) {
  console.error(`Could not reach MySQL at ${config.db.host}:${config.db.port} (database "${config.db.database}"): ${e instanceof Error ? e.message : e}`);
  console.error("Check the DB_* values in server/.env and that you ran: npm run migrate");
  process.exit(1);
}

createApp().listen(config.port, () => console.log(`Scamenu API listening on http://localhost:${config.port}`));
