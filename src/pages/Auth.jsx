import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../context.jsx";
import { Btn, EMAIL_RE, Field, Icon, PasswordInput, Split, useDraft, useSiteConfig } from "../ui.jsx";

function Frame({ title, sub, tab, img, pos, quote, cite, children }) {
  return (
    <Split img={img} pos={pos} quote={quote} cite={cite}>
      <h1>{title}</h1>
      <p className="sub">{sub}</p>
      {tab && (
        <div className="tabs" role="tablist">
          <Link to="/connexion" className={tab === "login" ? "on" : ""}>Connexion</Link>
          <Link to="/inscription" className={tab === "register" ? "on" : ""}>Inscription</Link>
        </div>
      )}
      {children}
    </Split>
  );
}

// ───────── Connexion ─────────
export function Login() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: "", password: "", remember: true });
  const [touched, setTouched] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const errs = {
    email: !f.email ? "Saisis ton adresse e-mail." : !EMAIL_RE.test(f.email) ? "Cette adresse e-mail n'a pas l'air correcte." : "",
    password: !f.password ? "Saisis ton mot de passe." : "",
  };
  const show = (k) => (touched[k] ? errs[k] : "");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  async function submit(e) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (errs.email || errs.password) return;
    setError(""); setBusy(true);
    try {
      const d = await api.login({ email: f.email.trim(), password: f.password, remember: f.remember });
      setUser(d.user);
      nav(loc.state?.from?.startsWith("/app") ? loc.state.from : "/app", { replace: true });
    } catch (er) { setError(er.message); } finally { setBusy(false); }
  }

  return (
    <Frame title="Content de vous revoir" sub="Connectez-vous pour retrouver vos matchs." tab="login" img="/photos/love-silhouette.jpg" pos="42% 55%" quote="« L’amour, ça commence souvent par une simple conversation. »" cite="LoveLink">
      <form onSubmit={submit} noValidate>
        <Field icon="user" error={show("email")}><input type="email" autoComplete="email" value={f.email} onChange={set("email")} onBlur={blur("email")} placeholder="Adresse e-mail" /></Field>
        <Field icon="lock" error={show("password")}><PasswordInput value={f.password} onChange={set("password")} onBlur={blur("password")} autoComplete="current-password" placeholder="Mot de passe" /></Field>
        <div className="row-between">
          <label className="check"><input type="checkbox" checked={f.remember} onChange={set("remember")} /><span>Se souvenir de moi</span></label>
          <Link to="/mot-de-passe-oublie" className="link-sm">Mot de passe oublié ?</Link>
        </div>
        {error && <p className="banner err" role="alert">{error}</p>}
        <Btn loading={busy} className="full">Se connecter <Icon n="chev" size={18} /></Btn>
      </form>
      <p className="swap">Vous n'avez pas de compte ? <Link to="/inscription">S'inscrire</Link></p>
    </Frame>
  );
}

// ───────── Inscription ─────────
export function Register() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  // Le nom et l'e-mail sont conservés si l'on revient en arrière ou recharge la page (jamais le mot de passe)
  const [draft, setDraft] = useDraft("ll_register", { nom: "", email: "" });
  const [qs] = useSearchParams();
  const [referral, setReferral] = useState((qs.get("ref") || "").toUpperCase());
  const [pw, setPw] = useState({ password: "", confirm: "" });
  const [majeur, setMajeur] = useState(false);
  const [touched, setTouched] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const errs = {
    nom: draft.nom.trim().length < 2 ? "Indique ton nom complet." : "",
    email: !draft.email ? "Saisis ton adresse e-mail." : !EMAIL_RE.test(draft.email) ? "Cette adresse e-mail n'a pas l'air correcte." : "",
    password: pw.password.length < 8 ? "Au moins 8 caractères." : "",
    confirm: pw.confirm !== pw.password ? "Les mots de passe ne correspondent pas." : !pw.confirm ? "Confirme ton mot de passe." : "",
    majeur: majeur ? "" : "Tu dois confirmer avoir 18 ans ou plus.",
  };
  const show = (k) => (touched[k] ? errs[k] : "");
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  async function submit(e) {
    e.preventDefault();
    setTouched({ nom: true, email: true, password: true, confirm: true, majeur: true });
    if (Object.values(errs).some(Boolean)) return;
    setError(""); setBusy(true);
    try {
      const d = await api.register({ nom: draft.nom.trim(), email: draft.email.trim(), password: pw.password, majeur: true, referral: referral.trim() || undefined });
      setUser(d.user);          // la redirection vers « Compléter son profil » se fait automatiquement
      nav("/profil/completer", { replace: true });
    } catch (er) { setError(er.message); } finally { setBusy(false); }
  }

  return (
    <Frame title="Créer un compte" sub="Rejoignez une communauté qui vous ressemble." tab="register" img="/photos/love-beach-p.jpg" pos="50% 72%" quote="« Chacun cherche à son rythme : le fun, le flirt, ou plus si affinités. »" cite="LoveLink">
      <form onSubmit={submit} noValidate>
        <Field icon="user" error={show("nom")}><input autoComplete="name" maxLength={60} value={draft.nom} onChange={(e) => setDraft({ ...draft, nom: e.target.value })} onBlur={blur("nom")} placeholder="Nom complet" /></Field>
        <Field icon="mail" error={show("email")}><input type="email" autoComplete="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} onBlur={blur("email")} placeholder="Adresse e-mail" /></Field>
        <Field icon="lock" error={show("password")}><PasswordInput value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} onBlur={blur("password")} autoComplete="new-password" placeholder="Mot de passe" /></Field>
        <Field icon="lock" error={show("confirm")}><PasswordInput value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} onBlur={blur("confirm")} autoComplete="new-password" placeholder="Confirmer le mot de passe" /></Field>
        <Field icon="gift"><input value={referral} onChange={(e) => setReferral(e.target.value.toUpperCase())} maxLength={12} placeholder="Code de parrainage (facultatif)" autoCapitalize="characters" /></Field>
        <label className="check mt"><input type="checkbox" checked={majeur} onChange={(e) => setMajeur(e.target.checked)} /><span>J'ai 18 ans ou plus et j'accepte les <Link to="/conditions" target="_blank">conditions d'utilisation</Link>.</span></label>
        {show("majeur") && <p className="ferr">{show("majeur")}</p>}
        {error && <p className="banner err" role="alert">{error}</p>}
        <Btn loading={busy} className="full">S'inscrire <Icon n="chev" size={18} /></Btn>
      </form>
      <p className="swap">Vous avez déjà un compte ? <Link to="/connexion">Se connecter</Link></p>
    </Frame>
  );
}

