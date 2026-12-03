// Équipe (comptes administrateurs), journal d'audit et réglages du modèle économique
import { col, oid, sid, hashPassword } from "../db.js";
import { guard, audit, HttpError, cleanText, frStamp, ROLES, EMAIL, PW_MSG, publicAdmin, isPrimary } from "./auth.js";
import { settings, saveSettings } from "../settings.js";
import { PRODUCTS } from "../billing.js";

const strong = (p) => String(p || "").length >= 10 && /[A-Za-z]/.test(p) && /\d/.test(p);
const only = (role) => (req, _res, next) => (req.admin.role === role ? next() : next(new HttpError(403, "Réservé aux administrateurs.")));

export function mountTeam(router, { h }) {
  router.get("/team", guard("team"), only("admin"), h(async (_req, res) => {
    const rows = await col.admin_users.find().sort({ created_at: 1 }).toArray();
    res.json({ items: rows.map((u) => ({ ...publicAdmin(u), active: u.active, last_login: u.last_login || null, must_change_password: !!u.must_change_password })), roles: Object.entries(ROLES).map(([id, r]) => ({ id, label: r.label })) });
  }));
  router.post("/team", guard("team"), only("admin"), h(async (req, res) => {
    const b = req.body || {}, email = cleanText(b.email, 120).toLowerCase(), name = cleanText(b.name, 60);
    if (!EMAIL.test(email) || name.length < 2) throw new HttpError(400, "Nom et adresse e-mail requis.");
    if (!ROLES[b.role]) throw new HttpError(400, "Rôle invalide.");
    if (!strong(b.password)) throw new HttpError(400, PW_MSG);
    if (await col.admin_users.findOne({ email })) throw new HttpError(409, "Un compte existe déjà avec cet e-mail.");
    const { salt, hash } = hashPassword(String(b.password));
    const r = await col.admin_users.insertOne({ email, name, role: b.role, pass_salt: salt, pass_hash: hash, active: true, totp_enabled: false, must_change_password: true, created_at: Date.now() });
    await audit(req.admin, "team.create", { email, role: b.role });
    res.status(201).json({ id: sid(r.insertedId) });
  }));
  router.patch("/team/:id", guard("team"), only("admin"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.admin_users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Compte introuvable.");
    const b = req.body || {}, set = {};
    const role = b.role ?? u.role, active = b.active === undefined ? u.active : !!b.active;
    if (!ROLES[role]) throw new HttpError(400, "Rôle invalide.");
    if ((u.role !== role || u.active !== active) && (isPrimary(u.email) || sid(u._id) === sid(req.admin._id))) throw new HttpError(400, "Le rôle et l'état de ce compte ne peuvent pas être modifiés.");
    if (b.name !== undefined) { const n = cleanText(b.name, 60); if (n.length < 2) throw new HttpError(400, "Nom invalide."); set.name = n; }
    Object.assign(set, { role, active });
    if (b.password) { if (!strong(b.password)) throw new HttpError(400, PW_MSG); const { salt, hash } = hashPassword(String(b.password)); Object.assign(set, { pass_salt: salt, pass_hash: hash, must_change_password: true }); }
    const unset = {};
    if (b.reset_2fa) { Object.assign(set, { totp_enabled: false }); Object.assign(unset, { totp_secret: "", totp_pending: "", totp_last: "" }); }
    await col.admin_users.updateOne({ _id: id }, { $set: set, ...(Object.keys(unset).length && { $unset: unset }) });
    if (!active || b.password || b.reset_2fa) await col.admin_sessions.deleteMany({ user_id: id });
    await audit(req.admin, "team.update", { email: u.email, role, active, mot_de_passe_reinitialise: !!b.password, double_auth_reinitialisee: !!b.reset_2fa });
    res.json({ ok: true });
  }));
  router.delete("/team/:id", guard("team"), only("admin"), h(async (req, res) => {
    const id = oid(req.params.id), u = id && (await col.admin_users.findOne({ _id: id }));
    if (!u) throw new HttpError(404, "Compte introuvable.");
    if (isPrimary(u.email)) throw new HttpError(403, "Le compte principal ne peut pas être supprimé.");
    if (sid(u._id) === sid(req.admin._id)) throw new HttpError(400, "Vous ne pouvez pas supprimer votre propre compte.");
    await col.admin_sessions.deleteMany({ user_id: id });
    await col.admin_users.deleteOne({ _id: id });
    await audit(req.admin, "team.delete", { email: u.email, role: u.role });
    res.json({ ok: true });
  }));

  // ───── Journal d'audit ─────
  const CATS = { connexion: ["login", "password", "2fa", "setup"], membres: ["member", "verification"], moderation: ["report", "support"], finances: ["payment", "export"], equipe: ["team"], reglages: ["settings"] };
  const filterOf = (q) => {
    const f = {}, cat = CATS[q.c];
    if (cat) f.action = { $regex: "^(" + cat.join("|") + ")" };
    if (q.u) f.user_name = String(q.u);
    const t = cleanText(q.q, 60);
    if (t) { const rx = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); f.$or = [{ action: rx }, { user_name: rx }, { user_email: rx }, { "detail.pseudo": rx }, { "detail.email": rx }, { "detail.member": rx }]; }
    return f;
  };
  router.get("/audit", guard("audit"), only("admin"), h(async (req, res) => {
    const f = filterOf(req.query), page = Math.max(1, parseInt(req.query.page, 10) || 1), size = 40;
    const [total, rows, names] = await Promise.all([col.admin_audit.countDocuments(f), col.admin_audit.find(f).sort({ ts: -1 }).skip((page - 1) * size).limit(size).toArray(), col.admin_audit.distinct("user_name")]);
    res.json({ total, page, pages: Math.max(1, Math.ceil(total / size)), users: names.filter(Boolean), items: rows.map((a) => ({ id: sid(a._id), at: a.at, user: a.user_name, email: a.user_email, action: a.action, detail: a.detail })) });
  }));
  router.get("/audit/export", guard("audit"), only("admin"), h(async (req, res) => {
    const rows = await col.admin_audit.find(filterOf(req.query)).sort({ ts: -1 }).limit(20000).toArray();
    const txt = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const lines = [["Date", "Utilisateur", "E-mail", "Action", "Détail"].map(txt).join(";"), ...rows.map((a) => [txt(a.at), txt(a.user_name), txt(a.user_email), txt(a.action), txt(a.detail ? JSON.stringify(a.detail) : "")].join(";"))];
    await audit(req.admin, "export.audit", { lignes: rows.length });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="lovelink-journal_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send("﻿" + lines.join("\r\n") + "\r\n");
  }));

  // ───── Réglages du modèle économique ─────
  router.get("/settings", guard("settings"), only("admin"), h(async (_req, res) => {
    res.json({ settings: settings(), products: Object.entries(PRODUCTS).map(([id, p]) => ({ id, label: p.label })) });
  }));
  router.put("/settings", guard("settings"), only("admin"), h(async (req, res) => {
    const before = settings();
    const b = req.body || {};
    for (const k of ["trial_days", "welcome_hearts", "referral_days", "referral_hearts"]) if (b[k] !== undefined && !(Number.isInteger(Number(b[k])) && Number(b[k]) >= 0)) throw new HttpError(400, "Valeur invalide : un nombre entier positif est attendu.");
    for (const [k, v] of Object.entries(b.prices || {})) if (!PRODUCTS[k] || !(Number.isInteger(Number(v)) && Number(v) >= 0)) throw new HttpError(400, "Prix invalide : un nombre entier de FCFA est attendu.");
    const next = await saveSettings(b);
    await audit(req.admin, "settings.update", { avant: before, apres: next });
    res.json({ settings: next });
  }));
}
export { frStamp };
