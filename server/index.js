import express from "express";
import path from "node:path";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import {
  connect, close, db, col, photoBucket, nextSeq, oid, sid, ObjectId,
  hashPassword, checkPassword, sha256, ageFrom, dateYearsAgo,
} from "./db.js";
import { sendMail, emailEnabled } from "./mailer.js";
import { cloudinaryEnabled, uploadImage, deleteImage } from "./cloudinary.js";
import { mountBilling, billingInfo, isPremium, isStaff, refreshStaff, newRefCode, rewardReferral, dropVerifFiles, welcomeHearts, fedaEnabled } from "./billing.js";
import { loadSettings } from "./settings.js";
import { mountAdmin } from "./admin/index.js";
import { mountEmailAuth, issueCode, verificationActive, needsVerification } from "./emailauth.js";
import { notifyAdmin } from "./admin/events.js";

// Supprime une photo, où qu'elle soit stockée (Cloudinary ou GridFS)
const removePhoto = (p) => (p.cloud_id ? deleteImage(p.cloud_id) : photoBucket.delete(p.id).catch(() => {}));

const here = path.dirname(fileURLToPath(import.meta.url));
const PROD = process.env.NODE_ENV === "production" || process.argv.includes("--prod");
const PORT = process.env.PORT || 3001;
const PUBLIC_URL = (process.env.PUBLIC_URL || "").replace(/\/+$/, "");
const SITE = {
  siteName: process.env.SITE_NAME || "LoveLink",
  companyName: process.env.COMPANY_NAME || "",
  contactEmail: process.env.CONTACT_EMAIL || "",
};

const VILLES = ["Cotonou", "Abomey-Calavi", "Porto-Novo", "Parakou", "Bohicon", "Ouidah", "Natitingou", "Autre"];
const ENVIES = ["Une relation sérieuse", "En vue du mariage", "Faire connaissance", "Sortir et partager des moments", "Des amitiés sincères"];
// Anciennes valeurs, converties au démarrage (voir ensureIndexes) ; gardées ici pour filtrer sans erreur.
export const ENVIES_ANCIENNES = { "Du fun": "Sortir et partager des moments", "Du flirt": "Faire connaissance", "Plus si affinités": "Une relation sérieuse", "Discret": "Faire connaissance" };
const GENRES = ["homme", "femme"];
const GENRES_ANCIENS = ["homme", "femme", "autre"]; // anciens comptes uniquement
const CHERCHE = ["hommes", "femmes"];
const DAY = 86400000;

const app = express();
app.disable("x-powered-by");
// Derrière un hébergeur (Render, Railway, Nginx…), l'adresse IP réelle vient de l'en-tête X-Forwarded-For
// TRUST_PROXY : 0 = serveur exposé directement ; 1 (défaut) = un proxy (Render) ; 2 = Cloudflare puis Render
const hops = process.env.TRUST_PROXY === undefined || process.env.TRUST_PROXY === "" ? 1 : Number(process.env.TRUST_PROXY);
app.set("trust proxy", Number.isInteger(hops) && hops > 0 ? hops : false);

// ───────── sécurité : en-têtes et vérification d'origine ─────────
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (PROD) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    res.setHeader("Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob: https://res.cloudinary.com https://*.googleusercontent.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; " +
      "font-src 'self' https://fonts.gstatic.com; script-src 'self' https://accounts.google.com; frame-src https://accounts.google.com; connect-src 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  }
  next();
});
// Requêtes qui modifient des données : l'origine doit être le site lui-même (protection CSRF en plus du cookie SameSite)
app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    let host = "";
    try { host = new URL(origin).host; } catch {}
    // Adresses acceptées : celle de la requête (y compris derrière un proxy), PUBLIC_URL et ALLOWED_ORIGINS
    const ok = new Set([req.headers.host, String(req.headers["x-forwarded-host"] || "").split(",")[0].trim()]);
    try { if (PUBLIC_URL) ok.add(new URL(PUBLIC_URL).host); } catch {}
    for (const o of (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean)) { try { ok.add(new URL(o).host); } catch {} }
    if (!host || !ok.has(host)) return res.status(403).json({ error: "Origine non autorisée." });
  }
  next();
});
app.use(express.json({ limit: "12mb", verify: (req, _res, buf) => { if (req.url.startsWith("/api/pay/webhook")) req.rawBody = buf.toString("utf8"); } }));

