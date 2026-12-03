// Paiements : liste, filtres, export CSV, revérification auprès de FedaPay, remboursements notés
import { col, oid, sid } from "../db.js";
import { guard, audit, HttpError, cleanText, frStamp } from "./auth.js";
import { PRODUCTS, recheckOrder } from "../billing.js";

const OFFSET = 3600000;
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
const dayMs = (d) => Date.parse(d + "T00:00:00Z") - OFFSET;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function buildFilter(q) {
  const f = {};
  if (PRODUCTS[q.product]) f.product = q.product;
  if (["paid", "pending", "failed", "refunded"].includes(q.status)) f.status = q.status;
  const key = f.status === "paid" || f.status === "refunded" ? "paid_at" : "created_at";
  if (isDate(q.from) || isDate(q.to)) f[key] = { ...(isDate(q.from) && { $gte: dayMs(q.from) }), ...(isDate(q.to) && { $lt: dayMs(q.to) + 86400000 }) };
  const text = cleanText(q.q, 60);
  if (text) {
    const rx = new RegExp(esc(text), "i");
    const ids = (await col.users.find({ $or: [{ pseudo: rx }, { nom: rx }, { email: rx }] }, { projection: { _id: 1 } }).limit(200).toArray()).map((u) => u._id);
    f.$or = [{ reference: rx }, { user_id: { $in: ids } }];
  }
  return f;
}
async function decorate(rows) {
  const users = await col.users.find({ _id: { $in: rows.map((o) => o.user_id) } }, { projection: { pseudo: 1, nom: 1, email: 1 } }).toArray();
  const by = new Map(users.map((u) => [sid(u._id), u]));
  return rows.map((o) => { const u = by.get(sid(o.user_id)); return { id: sid(o._id), reference: o.reference, product: o.product, label: PRODUCTS[o.product]?.label || o.product, amount: o.amount, status: o.status, at: o.created_at, paid_at: o.paid_at || null, fedapay_id: o.fedapay_id || null, refund_note: o.refund_note || null, member: u ? { id: sid(u._id), pseudo: u.pseudo, nom: u.nom, email: u.email } : null }; });
}

export function mountFinance(router, { h }) {
  router.get("/payments", guard("payments"), h(async (req, res) => {
    const f = await buildFilter(req.query), page = Math.max(1, parseInt(req.query.page, 10) || 1), size = 30;
    const [total, rows, sum] = await Promise.all([
      col.orders.countDocuments(f), col.orders.find(f).sort({ created_at: -1 }).skip((page - 1) * size).limit(size).toArray(),
      col.orders.aggregate([{ $match: { ...f, status: "paid" } }, { $group: { _id: null, amount: { $sum: "$amount" }, n: { $sum: 1 } } }]).toArray(),
    ]);
    res.json({ total, page, pages: Math.max(1, Math.ceil(total / size)), paid_amount: sum[0]?.amount || 0, paid_count: sum[0]?.n || 0, items: await decorate(rows),
      products: Object.entries(PRODUCTS).map(([id, p]) => ({ id, label: p.label })) });
  }));

  // Export CSV (séparateur « ; », ouvrable dans Excel). Les cellules qui commenceraient par = + - @ sont neutralisées.
  router.get("/payments/export", guard("payments"), h(async (req, res) => {
    const f = await buildFilter(req.query);
    const rows = await col.orders.find(f).sort({ created_at: 1 }).limit(50001).toArray();
    if (rows.length > 50000) throw new HttpError(400, "Trop de lignes (50 000 maximum) : réduisez la période.");
    const items = await decorate(rows);
    const txt = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const head = ["Date", "Payé le", "Référence", "Produit", "Montant (FCFA)", "Statut", "Membre", "E-mail", "Transaction FedaPay"];
    const lines = [head.map(txt).join(";"), ...items.map((o) => [txt(frStamp(o.at)), txt(o.paid_at ? frStamp(o.paid_at) : ""), txt(o.reference), txt(o.label), o.amount, txt(o.status), txt(o.member?.pseudo), txt(o.member?.email), txt(o.fedapay_id)].join(";"))];
    await audit(req.admin, "export.payments", { lignes: items.length, du: req.query.from || "début", au: req.query.to || "aujourd'hui" });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="lovelink-paiements_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader("Cache-Control", "no-store");
    res.send("﻿" + lines.join("\r\n") + "\r\n");
  }));

  router.post("/payments/:id/recheck", guard("payments"), h(async (req, res) => {
    const id = oid(req.params.id), o = id && (await col.orders.findOne({ _id: id }));
    if (!o) throw new HttpError(404, "Paiement introuvable.");
    if (!o.fedapay_id) throw new HttpError(409, "Aucune transaction FedaPay liée à cette commande.");
    const status = await recheckOrder(o);
    await audit(req.admin, "payment.recheck", { reference: o.reference, statut: status });
    res.json({ status });
  }));

  // Le remboursement lui-même se fait dans le tableau de bord FedaPay ; ici on le note pour la comptabilité
  router.post("/payments/:id/refund", guard("payments"), h(async (req, res) => {
    if (req.admin.role === "moderateur") throw new HttpError(403, "Réservé aux administrateurs et comptables.");
    const id = oid(req.params.id), o = id && (await col.orders.findOne({ _id: id }));
    if (!o || o.status !== "paid") throw new HttpError(409, "Seul un paiement réglé peut être marqué remboursé.");
    const note = cleanText(req.body?.note, 200);
    if (note.length < 3) throw new HttpError(400, "Indiquez le motif du remboursement.");
    await col.orders.updateOne({ _id: id }, { $set: { status: "refunded", refunded_at: Date.now(), refund_note: note, refunded_by: req.admin.name } });
    await audit(req.admin, "payment.refund", { reference: o.reference, montant: o.amount, motif: note });
    res.json({ ok: true });
  }));
}
