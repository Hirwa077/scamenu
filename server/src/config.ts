import "dotenv/config";
import path from "node:path";

const env = process.env;

function required(name: string, fallback?: string): string {
  const v = env[name] ?? fallback;
  if (!v) throw new Error(`Missing environment variable ${name}. Copy server/.env.example to server/.env and fill it in.`);
  return v;
}

const isProd = env["NODE_ENV"] === "production";

export const config = {
  isProd,
  port: Number(env["PORT"] ?? 4000),
  /** Public address of the website, used in emailed links and for CORS. */
  clientUrl: (env["CLIENT_URL"] ?? "http://localhost:5173").replace(/\/+$/, ""),
  jwtSecret: required("JWT_SECRET", isProd ? undefined : "dev-only-secret-change-me"),
  jwtExpiresIn: env["JWT_EXPIRES_IN"] ?? "7d",
  db: {
    host: env["DB_HOST"] ?? "127.0.0.1",
    port: Number(env["DB_PORT"] ?? 3306),
    user: env["DB_USER"] ?? "root",
    password: env["DB_PASSWORD"] ?? "",
    database: env["DB_NAME"] ?? "scamenu",
  },
  uploadDir: path.resolve(env["UPLOAD_DIR"] ?? path.join(process.cwd(), "uploads")),
  clientDist: path.resolve(env["CLIENT_DIST"] ?? path.join(process.cwd(), "..", "client", "dist")),
  smtp: {
    host: env["SMTP_HOST"] ?? "",
    port: Number(env["SMTP_PORT"] ?? 587),
    user: env["SMTP_USER"] ?? "",
    pass: env["SMTP_PASS"] ?? "",
    from: env["MAIL_FROM"] ?? "Scamenu <no-reply@localhost>",
  },
  /** Where "new contact message" emails go. Leave empty to skip them. */
  contactNotifyEmail: env["CONTACT_NOTIFY_EMAIL"] ?? "",
};
