// Applies db/migrations/*.sql in order and remembers which ones ran.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import mysql from "mysql2/promise";

import { config } from "../config.js";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "db", "migrations");

const conn = await mysql.createConnection({ ...config.db, multipleStatements: true, charset: "utf8mb4" });
await conn.query(
  "CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(200) NOT NULL PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) DEFAULT CHARSET=utf8mb4",
);
const [done] = await conn.query("SELECT name FROM schema_migrations");
const applied = new Set((done as { name: string }[]).map((r) => r.name));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  if (applied.has(file)) continue;
  console.log(`Applying ${file}…`);
  await conn.query(fs.readFileSync(path.join(dir, file), "utf8"));
  await conn.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
}
console.log("Database is up to date.");
await conn.end();