// ───────── utilitaires ─────────
const err = (res, code, message, extra = {}) => res.status(code).json({ error: message, ...extra });
const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Express 4 ne gère pas les erreurs des fonctions asynchrones : on les transmet au gestionnaire d'erreurs.
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function readCookie(req, name) {
  const m = (req.headers.cookie || "").split(";").map((c) => c.trim()).find((c) => c.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
async function setSession(res, userId, remember) {
  const token = crypto.randomBytes(32).toString("hex");
  const life = remember ? 30 * DAY : DAY;
  // Seule l'empreinte du jeton est enregistrée ; MongoDB supprime la session toute seule à l'échéance (index TTL).
  await col.sessions.insertOne({ token_hash: sha256(token), user_id: userId, expires_at: Date.now() + life, expireAt: new Date(Date.now() + life) });
  // « Se souvenir de moi » : cookie de 30 jours ; sinon cookie de session (effacé à la fermeture du navigateur)
  res.setHeader("Set-Cookie", `ma_session=${token}; HttpOnly; SameSite=Lax; Path=/${remember ? `; Max-Age=${30 * 86400}` : ""}${PROD ? "; Secure" : ""}`);
}

// Limiteur simple en mémoire : bloque une action trop répétée (connexion, inscription, mot de passe oublié…)
const buckets = new Map();
function limited(bucket, key, max, windowMs) {
  const k = bucket + "|" + key, now = Date.now();
  const hits = (buckets.get(k) || []).filter((t) => now - t < windowMs);
  if (hits.length >= max) { buckets.set(k, hits); return true; }
  hits.push(now); buckets.set(k, hits);
  return false;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of buckets) if (!v.some((t) => now - t < 3600000)) buckets.delete(k); }, 600000).unref();

const isOnline = (u) => !!u.last_seen && Date.now() - u.last_seen < 2 * 60 * 1000;
const photosOf = (u) => (u.photos || []).map((p) => ({ id: sid(p.id), url: p.url }));
function publicUser(u) {
  const ph = photosOf(u);
  return {
    id: sid(u._id), pseudo: u.pseudo, age: ageFrom(u.birth_date), genre: u.genre, ville: u.ville, quartier: u.quartier,
    envie: u.envie, bio: u.bio, interests: u.interests || [], photos: ph, photo: ph[0]?.url ?? null,
    online: isOnline(u), last_seen: u.last_seen ?? null, verified: !!u.verified,
  };
}
const privateUser = (u) => ({
  ...publicUser(u), google: !!u.google_id, email_verified: u.email_verified !== false, nom: u.nom, email: u.email, birth_date: u.birth_date, cherche: u.cherche,
  age_min: u.age_min, age_max: u.age_max, profile_done: !!u.profile_done, ...billingInfo(u),
});

const auth = h(async (req, res, next) => {
  const token = readCookie(req, "ma_session");
  if (!token) return err(res, 401, "Connecte-toi pour continuer.");
  const hash = sha256(token);
  const s = await col.sessions.findOne({ token_hash: hash, expires_at: { $gt: Date.now() } });
  const user = s && (await col.users.findOne({ _id: s.user_id }));
  if (!user) return err(res, 401, "Ta session a expiré. Reconnecte-toi.");
  if (user.suspended) return err(res, 403, `Ton compte est suspendu${user.suspension_reason ? " : " + user.suspension_reason : "."}`);
  if (!user.last_seen || Date.now() - user.last_seen > 30000) col.users.updateOne({ _id: user._id }, { $set: { last_seen: Date.now() } }).catch(() => {});
  req.user = user;
  req.token = hash;
  next();
});
// Les routes de l'appli (découverte, messages…) exigent un profil terminé
function ready(req, res, next) {
  if (needsVerification(req.user)) return err(res, 403, "Vérifie ton adresse e-mail pour continuer.", { need_verification: true });
  if (!req.user.profile_done) return err(res, 403, "Complète ton profil pour continuer.");
  next();
}
const idParam = (req, res) => {
  const id = oid(req.params.id);
  if (!id) err(res, 404, "Profil introuvable.");
  return id;
};

const matched = async (a, b) =>
  (await col.swipes.countDocuments({ kind: "like", $or: [{ from_id: a, to_id: b }, { from_id: b, to_id: a }] })) === 2;
const blocked = async (a, b) => !!(await col.blocks.findOne({ $or: [{ from_id: a, to_id: b }, { from_id: b, to_id: a }] }));
// Identifiants des membres bloqués par moi ou qui m'ont bloqué
async function blockedIds(me) {
  const rows = await col.blocks.find({ $or: [{ from_id: me }, { to_id: me }] }).toArray();
  return rows.map((r) => (r.from_id.equals(me) ? r.to_id : r.from_id));
}

// ───────── configuration publique ─────────
app.get("/api/config", (_req, res) => res.json({ ...SITE, emailEnabled: emailEnabled() }));

