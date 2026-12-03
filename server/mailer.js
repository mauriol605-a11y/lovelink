import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";

const PROD = process.env.NODE_ENV === "production" || process.argv.includes("--prod");

// Envoi d'e-mails (récupération du mot de passe). Trois modes, selon la configuration :
//  1. SMTP_HOST défini  -> vrais e-mails (Brevo, Mailjet, Gmail, OVH, Amazon SES, Postmark…)
//  2. MAIL_OUTBOX_DIR   -> chaque e-mail est écrit dans un fichier .json (tests, préproduction)
//  3. rien              -> aucun e-mail envoyé (en développement, le lien est affiché dans la console du serveur)
export const emailEnabled = () => !!(process.env.BREVO_API_KEY || process.env.SMTP_HOST || process.env.MAIL_OUTBOX_DIR);

let transport = null;
function smtp() {
  if (transport) return transport;
  const port = Number(process.env.SMTP_PORT || 587);
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transport;
}

export async function sendMail({ to, subject, text, html }) {
  const siteName = process.env.SITE_NAME || "LoveLink";
  const from = process.env.MAIL_FROM || `${siteName} <no-reply@localhost>`;
  if (process.env.BREVO_API_KEY) { // Brevo : API d'envoi transactionnel (https://developers.brevo.com/reference/sendtransacemail)
    const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
    const sender = m ? { name: m[1].trim() || siteName, email: m[2].trim() } : { name: siteName, email: from.trim() };
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender, to: [{ email: to }], subject, textContent: text, ...(html && { htmlContent: html }) }),
    });
    if (!r.ok) throw new Error(`Brevo a répondu ${r.status} : ${(await r.text().catch(() => "")).slice(0, 200)}`);
    return { sent: true };
  }
  if (process.env.SMTP_HOST) {
    await smtp().sendMail({ from, to, subject, text, html });
    return { sent: true };
  }
  if (process.env.MAIL_OUTBOX_DIR) {
    fs.mkdirSync(process.env.MAIL_OUTBOX_DIR, { recursive: true });
    const file = path.join(process.env.MAIL_OUTBOX_DIR, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
    fs.writeFileSync(file, JSON.stringify({ from, to, subject, text, html }, null, 2));
    return { sent: true, file };
  }
  if (PROD) console.error(`[e-mail] SMTP_HOST n'est pas configuré : e-mail « ${subject} » non envoyé à ${to}.`);
  else console.log(`[e-mail non envoyé : SMTP non configuré] à ${to}\n${subject}\n${text}\n`);
  return { sent: false };
}
