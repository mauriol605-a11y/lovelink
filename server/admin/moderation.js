// Signalements et messages du support
import { col, oid, sid } from "../db.js";
import { guard, audit, HttpError, cleanText } from "./auth.js";
import { memberRow, suspendMember, wipeMember } from "./members.js";

const page = (req, size = 25) => ({ page: Math.max(1, parseInt(req.query.page, 10) || 1), size });

export function mountModeration(router, { h, removePhoto, sendMail, emailEnabled }) {
  // ───── Signalements ─────
  router.get("/reports", guard("reports"), h(async (req, res) => {
    const st = String(req.query.status || "open"), { page: p, size } = page(req);
    const filter = st === "closed" ? { status: "closed" } : st === "all" ? {} : { status: { $ne: "closed" } };
    const [total, rows] = await Promise.all([col.reports.countDocuments(filter), col.reports.find(filter).sort({ created_at: -1 }).skip((p - 1) * size).limit(size).toArray()]);
    const ids = [...new Set(rows.flatMap((r) => [sid(r.from_id), sid(r.to_id)]))].map(oid);
    const users = await col.users.find({ _id: { $in: ids } }, { projection: { pseudo: 1, nom: 1, photos: { $slice: 1 }, suspended: 1 } }).toArray();
    const by = new Map(users.map((u) => [sid(u._id), u]));
    const counts = await col.reports.aggregate([{ $match: { to_id: { $in: rows.map((r) => r.to_id) } } }, { $group: { _id: "$to_id", n: { $sum: 1 } } }]).toArray();
    const cBy = new Map(counts.map((c) => [sid(c._id), c.n]));
    const who = (id) => { const u = by.get(sid(id)); return u ? { id: sid(u._id), pseudo: u.pseudo, photo: u.photos?.[0]?.url || null, suspended: !!u.suspended } : { id: sid(id), pseudo: "(supprimé)", photo: null }; };
    res.json({ total, page: p, pages: Math.max(1, Math.ceil(total / size)), items: rows.map((r) => ({ id: sid(r._id), reason: r.reason, at: r.created_at, status: r.status || "open", from: who(r.from_id), to: who(r.to_id), against_total: cBy.get(sid(r.to_id)) || 1, action: r.action || null })) });
  }));

  router.get("/reports/:id", guard("reports"), h(async (req, res) => {
    const id = oid(req.params.id), r = id && (await col.reports.findOne({ _id: id }));
    if (!r) throw new HttpError(404, "Signalement introuvable.");
    const [from, to] = await Promise.all([col.users.findOne({ _id: r.from_id }), col.users.findOne({ _id: r.to_id })]);
    let conversation = [];
    if (req.query.conversation === "1") { // la conversation n'est lisible que dans le cadre d'un signalement, et chaque consultation est journalisée
      const rows = await col.messages.find({ $or: [{ from_id: r.from_id, to_id: r.to_id }, { from_id: r.to_id, to_id: r.from_id }] }).sort({ seq: -1 }).limit(100).toArray();
      conversation = rows.reverse().map((m) => ({ from: sid(m.from_id) === sid(r.from_id) ? "reporter" : "reported", body: m.body, at: m.created_at }));
      await audit(req.admin, "report.view.conversation", { report: sid(id), de: from?.pseudo, vers: to?.pseudo, messages: conversation.length });
    }
    const others = await col.reports.find({ to_id: r.to_id, _id: { $ne: id } }).sort({ created_at: -1 }).limit(10).toArray();
    res.json({
      report: { id: sid(r._id), reason: r.reason, at: r.created_at, status: r.status || "open", action: r.action || null, note: r.note || null, handled_by: r.handled_by || null, handled_at: r.handled_at || null },
      reporter: from ? memberRow(from) : null, reported: to ? memberRow(to) : null, conversation,
      warnings: (to?.warnings || []).slice(-5), others: others.map((o) => ({ id: sid(o._id), reason: o.reason, at: o.created_at, status: o.status || "open" })),
    });
  }));

  router.post("/reports/:id", guard("reports"), h(async (req, res) => {
    const id = oid(req.params.id), r = id && (await col.reports.findOne({ _id: id }));
    if (!r) throw new HttpError(404, "Signalement introuvable.");
    const action = String(req.body?.action || ""), note = cleanText(req.body?.note, 300);
    const target = await col.users.findOne({ _id: r.to_id });
    if (["suspend", "delete", "warn"].includes(action) && !target) throw new HttpError(404, "Le membre signalé n'existe plus.");
    if (action === "warn") {
      if (note.length < 3) throw new HttpError(400, "Rédigez le message d'avertissement.");
      await col.users.updateOne({ _id: target._id }, { $push: { warnings: { at: Date.now(), note, by: req.admin.name } } });
      if (emailEnabled()) await sendMail({ to: target.email, subject: "LoveLink : avertissement", text: `Bonjour ${target.pseudo},\n\n${note}\n\nMerci de respecter les règles de LoveLink.\n` }).catch((e) => console.error("[e-mail]", e.message));
    } else if (action === "suspend") {
      if (note.length < 3) throw new HttpError(400, "Indiquez le motif de la suspension.");
      await suspendMember(req.admin, target, note, Math.max(0, Math.min(3650, parseInt(req.body?.days, 10) || 0)), "signalement");
    } else if (action === "delete") {
      if (req.admin.role !== "admin") throw new HttpError(403, "Seul un administrateur peut supprimer un membre.");
      await wipeMember(target, removePhoto);
      await audit(req.admin, "member.delete", { member: sid(target._id), pseudo: target.pseudo, source: "signalement" });
    } else if (action !== "close") throw new HttpError(400, "Action inconnue.");
    await col.reports.updateOne({ _id: id }, { $set: { status: "closed", action, note, handled_by: req.admin.name, handled_at: Date.now() } });
    await audit(req.admin, "report.close", { report: sid(id), action, membre: target?.pseudo });
    res.json({ ok: true });
  }));

  // ───── Support ─────
  router.get("/support", guard("support"), h(async (req, res) => {
    const st = String(req.query.status || "new"), { page: p, size } = page(req);
    const filter = st === "all" ? {} : st === "new" ? { status: { $nin: ["answered", "closed"] } } : { status: st };
    const [total, rows] = await Promise.all([col.support.countDocuments(filter), col.support.find(filter).sort({ created_at: -1 }).skip((p - 1) * size).limit(size).toArray()]);
    const users = await col.users.find({ _id: { $in: rows.map((r) => r.user_id) } }, { projection: { pseudo: 1, email: 1 } }).toArray();
    const by = new Map(users.map((u) => [sid(u._id), u]));
    res.json({ total, page: p, pages: Math.max(1, Math.ceil(total / size)), items: rows.map((r) => ({ id: sid(r._id), subject: r.subject, preview: String(r.message).slice(0, 120), at: r.created_at, status: r.status || "new", pseudo: by.get(sid(r.user_id))?.pseudo || "(supprimé)", replies: (r.replies || []).length })) });
  }));
  router.get("/support/:id", guard("support"), h(async (req, res) => {
    const id = oid(req.params.id), t = id && (await col.support.findOne({ _id: id }));
    if (!t) throw new HttpError(404, "Message introuvable.");
    const u = await col.users.findOne({ _id: t.user_id });
    res.json({ ticket: { id: sid(t._id), subject: t.subject, message: t.message, at: t.created_at, status: t.status || "new", replies: t.replies || [] }, member: u ? memberRow(u) : null });
  }));
  router.post("/support/:id/reply", guard("support"), h(async (req, res) => {
    const id = oid(req.params.id), t = id && (await col.support.findOne({ _id: id }));
    if (!t) throw new HttpError(404, "Message introuvable.");
    const body = cleanText(req.body?.message, 4000);
    if (body.length < 3) throw new HttpError(400, "Écrivez votre réponse.");
    const u = await col.users.findOne({ _id: t.user_id });
    let emailed = false;
    if (u && emailEnabled()) { try { await sendMail({ to: u.email, subject: `Re : ${t.subject}`, text: `Bonjour ${u.pseudo},\n\n${body}\n\nL'équipe LoveLink\n\n— Votre message —\n${t.message}\n` }); emailed = true; } catch (e) { console.error("[e-mail]", e.message); } }
    await col.support.updateOne({ _id: id }, { $push: { replies: { at: Date.now(), by: req.admin.name, body, emailed } }, $set: { status: "answered" } });
    await audit(req.admin, "support.reply", { ticket: sid(id), sujet: t.subject, email_envoye: emailed });
    res.json({ ok: true, emailed });
  }));
  router.post("/support/:id/status", guard("support"), h(async (req, res) => {
    const id = oid(req.params.id), st = req.body?.status;
    if (!id || !["new", "closed"].includes(st)) throw new HttpError(400, "Statut invalide.");
    await col.support.updateOne({ _id: id }, { $set: { status: st } });
    await audit(req.admin, "support.status", { ticket: String(req.params.id), statut: st });
    res.json({ ok: true });
  }));
}