// ───────── authentification ─────────
app.post("/api/auth/register", h(async (req, res) => {
  if (limited("register", req.ip, 20, 3600000)) return err(res, 429, "Trop d'inscriptions depuis cette connexion. Réessaie plus tard.");
  const b = req.body || {};
  const nom = clean(b.nom, 60);
  const email = clean(b.email, 120).toLowerCase();
  if (nom.length < 2) return err(res, 400, "Indique ton nom complet.");
  if (!EMAIL.test(email)) return err(res, 400, "Cette adresse e-mail n'a pas l'air correcte.");
  if (String(b.password || "").length < 8) return err(res, 400, "Le mot de passe doit faire au moins 8 caractères.");
  if (b.majeur !== true) return err(res, 400, "Tu dois confirmer avoir 18 ans ou plus.");
  const { salt, hash } = hashPassword(String(b.password));
  const now = Date.now();
  let referrer = null;
  const refIn = clean(b.referral, 20).toUpperCase();
  if (refIn) {
    referrer = await col.users.findOne({ ref_code: refIn }, { projection: { _id: 1 } });
    if (!referrer) return err(res, 400, "Ce code de parrainage n'existe pas.");
  }
  const doc = {
    email, pass_salt: salt, pass_hash: hash, nom, pseudo: nom.split(/\s+/)[0].slice(0, 20), birth_date: null,
    genre: "", cherche: "tous", ville: "", quartier: "", envie: "Faire connaissance", bio: "", interests: [], photos: [],
    age_min: 18, age_max: 99, profile_done: false, last_seen: now, created_at: now,
    hearts: welcomeHearts(), referred_by: referrer?._id ?? null, email_verified: !verificationActive(emailEnabled, PROD),
  };
  for (let attempt = 0; ; attempt++) {
    try {
      doc.ref_code = newRefCode();
      const r = await col.users.insertOne(doc);
      doc._id = r.insertedId;
      break;
    } catch (e) {
      if (e.code === 11000 && e.keyPattern?.ref_code && attempt < 4) continue; // code de parrainage déjà pris : on en tire un autre
      if (e.code === 11000) return err(res, 409, "Un compte existe déjà avec cet e-mail. Connecte-toi plutôt.");
      throw e;
    }
  }
  await setSession(res, doc._id, true);
  notifyAdmin("signup", { pseudo: doc.pseudo });
  if (doc.email_verified === false) { try { await issueCode(doc, { sendMail, siteName: SITE.siteName }); } catch (e) { console.error("[e-mail] code de vérification non envoyé :", e.message); } }
  res.status(201).json({ user: privateUser(doc) });
}));

app.post("/api/auth/login", h(async (req, res) => {
  const email = clean(req.body?.email, 120).toLowerCase();
  if (limited("login", req.ip + "|" + email, 10, 600000)) return err(res, 429, "Trop d'essais. Attends quelques minutes avant de réessayer.");
  const u = await col.users.findOne({ email });
  if (!u || !checkPassword(String(req.body?.password || ""), u.pass_salt, u.pass_hash)) return err(res, 401, "E-mail ou mot de passe incorrect.");
  if (u.suspended) return err(res, 403, `Ton compte est suspendu${u.suspension_reason ? " : " + u.suspension_reason : "."}`);
  await setSession(res, u._id, req.body?.remember === true);
  res.json({ user: privateUser(u) });
}));

