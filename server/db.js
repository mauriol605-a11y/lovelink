import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = process.env.DB_FILE || path.join(here, "data.db");

// Une base créée par une ancienne version du projet (schéma différent) empêcherait l'API de démarrer.
// On la met alors de côté (copie de sauvegarde) et on repart sur une base neuve.
function openDb() {
  if (fs.existsSync(DB_FILE)) {
    let old = false;
    try {
      const probe = new DatabaseSync(DB_FILE);
      const cols = probe.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
      old = cols.length > 0 && !["nom", "birth_date", "profile_done"].every((c) => cols.includes(c));
      probe.close();
    } catch {
      old = true;
    }
    if (old) {
      const backup = DB_FILE.replace(/\.db$/, "") + `.ancienne-${Date.now()}.db`;
      for (const ext of ["", "-wal", "-shm"]) if (fs.existsSync(DB_FILE + ext)) fs.renameSync(DB_FILE + ext, backup + ext);
      console.warn(`[base de données] ancienne version détectée : sauvegardée dans ${path.basename(backup)}, nouvelle base créée.`);
    }
  }
  return new DatabaseSync(DB_FILE);
}
export const db = openDb();

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  pass_salt TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  nom TEXT NOT NULL,                    -- nom complet (privé)
  pseudo TEXT NOT NULL,                 -- prénom affiché aux autres
  birth_date TEXT,                      -- AAAA-MM-JJ (l'âge est calculé)
  genre TEXT NOT NULL DEFAULT '',       -- homme | femme | autre
  cherche TEXT NOT NULL DEFAULT 'tous', -- hommes | femmes | tous
  ville TEXT NOT NULL DEFAULT '',
  quartier TEXT NOT NULL DEFAULT '',
  envie TEXT NOT NULL DEFAULT 'Du flirt',
  bio TEXT NOT NULL DEFAULT '',
  interests TEXT NOT NULL DEFAULT '[]',
  age_min INTEGER NOT NULL DEFAULT 18,
  age_max INTEGER NOT NULL DEFAULT 99,
  profile_done INTEGER NOT NULL DEFAULT 0,
  last_seen INTEGER,
  demo INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  pos INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS swipes (
  from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                   -- like | pass
  created_at INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id)
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, target_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_msg_pair ON messages (from_id, to_id, id);

CREATE TABLE IF NOT EXISTS blocks (
  from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (from_id, to_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS support (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`);

// ── Mots de passe ──
export function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}
export function checkPassword(password, salt, hash) {
  const a = Buffer.from(crypto.scryptSync(password, salt, 64).toString("hex"));
  const b = Buffer.from(hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ── Âge calculé à partir de la date de naissance ──
export function ageFrom(birth) {
  if (!birth) return null;
  const d = new Date(birth + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

// ── Profils de démonstration (uniquement en développement, voir DEMO_BOTS) ──
const DEMOS = [
  ["Aïcha Dossou", 26, "femme", "tous", "Cotonou", "Fidjrossè", "Du fun", "Je finis tard le boulot. J'aime les brochettes sur la plage et les gens qui rient fort.", ["Plage", "Cuisine", "Musique"]],
  ["Prince Adjovi", 29, "homme", "femmes", "Cotonou", "Haie Vive", "Du flirt", "Pas de drame, pas de prise de tête. Un verre, et on voit comment ça se passe.", ["Sport", "Sorties", "Cinéma"]],
  ["Nadège Hounsou", 24, "femme", "hommes", "Porto-Novo", "Ouando", "Plus si affinités", "Étudiante et curieuse. Je préfère qu'on se parle un peu avant de se voir.", ["Lecture", "Voyage", "Art"]],
  ["Koffi Mensah", 31, "homme", "femmes", "Parakou", "Banikanni", "Discret", "Je reste discret et j'attends la même chose de toi. Réponse rapide, promis.", ["Photographie", "Nature"]],
  ["Fanta Sossa", 27, "femme", "hommes", "Cotonou", "Akpakpa", "Du flirt", "Maquis le vendredi, grasse matinée le samedi. Tu me suis ?", ["Danse", "Mode", "Soirées"]],
  ["Yves Tossou", 33, "homme", "femmes", "Bohicon", "Centre", "Du fun", "Chauffeur la journée, danseur la nuit. Je sais, tu me vois déjà.", ["Danse", "Musique", "Sport"]],
  ["Sènami Agbo", 25, "femme", "hommes", "Ouidah", "Zoungbodji", "Plus si affinités", "J'aime les longues discussions et la mer. Le reste, on verra.", ["Plage", "Voyage", "Lecture"]],
  ["Rodrigue Kpadonou", 28, "homme", "tous", "Abomey-Calavi", "Godomey", "Du fun", "Informaticien. Sérieux au travail, beaucoup moins le week-end.", ["Jeux vidéo", "Cinéma", "Humour"]],
];

export function seedDemos() {
  if (db.prepare("SELECT COUNT(*) c FROM users WHERE demo = 1").get().c > 0) return;
  const ins = db.prepare(
    `INSERT INTO users (email,pass_salt,pass_hash,nom,pseudo,birth_date,genre,cherche,ville,quartier,envie,bio,interests,profile_done,last_seen,demo,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,1,?)`
  );
  // Les profils de démo utilisent des paysages du Bénin (pas de visages de vraies personnes)
  const SCENES = ["fidj-sunset", "nokoue-p", "sunset", "beach", "night", "nokoue", "fidj-sunset2", "pendjari"];
  const addPhoto = db.prepare("INSERT INTO user_photos (user_id,url,pos) VALUES (?,?,?)");
  let k = 0;
  for (const [nom, age, genre, cherche, ville, quartier, envie, bio, interests] of DEMOS) {
    const { salt, hash } = hashPassword(crypto.randomBytes(24).toString("hex"));
    const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - age); d.setUTCDate(d.getUTCDate() - 40);
    const pseudo = nom.split(" ")[0];
    const r = ins.run(`demo.${pseudo.toLowerCase().replace(/[^a-z]/g, "")}@demo.local`, salt, hash, nom, pseudo, d.toISOString().slice(0, 10),
      genre, cherche, ville, quartier, envie, bio, JSON.stringify(interests), Date.now(), Date.now());
    for (let j = 0; j < 3; j++) addPhoto.run(Number(r.lastInsertRowid), `/photos/${SCENES[(k + j * 3) % SCENES.length]}.jpg`, j);
    k++;
  }
}
