// Test automatique de l'API LoveLink : lance un serveur temporaire (port et base de données à part)
// puis vérifie tout le parcours : comptes, profil, découverte, matchs, messages, favoris, sécurité, photos...
// Utilisation :  npm run test:api
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3099;
const BASE = `http://localhost:${PORT}`;
const tmp = path.join(here, "..", ".tmp-test");
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });

const server = spawn(process.execPath, [path.join(here, "index.js")], {
  env: { ...process.env, PORT: String(PORT), DB_FILE: path.join(tmp, "test.db"), DEMO_BOTS: "1", NODE_ENV: "development" },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));

// ───── outils ─────
let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) { pass++; console.log("  ✓ " + name); }
  else { fail++; failures.push(name); console.log("  ✗ " + name + (detail ? "  -> " + detail : "")); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jar = () => ({ cookie: "", raw: "" });
async function api(method, url, body, j) {
  const res = await fetch(BASE + url, {
    method,
    headers: { "Content-Type": "application/json", ...(j?.cookie ? { Cookie: j.cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = res.headers.get("set-cookie");
  if (sc && j) { j.raw = sc; const m = /ma_session=([^;]*)/.exec(sc); j.cookie = m && m[1] ? `ma_session=${m[1]}` : ""; }
  let data = {};
  try { data = await res.json(); } catch {}
  return { status: res.status, data, setCookie: sc };
}
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(BASE + "/api/health"); if (r.ok) return true; } catch {}
    await sleep(250);
  }
  return false;
}

async function main() {
  console.log("\nDémarrage du serveur de test (port " + PORT + ")…");
  if (!(await waitForServer())) { console.log("Le serveur ne démarre pas :\n" + serverLog); process.exit(1); }

  const A = jar(), EMAIL = "test.a@exemple.com", PW = "MotDePasse2026";

  console.log("\nSanté et protection");
  check("GET /api/health répond ok", (await api("GET", "/api/health")).data.ok === true);
  check("zone protégée sans connexion -> 401", (await api("GET", "/api/discover")).status === 401);

  console.log("\nInscription");
  check("mot de passe trop court refusé", (await api("POST", "/api/auth/register", { nom: "Test A", email: EMAIL, password: "court", majeur: true })).status === 400);
  check("e-mail invalide refusé", (await api("POST", "/api/auth/register", { nom: "Test A", email: "pas-un-mail", password: PW, majeur: true })).status === 400);
  check("sans confirmation 18 ans refusé", (await api("POST", "/api/auth/register", { nom: "Test A", email: EMAIL, password: PW, majeur: false })).status === 400);
  let r = await api("POST", "/api/auth/register", { nom: "Jean Koffi Test", email: EMAIL, password: PW, majeur: true }, A);
  check("inscription valide -> 201", r.status === 201 && r.data.user?.pseudo === "Jean", JSON.stringify(r.data));
  check("le profil n'est pas encore complété", r.data.user?.profile_done === false);
  check("la réponse ne contient ni mot de passe ni hash", !JSON.stringify(r.data).match(/pass_hash|pass_salt/));
  check("e-mail déjà utilisé -> 409", (await api("POST", "/api/auth/register", { nom: "Autre", email: EMAIL, password: PW, majeur: true })).status === 409);
  check("GET /api/me fonctionne", (await api("GET", "/api/me", null, A)).data.user?.email === EMAIL);
  check("découverte bloquée tant que le profil n'est pas complété -> 403", (await api("GET", "/api/discover", null, A)).status === 403);

  console.log("\nProfil");
  check("moins de 18 ans refusé", (await api("PUT", "/api/me", { birth_date: "2015-05-05", genre: "homme", ville: "Cotonou", complete: true }, A)).status === 400);
  check("complétion sans genre refusée", (await api("PUT", "/api/me", { birth_date: "1994-04-12", ville: "Cotonou", complete: true }, A)).status === 400);
  r = await api("PUT", "/api/me", { birth_date: "1994-04-12", genre: "homme", cherche: "femmes", ville: "Cotonou", quartier: "Fidjrossè", envie: "Du flirt", bio: "Passionné de voyage.", interests: ["Voyage", "Cuisine", "Voyage"], complete: true }, A);
  check("profil complété", r.status === 200 && r.data.user?.profile_done === true, JSON.stringify(r.data));
  check("l'âge est calculé à partir de la date de naissance", r.data.user?.age >= 30 && r.data.user?.age <= 33, String(r.data.user?.age));
  check("les centres d'intérêt en double sont retirés", r.data.user?.interests?.length === 2);
  check("fourchette d'âge invalide refusée", (await api("PUT", "/api/me", { age_min: 40, age_max: 30 }, A)).status === 400);
  check("photo : fichier non image refusé", (await api("POST", "/api/me/photos", { image: "data:text/plain;base64,aGVsbG8=" }, A)).status === 400);
  r = await api("POST", "/api/me/photos", { image: PNG }, A);
  check("photo PNG acceptée", r.status === 201 && r.data.user?.photos?.length === 1, JSON.stringify(r.data).slice(0, 120));
  const photoId = r.data.user?.photos?.[0]?.id;
  check("suppression de la photo", (await api("DELETE", "/api/me/photos/" + photoId, null, A)).data.user?.photos?.length === 0);

  console.log("\nDécouverte, likes et matchs");
  r = await api("GET", "/api/discover?genre=tous", null, A);
  const users = r.data.users || [];
  check("des profils sont proposés", r.status === 200 && users.length >= 4, "profils : " + users.length);
  check("le profil de l'utilisateur n'apparaît pas dans sa découverte", !users.some((u) => u.pseudo === "Jean"));
  check("les profils proposés n'exposent pas l'e-mail", !JSON.stringify(users).includes("@"));
  const filtered = (await api("GET", "/api/discover?genre=tous&ville=Cotonou", null, A)).data.users || [];
  check("filtre par ville", filtered.length > 0 && filtered.every((u) => u.ville === "Cotonou"));
  const [u1, u2, u3] = users;
  r = await api("POST", "/api/swipe", { to: u1.id, kind: "like" }, A);
  check("like sur un profil de démo -> match", r.status === 200 && r.data.match === true);
  check("swipe sur un profil inexistant -> 404", (await api("POST", "/api/swipe", { to: 99999, kind: "like" }, A)).status === 404);
  check("un profil déjà liké n'est plus reproposé", !((await api("GET", "/api/discover?genre=tous", null, A)).data.users || []).some((u) => u.id === u1.id));
  r = await api("POST", "/api/swipe", { to: u2.id, kind: "pass" }, A);
  check("passer un profil", r.status === 200 && r.data.match === false);
  r = await api("POST", "/api/swipe/undo", null, A);
  check("retour arrière : le profil passé revient", r.status === 200 && r.data.user?.id === u2.id, JSON.stringify(r.data));
  await api("POST", "/api/swipe", { to: u3.id, kind: "like" }, A);
  check("retour arrière impossible après un match -> 409", (await api("POST", "/api/swipe/undo", null, A)).status === 409);

  console.log("\nMessages");
  check("message à quelqu'un sans match refusé -> 403", (await api("POST", "/api/messages/" + u2.id, { body: "Salut" }, A)).status === 403);
  check("message vide refusé", (await api("POST", "/api/messages/" + u1.id, { body: "   " }, A)).status === 400);
  r = await api("POST", "/api/messages/" + u1.id, { body: "Salut, ça va ? 😊" }, A);
  check("envoi d'un message -> 201", r.status === 201);
  await sleep(2400);
  r = await api("GET", "/api/matches", null, A);
  const m1 = (r.data.matches || []).find((m) => m.id === u1.id);
  check("la liste des matchs contient la conversation", !!m1 && !!m1.last_body);
  check("un message non lu apparaît (réponse du profil de démo)", m1?.unread === 1, "unread=" + m1?.unread);
  r = await api("GET", "/api/messages/" + u1.id, null, A);
  check("historique : 2 messages, accents et émoji conservés", r.data.messages?.length === 2 && r.data.messages[0].body.includes("😊"), JSON.stringify(r.data.messages));
  check("la lecture marque les messages comme lus", ((await api("GET", "/api/matches", null, A)).data.matches.find((m) => m.id === u1.id)?.unread) === 0);
  check("chargement incrémental (after=)", (await api("GET", `/api/messages/${u1.id}?after=${r.data.messages[1].id}`, null, A)).data.messages.length === 0);

  console.log("\nFavoris");
  check("ajout aux favoris", (await api("POST", "/api/favorites/" + u2.id, null, A)).status === 200);
  check("liste des favoris", ((await api("GET", "/api/favorites", null, A)).data.users || []).some((u) => u.id === u2.id));
  await api("DELETE", "/api/favorites/" + u2.id, null, A);
  check("retrait des favoris", ((await api("GET", "/api/favorites", null, A)).data.users || []).length === 0);

  console.log("\nSécurité : blocage, signalement, support");
  check("blocage", (await api("POST", "/api/block/" + u1.id, null, A)).status === 200);
  check("le profil bloqué disparaît des matchs", !((await api("GET", "/api/matches", null, A)).data.matches || []).some((m) => m.id === u1.id));
  check("message vers un profil bloqué refusé", (await api("POST", "/api/messages/" + u1.id, { body: "test" }, A)).status === 403);
  check("liste des profils bloqués", ((await api("GET", "/api/blocks", null, A)).data.users || []).some((u) => u.id === u1.id));
  await api("DELETE", "/api/block/" + u1.id, null, A);
  check("déblocage : la conversation revient", ((await api("GET", "/api/matches", null, A)).data.matches || []).some((m) => m.id === u1.id));
  check("signalement sans motif refusé", (await api("POST", "/api/report/" + u3.id, { reason: "" }, A)).status === 400);
  check("signalement avec motif", (await api("POST", "/api/report/" + u3.id, { reason: "Demande d'argent" }, A)).status === 200);
  check("support : message trop court refusé", (await api("POST", "/api/support", { subject: "a", message: "b" }, A)).status === 400);
  check("support : message enregistré", (await api("POST", "/api/support", { subject: "Question", message: "Comment supprimer mon compte ?" }, A)).status === 201);

  console.log("\nLikes reçus (second membre)");
  const B = jar();
  await api("POST", "/api/auth/register", { nom: "Marie Test", email: "test.b@exemple.com", password: PW, majeur: true }, B);
  await api("PUT", "/api/me", { birth_date: "1996-08-20", genre: "femme", cherche: "hommes", ville: "Cotonou", envie: "Du flirt", complete: true }, B);
  const meA = (await api("GET", "/api/me", null, A)).data.user;
  r = await api("POST", "/api/swipe", { to: meA.id, kind: "like" }, B);
  check("B like A (pas encore de match)", r.status === 200 && r.data.match === false);
  check("A voit le like reçu", ((await api("GET", "/api/likes", null, A)).data.users || []).some((u) => u.pseudo === "Marie"));
  r = await api("POST", "/api/swipe", { to: (await api("GET", "/api/me", null, B)).data.user.id, kind: "like" }, A);
  check("A like B en retour -> match entre deux vrais membres", r.data.match === true);
  r = await api("POST", "/api/messages/" + (await api("GET", "/api/me", null, B)).data.user.id, { body: "Coucou Marie" }, A);
  check("A écrit à B", r.status === 201);
  check("B reçoit le message", ((await api("GET", "/api/messages/" + meA.id, null, B)).data.messages || []).some((m) => m.body === "Coucou Marie"));
  check("B ne peut pas lire les messages d'un autre match", (await api("GET", "/api/messages/" + u1.id, null, B)).status === 403);

  console.log("\nMot de passe, sessions, récupération");
  check("mauvais mot de passe actuel -> 401", (await api("PUT", "/api/me/password", { current: "faux", next: "NouveauMdp2026" }, A)).status === 401);
  check("nouveau mot de passe trop court refusé", (await api("PUT", "/api/me/password", { current: PW, next: "court" }, A)).status === 400);
  check("changement de mot de passe", (await api("PUT", "/api/me/password", { current: PW, next: "NouveauMdp2026" }, A)).status === 200);
  check("ancien mot de passe refusé", (await api("POST", "/api/auth/login", { email: EMAIL, password: PW })).status === 401);
  const L = jar();
  r = await api("POST", "/api/auth/login", { email: EMAIL, password: "NouveauMdp2026", remember: true }, L);
  check("connexion avec le nouveau mot de passe", r.status === 200 && r.data.user?.email === EMAIL);
  check("« se souvenir de moi » : cookie de 30 jours", /Max-Age=2592000/.test(r.setCookie || ""));
  check("cookie HttpOnly", /HttpOnly/.test(r.setCookie || ""));
  const L2 = jar();
  r = await api("POST", "/api/auth/login", { email: EMAIL, password: "NouveauMdp2026", remember: false }, L2);
  check("sans « se souvenir » : cookie de session (sans durée)", r.status === 200 && !/Max-Age=\d{4,}/.test(r.setCookie || ""));
  check("e-mail inconnu : même message d'erreur", (await api("POST", "/api/auth/login", { email: "inconnu@exemple.com", password: "x" })).data.error === "E-mail ou mot de passe incorrect.");
  r = await api("POST", "/api/auth/forgot", { email: EMAIL });
  check("mot de passe oublié : lien généré (mode développement)", r.status === 200 && /reinitialiser\?token=/.test(r.data.dev_link || ""));
  const token = new URL(r.data.dev_link).searchParams.get("token");
  check("réinitialisation avec un faux jeton refusée", (await api("POST", "/api/auth/reset", { token: "faux", password: "Reinit2026Mdp" })).status === 400);
  check("réinitialisation valide", (await api("POST", "/api/auth/reset", { token, password: "Reinit2026Mdp" })).status === 200);
  check("le lien ne peut servir qu'une fois", (await api("POST", "/api/auth/reset", { token, password: "Autre2026Mdp" })).status === 400);
  check("les anciennes sessions sont coupées après réinitialisation", (await api("GET", "/api/me", null, L)).status === 401);
  const C = jar();
  check("connexion avec le mot de passe réinitialisé", (await api("POST", "/api/auth/login", { email: EMAIL, password: "Reinit2026Mdp" }, C)).status === 200);
  await api("POST", "/api/auth/logout", null, C);
  check("déconnexion : la session ne fonctionne plus", (await api("GET", "/api/me", null, C)).status === 401);

  console.log("\nSuppression de compte");
  const D = jar();
  await api("POST", "/api/auth/login", { email: EMAIL, password: "Reinit2026Mdp" }, D);
  check("suppression refusée avec un mauvais mot de passe", (await api("DELETE", "/api/me", { password: "faux" }, D)).status === 401);
  check("suppression du compte", (await api("DELETE", "/api/me", { password: "Reinit2026Mdp" }, D)).status === 200);
  check("le compte supprimé ne peut plus se connecter", (await api("POST", "/api/auth/login", { email: EMAIL, password: "Reinit2026Mdp" })).status === 401);
  check("sa conversation disparaît chez l'autre membre", !((await api("GET", "/api/matches", null, B)).data.matches || []).some((m) => m.pseudo === "Jean"));
}

try {
  await main();
} catch (e) {
  fail++; failures.push("exception : " + e.message);
  console.log("\n  ✗ Erreur inattendue :", e);
} finally {
  server.kill();
  await sleep(500);
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${fail === 0 ? "✅ Tout fonctionne" : "❌ Des tests échouent"} : ${pass} réussis, ${fail} échoués.`);
if (fail) { console.log("Échecs :\n - " + failures.join("\n - ")); console.log("\nJournal du serveur :\n" + serverLog.slice(-1500)); }
process.exit(fail ? 1 : 0);
