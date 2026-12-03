// Modèle économique de LoveLink : essai gratuit, Premium, achats à l'unité (boost, coups de cœur), badge « vérifié », parrainage.
// Paiements : FedaPay (Mobile Money). Chaque transaction est marquée « LoveLink » (description, référence LL-…, métadonnées)
// pour la reconnaître parmi les autres projets du même compte FedaPay.
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { col, verifBucket, oid, sid, ObjectId } from "./db.js";
import { settings } from "./settings.js";
import { notifyAdmin } from "./admin/events.js";

const DAY = 86400000;
// Valeurs modifiables dans l'espace administrateur (Réglages)
export const trialDays = () => settings().trial_days;
export const referralDays = () => settings().referral_days;
export const referralHearts = () => settings().referral_hearts;
export const welcomeHearts = () => settings().welcome_hearts;
const REFERRAL_MAX = 30; // parrainages récompensés au maximum par membre

// ───── Catalogue (prix en FCFA) ─────
export const PRODUCTS = {
  boost: { label: "Boost 24 h", amount: 500, info: "Votre profil passe en tête des cartes pendant 24 heures." },
  coeurs: { label: "5 coups de cœur", amount: 500, hearts: 5, info: "Un coup de cœur passe devant les autres : la personne le voit tout de suite." },
  weekend: { label: "Pass Week-end", amount: 1500, days: 3, hearts: 5, info: "3 jours de Premium + 5 coups de cœur." },
  diaspora: { label: "Pass Diaspora", amount: 5000, days: 30, hearts: 20, info: "30 jours de Premium + 20 coups de cœur, pour les Béninois de l'étranger." },
  verif: { label: "Badge Profil vérifié", amount: 1000, info: "Paiement unique. Vérification de votre identité par notre équipe." },
};
export const priceOf = (id) => settings().prices[id] ?? PRODUCTS[id].amount;

// ───── État Premium d'un membre ─────
export const trialEnds = (u) => (u.created_at || 0) + trialDays() * DAY;
export const premiumEnds = (u) => Math.max(trialEnds(u), u.premium_until || 0);
// Équipe (administrateurs) : tout est offert sur le site client, rien n'est payant pour eux.
// Équipe = adresses de ADMIN_EMAILS + comptes actifs de l'espace administrateur (liste rafraîchie chaque minute).
let staff = new Set();
export async function refreshStaff() {
  try {
    const env = (process.env.ADMIN_EMAILS || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    const rows = await col.admin_users.find({ active: true }, { projection: { email: 1 } }).toArray();
    staff = new Set([...env, ...rows.map((r) => String(r.email || "").toLowerCase())].filter(Boolean));
    // Badge « vérifié » et profil mis en avant en permanence pour l'équipe (visibles des autres membres)
    if (staff.size) await col.users.updateMany({ email: { $in: [...staff] } }, { $set: { verified: true, verify_paid: true, boost_until: Date.now() + 365 * DAY } });
  } catch {}
}
setInterval(refreshStaff, 60000).unref?.();
export const isStaff = (u) => !!u?.email && staff.has(String(u.email).toLowerCase());
export const isPremium = (u) => isStaff(u) || Date.now() < premiumEnds(u);

export function billingInfo(u) {
  const now = Date.now();
  return {
    staff: isStaff(u),
    premium: isPremium(u),
    on_trial: !isStaff(u) && now < trialEnds(u) && now >= (u.premium_until || 0),
    trial_ends: trialEnds(u),
    premium_until: premiumEnds(u),
    hearts: isStaff(u) ? 999 : u.hearts || 0,
    boost_until: isStaff(u) ? now + 30 * DAY : u.boost_until && u.boost_until > now ? u.boost_until : null,
    verified: !!u.verified || isStaff(u),
    verify_paid: !!u.verify_paid,
    verification: u.verified ? "approved" : u.verification || "none",
    verification_note: u.verification_note || "",
    ref_code: u.ref_code || null,
    referral_count: u.referral_count || 0,
    };
}

// Prolonge le Premium / ajoute des coups de cœur (mise à jour atomique)
export const grant = (userId, { days = 0, hearts = 0, boostHours = 0 } = {}) => {
  const now = Date.now();
  const set = {};
  if (days) set.premium_until = { $add: [{ $max: [{ $ifNull: ["$premium_until", 0] }, now] }, days * DAY] };
  if (hearts) set.hearts = { $add: [{ $ifNull: ["$hearts", 0] }, hearts] };
  if (boostHours) set.boost_until = { $add: [{ $max: [{ $ifNull: ["$boost_until", 0] }, now] }, boostHours * 3600000] };
  return col.users.updateOne({ _id: userId }, [{ $set: set }]);
};

// ───── Parrainage ─────
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newRefCode() {
  const b = crypto.randomBytes(6);
  return "LL" + Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join("");
}
// Récompense filleul et parrain une seule fois, quand le filleul a terminé son profil (évite les faux comptes)
export async function rewardReferral(user) {
  if (!user.referred_by) return;
  const claim = await col.users.updateOne({ _id: user._id, referral_rewarded: { $ne: true } }, { $set: { referral_rewarded: true } });
  if (!claim.modifiedCount) return;
  await grant(user._id, { days: referralDays(), hearts: referralHearts() });
  const boss = await col.users.findOneAndUpdate(
    { _id: user.referred_by, referral_count: { $not: { $gte: REFERRAL_MAX } } },
    { $inc: { referral_count: 1 } },
  );
  if (boss) await grant(boss._id, { days: referralDays(), hearts: referralHearts() });
}

// ───── Images (vérification) ─────
export function parseImage(dataUri) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUri || "");
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 4 * 1024 * 1024) return null;
  const sig = buf.subarray(0, 12);
  const ok =
    (m[1] === "image/jpeg" && sig[0] === 0xff && sig[1] === 0xd8) ||
    (m[1] === "image/png" && sig[0] === 0x89 && sig.subarray(1, 4).toString() === "PNG") ||
    (m[1] === "image/webp" && sig.subarray(0, 4).toString() === "RIFF" && sig.subarray(8, 12).toString() === "WEBP");
  return ok ? { mime: m[1], buf } : null;
}
const putVerif = (buf, name, mime) => new Promise((resolve, reject) => {
  const up = verifBucket.openUploadStream(name, { metadata: { contentType: mime } });
  up.once("error", reject);
  up.once("finish", () => resolve(up.id));
  Readable.from(buf).pipe(up);
});
export const dropVerifFiles = async (v) => { for (const id of [v?.selfie_id, v?.doc_id]) if (id) await verifBucket.delete(id).catch(() => {}); };