app.post("/api/auth/logout", auth, h(async (req, res) => {
  await col.sessions.deleteOne({ token_hash: req.token });
  res.setHeader("Set-Cookie", "ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  res.json({ ok: true });
}));

// Mot de passe oublié : un lien valable 1 heure est envoyé par e-mail. La réponse est toujours la même (on ne révèle pas si le compte existe).
app.post("/api/auth/forgot", h(async (req, res) => {
  const email = clean(req.body?.email, 120).toLowerCase();
  if (!EMAIL.test(email)) return err(res, 400, "Cette adresse e-mail n'a pas l'air correcte.");
  if (limited("forgot", req.ip, 10, 3600000) || limited("forgot-mail", email, 3, 3600000)) return err(res, 429, "Trop de demandes. Réessaie dans une heure.");
  const u = await col.users.findOne({ email });
  if (u) {
    const token = crypto.randomBytes(32).toString("hex");
    await col.reset_tokens.insertOne({ token_hash: sha256(token), user_id: u._id, expires_at: Date.now() + 3600000, expireAt: new Date(Date.now() + 3600000) });
    const base = PUBLIC_URL || (PROD ? "" : req.headers.origin || "http://localhost:5173");
    const link = `${base}/reinitialiser?token=${token}`;
    try {
      await sendMail({
        to: email,
        subject: `${SITE.siteName} : réinitialisation de ton mot de passe`,
        text: `Bonjour ${u.pseudo},\n\nPour choisir un nouveau mot de passe, ouvre ce lien (valable 1 heure) :\n${link}\n\nSi tu n'es pas à l'origine de cette demande, ignore simplement ce message : ton mot de passe ne change pas.\n\n${SITE.siteName}`,
        html: `<p>Bonjour ${u.pseudo},</p><p>Pour choisir un nouveau mot de passe, clique sur ce lien (valable 1 heure) :</p><p><a href="${link}">${link}</a></p><p>Si tu n'es pas à l'origine de cette demande, ignore simplement ce message : ton mot de passe ne change pas.</p><p>${SITE.siteName}</p>`,
      });
    } catch (e) {
      console.error("[e-mail] envoi impossible :", e.message);
    }
  }
  res.json({ ok: true });
}));

app.post("/api/auth/reset", h(async (req, res) => {
  const row = await col.reset_tokens.findOne({ token_hash: sha256(req.body?.token || ""), expires_at: { $gt: Date.now() } });
  if (!row) return err(res, 400, "Ce lien a expiré ou n'est pas valide. Refais une demande.");
  if (String(req.body?.password || "").length < 8) return err(res, 400, "Le mot de passe doit faire au moins 8 caractères.");
  const { salt, hash } = hashPassword(String(req.body.password));
  await col.users.updateOne({ _id: row.user_id }, { $set: { pass_salt: salt, pass_hash: hash } });
  await col.reset_tokens.deleteMany({ user_id: row.user_id });
  await col.sessions.deleteMany({ user_id: row.user_id });
  res.json({ ok: true });
}));

// ───────── mon compte et mon profil ─────────
app.get("/api/me", auth, (req, res) => res.json({ user: privateUser(req.user) }));

function validBirth(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return null;
  const a = ageFrom(s);
  return a !== null && a >= 18 && a <= 99 ? s : null;
}

// Création et modification du profil. Avec complete:true, on vérifie les champs obligatoires.
app.put("/api/me", auth, h(async (req, res) => {
  const b = req.body || {};
  const cur = req.user;
  const nom = clean(b.nom ?? cur.nom, 60);
  if (nom.length < 2) return err(res, 400, "Indique ton nom complet.");
  let birth = cur.birth_date;
  if (b.birth_date !== undefined) {
    birth = validBirth(b.birth_date);
    if (!birth) return err(res, 400, "Il faut avoir 18 ans ou plus (date de naissance invalide).");
  }
  const genre = b.genre === undefined ? cur.genre : GENRES.includes(b.genre) ? b.genre : "";
  const cherche = b.cherche === undefined ? cur.cherche : CHERCHE.includes(b.cherche) ? b.cherche : cur.cherche;
  const ville = b.ville === undefined ? cur.ville : VILLES.includes(b.ville) ? b.ville : "";
  const envie = b.envie === undefined ? cur.envie : ENVIES.includes(b.envie) ? b.envie : cur.envie;
  const interests = b.interests === undefined ? cur.interests || []
    : [...new Set((Array.isArray(b.interests) ? b.interests : []).map((x) => clean(x, 24)).filter(Boolean))].slice(0, 8);
  const amin = parseInt(b.age_min ?? cur.age_min, 10), amax = parseInt(b.age_max ?? cur.age_max, 10);
  if (!(amin >= 18 && amax <= 99 && amin <= amax)) return err(res, 400, "La fourchette d'âge doit être comprise entre 18 et 99 ans.");
  let done = !!cur.profile_done;
  if (b.complete === true) {
    if (needsVerification(cur)) return err(res, 403, "Vérifie ton adresse e-mail pour continuer.", { need_verification: true });
    if (!cur.profile_done && (cur.photos || []).length < 3) return err(res, 400, "Ajoute 3 photos pour terminer ton profil.");
    if (!birth) return err(res, 400, "Indique ta date de naissance.");
    if (!genre) return err(res, 400, "Indique ton genre.");
    if (!CHERCHE.includes(cherche)) return err(res, 400, "Indique si tu souhaites rencontrer un homme ou une femme.");
    if (!ville) return err(res, 400, "Indique ta localisation.");
    done = true;
  }
  const set = {
    nom, pseudo: nom.split(/\s+/)[0].slice(0, 20), birth_date: birth, genre, cherche, ville,
    quartier: clean(b.quartier ?? cur.quartier, 40), envie, bio: clean(b.bio ?? cur.bio, 300),
    interests, age_min: amin, age_max: amax, profile_done: done,
  };
  let u = await col.users.findOneAndUpdate({ _id: cur._id }, { $set: set }, { returnDocument: "after" });
  if (done && !cur.profile_done) { await rewardReferral(u); u = await col.users.findOne({ _id: cur._id }); }
  res.json({ user: privateUser(u) });
}));

app.put("/api/me/password", auth, h(async (req, res) => {
  const { current, next } = req.body || {};
  if (!checkPassword(String(current || ""), req.user.pass_salt, req.user.pass_hash)) return err(res, 401, "Mot de passe actuel incorrect.");
  if (String(next || "").length < 8) return err(res, 400, "Le nouveau mot de passe doit faire au moins 8 caractères.");
  const { salt, hash } = hashPassword(String(next));
  await col.users.updateOne({ _id: req.user._id }, { $set: { pass_salt: salt, pass_hash: hash } });
  await col.sessions.deleteMany({ user_id: req.user._id, token_hash: { $ne: req.token } });
  res.json({ ok: true });
}));

app.delete("/api/me", auth, h(async (req, res) => {
  // Compte créé avec Google : pas de mot de passe connu de la personne, on demande de taper « SUPPRIMER ».
  if (req.user.google_id) { if (String(req.body?.confirm || "").trim().toUpperCase() !== "SUPPRIMER") return err(res, 400, "Tapez SUPPRIMER pour confirmer."); }
  else if (!checkPassword(String(req.body?.password || ""), req.user.pass_salt, req.user.pass_hash)) return err(res, 401, "Mot de passe incorrect.");
  const me = req.user._id;
  for (const p of req.user.photos || []) await removePhoto(p);
  await dropVerifFiles(await col.verifications.findOne({ user_id: me }));
  await col.verifications.deleteMany({ user_id: me });
  await Promise.all([
    col.sessions.deleteMany({ user_id: me }),
    col.swipes.deleteMany({ $or: [{ from_id: me }, { to_id: me }] }),
    col.favorites.deleteMany({ $or: [{ user_id: me }, { target_id: me }] }),
    col.messages.deleteMany({ $or: [{ from_id: me }, { to_id: me }] }),
    col.blocks.deleteMany({ $or: [{ from_id: me }, { to_id: me }] }),
    col.reset_tokens.deleteMany({ user_id: me }),
  ]);
  await col.users.deleteOne({ _id: me });
  res.setHeader("Set-Cookie", "ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  res.json({ ok: true });
}));

// ───────── photos (stockées dans MongoDB avec GridFS : rien à sauvegarder à part, rien ne se perd à un redéploiement) ─────────
app.post("/api/me/photos", auth, h(async (req, res) => {
  if ((req.user.photos || []).length >= 6) return err(res, 400, "Tu as déjà 6 photos. Supprime-en une pour en ajouter.");
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.image || "");
  if (!m) return err(res, 400, "Envoie une photo JPG, PNG ou WebP.");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 4 * 1024 * 1024) return err(res, 413, "Photo trop lourde (4 Mo maximum).");
  const sig = buf.subarray(0, 12);
  const okSig =
    (m[1] === "image/jpeg" && sig[0] === 0xff && sig[1] === 0xd8) ||
    (m[1] === "image/png" && sig[0] === 0x89 && sig.subarray(1, 4).toString() === "PNG") ||
    (m[1] === "image/webp" && sig.subarray(0, 4).toString() === "RIFF" && sig.subarray(8, 12).toString() === "WEBP");
  if (!okSig) return err(res, 400, "Ce fichier n'est pas une vraie image.");
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[m[1]];
  if (cloudinaryEnabled) {
    const id = new ObjectId();
    let up;
    try { up = await uploadImage(`data:${m[1]};base64,${m[2]}`, `${req.user._id}_${id}`); }
    catch (e) { console.error("[cloudinary]", e.message); return err(res, 502, "Impossible d'enregistrer la photo pour le moment. Réessaie."); }
    const u = await col.users.findOneAndUpdate({ _id: req.user._id }, { $push: { photos: { id, url: up.url, cloud_id: up.public_id } } }, { returnDocument: "after" });
    return res.status(201).json({ user: privateUser(u) });
  }
  const id = await new Promise((resolve, reject) => {
    const up = photoBucket.openUploadStream(`${req.user._id}.${ext}`, { metadata: { owner: req.user._id, contentType: m[1] } });
    up.once("error", reject);
    up.once("finish", () => resolve(up.id));
    Readable.from(buf).pipe(up);
  });
  const u = await col.users.findOneAndUpdate({ _id: req.user._id }, { $push: { photos: { id, url: `/uploads/${id}.${ext}` } } }, { returnDocument: "after" });
  res.status(201).json({ user: privateUser(u) });
}));

