// Membres et vérifications de profil
import crypto from "node:crypto";
import { col, verifBucket, oid, sid, ageFrom, sha256 } from "../db.js";
import { guard, audit, HttpError, cleanText, frStamp } from "./auth.js";
import { grant, dropVerifFiles, PRODUCTS } from "../billing.js";
import { settings } from "../settings.js";

const DAY = 86400000;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isSuspended = (u) => u.suspended === true;

export const memberRow = (u, reports = 0) => ({
  id: sid(u._id), pseudo: u.pseudo, nom: u.nom, email: u.email, ville: u.ville, genre: u.genre, age: ageFrom(u.birth_date),
  created_at: u.created_at, last_seen: u.last_seen ?? null, verified: !!u.verified, profile_done: !!u.profile_done,
  premium: (u.premium_until || 0) > Date.now() || (u.created_at || 0) + settings().trial_days * DAY > Date.now(),
  suspended: isSuspended(u), photo: u.photos?.[0]?.url || null, reports,
});

// Suppression complète d'un membre (même effet que « supprimer mon compte »)
export async function wipeMember(u, removePhoto) {
  const me = u._id;
  for (const p of u.photos || []) await removePhoto(p);
  await dropVerifFiles(await col.verifications.findOne({ user_id: me }));
  await Promise.all([
    col.verifications.deleteMany({ user_id: me }), col.sessions.deleteMany({ user_id: me }),
    col.swipes.deleteMany({ $or: [{ from_id: me }, { to_id: me }] }), col.favorites.deleteMany({ $or: [{ user_id: me }, { target_id: me }] }),
    col.messages.deleteMany({ $or: [{ from_id: me }, { to_id: me }] }), col.blocks.deleteMany({ $or: [{ from_id: me }, { to_id: me }] }),
    col.reset_tokens.deleteMany({ user_id: me }),
  ]);
  await col.users.deleteOne({ _id: me });
}

export async function suspendMember(admin, user, reason, days, source = "members") {
  const until = days > 0 ? Date.now() + days * DAY : null;
  await col.users.updateOne({ _id: user._id }, { $set: { suspended: true, suspended_until: until, suspension_reason: reason, suspended_at: Date.now() } });
  await col.sessions.deleteMany({ user_id: user._id });
  await audit(admin, "member.suspend", { member: sid(user._id), pseudo: user.pseudo, reason, days: days || "indéfinie", source });
}

