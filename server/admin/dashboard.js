// Tableau de bord, compteurs de la cloche, flux en direct et état du système
import { col, db, ageFrom } from "../db.js";
import { guard, can, HttpError } from "./auth.js";
import { adminBus } from "./events.js";
import { settings } from "../settings.js";

export const DAY = 86400000;
const TZ = "Africa/Porto-Novo", OFFSET = 3600000;
export const ymd = (ms) => new Date(ms + OFFSET).toISOString().slice(0, 10);
export const dayStart = (ms) => Date.parse(ymd(ms) + "T00:00:00Z") - OFFSET;
const monthStartOf = (ms) => Date.parse(ymd(ms).slice(0, 7) + "-01T00:00:00Z") - OFFSET;
const prevMonthStartOf = (ms) => { const d = new Date(monthStartOf(ms) + OFFSET); d.setUTCMonth(d.getUTCMonth() - 1); return d.getTime() - OFFSET; };
const dayKey = (field) => ({ $dateToString: { format: "%Y-%m-%d", date: { $toDate: field }, timezone: TZ } });
const pct = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);

// Série de n jours se terminant aujourd'hui : [{d:'2026-12-01', v:3}, …]
async function dailySeries(collection, match, n, sumField) {
  const from = dayStart(Date.now()) - (n - 1) * DAY;
  const rows = await collection.aggregate([
    { $match: { ...match(from) } },
    { $group: { _id: dayKey(match.field), v: sumField ? { $sum: `$${sumField}` } : { $sum: 1 } } },
  ]).toArray();
  const map = new Map(rows.map((r) => [r._id, r.v]));
  return Array.from({ length: n }, (_, i) => { const d = ymd(from + i * DAY + 12 * 3600000); return { d, v: map.get(d) || 0 }; });
}
const byField = (field, extra = {}) => Object.assign((from) => ({ [field]: { $gte: from }, ...extra }), { field: `$${field}` });

export async function counters() {
  const [verifications, reports, support, ordersToday] = await Promise.all([
    col.verifications.countDocuments({ status: "pending" }),
    col.reports.countDocuments({ status: { $ne: "closed" } }),
    col.support.countDocuments({ status: { $nin: ["answered", "closed"] } }),
    col.orders.countDocuments({ status: "paid", paid_at: { $gte: dayStart(Date.now()) } }),
  ]);
  return { verifications, reports, support, orders_today: ordersToday };
}

let matchCache = { at: 0, n: 0 };
async function totalMatches() {
  if (Date.now() - matchCache.at < 300000) return matchCache.n;
  const r = await col.swipes.aggregate([
    { $match: { kind: "like" } },
    { $lookup: { from: "swipes", let: { a: "$from_id", b: "$to_id" }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ["$from_id", "$$b"] }, { $eq: ["$to_id", "$$a"] }, { $eq: ["$kind", "like"] }] } } }, { $limit: 1 }], as: "back" } },
    { $match: { "back.0": { $exists: true } } }, { $count: "n" },
  ]).toArray();
  matchCache = { at: Date.now(), n: Math.floor((r[0]?.n || 0) / 2) };
  return matchCache.n;
}