app.delete("/api/me/photos/:id", auth, h(async (req, res) => {
  const id = oid(req.params.id);
  const has = id && (req.user.photos || []).some((p) => p.id.equals(id));
  if (!has) return err(res, 404, "Photo introuvable.");
  const photo = req.user.photos.find((p) => p.id.equals(id));
  const u = await col.users.findOneAndUpdate({ _id: req.user._id }, { $pull: { photos: { id } } }, { returnDocument: "after" });
  await removePhoto(photo);
  res.json({ user: privateUser(u) });
}));

// Affichage d'une photo (le nom du fichier est son identifiant, difficile à deviner et jamais modifié : cache d'un an)
app.get("/uploads/:name", h(async (req, res) => {
  const [rawId, ext] = req.params.name.split(".");
  const type = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[ext];
  const id = oid(rawId);
  const file = id && type && (await db.collection("photos.files").findOne({ _id: id }));
  if (!file) return res.status(404).end();
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  photoBucket.openDownloadStream(id).on("error", () => res.status(404).end()).pipe(res);
}));

// ───────── découverte, likes, favoris ─────────
app.get("/api/discover", auth, ready, h(async (req, res) => {
  const me = req.user;
  const { ville, envie } = req.query;
  // Strict : on ne montre que le genre recherché (« tous » n'existe plus que sur d'anciens comptes).
  const want = { hommes: ["homme"], femmes: ["femme"] }[me.cherche] || GENRES_ANCIENS;
  const myAge = ageFrom(me.birth_date);
  const swiped = (await col.swipes.find({ from_id: me._id }, { projection: { to_id: 1 } }).toArray()).map((s) => s.to_id);
  const exclude = [me._id, ...swiped, ...(await blockedIds(me._id))];
  const filter = {
    profile_done: true, suspended: { $ne: true }, _id: { $nin: exclude }, genre: { $in: want },
    birth_date: { $lte: dateYearsAgo(me.age_min), $gt: dateYearsAgo(me.age_max + 1) },
  };
  // Filtres de ville et d'envie : réservés à Premium (essai gratuit compris)
  if (isPremium(me)) {
    if (VILLES.includes(ville)) filter.ville = ville;
    if (ENVIES.includes(envie)) filter.envie = { $in: [envie, ...Object.keys(ENVIES_ANCIENNES).filter((k) => ENVIES_ANCIENNES[k] === envie)] };
  }
  if (req.query.verifie === "1") filter.verified = true;
  const now = Date.now();
  const onglet = req.query.onglet;
  if (onglet === "ligne") filter.last_seen = { $gt: now - 2 * 60 * 1000 }; // même seuil que isOnline()
  const heartedMe = new Set((await col.swipes.find({ to_id: me._id, kind: "like", super: true }, { projection: { from_id: 1 } }).toArray()).map((x) => sid(x.from_id)));
  const rows = await col.users.find(filter).sort({ created_at: -1 }).limit(300).toArray();
  const favs = new Set((await col.favorites.find({ user_id: me._id }).toArray()).map((f) => sid(f.target_id)));
  // Onglet « Populaires » : classés par nombre de likes reçus
  const pop = new Map();
  if (onglet === "populaires" && rows.length) {
    const agg = await col.swipes.aggregate([{ $match: { to_id: { $in: rows.map((u) => u._id) }, kind: "like" } }, { $group: { _id: "$to_id", n: { $sum: 1 } } }]).toArray();
    for (const a of agg) pop.set(sid(a._id), a.n);
  }
  const list = rows
    .filter((u) => u.cherche === "tous" || (u.cherche === "hommes" && me.genre === "homme") || (u.cherche === "femmes" && me.genre === "femme"))
    .filter((u) => myAge >= u.age_min && myAge <= u.age_max)
    // Ordre : profils « boostés », puis ceux qui m'ont envoyé un coup de cœur, puis ma ville
    .sort((a, b) => {
      const score = (u) => ((u.boost_until || 0) > now ? 4 : 0) + (heartedMe.has(sid(u._id)) ? 2 : 0) + (u.ville === me.ville ? 1 : 0);
      if (onglet === "populaires") return (pop.get(sid(b._id)) || 0) - (pop.get(sid(a._id)) || 0) || score(b) - score(a);
      return score(b) - score(a);
    })
    .slice(0, 80);
  res.json({ users: list.map((u) => ({ ...publicUser(u), fav: favs.has(sid(u._id)), super: heartedMe.has(sid(u._id)) })) });
}));