export function mountMembers(router, { h, removePhoto, sendMail, emailEnabled, publicUrl }) {
  router.get("/members", guard("members"), h(async (req, res) => {
    const now = Date.now(), q = cleanText(req.query.q, 60), f = String(req.query.filter || "all");
    const page = Math.max(1, parseInt(req.query.page, 10) || 1), size = 25;
    const filter = {};
    if (q) {
      const rx = new RegExp(esc(q), "i");
      filter.$or = [{ nom: rx }, { pseudo: rx }, { email: rx }, { ville: rx }, ...(/^[a-f0-9]{24}$/i.test(q) ? [{ _id: oid(q) }] : [])];
    }
    if (f === "verified") filter.verified = true;
    else if (f === "premium") filter.premium_until = { $gt: now };
    else if (f === "trial") { filter.created_at = { $gt: now - settings().trial_days * DAY }; }
    else if (f === "suspended") filter.suspended = true;
    else if (f === "incomplete") filter.profile_done = { $ne: true };
    else if (f === "reported") filter._id = { $in: await col.reports.distinct("to_id", { status: { $ne: "closed" } }) };
    const sort = req.query.sort === "active" ? { last_seen: -1 } : req.query.sort === "name" ? { pseudo: 1 } : { created_at: -1 };
    const [total, rows] = await Promise.all([col.users.countDocuments(filter), col.users.find(filter).sort(sort).skip((page - 1) * size).limit(size).toArray()]);
    const rep = await col.reports.aggregate([{ $match: { to_id: { $in: rows.map((u) => u._id) } } }, { $group: { _id: "$to_id", n: { $sum: 1 } } }]).toArray();
    const repBy = new Map(rep.map((r) => [sid(r._id), r.n]));
    res.json({ total, page, pages: Math.max(1, Math.ceil(total / size)), items: rows.map((u) => memberRow(u, repBy.get(sid(u._id)) || 0)) });
  }));

  router.get("/members/:id", guard("members"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Membre introuvable.");
    const [likesOut, likesIn, heartsIn, msgOut, msgIn, blocksOut, blocksIn, repIn, repOut, orders, refBy, refCount, ver] = await Promise.all([
      col.swipes.countDocuments({ from_id: id, kind: "like" }), col.swipes.countDocuments({ to_id: id, kind: "like" }), col.swipes.countDocuments({ to_id: id, super: true }),
      col.messages.countDocuments({ from_id: id }), col.messages.countDocuments({ to_id: id }),
      col.blocks.countDocuments({ from_id: id }), col.blocks.countDocuments({ to_id: id }),
      col.reports.find({ to_id: id }).sort({ created_at: -1 }).limit(20).toArray(), col.reports.countDocuments({ from_id: id }),
      col.orders.find({ user_id: id }).sort({ created_at: -1 }).limit(30).toArray(),
      u.referred_by ? col.users.findOne({ _id: u.referred_by }, { projection: { pseudo: 1, nom: 1 } }) : null,
      col.users.countDocuments({ referred_by: id, referral_rewarded: true }), col.verifications.findOne({ user_id: id }),
    ]);
    res.json({
      member: {
        ...memberRow(u), birth_date: u.birth_date, cherche: u.cherche, quartier: u.quartier, envie: u.envie, bio: u.bio, interests: u.interests || [],
        photos: (u.photos || []).map((p) => ({ id: sid(p.id), url: p.url })),
        suspension: isSuspended(u) ? { reason: u.suspension_reason, until: u.suspended_until ?? null, at: u.suspended_at ?? null } : null,
        premium_until: u.premium_until || null, trial_ends: (u.created_at || 0) + settings().trial_days * DAY, hearts: u.hearts || 0, boost_until: u.boost_until || null,
        ref_code: u.ref_code || null, referred_by: refBy ? { id: sid(refBy._id), pseudo: refBy.pseudo } : null, referral_count: refCount,
        verification: u.verified ? "approved" : u.verification || (ver ? ver.status : "none"), verify_paid: !!u.verify_paid,
      },
      stats: { likes_out: likesOut, likes_in: likesIn, hearts_in: heartsIn, messages_out: msgOut, messages_in: msgIn, blocks_out: blocksOut, blocks_in: blocksIn, reports_in: repIn.length, reports_out: repOut },
      reports: repIn.map((r) => ({ id: sid(r._id), reason: r.reason, at: r.created_at, status: r.status || "open" })),
      orders: orders.map((o) => ({ id: sid(o._id), label: PRODUCTS[o.product]?.label || o.product, amount: o.amount, status: o.status, at: o.created_at, paid_at: o.paid_at || null, reference: o.reference })),
    });
  }));

  router.post("/members/:id/suspend", guard("members"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Membre introuvable.");
    const reason = cleanText(req.body?.reason, 300), days = Math.max(0, Math.min(3650, parseInt(req.body?.days, 10) || 0));
    if (reason.length < 3) throw new HttpError(400, "Indiquez le motif de la suspension.");
    await suspendMember(req.admin, u, reason, days);
    res.json({ ok: true });
  }));
  router.post("/members/:id/unsuspend", guard("members"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Membre introuvable.");
    await col.users.updateOne({ _id: id }, { $set: { suspended: false }, $unset: { suspended_until: "", suspension_reason: "" } });
    await audit(req.admin, "member.unsuspend", { member: sid(id), pseudo: u.pseudo });
    res.json({ ok: true });
  }));

  router.delete("/members/:id", guard("members"), h(async (req, res) => {
    if (req.admin.role !== "admin") throw new HttpError(403, "Seul un administrateur peut supprimer un membre.");
    const id = oid(req.params.id), u = id && (await col.users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Membre introuvable.");
    if (cleanText(req.body?.confirm, 60).toLowerCase() !== String(u.pseudo).toLowerCase()) throw new HttpError(400, "Tapez le prénom du membre pour confirmer la suppression.");
    await wipeMember(u, removePhoto);
    await audit(req.admin, "member.delete", { member: sid(id), pseudo: u.pseudo, email: u.email });
    res.json({ ok: true });
  }));

  router.post("/members/:id/gift", guard("members"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Membre introuvable.");
    const days = Math.max(0, Math.min(365, parseInt(req.body?.days, 10) || 0)), hearts = Math.max(0, Math.min(100, parseInt(req.body?.hearts, 10) || 0)), boost = Math.max(0, Math.min(72, parseInt(req.body?.boost_hours, 10) || 0));
    if (!days && !hearts && !boost) throw new HttpError(400, "Indiquez des jours de Premium, des coups de cœur ou des heures de boost.");
    await grant(id, { days, hearts, boostHours: boost });
    await audit(req.admin, "member.gift", { member: sid(id), pseudo: u.pseudo, jours: days, coeurs: hearts, boost_h: boost, motif: cleanText(req.body?.note, 120) });
    res.json({ ok: true });
  }));

  router.post("/members/:id/verified", guard("members"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Membre introuvable.");
    const value = req.body?.value === true;
    await col.users.updateOne({ _id: id }, { $set: { verified: value, verification: value ? "approved" : "none" } });
    await audit(req.admin, value ? "member.verify" : "member.unverify", { member: sid(id), pseudo: u.pseudo });
    res.json({ ok: true });
  }));

  router.delete("/members/:id/photos/:photo", guard("members"), h(async (req, res) => {
    const id = oid(req.params.id), pid = oid(req.params.photo), u = id && (await col.users.findOne({ _id: id }));
    const p = u && pid && (u.photos || []).find((x) => x.id.equals(pid));
    if (!p) throw new HttpError(404, "Photo introuvable.");
    await col.users.updateOne({ _id: id }, { $pull: { photos: { id: pid } } });
    await removePhoto(p);
    await audit(req.admin, "member.photo.delete", { member: sid(id), pseudo: u.pseudo, motif: cleanText(req.body?.reason, 120) });
    res.json({ ok: true });
  }));

  // Lien de réinitialisation du mot de passe (valable 1 h) : affiché à l'administrateur et envoyé par e-mail si possible
  router.post("/members/:id/reset-link", guard("members"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Membre introuvable.");
    const token = crypto.randomBytes(32).toString("hex"), life = Date.now() + 3600000;
    await col.reset_tokens.insertOne({ token_hash: sha256(token), user_id: id, expires_at: life, expireAt: new Date(life) });
    const link = `${publicUrl}/reinitialiser?token=${token}`;
    let sent = false;
    if (emailEnabled()) { try { await sendMail({ to: u.email, subject: "LoveLink : réinitialisation de ton mot de passe", text: `Bonjour ${u.pseudo},\n\nPour choisir un nouveau mot de passe, ouvre ce lien (valable 1 heure) :\n${link}\n\nLoveLink` }); sent = true; } catch (e) { console.error("[e-mail]", e.message); } }
    await audit(req.admin, "member.reset-link", { member: sid(id), pseudo: u.pseudo, email_envoye: sent });
    res.json({ link, sent });
  }));

  // ───── Vérifications de profil ─────
  router.get("/verifications", guard("verifications"), h(async (_req, res) => {
    const rows = await col.verifications.find({ status: "pending" }).sort({ created_at: 1 }).limit(100).toArray();
    const users = await col.users.find({ _id: { $in: rows.map((r) => r.user_id) } }).toArray();
    const by = new Map(users.map((x) => [sid(x._id), x]));
    res.json({ items: rows.map((r) => { const x = by.get(sid(r.user_id)); return { id: sid(r.user_id), at: r.created_at, nom: x?.nom, pseudo: x?.pseudo, age: ageFrom(x?.birth_date), ville: x?.ville, photo: x?.photos?.[0]?.url || null }; }) });
  }));
  router.get("/verifications/:id/:kind(selfie|doc)", guard("verifications"), h(async (req, res) => {
    const uid = oid(req.params.id);
    const v = uid && (await col.verifications.findOne({ user_id: uid, status: "pending" }));
    const fid = v && (req.params.kind === "selfie" ? v.selfie_id : v.doc_id);
    if (!fid) return res.status(404).end();
    await audit(req.admin, "verification.view", { member: sid(uid), piece: req.params.kind });
    res.setHeader("Content-Type", req.params.kind === "selfie" ? v.selfie_type : v.doc_type);
    res.setHeader("Cache-Control", "no-store");
    verifBucket.openDownloadStream(fid).on("error", () => res.status(404).end()).pipe(res);
  }));
  router.post("/verifications/:id", guard("verifications"), h(async (req, res) => {
    const uid = oid(req.params.id), v = uid && (await col.verifications.findOne({ user_id: uid, status: "pending" }));
    if (!v) throw new HttpError(404, "Demande introuvable.");
    const approve = req.body?.decision === "approve";
    const u = await col.users.findOne({ _id: uid });
    if (approve) await col.users.updateOne({ _id: uid }, { $set: { verified: true, verification: "approved", verification_note: "" } });
    else await col.users.updateOne({ _id: uid }, { $set: { verification: "rejected", verification_note: cleanText(req.body?.note, 200) || "Pièces illisibles ou non conformes. Vous pouvez renvoyer vos documents." } });
    await dropVerifFiles(v);
    await col.verifications.deleteOne({ _id: v._id }); // aucune pièce d'identité n'est conservée
    await audit(req.admin, approve ? "verification.approve" : "verification.reject", { member: sid(uid), pseudo: u?.pseudo, note: approve ? "" : cleanText(req.body?.note, 200) });
    res.json({ ok: true });
  }));
}
export { frStamp };
