// Espace administrateur : comptes, sessions, double authentification (TOTP), rôles et journal d'audit.
// Les administrateurs sont distincts des membres : autre collection, autre cookie, autre session.
import crypto from "node:crypto";
import { col, oid, sid, hashPassword, checkPassword, sha256 } from "../db.js";

const HOUR = 3600000;
export const SESSION_HOURS = 12;
const COOKIE = "ll_admin";
const TZ_OFFSET = 3600000; // Bénin : UTC+1, sans changement d'heure

// ───── Rôles et droits ─────
export const ROLES = {
  admin: { label: "Administrateur", perms: ["*"] },
  moderateur: { label: "Modérateur", perms: ["dashboard", "members", "verifications", "reports", "support"] },
  comptable: { label: "Comptable", perms: ["dashboard", "payments"] },
};
export const can = (role, perm) => { const p = ROLES[role]?.perms || []; return p.includes("*") || p.includes(perm); };
const adminEmails = () => (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
export const isPrimary = (email) => adminEmails().includes(String(email || "").toLowerCase());

// ───── Utilitaires ─────
export class HttpError extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; } }
export const frStamp = (ms = Date.now()) => new Date(ms + TZ_OFFSET).toISOString().replace("T", " ").slice(0, 19);
export const cleanText = (s, max) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const strongEnough = (p) => String(p || "").length >= 10 && /[A-Za-z]/.test(p) && /\d/.test(p);
export const PW_MSG = "Le mot de passe doit faire au moins 10 caractères, avec des lettres et des chiffres.";

const readCookie = (req, name) => {
  const m = (req.headers.cookie || "").split(";").map((c) => c.trim()).find((c) => c.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
};

// Limitation des tentatives (en mémoire)
const hits = new Map();
export function tooMany(key, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  hits.set(key, list);
  return list.length >= max;
}
const hit = (key) => hits.set(key, [...(hits.get(key) || []), Date.now()]);
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 3600000)) hits.delete(k); }, 600000).unref();

// ───── Journal d'audit ─────
export async function audit(admin, action, detail) {
  try {
    await col.admin_audit.insertOne({
      ts: new Date(), at: frStamp(), user_id: admin?._id ?? null, user_name: admin?.name ?? null, user_email: admin?.email ?? null,
      action, detail: detail ?? null,
    });
  } catch (e) { console.error("[audit]", e.message); }
}

