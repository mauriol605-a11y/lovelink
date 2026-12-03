// Vérification du compte par code à 6 chiffres (envoyé par e-mail, via Brevo) et inscription / connexion avec Google
import crypto from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { col, sha256, hashPassword, ObjectId } from "./db.js";

const CODE_TTL = 10 * 60 * 1000;      // le code est valable 10 minutes
const RESEND_AFTER = 60 * 1000;       // un nouveau code au plus toutes les 60 secondes
const MAX_TRIES = 5;                  // essais par code

// La vérification n'est exigée que si l'envoi d'e-mails fonctionne (ou en développement, où le code s'affiche dans la console)
export const verificationActive = (emailEnabled, prod) => emailEnabled() || !prod;
export const needsVerification = (u) => u.email_verified === false;

const codeHash = (userId, code) => sha256(`${userId}:${code}:${process.env.MONGODB_DB || "lovelink"}`);

export async function issueCode(user, { sendMail, siteName }) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await col.users.updateOne({ _id: user._id }, { $set: { verify: { hash: codeHash(String(user._id), code), expires: Date.now() + CODE_TTL, tries: 0, sent_at: Date.now() } } });
  const text = `Bonjour ${user.pseudo},\n\nVoici ton code de vérification ${siteName} : ${code}\n\nIl est valable 10 minutes. Si tu n'as pas créé de compte, ignore simplement ce message.\n\n${siteName}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#2B1A2F"><h2 style="color:#4B1E5E;margin:0 0 12px">${siteName}</h2><p>Bonjour ${user.pseudo},</p><p>Voici ton code de vérification :</p><p style="font-size:34px;letter-spacing:10px;font-weight:bold;color:#4B1E5E;background:#FBF5EC;border-radius:12px;padding:14px 18px;text-align:center">${code}</p><p style="color:#7D6B78">Il est valable 10 minutes. Si tu n'as pas créé de compte, ignore simplement ce message.</p></div>`;
  return sendMail({ to: user.email, subject: `${siteName} : ton code de vérification ${code}`, text, html });
}