// ───── FedaPay ─────
const FEDA_KEY = process.env.FEDAPAY_SECRET_KEY || "";
const FEDA_ENV = (process.env.FEDAPAY_ENV || (FEDA_KEY.startsWith("sk_live") ? "live" : "sandbox")).toLowerCase();
const FEDA_API = FEDA_ENV === "live" ? "https://api.fedapay.com/v1" : "https://sandbox-api.fedapay.com/v1";
const WEBHOOK_SECRET = process.env.FEDAPAY_WEBHOOK_SECRET || "";
export const fedaEnabled = () => !!FEDA_KEY;

async function feda(method, path, body) {
  const r = await fetch(FEDA_API + path, {
    method,
    headers: { Authorization: `Bearer ${FEDA_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.message || j?.error?.message || `FedaPay a répondu ${r.status}`);
  return j;
}
const unwrapTx = (j) => j?.["v1/transaction"] || j?.transaction || j;

// ───── Application d'une commande payée (une seule fois, même si FedaPay appelle plusieurs fois) ─────
async function fulfill(order) {
  const claim = await col.orders.findOneAndUpdate({ _id: order._id, status: { $ne: "paid" } }, { $set: { status: "paid", paid_at: Date.now() } });
  if (!claim) return false;
  const p = PRODUCTS[order.product];
  if (order.product === "boost") await grant(order.user_id, { boostHours: 24 });
  else if (order.product === "verif") await col.users.updateOne({ _id: order.user_id }, { $set: { verify_paid: true } });
  else await grant(order.user_id, { days: p.days || 0, hearts: p.hearts || 0 });
  notifyAdmin("payment", { product: order.product, amount: order.amount, reference: order.reference });
  return true;
}

// Interroge FedaPay (on ne fait jamais confiance à ce que le navigateur ou un webhook affirme) puis applique la commande si elle est payée
async function settle(order) {
  if (order.status === "paid") return "paid";
  if (!order.fedapay_id || !fedaEnabled()) return order.status;
  const tx = unwrapTx(await feda("GET", `/transactions/${order.fedapay_id}`));
  const okRef = tx.merchant_reference === order.reference;
  const okAmount = Number(tx.amount) === order.amount;
  const okSite = !tx.custom_metadata || tx.custom_metadata.site === "lovelink";
  if (!okRef || !okAmount || !okSite) {
    console.error("[paiement] transaction incohérente", order.reference);
    return order.status;
  }
  if (tx.status === "approved" || tx.status === "transferred") { await fulfill(order); return "paid"; }
  if (["declined", "canceled", "refunded"].includes(tx.status)) {
    await col.orders.updateOne({ _id: order._id, status: "pending" }, { $set: { status: "failed" } });
    return "failed";
  }
  return "pending";
}

export const recheckOrder = (order) => settle(order);

export function mountBilling(app, { auth, ready, h, err, clean, publicUrl, prod, privateUser }) {
  const SIMULATE = !prod && process.env.PAY_MODE === "simulate" && !fedaEnabled(); // démonstration sans argent, seulement si aucune clé FedaPay
  const baseUrl = (req) => publicUrl || (prod ? "" : req.headers.origin || "http://localhost:5173");

  // Catalogue + état
  app.get("/api/billing", auth, h(async (req, res) => {
    let fresh = await col.users.findOne({ _id: req.user._id });
    for (let i = 0; !fresh.ref_code && i < 4; i++) { // anciens comptes : on leur attribue un code de parrainage
      await col.users.updateOne({ _id: fresh._id, ref_code: null }, { $set: { ref_code: newRefCode() } }).catch(() => {});
      fresh = await col.users.findOne({ _id: req.user._id });
    }
    res.json({
      billing: billingInfo(fresh),
      products: Object.entries(PRODUCTS).map(([id, p]) => ({ id, label: p.label, amount: priceOf(id), info: p.info })),
      payments: fedaEnabled() || SIMULATE,
      trial_days: trialDays(), referral_days: referralDays(), referral_hearts: referralHearts(),
    });
  }));

  // Début d'un achat
  app.post("/api/pay/checkout", auth, ready, h(async (req, res) => {
    const product = String(req.body?.product || "");
    const p = PRODUCTS[product];
    if (!p) return err(res, 400, "Produit inconnu.");
    if (!fedaEnabled() && !SIMULATE) return err(res, 503, "Le paiement n'est pas encore disponible. Réessaie bientôt.");
    const u = req.user;
    if (isStaff(u)) return err(res, 409, "Compte équipe : tout est déjà offert, rien à payer.");
    if (product === "verif" && u.verified) return err(res, 409, "Votre profil est déjà vérifié.");
    if (product === "verif" && u.verify_paid) return err(res, 409, "Vous avez déjà payé la vérification : envoyez vos pièces.");
    if (!baseUrl(req)) return err(res, 500, "PUBLIC_URL n'est pas configuré.");
    const _id = new ObjectId();
    const order = { _id, user_id: u._id, product, amount: priceOf(product), currency: "XOF", status: "pending", reference: `LL-${_id}`, created_at: Date.now() };
    await col.orders.insertOne(order);
    if (SIMULATE) return res.json({ order: sid(_id), simulate: true });
    try {
      const names = String(u.nom || u.pseudo).split(/\s+/);
      const tx = unwrapTx(await feda("POST", "/transactions", {
        description: `LoveLink – ${p.label}`,
        amount: priceOf(product),
        currency: { iso: "XOF" },
        callback_url: `${baseUrl(req)}/app/boutique?order=${_id}`,
        merchant_reference: order.reference,
        custom_metadata: { site: "lovelink", order: sid(_id), user: sid(u._id), product },
        customer: { firstname: names[0], lastname: names.slice(1).join(" ") || names[0], email: u.email },
      }));
      const tok = await feda("POST", `/transactions/${tx.id}/token`);
      await col.orders.updateOne({ _id }, { $set: { fedapay_id: Number(tx.id) } });
      res.json({ order: sid(_id), url: tok.url });
    } catch (e) {
      console.error("[fedapay]", e.message);
      await col.orders.updateOne({ _id }, { $set: { status: "failed" } });
      err(res, 502, "Impossible de démarrer le paiement. Réessaie dans un instant.");
    }
  }));

  // Retour de la page de paiement : on vérifie auprès de FedaPay
  app.post("/api/pay/confirm", auth, h(async (req, res) => {
    const id = oid(String(req.body?.order || ""));
    const order = id && (await col.orders.findOne({ _id: id, user_id: req.user._id }));
    if (!order) return err(res, 404, "Commande introuvable.");
    let status = order.status;
    try { status = await settle(order); } catch (e) { console.error("[fedapay]", e.message); }
    res.json({ status, product: order.product, user: privateUser(await col.users.findOne({ _id: req.user._id })) });
  }));

  // Mode démonstration (développement seulement, PAY_MODE=simulate) : valide la commande sans argent
  app.post("/api/pay/simulate", auth, h(async (req, res) => {
    if (!SIMULATE) return err(res, 404, "Route inconnue.");
    const id = oid(String(req.body?.order || ""));
    const order = id && (await col.orders.findOne({ _id: id, user_id: req.user._id }));
    if (!order) return err(res, 404, "Commande introuvable.");
    await fulfill(order);
    res.json({ status: "paid", product: order.product, user: privateUser(await col.users.findOne({ _id: req.user._id })) });
  }));

  // Notification de FedaPay (« webhook ») : signature vérifiée si FEDAPAY_WEBHOOK_SECRET est défini, puis revérification auprès de FedaPay
  app.post("/api/pay/webhook", h(async (req, res) => {
    if (WEBHOOK_SECRET) {
      const sig = Object.fromEntries(String(req.headers["x-fedapay-signature"] || "").split(",").map((kv) => kv.trim().split("=")));
      const calc = crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${sig.t}.${req.rawBody || ""}`).digest("hex");
      const a = Buffer.from(calc), b = Buffer.from(String(sig.s || ""));
      if (!sig.t || a.length !== b.length || !crypto.timingSafeEqual(a, b) || Math.abs(Date.now() / 1000 - Number(sig.t)) > 600) return err(res, 400, "Signature invalide.");
    }
    const ent = req.body?.entity || {};
    const ref = String(ent.merchant_reference || "");
    // Les autres projets du compte FedaPay envoient aussi leurs événements ici : on ignore ce qui n'est pas LoveLink
    if (!ref.startsWith("LL-")) return res.json({ ok: true, ignored: true });
    const order = await col.orders.findOne({ reference: ref });
    if (order) { try { await settle({ ...order, fedapay_id: order.fedapay_id || Number(ent.id) }); } catch (e) { console.error("[fedapay]", e.message); } }
    res.json({ ok: true });
  }));

  // Historique des achats
  app.get("/api/pay/orders", auth, h(async (req, res) => {
    const rows = await col.orders.find({ user_id: req.user._id, status: { $in: ["paid", "pending"] } }).sort({ created_at: -1 }).limit(30).toArray();
    res.json({ orders: rows.map((o) => ({ id: sid(o._id), label: PRODUCTS[o.product]?.label, amount: o.amount, status: o.status, at: o.created_at, reference: o.reference })) });
  }));

  // ───── Badge « Profil vérifié » ─────
  app.post("/api/me/verification", auth, ready, h(async (req, res) => {
    const u = req.user;
    if (u.verified) return err(res, 409, "Votre profil est déjà vérifié.");
    if (!u.verify_paid) return err(res, 402, "Réglez d'abord la vérification (1 000 FCFA).");
    if (u.verification === "pending") return err(res, 409, "Votre demande est déjà en cours d'examen.");
    const selfie = parseImage(req.body?.selfie), doc = parseImage(req.body?.doc);
    if (!selfie || !doc) return err(res, 400, "Envoyez un selfie et une pièce d'identité (JPG, PNG ou WebP, 4 Mo maximum).");
    const old = await col.verifications.findOne({ user_id: u._id });
    await dropVerifFiles(old);
    const selfie_id = await putVerif(selfie.buf, `${u._id}-selfie`, selfie.mime);
    const doc_id = await putVerif(doc.buf, `${u._id}-doc`, doc.mime);
    await col.verifications.updateOne({ user_id: u._id }, { $set: { user_id: u._id, selfie_id, doc_id, selfie_type: selfie.mime, doc_type: doc.mime, status: "pending", created_at: Date.now() } }, { upsert: true });
    const nu = await col.users.findOneAndUpdate({ _id: u._id }, { $set: { verification: "pending", verification_note: "" } }, { returnDocument: "after" });
    notifyAdmin("verification", { pseudo: u.pseudo });
    res.status(201).json({ user: privateUser(nu) });
  }));
}
