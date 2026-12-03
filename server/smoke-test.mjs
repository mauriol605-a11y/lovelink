// Test automatique de l'API LoveLink sur un vrai MongoDB : lance un serveur temporaire avec sa propre base
// (créée puis supprimée) et vérifie tout le parcours avec de vrais comptes créés par le test.
// Utilisation :  npm run test:api      (utilise MONGODB_URI si elle est définie, sinon le MongoDB local de développement)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient, ObjectId } from "mongodb";
import { ensureDevDatabase } from "./dev-db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3099;
const BASE = `http://localhost:${PORT}`;
const tmp = path.join(here, "..", ".tmp-test");
const outbox = path.join(tmp, "outbox");
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(outbox, { recursive: true });

// ───── base de test dédiée + serveur temporaire ─────
const dbName = "lovelink_test_" + Date.now();
let dev = null, uri = process.env.MONGODB_URI;
if (!uri) { dev = await ensureDevDatabase({ log: () => {} }); uri = dev.uri; }
const mongo = new MongoClient(uri);
await mongo.connect();
const tdb = mongo.db(dbName);

const server = spawn(process.execPath, [path.join(here, "index.js")], {
  env: {
    ...process.env, PORT: String(PORT), MONGODB_URI: uri, MONGODB_DB: dbName, NODE_ENV: "development",
    PUBLIC_URL: "https://lovelink.test", MAIL_OUTBOX_DIR: outbox, SMTP_HOST: "", COMPANY_NAME: "Société Test", CONTACT_EMAIL: "contact@lovelink.test",
  },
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
const jar = () => ({ cookie: "" });
async function api(method, url, body, j, headers = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: { "Content-Type": "application/json", ...(j?.cookie ? { Cookie: j.cookie } : {}), ...headers },
    body: body === undefined || body === null ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const sc = res.headers.get("set-cookie");
  if (sc && j) { const m = /ma_session=([^;]*)/.exec(sc); j.cookie = m && m[1] ? `ma_session=${m[1]}` : ""; }
  let data = {};
  try { data = await res.json(); } catch {}
  return { status: res.status, data, setCookie: sc, headers: res.headers };
}
const PNG_BYTES = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const PNG = "data:image/png;base64," + PNG_BYTES.toString("base64");
const PW = "MotDePasse2026";

// L'inscription exige 3 photos : on les place directement en base (le test des envois de photos est plus bas)
const give3photos = (email) => tdb.collection("users").updateOne({ email: email.toLowerCase() }, { $set: { email_verified: true, photos: [1, 2, 3].map((n) => ({ id: new ObjectId(), url: `/uploads/test${n}.jpg` })) } });
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE + "/api/health"); if (r.ok) return true; } catch {}
    await sleep(250);
  }
  return false;
}
// Crée un membre avec profil complet
async function member(nom, email, profile) {
  const j = jar();
  const r = await api("POST", "/api/auth/register", { nom, email, password: PW, majeur: true }, j);
  await give3photos(email);
  const p = await api("PUT", "/api/me", { envie: "Faire connaissance", quartier: "", bio: "", interests: [], complete: true, ...profile }, j);
  return { j, id: r.data.user?.id, email, reg: r, prof: p };
}
const ids = (r, key = "users") => (r.data[key] || []).map((u) => u.id);

