// Espace administrateur de LoveLink : API sous /api/admin (comptes, rôles, double authentification, journal d'audit)
import express from "express";
import { mountAuth, HttpError } from "./auth.js";
import { mountDashboard } from "./dashboard.js";
import { mountMembers } from "./members.js";
import { mountModeration } from "./moderation.js";
import { mountFinance } from "./finance.js";
import { mountTeam } from "./team.js";

export function mountAdmin(app, deps) {
  const router = express.Router();
  const { h, prod } = deps;

  // L'API admin peut être limitée aux adresses de l'espace admin (ADMIN_ORIGINS, séparées par des virgules, sans « / » final)
  const hosts = (process.env.ADMIN_ORIGINS || "").split(",").map((s) => { try { return new URL(s.trim()).host; } catch { return ""; } }).filter(Boolean);
  router.use((req, _res, next) => {
    if (!hosts.length) return next();
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
    next(hosts.includes(host) ? undefined : new HttpError(404, "Route inconnue."));
  });

  mountAuth(router, { h, secureCookies: prod });
  mountDashboard(router, deps);
  mountMembers(router, deps);
  mountModeration(router, deps);
  mountFinance(router, deps);
  mountTeam(router, deps);

  // Erreurs propres à l'espace admin : message clair, jamais de détail technique
  // eslint-disable-next-line no-unused-vars
  router.use((e, _req, res, next) => {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  });
  app.use("/api/admin", router);
}
