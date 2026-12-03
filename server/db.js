import crypto from "node:crypto";
import { MongoClient, ObjectId, GridFSBucket } from "mongodb";
import { ensureDevDatabase } from "./dev-db.js";

const PROD = process.env.NODE_ENV === "production" || process.argv.includes("--prod");

// Collections (renseignées par connect())
export const col = {};
export let db = null;
export let photoBucket = null;
export let verifBucket = null;
let client = null;
let dev = null;

// Nom de la base : MONGODB_DB, sinon celui de l'URI, sinon « lovelink »
function dbNameFrom(uri) {
  if (process.env.MONGODB_DB) return process.env.MONGODB_DB;
  try { return new URL(uri).pathname.replace(/^\//, "") || "lovelink"; } catch { return "lovelink"; }
}

// Connexion : MONGODB_URI (MongoDB Atlas, serveur, Docker…) ou, en développement seulement, un MongoDB local démarré automatiquement.
export async function connect({ log = console.log, uri: forcedUri, dbName } = {}) {
  let uri = forcedUri || process.env.MONGODB_URI;
  if (!uri) {
    if (PROD) throw new Error("MONGODB_URI est obligatoire en production (voir .env.example).");
    dev = await ensureDevDatabase({ log });
    uri = dev.uri;
  }
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000, maxPoolSize: Number(process.env.MONGODB_POOL_MAX || 20) });
  await client.connect();
  db = client.db(dbName || dbNameFrom(uri));
  for (const n of ["users", "sessions", "swipes", "favorites", "messages", "blocks", "reports", "reset_tokens", "support", "counters", "orders", "verifications", "admin_users", "admin_sessions", "admin_audit", "settings"]) col[n] = db.collection(n);
  photoBucket = new GridFSBucket(db, { bucketName: "photos" });
  verifBucket = new GridFSBucket(db, { bucketName: "verifs" }); // pièces de vérification : privées, supprimées après décision
  await ensureIndexes();
  return db.databaseName;
}

export async function close() {
  await client?.close().catch(() => {});
  await dev?.stop().catch(() => {});
}
export const getClient = () => client;

// Index créés (une seule fois) au démarrage : unicité, rapidité des recherches et expiration automatique des sessions.
export async function ensureIndexes() {
  // Anciens objectifs (« Du fun », « Du flirt »…) remplacés par la nouvelle liste.
  for (const [ancien, nouveau] of Object.entries({ "Du fun": "Sortir et partager des moments", "Du flirt": "Faire connaissance", "Plus si affinités": "Une relation sérieuse", "Discret": "Faire connaissance" }))
    await col.users.updateMany({ envie: ancien }, { $set: { envie: nouveau } }).catch(() => {});
  await col.admin_users.dropIndex("username_1").catch(() => {}); // ancien index créé par erreur pendant le développement
  await Promise.all([
    col.users.createIndex({ email: 1 }, { unique: true }),
    col.users.createIndex({ profile_done: 1, created_at: -1 }),
    col.sessions.createIndex({ token_hash: 1 }, { unique: true }),
    col.sessions.createIndex({ user_id: 1 }),
    col.sessions.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
    col.swipes.createIndex({ from_id: 1, to_id: 1 }, { unique: true }),
    col.swipes.createIndex({ to_id: 1, kind: 1 }),
    col.swipes.createIndex({ from_id: 1, created_at: -1 }),
    col.favorites.createIndex({ user_id: 1, target_id: 1 }, { unique: true }),
    col.messages.createIndex({ seq: 1 }, { unique: true }),
    col.messages.createIndex({ from_id: 1, to_id: 1, seq: 1 }),
    col.messages.createIndex({ to_id: 1, read_at: 1 }),
    col.blocks.createIndex({ from_id: 1, to_id: 1 }, { unique: true }),
    col.blocks.createIndex({ to_id: 1 }),
    col.reset_tokens.createIndex({ token_hash: 1 }, { unique: true }),
    col.reset_tokens.createIndex({ user_id: 1 }),
    col.reset_tokens.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
    col.reports.createIndex({ to_id: 1 }),
    col.support.createIndex({ created_at: -1 }),
    col.users.createIndex({ ref_code: 1 }, { unique: true, partialFilterExpression: { ref_code: { $type: "string" } } }),
    col.orders.createIndex({ user_id: 1, created_at: -1 }),
    col.orders.createIndex({ reference: 1 }, { unique: true }),
    col.orders.createIndex({ fedapay_id: 1 }, { unique: true, partialFilterExpression: { fedapay_id: { $type: "number" } } }),
    col.verifications.createIndex({ user_id: 1 }, { unique: true }),
    col.admin_users.createIndex({ email: 1 }, { unique: true }),
    col.admin_sessions.createIndex({ token_hash: 1 }, { unique: true }),
    col.admin_sessions.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
    col.admin_audit.createIndex({ ts: -1 }),
    col.reports.createIndex({ status: 1, created_at: -1 }),
    col.support.createIndex({ status: 1, created_at: -1 }),
    col.users.createIndex({ created_at: -1 }),
    col.verifications.createIndex({ status: 1, created_at: 1 }),
  ]);
}

// Numéro croissant (messages) : ordre fiable même avec plusieurs instances du serveur
export async function nextSeq(name) {
  const r = await col.counters.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" });
  return r.seq;
}

// Identifiants : ObjectId en base, texte hexadécimal dans l'API
export const oid = (v) => (typeof v === "string" && /^[a-f0-9]{24}$/i.test(v) ? new ObjectId(v) : v instanceof ObjectId ? v : null);
export const sid = (v) => (v == null ? v : String(v));
export { ObjectId };

// ───── Mots de passe et jetons ─────
export function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") };
}
export function checkPassword(password, salt, hash) {
  const a = Buffer.from(crypto.scryptSync(password, salt, 64).toString("hex"));
  const b = Buffer.from(hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

// ───── Âge calculé à partir de la date de naissance ─────
export function ageFrom(birth) {
  if (!birth) return null;
  const d = new Date(String(birth).slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}
// Date (AAAA-MM-JJ) d'il y a n ans : sert à filtrer par tranche d'âge directement dans la base
export function dateYearsAgo(n) {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return d.toISOString().slice(0, 10);
}