async function main() {
  console.log("\nDémarrage du serveur de test (port " + PORT + ", base " + dbName + ")…");
  if (!(await waitForServer())) { console.log("Le serveur ne démarre pas :\n" + serverLog); process.exit(1); }
  let r;

  console.log("\nSanté, configuration et protection");
  r = await api("GET", "/api/health");
  check("GET /api/health répond ok et la base MongoDB est jointe", r.data.ok === true && r.data.db === "mongodb");
  r = await api("GET", "/api/config");
  check("GET /api/config donne le nom du site, l'éditeur et l'e-mail de contact", r.data.siteName === "LoveLink" && r.data.companyName === "Société Test" && r.data.contactEmail === "contact@lovelink.test" && r.data.emailEnabled === true);
  check("zone protégée sans connexion -> 401", (await api("GET", "/api/discover")).status === 401);
  check("route inconnue -> 404 en JSON", (await api("GET", "/api/zzz")).status === 404);
  check("JSON invalide -> 400 (et non 500)", (await api("POST", "/api/auth/login", "{pas du json")).status === 400);
  r = await api("GET", "/api/health");
  check("en-têtes de sécurité présents", r.headers.get("x-content-type-options") === "nosniff" && r.headers.get("x-frame-options") === "DENY" && !r.headers.get("x-powered-by"));
  check("requête venant du site lui-même acceptée (Origin = adresse du serveur)", (await api("POST", "/api/auth/login", { email: "a@b.co", password: "x" }, null, { Origin: BASE })).status === 401);
  check("requête venant de l'adresse publique (PUBLIC_URL, derrière un proxy) acceptée", (await api("POST", "/api/auth/login", { email: "a@b.co", password: "x" }, null, { Origin: "https://lovelink.test" })).status === 401);
  check("requête venant d'un autre site refusée (protection CSRF) -> 403",
    (await api("POST", "/api/auth/login", { email: "a@b.co", password: "x" }, null, { Origin: "https://site-pirate.example" })).status === 403);

  console.log("\nInscription");
  check("mot de passe trop court refusé", (await api("POST", "/api/auth/register", { nom: "Test A", email: "a@exemple.com", password: "court", majeur: true })).status === 400);
  check("e-mail invalide refusé", (await api("POST", "/api/auth/register", { nom: "Test A", email: "pas-un-mail", password: PW, majeur: true })).status === 400);
  check("sans confirmation 18 ans refusé", (await api("POST", "/api/auth/register", { nom: "Test A", email: "a@exemple.com", password: PW, majeur: false })).status === 400);
  const A = jar();
  r = await api("POST", "/api/auth/register", { nom: "Jean Koffi Test", email: "Jean@Exemple.com", password: PW, majeur: true }, A);
  check("inscription valide -> 201 (prénom tiré du nom complet)", r.status === 201 && r.data.user?.pseudo === "Jean", JSON.stringify(r.data));
  check("le profil n'est pas encore complété", r.data.user?.profile_done === false);
  check("l'e-mail est enregistré en minuscules", r.data.user?.email === "jean@exemple.com");
  check("la réponse ne contient ni mot de passe ni hash", !JSON.stringify(r.data).match(/pass_hash|pass_salt/));
  check("e-mail déjà utilisé (même en majuscules) -> 409", (await api("POST", "/api/auth/register", { nom: "Autre", email: "JEAN@exemple.com", password: PW, majeur: true })).status === 409);
  check("GET /api/me fonctionne", (await api("GET", "/api/me", null, A)).data.user?.email === "jean@exemple.com");
  check("découverte bloquée tant que le profil n'est pas complété -> 403", (await api("GET", "/api/discover", null, A)).status === 403);

  console.log("\nProfil");
  await tdb.collection("users").updateOne({ email: "jean@exemple.com" }, { $set: { email_verified: true } }); // adresse déjà vérifiée (le test du code est ailleurs)
  check("moins de 18 ans refusé", (await api("PUT", "/api/me", { birth_date: "2015-05-05", genre: "homme", ville: "Cotonou", complete: true }, A)).status === 400);
  check("complétion sans genre refusée", (await api("PUT", "/api/me", { birth_date: "1994-04-12", ville: "Cotonou", complete: true }, A)).status === 400);
  check("complétion sans 3 photos refusée", (await api("PUT", "/api/me", { birth_date: "1994-04-12", genre: "homme", cherche: "femmes", ville: "Cotonou", complete: true }, A)).status === 400);
  await give3photos("jean@exemple.com");
  r = await api("PUT", "/api/me", { birth_date: "1994-04-12", genre: "homme", cherche: "femmes", ville: "Cotonou", quartier: "Fidjrossè", envie: "Faire connaissance", bio: "Passionné de voyage.", interests: ["Voyage", "Cuisine", "Voyage"], complete: true }, A);
  check("profil complété", r.status === 200 && r.data.user?.profile_done === true, JSON.stringify(r.data));
  check("l'âge est calculé à partir de la date de naissance", r.data.user?.age >= 30 && r.data.user?.age <= 33, String(r.data.user?.age));
  check("les centres d'intérêt en double sont retirés", r.data.user?.interests?.length === 2);
  check("fourchette d'âge invalide refusée", (await api("PUT", "/api/me", { age_min: 40, age_max: 30 }, A)).status === 400);
  const meA = (await api("GET", "/api/me", null, A)).data.user;

  console.log("\nPhotos (stockées dans MongoDB, GridFS)");
  check("fichier non image refusé", (await api("POST", "/api/me/photos", { image: "data:text/plain;base64,aGVsbG8=" }, A)).status === 400);
  check("faux fichier PNG (contenu invalide) refusé", (await api("POST", "/api/me/photos", { image: "data:image/png;base64,aGVsbG8gd29ybGQ=" }, A)).status === 400);
  r = await api("POST", "/api/me/photos", { image: PNG }, A);
  const photo = r.data.user?.photos?.at(-1);
  check("photo PNG acceptée", r.status === 201 && photo && /^\/uploads\/[a-f0-9]{24}\.png$/.test(photo.url), JSON.stringify(r.data).slice(0, 160));
  const img = await fetch(BASE + photo.url);
  const bytes = Buffer.from(await img.arrayBuffer());
  check("la photo est servie avec le bon type et le même contenu", img.status === 200 && img.headers.get("content-type") === "image/png" && bytes.equals(PNG_BYTES),
    `statut ${img.status}, type ${img.headers.get("content-type")}, ${bytes.length} octets (attendu ${PNG_BYTES.length})`);
  check("la photo est mise en cache longtemps", /max-age=31536000/.test(img.headers.get("cache-control") || ""));
  check("une photo inconnue -> 404", (await fetch(BASE + "/uploads/aaaaaaaaaaaaaaaaaaaaaaaa.png")).status === 404);
  check("un identifiant de photo invalide -> 404 (et non 500)", (await fetch(BASE + "/uploads/n-importe-quoi.png")).status === 404);

  console.log("\nAutres membres (créés par le test)");
  const Bm = await member("Marie Dossou", "marie@exemple.com", { birth_date: "1996-08-20", genre: "femme", cherche: "hommes", ville: "Cotonou", envie: "Faire connaissance" });
  const Dm = await member("Aïcha Sossa", "aicha@exemple.com", { birth_date: "1998-03-03", genre: "femme", cherche: "hommes", ville: "Porto-Novo", envie: "Sortir et partager des moments" });
  const Cm = await member("Paul Adjovi", "paul@exemple.com", { birth_date: "1990-01-01", genre: "homme", cherche: "femmes", ville: "Cotonou", envie: "Faire connaissance" });
  const Em = await member("Estelle Hounsou", "estelle@exemple.com", { birth_date: "1997-07-07", genre: "femme", cherche: "femmes", ville: "Cotonou", envie: "Faire connaissance" });
  const [B, D, C, E] = [Bm, Dm, Cm, Em];
  check("quatre profils créés et complétés", [B, D, C, E].every((m) => m.prof.status === 200 && m.prof.data.user.profile_done));

  console.log("\nDécouverte");
  r = await api("GET", "/api/discover?genre=tous", null, A);
  check("Jean (homme cherchant des femmes) voit Marie et Aïcha", r.status === 200 && ids(r).includes(B.id) && ids(r).includes(D.id), JSON.stringify(ids(r)));
  check("il ne se voit pas lui-même", !ids(r).includes(meA.id));
  check("il ne voit pas un autre homme (selon sa préférence)", !ids(r).includes(C.id));
  check("il ne voit pas Estelle, qui ne cherche que des femmes", !ids(r).includes(E.id));
  check("les profils proposés n'exposent ni e-mail ni nom complet ni date de naissance", !/@|Dossou|Sossa|birth_date|1996/.test(JSON.stringify(r.data.users)));
  check("chaque profil est complet (âge, ville, photos, statut)", r.data.users.every((u) => typeof u.age === "number" && u.ville && Array.isArray(u.photos) && "online" in u));
  check("filtre par ville", ids(await api("GET", "/api/discover?genre=tous&ville=Porto-Novo", null, A)).join() === D.id);
  check("filtre par envie", ids(await api("GET", "/api/discover?genre=tous&envie=Sortir%20et%20partager%20des%20moments", null, A)).join() === D.id);
  check("filtre « hommes » (Paul n'accepte que des femmes : absent)", !ids(await api("GET", "/api/discover?genre=hommes", null, A)).includes(C.id));
  await api("PUT", "/api/me", { age_min: 18, age_max: 29 }, A);
  r = await api("GET", "/api/discover?genre=tous", null, A);
  check("la tranche d'âge de Jean (18-29 ans) exclut Marie (30 ans) et garde Aïcha (28 ans)", !ids(r).includes(B.id) && ids(r).includes(D.id));
  await api("PUT", "/api/me", { age_min: 18, age_max: 99 }, A);
  check("avec 18-99 ans, Marie réapparaît", ids(await api("GET", "/api/discover?genre=tous", null, A)).includes(B.id));

  console.log("\nLikes, retour arrière et matchs");
  r = await api("POST", "/api/swipe", { to: B.id, kind: "like" }, A);
  check("Jean aime Marie : pas encore de match", r.status === 200 && r.data.match === false);
  check("Marie n'est plus reproposée à Jean", !ids(await api("GET", "/api/discover?genre=tous", null, A)).includes(B.id));
  check("Marie voit le like reçu de Jean", ids(await api("GET", "/api/likes", null, B.j)).includes(meA.id));
  check("swipe sur un profil inexistant -> 404", (await api("POST", "/api/swipe", { to: "aaaaaaaaaaaaaaaaaaaaaaaa", kind: "like" }, A)).status === 404);
  check("swipe avec un identifiant invalide -> 404 (et non 500)", (await api("POST", "/api/swipe", { to: "xyz", kind: "like" }, A)).status === 404);
  check("on ne peut pas se swiper soi-même", (await api("POST", "/api/swipe", { to: meA.id, kind: "like" }, A)).status === 404);
  check("passer un profil", (await api("POST", "/api/swipe", { to: D.id, kind: "pass" }, A)).data.match === false);
  r = await api("POST", "/api/swipe/undo", null, A);
  check("retour arrière : Aïcha revient", r.status === 200 && r.data.user?.id === D.id, JSON.stringify(r.data));
  check("Aïcha est de nouveau proposée", ids(await api("GET", "/api/discover?genre=tous", null, A)).includes(D.id));
  r = await api("POST", "/api/swipe", { to: meA.id, kind: "like" }, B.j);
  check("Marie aime Jean en retour -> match", r.status === 200 && r.data.match === true && r.data.user?.id === meA.id);
  r = await api("GET", "/api/matches", null, A);
  check("le match apparaît chez Jean", ids(r, "matches").includes(B.id) && r.data.matches[0].last_body === null && r.data.matches[0].unread === 0);
  check("retour arrière impossible après un match -> 409", (await api("POST", "/api/swipe/undo", null, A)).status === 409);

  console.log("\nMessages");
  check("message à quelqu'un sans match refusé -> 403", (await api("POST", "/api/messages/" + D.id, { body: "Salut" }, A)).status === 403);
  check("message vide refusé", (await api("POST", "/api/messages/" + B.id, { body: "   " }, A)).status === 400);
  check("identifiant de conversation invalide -> 403", (await api("GET", "/api/messages/xyz", null, A)).status === 403);
  r = await api("POST", "/api/messages/" + B.id, { body: "Salut Marie, ça va ? 😊 Très bien et toi ?" }, A);
  const firstId = r.data.id;
  check("envoi d'un message -> 201", r.status === 201 && Number.isInteger(firstId));
  r = await api("GET", "/api/matches", null, B.j);
  const mB = r.data.matches.find((m) => m.id === meA.id);
  check("Marie voit 1 message non lu et son aperçu", mB?.unread === 1 && mB.last_body.includes("Salut Marie"), JSON.stringify(mB));
  r = await api("GET", "/api/messages/" + meA.id, null, B.j);
  check("Marie lit : accents et émoji conservés", r.data.messages?.length === 1 && r.data.messages[0].body.includes("😊") && r.data.messages[0].from_id === meA.id);
  check("la lecture marque le message comme lu", (await api("GET", "/api/matches", null, B.j)).data.matches.find((m) => m.id === meA.id).unread === 0);
  await api("POST", "/api/messages/" + meA.id, { body: "Très bien, merci !" }, B.j);
  r = await api("GET", `/api/messages/${B.id}?after=${firstId}`, null, A);
  check("chargement incrémental (after=) : Jean ne reçoit que la réponse", r.data.messages?.length === 1 && r.data.messages[0].body === "Très bien, merci !" && r.data.messages[0].id > firstId);
  r = await api("GET", "/api/matches", null, A);
  check("l'ordre des messages est conservé et le dernier message est affiché", r.data.matches[0].last_body === "Très bien, merci !");
  check("un tiers ne peut pas lire cette conversation -> 403", (await api("GET", "/api/messages/" + meA.id, null, D.j)).status === 403);

  console.log("\nFavoris");
  check("ajout aux favoris", (await api("POST", "/api/favorites/" + D.id, null, A)).status === 200);
  check("ajouter deux fois ne crée pas de doublon", (await api("POST", "/api/favorites/" + D.id, null, A)).status === 200 && (await api("GET", "/api/favorites", null, A)).data.users.length === 1);
  check("le favori est signalé dans la découverte", (await api("GET", "/api/discover?genre=tous", null, A)).data.users.find((u) => u.id === D.id)?.fav === true);
  await api("DELETE", "/api/favorites/" + D.id, null, A);
  check("retrait des favoris", (await api("GET", "/api/favorites", null, A)).data.users.length === 0);
  check("favori inexistant -> 404", (await api("POST", "/api/favorites/aaaaaaaaaaaaaaaaaaaaaaaa", null, A)).status === 404);

  console.log("\nSécurité : blocage, signalement, support");
  check("blocage", (await api("POST", "/api/block/" + B.id, null, A)).status === 200);
  check("le profil bloqué disparaît des matchs", !ids(await api("GET", "/api/matches", null, A), "matches").includes(B.id));
  check("le bloqué ne voit plus Jean non plus", !ids(await api("GET", "/api/matches", null, B.j), "matches").includes(meA.id));
  check("message vers un profil bloqué refusé", (await api("POST", "/api/messages/" + B.id, { body: "test" }, A)).status === 403);
  check("le bloqué ne peut plus écrire", (await api("POST", "/api/messages/" + meA.id, { body: "test" }, B.j)).status === 403);
  check("liste des profils bloqués", ids(await api("GET", "/api/blocks", null, A)).includes(B.id));
  await api("DELETE", "/api/block/" + B.id, null, A);
  check("déblocage : la conversation et son historique reviennent", (await api("GET", "/api/matches", null, A)).data.matches.find((m) => m.id === B.id)?.last_body === "Très bien, merci !");
  check("signalement sans motif refusé", (await api("POST", "/api/report/" + C.id, { reason: "" }, A)).status === 400);
  check("signalement avec motif", (await api("POST", "/api/report/" + C.id, { reason: "Demande d'argent" }, A)).status === 200);
  check("le signalement est enregistré", (await tdb.collection("reports").countDocuments({ reason: "Demande d'argent" })) === 1);
  check("support : message trop court refusé", (await api("POST", "/api/support", { subject: "a", message: "b" }, A)).status === 400);
  check("support : message enregistré", (await api("POST", "/api/support", { subject: "Question", message: "Comment supprimer mon compte ?" }, A)).status === 201 && (await tdb.collection("support").countDocuments()) === 1);

  console.log("\nLikes reçus et second match");
  r = await api("POST", "/api/swipe", { to: meA.id, kind: "like" }, D.j);
  check("Aïcha aime Jean", r.status === 200 && r.data.match === false);
  check("Jean voit le like d'Aïcha", ids(await api("GET", "/api/likes", null, A)).includes(D.id));
  r = await api("POST", "/api/swipe", { to: D.id, kind: "like" }, A);
  check("Jean aime Aïcha en retour -> match", r.data.match === true);
  check("le like reçu disparaît une fois le match fait", !ids(await api("GET", "/api/likes", null, A)).includes(D.id));
  check("Jean a deux matchs", (await api("GET", "/api/matches", null, A)).data.matches.length === 2);

  console.log("\nMot de passe, sessions, récupération");
  check("mauvais mot de passe actuel -> 401", (await api("PUT", "/api/me/password", { current: "faux", next: "NouveauMdp2026" }, A)).status === 401);
  check("nouveau mot de passe trop court refusé", (await api("PUT", "/api/me/password", { current: PW, next: "court" }, A)).status === 400);
  check("changement de mot de passe", (await api("PUT", "/api/me/password", { current: PW, next: "NouveauMdp2026" }, A)).status === 200);
  check("ancien mot de passe refusé", (await api("POST", "/api/auth/login", { email: "jean@exemple.com", password: PW })).status === 401);
  const L = jar();
  r = await api("POST", "/api/auth/login", { email: "JEAN@exemple.com", password: "NouveauMdp2026", remember: true }, L);
  check("connexion avec le nouveau mot de passe (e-mail insensible à la casse)", r.status === 200 && r.data.user?.email === "jean@exemple.com");
  check("« se souvenir de moi » : cookie de 30 jours", /Max-Age=2592000/.test(r.setCookie || ""));
  check("cookie HttpOnly et SameSite", /HttpOnly/.test(r.setCookie || "") && /SameSite=Lax/.test(r.setCookie || ""));
  r = await api("POST", "/api/auth/login", { email: "jean@exemple.com", password: "NouveauMdp2026", remember: false }, jar());
  check("sans « se souvenir » : cookie de session (sans durée)", r.status === 200 && !/Max-Age/.test(r.setCookie || ""));
  check("e-mail inconnu : même message d'erreur", (await api("POST", "/api/auth/login", { email: "inconnu@exemple.com", password: "x" })).data.error === "E-mail ou mot de passe incorrect.");

  console.log("\nMot de passe oublié (vrai e-mail écrit dans la boîte d'envoi de test)");
  check("e-mail invalide refusé", (await api("POST", "/api/auth/forgot", { email: "oups" })).status === 400);
  const before = fs.readdirSync(outbox).length;
  r = await api("POST", "/api/auth/forgot", { email: "jean@exemple.com" });
  check("la réponse ne contient aucun lien (il part uniquement par e-mail)", r.status === 200 && r.data.ok === true && !JSON.stringify(r.data).includes("token"));
  const mails = fs.readdirSync(outbox).filter((f) => f.endsWith(".json"));
  check("un e-mail a été envoyé", mails.length === before + 1);
  const mail = JSON.parse(fs.readFileSync(path.join(outbox, mails.at(-1)), "utf8"));
  const linkMatch = /(https:\/\/lovelink\.test\/reinitialiser\?token=([a-f0-9]{64}))/.exec(mail.text);
  check("l'e-mail est adressé au bon membre, en français, avec un lien vers PUBLIC_URL", mail.to === "jean@exemple.com" && /Jean/.test(mail.text) && !!linkMatch, mail.text);
  const token = linkMatch?.[2];
  check("le jeton n'est pas stocké en clair en base", (await tdb.collection("reset_tokens").countDocuments({ token_hash: token })) === 0 && (await tdb.collection("reset_tokens").countDocuments()) === 1);
  r = await api("POST", "/api/auth/forgot", { email: "personne@exemple.com" });
  check("compte inconnu : même réponse, aucun e-mail envoyé (on ne révèle rien)", r.status === 200 && r.data.ok === true && fs.readdirSync(outbox).length === before + 1);
  check("réinitialisation avec un faux jeton refusée", (await api("POST", "/api/auth/reset", { token: "faux", password: "Reinit2026Mdp" })).status === 400);
  check("nouveau mot de passe trop court refusé", (await api("POST", "/api/auth/reset", { token, password: "court" })).status === 400);
  check("réinitialisation valide", (await api("POST", "/api/auth/reset", { token, password: "Reinit2026Mdp" })).status === 200);
  check("le lien ne peut servir qu'une fois", (await api("POST", "/api/auth/reset", { token, password: "Autre2026Mdp" })).status === 400);
  check("les anciennes sessions sont coupées après réinitialisation", (await api("GET", "/api/me", null, L)).status === 401 && (await api("GET", "/api/me", null, A)).status === 401);
  const C1 = jar();
  check("connexion avec le mot de passe réinitialisé", (await api("POST", "/api/auth/login", { email: "jean@exemple.com", password: "Reinit2026Mdp" }, C1)).status === 200);
  await api("POST", "/api/auth/logout", null, C1);
  check("déconnexion : la session ne fonctionne plus", (await api("GET", "/api/me", null, C1)).status === 401);

  console.log("\nProtection contre les abus");
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await api("POST", "/api/auth/login", { email: "force-brute@exemple.com", password: "x" })).status;
  check("trop d'essais de connexion -> 429", last === 429);
  last = 0;
  for (let i = 0; i < 5; i++) last = (await api("POST", "/api/auth/forgot", { email: "spam@exemple.com" })).status;
  check("trop de demandes de mot de passe oublié -> 429", last === 429);

  console.log("\nSuppression de compte");
  const D1 = jar();
  await api("POST", "/api/auth/login", { email: "jean@exemple.com", password: "Reinit2026Mdp" }, D1);
  check("une photo appartenant à un autre membre ne peut pas être supprimée", (await api("DELETE", "/api/me/photos/" + photo.id, null, B.j)).status === 404);
  check("suppression refusée avec un mauvais mot de passe", (await api("DELETE", "/api/me", { password: "faux" }, D1)).status === 401);
  const filesBefore = await tdb.collection("photos.files").countDocuments();
  check("suppression du compte", (await api("DELETE", "/api/me", { password: "Reinit2026Mdp" }, D1)).status === 200);
  check("le compte supprimé ne peut plus se connecter", (await api("POST", "/api/auth/login", { email: "jean@exemple.com", password: "Reinit2026Mdp" })).status === 401);
  check("ses photos sont effacées de la base", filesBefore === 1 && (await tdb.collection("photos.files").countDocuments()) === 0 && (await fetch(BASE + photo.url)).status === 404);
  check("ses messages, likes, favoris et blocages sont effacés (cascade)",
    (await tdb.collection("messages").countDocuments()) === 0 && (await tdb.collection("swipes").countDocuments({ $or: [{ from_id: meA.id && new (await import("mongodb")).ObjectId(meA.id) }, { to_id: new (await import("mongodb")).ObjectId(meA.id) }] })) === 0);
  check("sa conversation disparaît chez les autres membres", !ids(await api("GET", "/api/matches", null, B.j), "matches").includes(meA.id));
  check("les signalements sont conservés pour la modération", (await tdb.collection("reports").countDocuments()) === 1);

  console.log("\nBase de données MongoDB");
  const idx = async (c) => (await tdb.collection(c).indexes()).map((i) => i.name);
  const ttl = (await tdb.collection("sessions").indexes()).find((i) => i.key.expireAt);
  check("e-mail unique (index)", (await tdb.collection("users").indexes()).some((i) => i.key.email === 1 && i.unique));
  check("sessions : suppression automatique à l'échéance (index TTL)", ttl?.expireAfterSeconds === 0);
  check("jetons de réinitialisation : suppression automatique (index TTL)", (await tdb.collection("reset_tokens").indexes()).some((i) => i.key.expireAt && i.expireAfterSeconds === 0));
  check("un seul swipe par couple de membres (index unique)", (await tdb.collection("swipes").indexes()).some((i) => i.key.from_id === 1 && i.key.to_id === 1 && i.unique));
  check("aucune session n'est stockée avec le jeton en clair", (await tdb.collection("sessions").countDocuments({ token: { $exists: true } })) === 0 && (await tdb.collection("sessions").find().toArray()).every((s) => s.token_hash.length === 64));
  check("les mots de passe ne sont jamais stockés en clair", (await tdb.collection("users").countDocuments({ pass_hash: { $in: [PW, "NouveauMdp2026", "Reinit2026Mdp"] } })) === 0);
  const init = spawnSync(process.execPath, [path.join(here, "db-init.js")], { env: { ...process.env, MONGODB_URI: uri, MONGODB_DB: dbName }, encoding: "utf8" });
  check("npm run db:init rejouable sans erreur", init.status === 0 && /prête/.test(init.stdout), init.stdout + init.stderr);
  check("aucune erreur dans le journal du serveur", !/\[erreur\]|Error:/.test(serverLog), serverLog.slice(-400));
}

try {
  await main();
} catch (e) {
  fail++; failures.push("exception : " + e.message);
  console.log("\n  ✗ Erreur inattendue :", e);
} finally {
  server.kill();
  await sleep(800);
  await mongo.db(dbName).dropDatabase().catch((e) => console.log("(base de test non supprimée :", e.message + ")"));
  await mongo.close().catch(() => {});
  await dev?.stop().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${fail === 0 ? "✅ Tout fonctionne" : "❌ Des tests échouent"} : ${pass} réussis, ${fail} échoués.`);
if (fail) { console.log("Échecs :\n - " + failures.join("\n - ")); console.log("\nJournal du serveur :\n" + serverLog.slice(-1500)); }
process.exit(fail ? 1 : 0);