app.post("/api/swipe", auth, ready, h(async (req, res) => {
  const to = oid(req.body?.to);
  const kind = req.body?.kind === "like" ? "like" : "pass";
  const target = to && !to.equals(req.user._id) && (await col.users.findOne({ _id: to, profile_done: true }));
  if (!target || (await blocked(req.user._id, to))) return err(res, 404, "Profil introuvable.");
  const heart = kind === "like" && req.body?.heart === true;
  if (heart && !isStaff(req.user) && !(await col.users.updateOne({ _id: req.user._id, hearts: { $gte: 1 } }, { $inc: { hearts: -1 } })).modifiedCount)
    return err(res, 402, "Tu n'as plus de coup de cœur. Passe par la boutique pour en obtenir.");
  await col.swipes.updateOne({ from_id: req.user._id, to_id: to }, { $set: { kind, super: heart, created_at: Date.now() } }, { upsert: true });
  const match = kind === "like" && (await matched(req.user._id, to));
  res.json({ match, user: match ? publicUser(target) : null });
}));

// Retour arrière : annule le dernier swipe (impossible s'il a donné un match)
app.post("/api/swipe/undo", auth, ready, h(async (req, res) => {
  if (!isPremium(req.user)) return err(res, 402, "Le retour arrière fait partie de Premium.");
  const [last] = await col.swipes.find({ from_id: req.user._id }).sort({ created_at: -1, _id: -1 }).limit(1).toArray();
  if (!last) return err(res, 404, "Rien à annuler.");
  if (await matched(req.user._id, last.to_id)) return err(res, 409, "Impossible : c'est déjà un match.");
  await col.swipes.deleteOne({ _id: last._id });
  if (last.super && !isStaff(req.user)) await col.users.updateOne({ _id: req.user._id }, { $inc: { hearts: 1 } }); // coup de cœur remboursé
  res.json({ user: publicUser(await col.users.findOne({ _id: last.to_id })) });
}));

app.get("/api/likes", auth, ready, h(async (req, res) => {
  const me = req.user._id;
  const received = await col.swipes.find({ to_id: me, kind: "like" }).sort({ created_at: -1 }).toArray();
  const mine = new Set((await col.swipes.find({ from_id: me }, { projection: { to_id: 1 } }).toArray()).map((s) => sid(s.to_id)));
  const bl = new Set((await blockedIds(me)).map(sid));
  const ids = received.map((s) => s.from_id).filter((id) => !mine.has(sid(id)) && !bl.has(sid(id)));
  const users = await col.users.find({ _id: { $in: ids }, suspended: { $ne: true } }).toArray();
  const byId = new Map(users.map((u) => [sid(u._id), u]));
  const hearted = new Set(received.filter((s) => s.super).map((s) => sid(s.from_id)));
  const all = ids.map((id) => byId.get(sid(id))).filter(Boolean).map((u) => ({ ...publicUser(u), super: hearted.has(sid(u._id)) }));
  all.sort((a, b) => b.super - a.super);
  // Sans Premium : seuls les coups de cœur sont visibles ; les autres likes sont comptés mais cachés
  if (!isPremium(req.user)) return res.json({ users: all.filter((u) => u.super), locked: true, count: all.length });
  res.json({ users: all, locked: false, count: all.length });
}));

