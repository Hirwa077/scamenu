import { exec, one, type Row } from "./db.js";

type Db = Parameters<typeof exec>[2];

/** ORD-000001 style references, counted without gaps or repeats even when orders arrive together. */
export async function nextReference(counter: "order_ref" | "request_ref", prefix: string, db: Db): Promise<string> {
  await exec("UPDATE counters SET value = LAST_INSERT_ID(value + 1) WHERE name = ?", [counter], db);
  const row = await one<{ n: number | string }>("SELECT LAST_INSERT_ID() AS n", [], db);
  return `${prefix}-${String(row?.n ?? 0).padStart(6, "0")}`;
}

/** features is a JSON column; MariaDB hands it back as text, MySQL as an array. */
export function plansFrom(rows: Row[]): Row[] {
  return rows.map((r) => ({ ...r, features: typeof r["features"] === "string" ? JSON.parse(r["features"]) : (r["features"] ?? []) }));
}

export const likeEscape = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export function startOfUtcDay(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function startOfUtcMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

/** Builds "a = ?, b = ?" from a validated object. Keys come from our own zod schemas, never from the request. */
export function setClause(patch: Record<string, unknown>): { sql: string; values: unknown[] } | null {
  const keys = Object.keys(patch).filter((k) => patch[k] !== undefined);
  if (keys.length === 0) return null;
  return {
    sql: keys.map((k) => `\`${k}\` = ?`).join(", "),
    values: keys.map((k) => {
      const v = patch[k];
      return typeof v === "boolean" ? (v ? 1 : 0) : v;
    }),
  };
}

export async function updateById(table: string, id: string, patch: Record<string, unknown>, db?: Db): Promise<void> {
  const set = setClause(patch);
  if (!set) return;
  await exec(`UPDATE \`${table}\` SET ${set.sql} WHERE id = ?`, [...set.values, id], db);
}

/** Adds calendar months in UTC, stopping at the end of a shorter month (31 Jan + 1 month = 28 Feb). */
export function addMonthsUtc(d: Date, months: number): Date {
  const out = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return out;
}
