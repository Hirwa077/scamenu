import nodemailer from "nodemailer";

import { config } from "./config.js";

const transport = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      ...(config.smtp.user ? { auth: { user: config.smtp.user, pass: config.smtp.pass } } : {}),
    })
  : null;

/** Sends an email. Without SMTP settings it prints the message to the server log so development still works. */
export async function sendMail(msg: { to: string; subject: string; text: string; replyTo?: string }): Promise<void> {
  if (!transport) {
    console.log(`[mail not sent: SMTP_HOST is empty]\nTo: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}\n`);
    return;
  }
  try {
    await transport.sendMail({ from: config.smtp.from, ...msg });
  } catch (e) {
    console.error("mail failed", e instanceof Error ? e.message : e);
  }
}