app.get("/api/favorites", auth, ready, h(async (req, res) => {
  const me = req.user._id;
  const favs = await col.favorites.find({ user_id: me }).sort({ created_at: -1 }).toArray();
  const bl = new Set((await blockedIds(me)).map(sid));
  const ids = favs.map((f) => f.target_id).filter((id) => !bl.has(sid(id)));
  const users = await col.users.find({ _id: { $in: ids } }).toArray();
  const byId = new Map(users.map((u) => [sid(u._id), u]));
  res.json({ users: ids.map((id) => byId.get(sid(id))).filter(Boolean).map(publicUser) });
}));
app.post("/api/favorites/:id", auth, ready, h(async (req, res) => {
  const id = idParam(req, res);
  if (!id) return;
  if (id.equals(req.user._id) || !(await col.users.findOne({ _id: id }, { projection: { _id: 1 } }))) return err(res, 404, "Profil introuvable.");
  await col.favorites.updateOne({ user_id: req.user._id, target_id: id }, { $setOnInsert: { created_at: Date.now() } }, { upsert: true });
  res.json({ ok: true });
}));
app.delete("/api/favorites/:id", auth, ready, h(async (req, res) => {
  const id = oid(req.params.id);
  if (id) await col.favorites.deleteOne({ user_id: req.user._id, target_id: id });
  res.json({ ok: true });
}));

app.get("/api/matches", auth, ready, h(async (req, res) => {
  const me = req.user._id;
  const liked = await col.swipes.find({ from_id: me, kind: "like" }).toArray();
  const likedMe = await col.swipes.find({ to_id: me, kind: "like", from_id: { $in: liked.map((s) => s.to_id) } }).toArray();
  const when = new Map();
  for (const s of likedMe) when.set(sid(s.from_id), s.created_at);
  const bl = new Set((await blockedIds(me)).map(sid));
  const mutual = liked.filter((s) => when.has(sid(s.to_id)) && !bl.has(sid(s.to_id)));
  const ids = mutual.map((s) => s.to_id);
  if (!ids.length) return res.json({ matches: [] });
  const users = await col.users.find({ _id: { $in: ids } }).toArray();
  const info = await col.messages.aggregate([
    { $match: { $or: [{ from_id: me, to_id: { $in: ids } }, { to_id: me, from_id: { $in: ids } }] } },
    { $sort: { seq: -1 } },
    { $group: {
      _id: { $cond: [{ $eq: ["$from_id", me] }, "$to_id", "$from_id"] },
      last_body: { $first: "$body" }, last_at: { $first: "$created_at" },
      unread: { $sum: { $cond: [{ $and: [{ $eq: ["$to_id", me] }, { $eq: ["$read_at", null] }] }, 1, 0] } },
    } },
  ]).toArray();
  const msg = new Map(info.map((i) => [sid(i._id), i]));
  const own = new Map(mutual.map((s) => [sid(s.to_id), s.created_at]));
  const out = users.map((u) => {
    const i = msg.get(sid(u._id));
    const matched_at = Math.max(own.get(sid(u._id)) || 0, when.get(sid(u._id)) || 0);
    return { ...publicUser(u), last_body: i?.last_body ?? null, last_at: i?.last_at ?? null, unread: i?.unread ?? 0, matched_at };
  });
  out.sort((a, b) => (b.last_at ?? b.matched_at) - (a.last_at ?? a.matched_at));
  res.json({ matches: out });
}));

// ───────── messages ─────────
const pairFilter = (a, b) => ({ $or: [{ from_id: a, to_id: b }, { from_id: b, to_id: a }] });

app.get("/api/messages/:id", auth, ready, h(async (req, res) => {
  const other = oid(req.params.id);
  if (!other || !(await matched(req.user._id, other)) || (await blocked(req.user._id, other))) return err(res, 403, "Vous n'êtes pas encore en match.");
  await col.messages.updateMany({ from_id: other, to_id: req.user._id, read_at: null }, { $set: { read_at: Date.now() } });
  const rows = await col.messages.find({ seq: { $gt: parseInt(req.query.after, 10) || 0 }, ...pairFilter(req.user._id, other) }).sort({ seq: 1 }).limit(200).toArray();
  res.json({ messages: rows.map((m) => ({ id: m.seq, from_id: sid(m.from_id), body: m.body, created_at: m.created_at })) });
}));

app.post("/api/messages/:id", auth, ready, h(async (req, res) => {
  const other = oid(req.params.id);
  const body = clean(req.body?.body, 1000);
  if (!body) return err(res, 400, "Écris un message d'abord.");
  if (!other || !(await matched(req.user._id, other)) || (await blocked(req.user._id, other))) return err(res, 403, "Vous n'êtes pas encore en match.");
  const seq = await nextSeq("messages");
  await col.messages.insertOne({ seq, from_id: req.user._id, to_id: other, body, created_at: Date.now(), read_at: null });
  res.status(201).json({ id: seq });
}));

