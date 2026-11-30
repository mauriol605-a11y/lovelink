import express from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { db, hashPassword, checkPassword, seedDemos, ageFrom } from "./db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PROD = process.env.NODE_ENV === "production" || process.argv.includes("--prod");
const PORT = process.env.PORT || 3001;
// Les profils de démo répondent automatiquement. À désactiver en production : DEMO_BOTS=0
const DEMO_BOTS = (process.env.DEMO_BOTS ?? (PROD ? "0" : "1")) === "1";
const UPLOADS = path.join(here, "uploads");
fs.mkdirSync(UPLOADS, { recursive: true });
if (DEMO_BOTS) seedDemos();

const VILLES = ["Cotonou", "Abomey-Calavi", "Porto-Novo", "Parakou", "Bohicon", "Ouidah", "Natitingou", "Autre"];
const ENVIES = ["Du fun", "Du flirt", "Plus si affinités", "Discret"];
const GENRES = ["homme", "femme", "autre"];
const CHERCHE = ["hommes", "femmes", "tous"];
const DAY = 86400000;

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "6mb" }));
app.use("/uploads", express.static(UPLOADS, { maxAge: "7d" }));

// ───────── utilitaires ─────────
const err = (res, code, message) => res.status(code).json({ error: message });
const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function readCookie(req, name) {
  const m = (req.headers.cookie || "").split(";").map((c) => c.trim()).find((c) => c.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
function setSession(res, userId, remember) {
  const token = crypto.randomBytes(32).toString("hex");
  const life = remember ? 30 * DAY : DAY;
  db.prepare("INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,?)").run(token, userId, Date.now() + life);
  // « Se souvenir de moi » : cookie de 30 jours ; sinon cookie de session (effacé à la fermeture du navigateur)
  res.setHeader("Set-Cookie", `ma_session=${token}; HttpOnly; SameSite=Lax; Path=/${remember ? `; Max-Age=${30 * 86400}` : ""}${PROD ? "; Secure" : ""}`);
}

const photosStmt = db.prepare("SELECT id, url FROM user_photos WHERE user_id = ? ORDER BY pos, id");
const isOnline = (u) => (u.demo ? DEMO_BOTS : !!u.last_seen && Date.now() - u.last_seen < 2 * 60 * 1000);
function parseInterests(u) { try { return JSON.parse(u.interests || "[]"); } catch { return []; } }

function publicUser(u) {
  const photos = photosStmt.all(u.id);
  return {
    id: u.id, pseudo: u.pseudo, age: ageFrom(u.birth_date), genre: u.genre, ville: u.ville, quartier: u.quartier,
    envie: u.envie, bio: u.bio, interests: parseInterests(u), photos, photo: photos[0]?.url ?? null,
    online: isOnline(u), last_seen: u.last_seen, demo: !!u.demo,
  };
}
function privateUser(u) {
  return {
    ...publicUser(u), nom: u.nom, email: u.email, birth_date: u.birth_date, cherche: u.cherche,
    age_min: u.age_min, age_max: u.age_max, profile_done: !!u.profile_done,
  };
}

function auth(req, res, next) {
  const token = readCookie(req, "ma_session");
  if (!token) return err(res, 401, "Connecte-toi pour continuer.");
  const row = db.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?").get(token, Date.now());
  if (!row) return err(res, 401, "Ta session a expiré. Reconnecte-toi.");
  if (!row.last_seen || Date.now() - row.last_seen > 30000) db.prepare("UPDATE users SET last_seen=? WHERE id=?").run(Date.now(), row.id);
  req.user = row;
  req.token = token;
  next();
}
// Les routes de l'appli (découverte, messages…) exigent un profil terminé
function ready(req, res, next) {
  if (!req.user.profile_done) return err(res, 403, "Complète ton profil pour continuer.");
  next();
}

const tries = new Map();
function tooMany(key) {
  const now = Date.now();
  const t = (tries.get(key) || []).filter((x) => now - x < 10 * 60 * 1000);
  tries.set(key, t);
  return t.length >= 10;
}
const swiped = (a, b) => db.prepare("SELECT kind FROM swipes WHERE from_id=? AND to_id=?").get(a, b)?.kind === "like";
const matched = (a, b) => swiped(a, b) && swiped(b, a);
const blocked = (a, b) => !!db.prepare("SELECT 1 FROM blocks WHERE (from_id=? AND to_id=?) OR (from_id=? AND to_id=?)").get(a, b, b, a);

// ───────── authentification ─────────
app.post("/api/auth/register", (req, res) => {
  const b = req.body || {};
  const nom = clean(b.nom, 60);
  const email = clean(b.email, 120).toLowerCase();
  if (nom.length < 2) return err(res, 400, "Indique ton nom complet.");
  if (!EMAIL.test(email)) return err(res, 400, "Cette adresse e-mail n'a pas l'air correcte.");
  if (String(b.password || "").length < 8) return err(res, 400, "Le mot de passe doit faire au moins 8 caractères.");
  if (b.majeur !== true) return err(res, 400, "Tu dois confirmer avoir 18 ans ou plus.");
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) return err(res, 409, "Un compte existe déjà avec cet e-mail. Connecte-toi plutôt.");
  const { salt, hash } = hashPassword(String(b.password));
  const pseudo = nom.split(/\s+/)[0].slice(0, 20);
  const r = db.prepare("INSERT INTO users (email,pass_salt,pass_hash,nom,pseudo,created_at,last_seen) VALUES (?,?,?,?,?,?,?)")
    .run(email, salt, hash, nom, pseudo, Date.now(), Date.now());
  setSession(res, Number(r.lastInsertRowid), true);
  res.status(201).json({ user: privateUser(db.prepare("SELECT * FROM users WHERE id=?").get(r.lastInsertRowid)) });
});

app.post("/api/auth/login", (req, res) => {
  const email = clean(req.body?.email, 120).toLowerCase();
  const key = req.ip + "|" + email;
  if (tooMany(key)) return err(res, 429, "Trop d'essais. Attends quelques minutes avant de réessayer.");
  const u = db.prepare("SELECT * FROM users WHERE email = ? AND demo = 0").get(email);
  if (!u || !checkPassword(String(req.body?.password || ""), u.pass_salt, u.pass_hash)) {
    tries.get(key).push(Date.now());
    return err(res, 401, "E-mail ou mot de passe incorrect.");
  }
  setSession(res, u.id, req.body?.remember === true);
  res.json({ user: privateUser(u) });
});

app.post("/api/auth/logout", auth, (req, res) => {
  db.prepare("DELETE FROM sessions WHERE token = ?").run(req.token);
  res.setHeader("Set-Cookie", "ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  res.json({ ok: true });
});

// Mot de passe oublié. Sans service d'e-mail, le lien est renvoyé uniquement en développement.
app.post("/api/auth/forgot", (req, res) => {
  const email = clean(req.body?.email, 120).toLowerCase();
  if (!EMAIL.test(email)) return err(res, 400, "Cette adresse e-mail n'a pas l'air correcte.");
  const u = db.prepare("SELECT id FROM users WHERE email = ? AND demo = 0").get(email);
  let dev_link;
  if (u) {
    const token = crypto.randomBytes(32).toString("hex");
    db.prepare("INSERT INTO reset_tokens (token_hash,user_id,expires_at) VALUES (?,?,?)")
      .run(crypto.createHash("sha256").update(token).digest("hex"), u.id, Date.now() + 60 * 60 * 1000);
    const link = `${req.headers.origin || "http://localhost:5173"}/reinitialiser?token=${token}`;
    console.log(`[mot de passe oublié] lien pour ${email} : ${link}`);
    if (!PROD) dev_link = link;
  }
  res.json({ ok: true, dev_link });
});

app.post("/api/auth/reset", (req, res) => {
  const hash = crypto.createHash("sha256").update(String(req.body?.token || "")).digest("hex");
  const row = db.prepare("SELECT * FROM reset_tokens WHERE token_hash = ? AND expires_at > ?").get(hash, Date.now());
  if (!row) return err(res, 400, "Ce lien a expiré ou n'est pas valide. Refais une demande.");
  if (String(req.body?.password || "").length < 8) return err(res, 400, "Le mot de passe doit faire au moins 8 caractères.");
  const { salt, hash: ph } = hashPassword(String(req.body.password));
  db.prepare("UPDATE users SET pass_salt=?, pass_hash=? WHERE id=?").run(salt, ph, row.user_id);
  db.prepare("DELETE FROM reset_tokens WHERE user_id=?").run(row.user_id);
  db.prepare("DELETE FROM sessions WHERE user_id=?").run(row.user_id);
  res.json({ ok: true });
});

// ───────── mon compte et mon profil ─────────
app.get("/api/me", auth, (req, res) => res.json({ user: privateUser(req.user) }));

function validBirth(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return null;
  const a = ageFrom(s);
  return a !== null && a >= 18 && a <= 99 ? s : null;
}

// Création et modification du profil. Avec complete:true, on vérifie les champs obligatoires.
app.put("/api/me", auth, (req, res) => {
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
  const interests = b.interests === undefined ? parseInterests(cur)
    : [...new Set((Array.isArray(b.interests) ? b.interests : []).map((x) => clean(x, 24)).filter(Boolean))].slice(0, 8);
  const amin = parseInt(b.age_min ?? cur.age_min, 10), amax = parseInt(b.age_max ?? cur.age_max, 10);
  if (!(amin >= 18 && amax <= 99 && amin <= amax)) return err(res, 400, "La fourchette d'âge doit être comprise entre 18 et 99 ans.");
  let done = !!cur.profile_done;
  if (b.complete === true) {
    if (!birth) return err(res, 400, "Indique ta date de naissance.");
    if (!genre) return err(res, 400, "Indique ton genre.");
    if (!ville) return err(res, 400, "Indique ta localisation.");
    done = true;
  }
  db.prepare(`UPDATE users SET nom=?,pseudo=?,birth_date=?,genre=?,cherche=?,ville=?,quartier=?,envie=?,bio=?,interests=?,age_min=?,age_max=?,profile_done=? WHERE id=?`)
    .run(nom, nom.split(/\s+/)[0].slice(0, 20), birth, genre, cherche, ville, clean(b.quartier ?? cur.quartier, 40), envie,
      clean(b.bio ?? cur.bio, 300), JSON.stringify(interests), amin, amax, done ? 1 : 0, cur.id);
  res.json({ user: privateUser(db.prepare("SELECT * FROM users WHERE id=?").get(cur.id)) });
});

app.put("/api/me/password", auth, (req, res) => {
  const { current, next } = req.body || {};
  if (!checkPassword(String(current || ""), req.user.pass_salt, req.user.pass_hash)) return err(res, 401, "Mot de passe actuel incorrect.");
  if (String(next || "").length < 8) return err(res, 400, "Le nouveau mot de passe doit faire au moins 8 caractères.");
  const { salt, hash } = hashPassword(String(next));
  db.prepare("UPDATE users SET pass_salt=?, pass_hash=? WHERE id=?").run(salt, hash, req.user.id);
  db.prepare("DELETE FROM sessions WHERE user_id=? AND token != ?").run(req.user.id, req.token);
  res.json({ ok: true });
});

app.delete("/api/me", auth, (req, res) => {
  if (!checkPassword(String(req.body?.password || ""), req.user.pass_salt, req.user.pass_hash)) return err(res, 401, "Mot de passe incorrect.");
  for (const p of db.prepare("SELECT url FROM user_photos WHERE user_id=?").all(req.user.id))
    if (p.url.startsWith("/uploads/")) fs.rmSync(path.join(UPLOADS, path.basename(p.url)), { force: true });
  db.prepare("DELETE FROM users WHERE id=?").run(req.user.id);
  res.setHeader("Set-Cookie", "ma_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
  res.json({ ok: true });
});

// Photos : image en data URL (jpeg / png / webp, 4 Mo max, 6 photos maximum)
app.post("/api/me/photos", auth, (req, res) => {
  if (db.prepare("SELECT COUNT(*) c FROM user_photos WHERE user_id=?").get(req.user.id).c >= 6)
    return err(res, 400, "Tu as déjà 6 photos. Supprime-en une pour en ajouter.");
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
  const name = `${req.user.id}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS, name), buf);
  const pos = db.prepare("SELECT COALESCE(MAX(pos),-1)+1 p FROM user_photos WHERE user_id=?").get(req.user.id).p;
  db.prepare("INSERT INTO user_photos (user_id,url,pos) VALUES (?,?,?)").run(req.user.id, "/uploads/" + name, pos);
  res.status(201).json({ user: privateUser(req.user) });
});

app.delete("/api/me/photos/:id", auth, (req, res) => {
  const p = db.prepare("SELECT * FROM user_photos WHERE id=? AND user_id=?").get(parseInt(req.params.id, 10), req.user.id);
  if (!p) return err(res, 404, "Photo introuvable.");
  db.prepare("DELETE FROM user_photos WHERE id=?").run(p.id);
  if (p.url.startsWith("/uploads/")) fs.rmSync(path.join(UPLOADS, path.basename(p.url)), { force: true });
  res.json({ user: privateUser(req.user) });
});

// ───────── découverte, likes, favoris ─────────
app.get("/api/discover", auth, ready, (req, res) => {
  const me = req.user;
  const { ville, envie } = req.query;
  const who = CHERCHE.includes(req.query.genre) ? req.query.genre : me.cherche;
  const want = { hommes: ["homme"], femmes: ["femme"], tous: GENRES }[who];
  const myAge = ageFrom(me.birth_date);
  const rows = db.prepare(
    `SELECT * FROM users u
     WHERE u.id != ? AND u.profile_done = 1
       AND NOT EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = ? AND s.to_id = u.id)
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = ? AND b.to_id = u.id) OR (b.from_id = u.id AND b.to_id = ?))
       AND (u.demo = 0 OR ? = 1)
     ORDER BY (u.ville = ?) DESC, u.created_at DESC LIMIT 80`
  ).all(me.id, me.id, me.id, me.id, DEMO_BOTS ? 1 : 0, me.ville);
  const favs = new Set(db.prepare("SELECT target_id FROM favorites WHERE user_id=?").all(me.id).map((r) => r.target_id));
  const list = rows
    .filter((u) => want.includes(u.genre))
    .filter((u) => u.cherche === "tous" || (u.cherche === "hommes" && me.genre === "homme") || (u.cherche === "femmes" && me.genre === "femme") || me.genre === "autre")
    .filter((u) => { const a = ageFrom(u.birth_date); return a >= me.age_min && a <= me.age_max && myAge >= u.age_min && myAge <= u.age_max; })
    .filter((u) => !VILLES.includes(ville) || u.ville === ville)
    .filter((u) => !ENVIES.includes(envie) || u.envie === envie);
  res.json({ users: list.map((u) => ({ ...publicUser(u), fav: favs.has(u.id) })) });
});

app.post("/api/swipe", auth, ready, (req, res) => {
  const to = parseInt(req.body?.to, 10);
  const kind = req.body?.kind === "like" ? "like" : "pass";
  const target = db.prepare("SELECT * FROM users WHERE id = ? AND id != ? AND profile_done = 1").get(to, req.user.id);
  if (!target || blocked(req.user.id, to)) return err(res, 404, "Profil introuvable.");
  db.prepare("INSERT OR REPLACE INTO swipes (from_id,to_id,kind,created_at) VALUES (?,?,?,?)").run(req.user.id, to, kind, Date.now());
  // Les profils de démo « aiment » en retour pour pouvoir tester la discussion
  if (kind === "like" && target.demo && DEMO_BOTS)
    db.prepare("INSERT OR REPLACE INTO swipes (from_id,to_id,kind,created_at) VALUES (?,?,?,?)").run(to, req.user.id, "like", Date.now());
  const match = kind === "like" && matched(req.user.id, to);
  res.json({ match, user: match ? publicUser(target) : null });
});

// Retour arrière : annule le dernier swipe (impossible s'il a donné un match)
app.post("/api/swipe/undo", auth, ready, (req, res) => {
  const last = db.prepare("SELECT * FROM swipes WHERE from_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1").get(req.user.id);
  if (!last) return err(res, 404, "Rien à annuler.");
  if (matched(req.user.id, last.to_id)) return err(res, 409, "Impossible : c'est déjà un match.");
  db.prepare("DELETE FROM swipes WHERE from_id=? AND to_id=?").run(req.user.id, last.to_id);
  res.json({ user: publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(last.to_id)) });
});

app.get("/api/likes", auth, ready, (req, res) => {
  const rows = db.prepare(
    `SELECT u.* FROM swipes s JOIN users u ON u.id = s.from_id
     WHERE s.to_id = ? AND s.kind = 'like'
       AND NOT EXISTS (SELECT 1 FROM swipes m WHERE m.from_id = ? AND m.to_id = s.from_id)
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id=? AND b.to_id=u.id) OR (b.from_id=u.id AND b.to_id=?))
     ORDER BY s.created_at DESC`
  ).all(req.user.id, req.user.id, req.user.id, req.user.id);
  res.json({ users: rows.map(publicUser) });
});

app.get("/api/favorites", auth, ready, (req, res) => {
  const rows = db.prepare(
    `SELECT u.* FROM favorites f JOIN users u ON u.id = f.target_id WHERE f.user_id = ?
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id=? AND b.to_id=u.id) OR (b.from_id=u.id AND b.to_id=?))
     ORDER BY f.created_at DESC`
  ).all(req.user.id, req.user.id, req.user.id);
  res.json({ users: rows.map(publicUser) });
});
app.post("/api/favorites/:id", auth, ready, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!db.prepare("SELECT 1 FROM users WHERE id=? AND id!=?").get(id, req.user.id)) return err(res, 404, "Profil introuvable.");
  db.prepare("INSERT OR IGNORE INTO favorites (user_id,target_id,created_at) VALUES (?,?,?)").run(req.user.id, id, Date.now());
  res.json({ ok: true });
});
app.delete("/api/favorites/:id", auth, ready, (req, res) => {
  db.prepare("DELETE FROM favorites WHERE user_id=? AND target_id=?").run(req.user.id, parseInt(req.params.id, 10));
  res.json({ ok: true });
});

app.get("/api/matches", auth, ready, (req, res) => {
  const me = req.user.id;
  const rows = db.prepare(
    `SELECT u.*,
       (SELECT body FROM messages m WHERE (m.from_id=? AND m.to_id=u.id) OR (m.from_id=u.id AND m.to_id=?) ORDER BY m.id DESC LIMIT 1) AS last_body,
       (SELECT created_at FROM messages m WHERE (m.from_id=? AND m.to_id=u.id) OR (m.from_id=u.id AND m.to_id=?) ORDER BY m.id DESC LIMIT 1) AS last_at,
       (SELECT COUNT(*) FROM messages m WHERE m.from_id=u.id AND m.to_id=? AND m.read_at IS NULL) AS unread,
       MAX(x.created_at, y.created_at) AS matched_at
     FROM swipes x
     JOIN swipes y ON y.from_id = x.to_id AND y.to_id = x.from_id AND y.kind = 'like'
     JOIN users u ON u.id = x.to_id
     WHERE x.from_id = ? AND x.kind = 'like'
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id=? AND b.to_id=u.id) OR (b.from_id=u.id AND b.to_id=?))
     ORDER BY COALESCE(last_at, matched_at) DESC`
  ).all(me, me, me, me, me, me, me, me);
  res.json({ matches: rows.map((r) => ({ ...publicUser(r), last_body: r.last_body, last_at: r.last_at, unread: r.unread, matched_at: r.matched_at })) });
});

// ───────── messages ─────────
const REPLIES = [
  "Salut ! Content de voir que tu m'as écrit 😊",
  "Ça me fait plaisir. Tu sors souvent le week-end ?",
  "Haha, j'aime bien ton style. On se voit où ?",
  "Je suis plutôt libre vendredi soir, et toi ?",
  "Dans un endroit public pour commencer, ça te va ?",
];
app.get("/api/messages/:id", auth, ready, (req, res) => {
  const other = parseInt(req.params.id, 10);
  if (!matched(req.user.id, other) || blocked(req.user.id, other)) return err(res, 403, "Vous n'êtes pas encore en match.");
  db.prepare("UPDATE messages SET read_at=? WHERE from_id=? AND to_id=? AND read_at IS NULL").run(Date.now(), other, req.user.id);
  const after = parseInt(req.query.after, 10) || 0;
  const rows = db.prepare(
    `SELECT id, from_id, body, created_at FROM messages
     WHERE id > ? AND ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?)) ORDER BY id ASC LIMIT 200`
  ).all(after, req.user.id, other, other, req.user.id);
  res.json({ messages: rows });
});

app.post("/api/messages/:id", auth, ready, (req, res) => {
  const other = parseInt(req.params.id, 10);
  const body = clean(req.body?.body, 1000);
  if (!body) return err(res, 400, "Écris un message d'abord.");
  if (!matched(req.user.id, other) || blocked(req.user.id, other)) return err(res, 403, "Vous n'êtes pas encore en match.");
  const r = db.prepare("INSERT INTO messages (from_id,to_id,body,created_at) VALUES (?,?,?,?)").run(req.user.id, other, body, Date.now());
  const target = db.prepare("SELECT demo FROM users WHERE id=?").get(other);
  if (target?.demo && DEMO_BOTS) {
    const n = db.prepare("SELECT COUNT(*) c FROM messages WHERE from_id=? AND to_id=?").get(other, req.user.id).c;
    setTimeout(() => {
      db.prepare("INSERT INTO messages (from_id,to_id,body,created_at) VALUES (?,?,?,?)").run(other, req.user.id, REPLIES[n % REPLIES.length], Date.now());
    }, 1800);
  }
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// ───────── sécurité, aide ─────────
app.get("/api/blocks", auth, (req, res) => {
  const rows = db.prepare("SELECT u.* FROM blocks b JOIN users u ON u.id = b.to_id WHERE b.from_id = ?").all(req.user.id);
  res.json({ users: rows.map(publicUser) });
});
app.post("/api/block/:id", auth, (req, res) => {
  const other = parseInt(req.params.id, 10);
  if (!db.prepare("SELECT 1 FROM users WHERE id=?").get(other)) return err(res, 404, "Profil introuvable.");
  db.prepare("INSERT OR IGNORE INTO blocks (from_id,to_id) VALUES (?,?)").run(req.user.id, other);
  res.json({ ok: true });
});
app.delete("/api/block/:id", auth, (req, res) => {
  db.prepare("DELETE FROM blocks WHERE from_id=? AND to_id=?").run(req.user.id, parseInt(req.params.id, 10));
  res.json({ ok: true });
});
app.post("/api/report/:id", auth, (req, res) => {
  const other = parseInt(req.params.id, 10);
  const reason = clean(req.body?.reason, 300);
  if (!reason) return err(res, 400, "Dis-nous ce qui ne va pas.");
  db.prepare("INSERT INTO reports (from_id,to_id,reason,created_at) VALUES (?,?,?,?)").run(req.user.id, other, reason, Date.now());
  db.prepare("INSERT OR IGNORE INTO blocks (from_id,to_id) VALUES (?,?)").run(req.user.id, other);
  res.json({ ok: true });
});
app.post("/api/support", auth, (req, res) => {
  const subject = clean(req.body?.subject, 80), message = clean(req.body?.message, 2000);
  if (subject.length < 3 || message.length < 10) return err(res, 400, "Décris ton problème en quelques mots (objet et message).");
  db.prepare("INSERT INTO support (user_id,subject,message,created_at) VALUES (?,?,?,?)").run(req.user.id, subject, message, Date.now());
  res.status(201).json({ ok: true });
});

app.get("/api/health", (_req, res) => res.json({ ok: true, demo: DEMO_BOTS }));
app.use("/api", (_req, res) => err(res, 404, "Route inconnue."));

// En production, le serveur sert aussi le site compilé
if (PROD) {
  const dist = path.join(here, "..", "dist");
  app.use(express.static(dist));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.listen(PORT, () => console.log(`API LoveLink prête sur http://localhost:${PORT} (démo: ${DEMO_BOTS ? "oui" : "non"})`));