// ───── TOTP (RFC 6238) : codes à 6 chiffres de Google Authenticator, Authy, etc. ─────
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const newSecret = () => {
  const b = crypto.randomBytes(20); let bits = "", out = "";
  for (const x of b) bits += x.toString(2).padStart(8, "0");
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
};
const b32decode = (s) => {
  let bits = "";
  for (const c of s.replace(/=+$/, "")) bits += B32.indexOf(c).toString(2).padStart(5, "0");
  const bytes = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
};
const hotp = (secret, counter) => {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", b32decode(secret)).update(b).digest();
  const o = h[19] & 15;
  const code = (((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000;
  return String(code).padStart(6, "0");
};
// Renvoie le pas de temps validé (pour refuser un même code deux fois) ou null
export function checkTotp(secret, code, lastStep = 0) {
  if (!/^\d{6}$/.test(String(code || ""))) return null;
  const step = Math.floor(Date.now() / 30000);
  for (const d of [0, -1, 1]) {
    const s = step + d;
    if (s > lastStep && crypto.timingSafeEqual(Buffer.from(hotp(secret, s)), Buffer.from(String(code)))) return s;
  }
  return null;
}
export const otpauth = (email, secret) => `otpauth://totp/${encodeURIComponent("LoveLink Admin")}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent("LoveLink Admin")}&digits=6&period=30`;

// ───── Sessions ─────
const cookieHeader = (token, secure, maxAge) => `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
export async function openSession(res, user, need, secure) {
  const token = crypto.randomBytes(32).toString("hex");
  const expire = Date.now() + SESSION_HOURS * HOUR;
  await col.admin_sessions.insertOne({ token_hash: sha256(token), user_id: user._id, need, expires_at: expire, expireAt: new Date(expire) });
  res.setHeader("Set-Cookie", cookieHeader(token, secure, SESSION_HOURS * 3600));
}
export const closeCookie = (res) => res.setHeader("Set-Cookie", `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);

export const publicAdmin = (u, need = []) => ({
  id: sid(u._id), email: u.email, name: u.name, role: u.role, role_label: ROLES[u.role]?.label, perms: ROLES[u.role]?.perms || [],
  totp: !!u.totp_enabled, need, primary: isPrimary(u.email), created_at: u.created_at,
});

// Middleware : vérifie la session, le rôle et (si besoin) les étapes de sécurité restantes
export const guard = (perm, { allowLimited = false } = {}) => async (req, res, next) => {
  try {
    const token = readCookie(req, COOKIE);
    if (!token) throw new HttpError(401, "Connectez-vous pour continuer.");
    const s = await col.admin_sessions.findOne({ token_hash: sha256(token), expires_at: { $gt: Date.now() } });
    const user = s && (await col.admin_users.findOne({ _id: s.user_id, active: true }));
    if (!user) throw new HttpError(401, "Session expirée. Reconnectez-vous.");
    s.need = (s.need || []).filter((x) => x !== "2fa"); // la double authentification n'est plus imposée
    if (s.need.length && !allowLimited) throw new HttpError(403, "Terminez d'abord la sécurisation de votre compte.", { need: s.need });
    if (perm && !can(user.role, perm)) throw new HttpError(403, "Votre rôle ne permet pas cette action.");
    req.admin = user; req.adminSession = s; req.adminToken = token;
    next();
  } catch (e) { next(e); }
};

// ───── Routes d'authentification ─────
export function mountAuth(router, { h, secureCookies }) {
  const secure = () => secureCookies;

  router.get("/setup-status", h(async (_req, res) => {
    res.json({ needed: (await col.admin_users.countDocuments()) === 0, configured: adminEmails().length > 0 });
  }));

  // Premier compte : réservé à une adresse listée dans ADMIN_EMAILS (personne d'autre ne peut s'emparer de l'espace)
  router.post("/setup", h(async (req, res) => {
    if (tooMany("setup:" + req.ip, 10, HOUR)) throw new HttpError(429, "Trop de tentatives. Réessayez plus tard.");
    hit("setup:" + req.ip);
    if (await col.admin_users.countDocuments()) throw new HttpError(403, "L'inscription est fermée. Demandez à un administrateur de créer votre compte (menu Équipe).");
    const first = true;
    const b = req.body || {};
    const email = cleanText(b.email, 120).toLowerCase(), name = cleanText(b.name, 60);
    if (!adminEmails().length) throw new HttpError(503, "ADMIN_EMAILS n'est pas défini sur le serveur.");
    if (!EMAIL.test(email) || name.length < 2) throw new HttpError(400, "Indiquez votre nom et votre adresse e-mail.");
    // Seules les adresses listées dans ADMIN_EMAILS peuvent créer leur compte elles-mêmes (la première crée le compte principal)
    if (!isPrimary(email)) throw new HttpError(403, first ? "Cette adresse n'est pas autorisée à créer le compte principal." : "Cette adresse n'est pas autorisée. Demandez à un administrateur de créer votre compte (menu Équipe).");
    if (!strongEnough(b.password)) throw new HttpError(400, PW_MSG);
    if (!first && (await col.admin_users.findOne({ email }))) throw new HttpError(409, "Un compte existe déjà avec cette adresse. Connectez-vous.");
    const lock = first ? await col.counters.updateOne({ _id: "admin-setup" }, { $setOnInsert: { at: Date.now() } }, { upsert: true }) : { upsertedCount: 1 };
    if (!lock.upsertedCount) throw new HttpError(409, "Configuration déjà en cours.");
    try {
      const { salt, hash } = hashPassword(String(b.password));
      const r = await col.admin_users.insertOne({ email, name, role: "admin", pass_salt: salt, pass_hash: hash, active: true, totp_enabled: false, created_at: Date.now() });
      await audit({ _id: r.insertedId, name, email }, first ? "setup.admin.create" : "setup.admin.join", { email });
    } catch (e) { if (first) await col.counters.deleteOne({ _id: "admin-setup" }); if (e.code === 11000) throw new HttpError(409, "Un compte existe déjà avec cette adresse. Connectez-vous."); throw e; }
    res.status(201).json({ ok: true });
  }));

  router.post("/login", h(async (req, res) => {
    const b = req.body || {};
    const email = cleanText(b.email, 120).toLowerCase();
    if (tooMany("ip:" + req.ip, 40, 15 * 60000) || tooMany("u:" + email, 8, 15 * 60000)) throw new HttpError(429, "Trop de tentatives. Réessayez dans 15 minutes.");
    const u = await col.admin_users.findOne({ email, active: true });
    const fail = async (why) => { hit("ip:" + req.ip); hit("u:" + email); await audit(null, "login.failed", { email: email.slice(0, 80), why }); throw new HttpError(401, "Identifiants incorrects."); };
    if (!u || !checkPassword(String(b.password || ""), u.pass_salt, u.pass_hash)) return fail("mot de passe");
    if (u.totp_enabled) {
      if (!b.code) throw new HttpError(401, "Entrez le code à 6 chiffres de votre application.", { need_code: true });
      const step = checkTotp(u.totp_secret, b.code, u.totp_last || 0);
      if (!step) return fail("code 2FA");
      await col.admin_users.updateOne({ _id: u._id }, { $set: { totp_last: step } });
    }
    const need = [];
    if (u.must_change_password) need.push("password");
    await openSession(res, u, need, secure());
    await col.admin_users.updateOne({ _id: u._id }, { $set: { last_login: Date.now() } });
    await audit(u, "login", { need });
    res.json({ admin: publicAdmin(u, need) });
  }));

  router.post("/logout", h(async (req, res) => {
    const token = readCookie(req, COOKIE);
    if (token) await col.admin_sessions.deleteOne({ token_hash: sha256(token) });
    closeCookie(res);
    res.json({ ok: true });
  }));

  router.get("/me", guard(null, { allowLimited: true }), (req, res) => res.json({ admin: publicAdmin(req.admin, req.adminSession.need || []) }));

  // Changement de mot de passe (aussi imposé à la première connexion d'un compte créé par un administrateur)
  router.post("/password", guard(null, { allowLimited: true }), h(async (req, res) => {
    const b = req.body || {};
    if (!checkPassword(String(b.current || ""), req.admin.pass_salt, req.admin.pass_hash)) throw new HttpError(400, "Mot de passe actuel incorrect.");
    if (!strongEnough(b.password)) throw new HttpError(400, PW_MSG);
    if (b.password === b.current) throw new HttpError(400, "Choisissez un mot de passe différent de l'actuel.");
    const { salt, hash } = hashPassword(String(b.password));
    await col.admin_users.updateOne({ _id: req.admin._id }, { $set: { pass_salt: salt, pass_hash: hash, must_change_password: false } });
    await col.admin_sessions.deleteMany({ user_id: req.admin._id, token_hash: { $ne: sha256(req.adminToken) } });
    await col.admin_sessions.updateOne({ token_hash: sha256(req.adminToken) }, { $pull: { need: "password" } });
    await audit(req.admin, "password.change");
    res.json({ ok: true });
  }));

  // Double authentification : 1) obtenir une clé, 2) confirmer avec un code
  router.post("/2fa/start", guard(null, { allowLimited: true }), h(async (req, res) => {
    if (req.admin.totp_enabled) throw new HttpError(409, "La double authentification est déjà activée.");
    const secret = newSecret();
    await col.admin_users.updateOne({ _id: req.admin._id }, { $set: { totp_pending: secret } });
    res.json({ secret, uri: otpauth(req.admin.email, secret) });
  }));
  router.post("/2fa/disable", guard(null), h(async (req, res) => {
    if (!checkPassword(String(req.body?.password || ""), req.admin.pass_salt, req.admin.pass_hash)) throw new HttpError(400, "Mot de passe incorrect.");
    await col.admin_users.updateOne({ _id: req.admin._id }, { $set: { totp_enabled: false }, $unset: { totp_secret: "", totp_pending: "", totp_last: "" } });
    await audit(req.admin, "2fa.disable");
    res.json({ ok: true });
  }));
  router.post("/2fa/enable", guard(null, { allowLimited: true }), h(async (req, res) => {
    const secret = req.admin.totp_pending;
    if (!secret) throw new HttpError(400, "Commencez par générer une clé.");
    const step = checkTotp(secret, req.body?.code, 0);
    if (!step) throw new HttpError(400, "Code incorrect. Vérifiez l'heure de votre téléphone et réessayez.");
    await col.admin_users.updateOne({ _id: req.admin._id }, { $set: { totp_enabled: true, totp_secret: secret, totp_last: step }, $unset: { totp_pending: "" } });
    await col.admin_sessions.updateOne({ token_hash: sha256(req.adminToken) }, { $pull: { need: "2fa" } });
    await audit(req.admin, "2fa.enable");
    res.json({ ok: true });
  }));
}

export { oid, sid, col };