// ───────── sécurité, aide ─────────
app.get("/api/blocks", auth, h(async (req, res) => {
  const rows = await col.blocks.find({ from_id: req.user._id }).toArray();
  const users = await col.users.find({ _id: { $in: rows.map((r) => r.to_id) } }).toArray();
  res.json({ users: users.map(publicUser) });
}));
app.post("/api/block/:id", auth, h(async (req, res) => {
  const id = idParam(req, res);
  if (!id) return;
  if (id.equals(req.user._id) || !(await col.users.findOne({ _id: id }, { projection: { _id: 1 } }))) return err(res, 404, "Profil introuvable.");
  await col.blocks.updateOne({ from_id: req.user._id, to_id: id }, { $setOnInsert: { created_at: Date.now() } }, { upsert: true });
  res.json({ ok: true });
}));
app.delete("/api/block/:id", auth, h(async (req, res) => {
  const id = oid(req.params.id);
  if (id) await col.blocks.deleteOne({ from_id: req.user._id, to_id: id });
  res.json({ ok: true });
}));
app.post("/api/report/:id", auth, h(async (req, res) => {
  const id = idParam(req, res);
  if (!id) return;
  const reason = clean(req.body?.reason, 300);
  if (!reason) return err(res, 400, "Dis-nous ce qui ne va pas.");
  if (id.equals(req.user._id) || !(await col.users.findOne({ _id: id }, { projection: { _id: 1 } }))) return err(res, 404, "Profil introuvable.");
  await col.reports.insertOne({ from_id: req.user._id, to_id: id, reason, status: "open", created_at: Date.now() });
  notifyAdmin("report", { reason: reason.slice(0, 80) });
  await col.blocks.updateOne({ from_id: req.user._id, to_id: id }, { $setOnInsert: { created_at: Date.now() } }, { upsert: true });
  res.json({ ok: true });
}));
app.post("/api/support", auth, h(async (req, res) => {
  const subject = clean(req.body?.subject, 80), message = clean(req.body?.message, 2000);
  if (subject.length < 3 || message.length < 10) return err(res, 400, "Décris ton problème en quelques mots (objet et message).");
  if (limited("support", sid(req.user._id), 10, 3600000)) return err(res, 429, "Trop de messages envoyés. Réessaie plus tard.");
  await col.support.insertOne({ user_id: req.user._id, subject, message, status: "new", created_at: Date.now() });
  notifyAdmin("support", { subject });
  res.status(201).json({ ok: true });
}));

// Santé du service (utilisé par l'hébergeur pour savoir si le site fonctionne)
app.get("/api/health", h(async (_req, res) => {
  await db.command({ ping: 1 });
  res.json({ ok: true, db: "mongodb" });
}));
mountEmailAuth(app, { auth, h, err, clean, limited, setSession, privateUser, sendMail, emailEnabled, prod: PROD, siteName: SITE.siteName, newRefCode, welcomeHearts, notifyAdmin, EMAIL_OK: EMAIL });
mountAdmin(app, { h, prod: PROD, removePhoto, sendMail, emailEnabled, publicUrl: PUBLIC_URL, cloudinaryEnabled, fedaEnabled });
mountBilling(app, { auth, ready, h, err, clean, publicUrl: PUBLIC_URL, prod: PROD, privateUser });
app.use("/api", (_req, res) => err(res, 404, "Route inconnue."));

// En production, le serveur sert aussi le site compilé
if (PROD) {
  const dist = path.join(here, "..", "dist");
  app.use(express.static(dist, { maxAge: "1h", setHeaders: (res, file) => { if (file.endsWith("index.html")) res.setHeader("Cache-Control", "no-cache"); } }));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

// Gestionnaire d'erreurs : jamais de détail technique envoyé au navigateur
// eslint-disable-next-line no-unused-vars
app.use((e, _req, res, _next) => {
  if (e.type === "entity.too.large") return err(res, 413, "Fichier trop volumineux.");
  if (e.type === "entity.parse.failed" || (e.status >= 400 && e.status < 500)) return err(res, 400, "Requête invalide.");
  console.error("[erreur]", e); // seules les vraies erreurs du serveur sont journalisées
  err(res, 500, "Une erreur est survenue côté serveur. Réessaie dans un instant.");
});

// ───────── démarrage ─────────
try {
  const name = await connect();
  await loadSettings();
  await refreshStaff();
  console.log(`[base de données] MongoDB connecté (base « ${name} »)`);
} catch (e) {
  console.error("\n[base de données] impossible de démarrer :", e.message);
  process.exit(1);
}
if (PROD && !PUBLIC_URL) console.warn("[config] PUBLIC_URL n'est pas défini : les liens des e-mails ne fonctionneront pas (voir .env.example).");
if (PROD && !process.env.SMTP_HOST) console.warn("[config] SMTP_HOST n'est pas défini : « mot de passe oublié » ne pourra envoyer aucun e-mail.");
setInterval(() => col.users.updateMany({ suspended: true, suspended_until: { $ne: null, $lte: Date.now() } }, { $set: { suspended: false }, $unset: { suspended_until: "", suspension_reason: "" } }).catch(() => {}), 300000).unref();
const server = app.listen(PORT, () => console.log(`API LoveLink prête sur http://localhost:${PORT} (${PROD ? "production" : "développement"})`));
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close();
  await close().catch(() => {});
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
