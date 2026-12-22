// Creates (or promotes) the platform super admin:  npm run create-admin -- <email-or-username> <password> "Full name"
import { randomUUID } from "node:crypto";

import bcrypt from "bcryptjs";

import { exec, one, pool } from "../db.js";
import { isWeakPassword, loginEmail, normalizeUsername } from "../domain.js";

const [identifier, password, fullName = "Super admin"] = process.argv.slice(2);
if (!identifier || !password) {
  console.error('Usage: npm run create-admin -- <email-or-username> <password> "Full name"');
  process.exit(1);
}
const email = loginEmail(identifier);
if (!email) {
  console.error("Use a valid email address or a username of 3–30 letters, numbers, dots, dashes or underscores.");
  process.exit(1);
}
if (password.length < 8 || isWeakPassword(password)) {
  console.error("Choose a password of at least 8 characters that is not easy to guess.");
  process.exit(1);
}

let user = await one<{ id: string }>("SELECT id FROM users WHERE email = ?", [email]);
if (!user) {
  const id = randomUUID();
  await exec("INSERT INTO users (id, email, password_hash, full_name, username) VALUES (?, ?, ?, ?, ?)", [
    id, email, await bcrypt.hash(password, 11), fullName, identifier.includes("@") ? null : normalizeUsername(identifier),
  ]);
  user = { id };
  console.log(`Created account ${email}`);
} else {
  await exec("UPDATE users SET password_hash = ?, password_changed_at = NOW(3) WHERE id = ?", [await bcrypt.hash(password, 11), user.id]);
  console.log(`Account ${email} already existed; its password was updated.`);
}
await exec("INSERT IGNORE INTO user_roles (id, user_id, role) VALUES (?, ?, 'super_admin')", [randomUUID(), user.id]);
console.log("It is now a super admin. Sign in at /auth.");
await pool.end();