export function mountEmailAuth(app, { auth, h, err, clean, limited, setSession, privateUser, sendMail, emailEnabled, prod, siteName, newRefCode, welcomeHearts, notifyAdmin, EMAIL_OK }) {
  // Saisie du code reçu par e-mail
  app.post("/api/auth/verify", auth, h(async (req, res) => {
    const u = req.user;
    if (!needsVerification(u)) return res.json({ user: privateUser(u) });
    if (limited("verify", String(u._id), 15, 3600000)) return err(res, 429, "Trop d'essais. Réessaie dans un moment.");
    const v = u.verify;
    const code = clean(req.body?.code, 12).replace(/\s/g, "");
    if (!v || v.expires < Date.now()) return err(res, 400, "Ce code a expiré. Demande-en un nouveau.");
    if (v.tries >= MAX_TRIES) return err(res, 429, "Trop d'essais pour ce code. Demande-en un nouveau.");
    if (!/^\d{6}$/.test(code)) return err(res, 400, "Entre le code à 6 chiffres reçu par e-mail.");
    const a = Buffer.from(codeHash(String(u._id), code)), b = Buffer.from(v.hash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      await col.users.updateOne({ _id: u._id }, { $inc: { "verify.tries": 1 } });
      return err(res, 400, `Code incorrect. Il te reste ${Math.max(0, MAX_TRIES - v.tries - 1)} essai(s).`);
    }
    const nu = await col.users.findOneAndUpdate({ _id: u._id }, { $set: { email_verified: true }, $unset: { verify: "" } }, { returnDocument: "after" });
    res.json({ user: privateUser(nu) });
  }));

  // Nouveau code
  app.post("/api/auth/resend", auth, h(async (req, res) => {
    const u = req.user;
    if (!needsVerification(u)) return res.json({ ok: true, already: true });
    if (limited("resend", String(u._id), 6, 3600000)) return err(res, 429, "Trop de demandes. Réessaie dans une heure.");
    const wait = (u.verify?.sent_at || 0) + RESEND_AFTER - Date.now();
    if (wait > 0) return err(res, 429, `Patiente ${Math.ceil(wait / 1000)} secondes avant de redemander un code.`, { wait: Math.ceil(wait / 1000) });
    try { await issueCode(u, { sendMail, siteName }); } catch (e) { console.error("[e-mail]", e.message); return err(res, 502, "Impossible d'envoyer l'e-mail pour le moment. Réessaie dans un instant."); }
    res.json({ ok: true });
  }));

  // ───── Google ─────
  const clientId = () => String(process.env.GOOGLE_CLIENT_ID || "").trim();
  const google = new OAuth2Client();
  app.get("/api/auth/google/config", (_req, res) => res.json({ enabled: !!clientId(), clientId: clientId() }));

  app.post("/api/auth/google", h(async (req, res) => {
    if (!clientId()) return err(res, 503, "La connexion avec Google n'est pas configurée.");
    if (limited("google", req.ip, 40, 3600000)) return err(res, 429, "Trop de tentatives. Réessaie plus tard.");
    const credential = clean(req.body?.credential, 4000);
    if (!credential) return err(res, 400, "Aucune réponse de Google. Réessaie.");
    let p;
    try { p = (await google.verifyIdToken({ idToken: credential, audience: clientId() })).getPayload(); }
    catch (e) { console.error("[google]", e.message); return err(res, 401, "Session Google invalide ou expirée. Réessaie."); }
    const email = clean(p?.email, 120).toLowerCase(), sub = clean(p?.sub, 60);
    if (!email || !sub || !EMAIL_OK.test(email)) return err(res, 400, "Impossible de lire ton compte Google.");
    if (p.email_verified !== true && String(p.email_verified) !== "true") return err(res, 403, "Ton adresse Google n'est pas vérifiée. Vérifie-la chez Google puis réessaie.");

    let user = (await col.users.findOne({ google_id: sub })) || (await col.users.findOne({ email }));
    let created = false;
    if (user) {
      if (user.suspended) return err(res, 403, `Ton compte est suspendu${user.suspension_reason ? " : " + user.suspension_reason : "."}`);
      await col.users.updateOne({ _id: user._id }, { $set: { google_id: sub, email_verified: true }, $unset: { verify: "" } });
      user = await col.users.findOne({ _id: user._id });
    } else {
      if (req.body?.majeur !== true) return err(res, 400, "Confirme que tu as 18 ans ou plus pour créer ton compte.", { need_majeur: true });
      let referrer = null;
      const refIn = clean(req.body?.referral, 20).toUpperCase();
      if (refIn) { referrer = await col.users.findOne({ ref_code: refIn }, { projection: { _id: 1 } }); if (!referrer) return err(res, 400, "Ce code de parrainage n'existe pas."); }
      const nom = clean(p.name || email.split("@")[0], 60) || "Membre";
      const { salt, hash } = hashPassword(crypto.randomBytes(24).toString("hex")); // pas de mot de passe : l'accès se fait par Google ou « mot de passe oublié »
      const now = Date.now();
      const doc = {
        email, pass_salt: salt, pass_hash: hash, nom, pseudo: nom.split(/\s+/)[0].slice(0, 20), birth_date: null, genre: "", cherche: "tous", ville: "", quartier: "", envie: "Du flirt",
        bio: "", interests: [], photos: [], age_min: 18, age_max: 99, profile_done: false, last_seen: now, created_at: now, hearts: welcomeHearts(), referred_by: referrer?._id ?? null,
        google_id: sub, email_verified: true,
      };
      for (let attempt = 0; ; attempt++) {
        try { doc.ref_code = newRefCode(); const r = await col.users.insertOne(doc); doc._id = r.insertedId; break; }
        catch (e) { if (e.code === 11000 && e.keyPattern?.ref_code && attempt < 4) continue; if (e.code === 11000) { user = await col.users.findOne({ email }); break; } throw e; }
      }
      user = user || doc; created = !!doc._id && user === doc;
      if (created) notifyAdmin("signup", { pseudo: doc.pseudo });
    }
    await setSession(res, user._id, true);
    res.status(created ? 201 : 200).json({ user: privateUser(user), created });
  }));
}
export { ObjectId };