export function mountDashboard(router, { h, cloudinaryEnabled, fedaEnabled, emailEnabled }) {
  router.get("/counters", guard(null), h(async (_req, res) => res.json(await counters())));

  router.get("/dashboard", guard("dashboard"), h(async (req, res) => {
    const now = Date.now(), role = req.admin.role;
    const today0 = dayStart(now), week0 = today0 - 6 * DAY, month0 = monthStartOf(now), prevMonth0 = prevMonthStartOf(now), year0 = Date.parse(ymd(now).slice(0, 4) + "-01-01T00:00:00Z") - OFFSET;
    const out = { at: now, role, queues: await counters() };

    if (can(role, "members")) {
      const trial = settings().trial_days * DAY;
      const [total, done, nToday, nWeek, nMonth, nPrevDay, active24, online, suspended, verified, premium, onTrial, signups, likes, messages, cities, genders, birth, swipers, buyers, recent, matches] = await Promise.all([
        col.users.countDocuments(), col.users.countDocuments({ profile_done: true }),
        col.users.countDocuments({ created_at: { $gte: today0 } }), col.users.countDocuments({ created_at: { $gte: week0 } }), col.users.countDocuments({ created_at: { $gte: month0 } }),
        col.users.countDocuments({ created_at: { $gte: today0 - DAY, $lt: today0 } }),
        col.users.countDocuments({ last_seen: { $gte: now - DAY } }), col.users.countDocuments({ last_seen: { $gte: now - 120000 } }),
        col.users.countDocuments({ suspended: true }), col.users.countDocuments({ verified: true }),
        col.users.countDocuments({ premium_until: { $gt: now } }),
        col.users.countDocuments({ created_at: { $gt: now - trial }, $or: [{ premium_until: { $exists: false } }, { premium_until: { $lte: now } }] }),
        dailySeries(col.users, byField("created_at"), 14),
        dailySeries(col.swipes, byField("created_at", { kind: "like" }), 14),
        dailySeries(col.messages, byField("created_at"), 14),
        col.users.aggregate([{ $match: { profile_done: true } }, { $group: { _id: "$ville", n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray(),
        col.users.aggregate([{ $match: { profile_done: true } }, { $group: { _id: "$genre", n: { $sum: 1 } } }]).toArray(),
        col.users.find({ profile_done: true }, { projection: { birth_date: 1 } }).limit(100000).toArray(),
        col.swipes.aggregate([{ $group: { _id: "$from_id" } }, { $count: "n" }]).toArray(),
        col.orders.aggregate([{ $match: { status: "paid" } }, { $group: { _id: "$user_id" } }, { $count: "n" }]).toArray(),
        col.users.find({}, { projection: { pseudo: 1, nom: 1, ville: 1, created_at: 1, profile_done: 1, photos: { $slice: 1 } } }).sort({ created_at: -1 }).limit(6).toArray(),
        totalMatches(),
      ]);
      const ages = { "18-24": 0, "25-34": 0, "35-44": 0, "45+": 0 };
      for (const u of birth) { const a = ageFrom(u.birth_date); if (a === null) continue; ages[a < 25 ? "18-24" : a < 35 ? "25-34" : a < 45 ? "35-44" : "45+"]++; }
      out.members = {
        total, profile_done: done, new_today: nToday, new_week: nWeek, new_month: nMonth, trend_day: pct(nToday, nPrevDay),
        active_24h: active24, online, suspended, verified, premium, on_trial: onTrial, total_matches: matches,
        signups, likes, messages, cities: cities.map((c) => ({ label: c._id || "—", n: c.n })), genders: genders.map((g) => ({ label: g._id || "—", n: g.n })),
        ages: Object.entries(ages).map(([label, n]) => ({ label, n })),
        funnel: { registered: total, profile_done: done, swiped: swipers[0]?.n || 0, purchased: buyers[0]?.n || 0 },
        recent: recent.map((u) => ({ id: String(u._id), pseudo: u.pseudo, nom: u.nom, ville: u.ville, created_at: u.created_at, profile_done: !!u.profile_done, photo: u.photos?.[0]?.url || null })),
      };
    }

    if (can(role, "payments")) {
      const sum = (cond) => ({ $sum: { $cond: [cond, "$amount", 0] } });
      const cnt = (cond) => ({ $sum: { $cond: [cond, 1, 0] } });
      const [tot, byProduct, series, recent] = await Promise.all([
        col.orders.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null,
          day: sum({ $gte: ["$paid_at", today0] }), prev_day: sum({ $and: [{ $gte: ["$paid_at", today0 - DAY] }, { $lt: ["$paid_at", today0] }] }),
          month: sum({ $gte: ["$paid_at", month0] }), prev_month: sum({ $and: [{ $gte: ["$paid_at", prevMonth0] }, { $lt: ["$paid_at", month0] }] }),
          year: sum({ $gte: ["$paid_at", year0] }), all: { $sum: "$amount" }, n_month: cnt({ $gte: ["$paid_at", month0] }), n_all: { $sum: 1 } } }]).toArray(),
        col.orders.aggregate([{ $match: { status: "paid", paid_at: { $gte: month0 } } }, { $group: { _id: "$product", amount: { $sum: "$amount" }, n: { $sum: 1 } } }, { $sort: { amount: -1 } }]).toArray(),
        dailySeries(col.orders, byField("paid_at", { status: "paid" }), 14, "amount"),
        col.orders.find({ status: "paid" }).sort({ paid_at: -1 }).limit(6).toArray(),
      ]);
      const t = tot[0] || {};
      const users = await col.users.find({ _id: { $in: recent.map((o) => o.user_id) } }, { projection: { pseudo: 1, nom: 1 } }).toArray();
      const who = new Map(users.map((u) => [String(u._id), u]));
      out.revenue = {
        day: t.day || 0, month: t.month || 0, year: t.year || 0, all: t.all || 0, n_month: t.n_month || 0, n_all: t.n_all || 0,
        trend_day: pct(t.day || 0, t.prev_day || 0), trend_month: pct(t.month || 0, t.prev_month || 0),
        by_product: byProduct.map((p) => ({ product: p._id, amount: p.amount, n: p.n })), series,
        recent: recent.map((o) => ({ id: String(o._id), product: o.product, amount: o.amount, paid_at: o.paid_at, who: who.get(String(o.user_id))?.pseudo || "—", reference: o.reference })),
      };
    }
    res.json(out);
  }));

  // État du système : base de données, stockage des photos, paiements, e-mails
  router.get("/health", guard("dashboard"), h(async (_req, res) => {
    let dbOk = false, ms = null;
    const t0 = Date.now();
    try { await db.command({ ping: 1 }); dbOk = true; ms = Date.now() - t0; } catch {}
    res.json({
      database: { ok: dbOk, ms }, photos: cloudinaryEnabled ? "Cloudinary" : "MongoDB (GridFS)", payments: fedaEnabled(), emails: emailEnabled(),
      uptime_s: Math.round(process.uptime()), node: process.version, memory_mb: Math.round(process.memoryUsage().rss / 1048576),
    });
  }));

  // Flux en direct (Server-Sent Events) : le serveur prévient l'espace admin dès qu'il se passe quelque chose
  router.get("/stream", guard(null), (req, res) => {
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    res.write("retry: 4000\n\nevent: hello\ndata: {}\n\n");
    const send = (e) => { try { res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`); } catch {} };
    adminBus.on("event", send);
    const ping = setInterval(() => { try { res.write(": ping\n\n"); } catch {} }, 20000);
    req.on("close", () => { adminBus.off("event", send); clearInterval(ping); });
  });
}
export { HttpError };