// ───────── Mot de passe oublié ─────────
export function Forgot() {
  const cfg = useSiteConfig();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!EMAIL_RE.test(email)) return setError("Cette adresse e-mail n'a pas l'air correcte.");
    setError(""); setBusy(true);
    try { await api.forgot(email.trim()); setDone(true); } catch (er) { setError(er.message); } finally { setBusy(false); }
  }

  return (
    <Frame title="Mot de passe oublié" sub="Indiquez votre e-mail pour recevoir un lien de réinitialisation." img="/photos/bj-wax.jpg" pos="50% 50%" quote="« Un petit oubli n’a jamais empêché une belle rencontre. »" cite="LoveLink">
      {done ? (
        <div className="okbox">
          <Icon n="check" size={26} />
          <p>Si un compte existe pour <b>{email}</b>, un e-mail contenant un lien valable 1 heure vient de lui être envoyé.</p>
          <p className="muted small">Rien reçu ? Regardez dans vos courriers indésirables, ou refaites une demande dans quelques minutes.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          {!cfg.emailEnabled && (
            <p className="banner err">L'envoi d'e-mails n'est pas encore activé sur ce site.{cfg.contactEmail ? <> Écrivez-nous à {cfg.contactEmail} pour récupérer votre compte.</> : null}</p>
          )}
          <Field icon="mail"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Adresse e-mail" /></Field>
          {error && <p className="banner err" role="alert">{error}</p>}
          <Btn loading={busy} className="full">Envoyer le lien</Btn>
        </form>
      )}
      <p className="swap"><Link to="/connexion">← Retour à la connexion</Link></p>
    </Frame>
  );
}

// ───────── Nouveau mot de passe ─────────
export function Reset() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { say } = useAuth();
  const [pw, setPw] = useState({ password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const token = params.get("token");

  async function submit(e) {
    e.preventDefault();
    if (pw.password.length < 8) return setError("Au moins 8 caractères.");
    if (pw.password !== pw.confirm) return setError("Les mots de passe ne correspondent pas.");
    setError(""); setBusy(true);
    try { await api.reset(token, pw.password); say("Mot de passe modifié. Connecte-toi."); nav("/connexion", { replace: true }); }
    catch (er) { setError(er.message); } finally { setBusy(false); }
  }

  return (
    <Frame title="Nouveau mot de passe" sub="Choisissez un mot de passe d'au moins 8 caractères." img="/photos/bj-wax.jpg" pos="30% 50%" quote="« On repart sur de bonnes bases. »" cite="LoveLink">
      {!token ? <p className="banner err">Lien invalide. <Link to="/mot-de-passe-oublie">Refaire une demande</Link></p> : (
        <form onSubmit={submit} noValidate>
          <Field icon="lock"><PasswordInput value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} autoComplete="new-password" placeholder="Nouveau mot de passe" /></Field>
          <Field icon="lock"><PasswordInput value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" placeholder="Confirmer le mot de passe" /></Field>
          {error && <p className="banner err" role="alert">{error}</p>}
          <Btn loading={busy} className="full">Modifier le mot de passe</Btn>
        </form>
      )}
    </Frame>
  );
}
