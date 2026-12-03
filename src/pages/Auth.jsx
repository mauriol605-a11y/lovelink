import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../context.jsx";
import { AuthStage, Btn, EMAIL_RE, Field, Icon, PasswordInput, useDraft, useSiteConfig } from "../ui.jsx";
import GoogleButton from "../GoogleButton.jsx";

const TAG = "Des rencontres sincères, au Bénin.";
// Après connexion ou inscription : vérification de l'e-mail si besoin, sinon l'appli
const goNext = (nav, user, from) => nav(user.email_verified === false ? "/verification" : from?.startsWith("/app") ? from : "/app", { replace: true });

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
      goNext(nav, d.user, loc.state?.from);
    } catch (er) { setError(er.message); } finally { setBusy(false); }
  }

  return (
    <AuthStage img="/photos/love-silhouette.jpg" pos="42% 55%" tagline={TAG} kicker="Connexion" title="Content de te revoir" lead="Connecte-toi pour retrouver tes matchs et tes messages.">
      <form onSubmit={submit} noValidate>
        {error && <p className="banner err" role="alert">{error}</p>}
        <GoogleButton text="continue_with" onSuccess={(u) => { setUser(u); goNext(nav, u, loc.state?.from); }} onError={setError} />
        <Field label="Adresse e-mail" error={show("email")}><input type="email" autoComplete="email" value={f.email} onChange={set("email")} onBlur={blur("email")} placeholder="ton@email.com" /></Field>
        <Field label="Mot de passe" error={show("password")}><PasswordInput value={f.password} onChange={set("password")} onBlur={blur("password")} autoComplete="current-password" placeholder="Ton mot de passe" /></Field>
        <div className="row-between">
          <label className="check"><input type="checkbox" checked={f.remember} onChange={set("remember")} /><span>Se souvenir de moi</span></label>
          <Link to="/mot-de-passe-oublie" className="link-sm">Mot de passe oublié ?</Link>
        </div>
        <Btn loading={busy} className="full">Se connecter <Icon n="chev" size={18} /></Btn>
      </form>
      <p className="swap">Pas encore de compte ? <Link to="/inscription">Créer un compte</Link></p>
    </AuthStage>
  );
}

// ───────── Inscription : 1) qui es-tu ? 2) mot de passe ─────────
export function Register() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [qs] = useSearchParams();
  // Le nom, l'e-mail et le code de parrainage sont conservés si l'on revient en arrière (jamais le mot de passe)
  const [d, setD] = useDraft("ll_register", { nom: "", email: "", referral: (qs.get("ref") || "").toUpperCase(), majeur: false, step: 1 });
  const [pw, setPw] = useState({ password: "", confirm: "" });
  const [touched, setTouched] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const e1 = {
    nom: d.nom.trim().length < 2 ? "Indique ton nom complet." : "",
    email: !d.email ? "Saisis ton adresse e-mail." : !EMAIL_RE.test(d.email) ? "Cette adresse e-mail n'a pas l'air correcte." : "",
    majeur: d.majeur ? "" : "Tu dois confirmer avoir 18 ans ou plus.",
  };
  const e2 = {
    password: pw.password.length < 8 ? "Au moins 8 caractères." : "",
    confirm: !pw.confirm ? "Confirme ton mot de passe." : pw.confirm !== pw.password ? "Les mots de passe ne correspondent pas." : "",
  };
  const show = (errs, k) => (touched[k] ? errs[k] : "");
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  function next(e) {
    e.preventDefault();
    setTouched({ nom: true, email: true, majeur: true });
    if (Object.values(e1).some(Boolean)) return;
    setError(""); setD({ ...d, step: 2 });
  }
  async function submit(e) {
    e.preventDefault();
    setTouched({ password: true, confirm: true });
    if (Object.values(e2).some(Boolean)) return;
    setError(""); setBusy(true);
    try {
      const r = await api.register({ nom: d.nom.trim(), email: d.email.trim(), password: pw.password, majeur: true, referral: d.referral.trim() || undefined });
      sessionStorage.removeItem("ll_register");
      setUser(r.user);
      goNext(nav, r.user);
    } catch (er) { setError(er.message); setD({ ...d, step: er.status === 409 || /code de parrainage/i.test(er.message) ? 1 : d.step }); } finally { setBusy(false); }
  }

  return (
    <AuthStage img="/photos/love-beach-p.jpg" pos="50% 72%" tagline={TAG} kicker={`Inscription · étape ${d.step}/2`} title={d.step === 1 ? "Crée ton compte" : "Choisis un mot de passe"}
      lead={d.step === 1 ? "Quelques infos et tu rejoins la communauté. 14 jours d'essai gratuit." : "Il protège ton compte. Garde-le pour toi."}>
      {d.step === 1 ? (
        <form onSubmit={next} noValidate>
          {error && <p className="banner err" role="alert">{error}</p>}
          <GoogleButton text="signup_with" getExtra={() => ({ majeur: d.majeur, referral: d.referral.trim() || undefined })}
            onSuccess={(u) => { sessionStorage.removeItem("ll_register"); setUser(u); goNext(nav, u); }}
            onError={(m) => { setTouched((t) => ({ ...t, majeur: true })); setError(m); }} />
          <Field label="Nom complet" error={show(e1, "nom")}><input autoComplete="name" maxLength={60} value={d.nom} onChange={(e) => setD({ ...d, nom: e.target.value })} onBlur={blur("nom")} placeholder="Prénom et nom" /></Field>
          <Field label="Adresse e-mail" error={show(e1, "email")}><input type="email" autoComplete="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} onBlur={blur("email")} placeholder="ton@email.com" /></Field>
          <Field label="Code de parrainage (facultatif)"><input value={d.referral} onChange={(e) => setD({ ...d, referral: e.target.value.toUpperCase() })} maxLength={12} placeholder="Ex. : LABCD12" autoCapitalize="characters" /></Field>
          <label className="check mt"><input type="checkbox" checked={d.majeur} onChange={(e) => setD({ ...d, majeur: e.target.checked })} /><span>J'ai 18 ans ou plus et j'accepte les <Link to="/conditions" target="_blank">conditions d'utilisation</Link>.</span></label>
          {show(e1, "majeur") && <p className="ferr">{show(e1, "majeur")}</p>}
          <Btn className="full">Continuer <Icon n="chev" size={18} /></Btn>
        </form>
      ) : (
        <form onSubmit={submit} noValidate>
          {error && <p className="banner err" role="alert">{error}</p>}
          <Field label="Mot de passe" error={show(e2, "password")}><PasswordInput value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} onBlur={blur("password")} autoComplete="new-password" placeholder="8 caractères minimum" /></Field>
          <Field label="Confirmer" error={show(e2, "confirm")}><PasswordInput value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} onBlur={blur("confirm")} autoComplete="new-password" placeholder="Confirme ton mot de passe" /></Field>
          <Btn loading={busy} className="full">Créer mon compte <Icon n="chev" size={18} /></Btn>
          <p className="swap"><a href="#" onClick={(e) => { e.preventDefault(); setD({ ...d, step: 1 }); }}>← Retour</a></p>
        </form>
      )}
      {d.step === 1 && <p className="swap">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>}
    </AuthStage>
  );
}

// ───────── Vérification de l'e-mail : code à 6 chiffres ─────────
export function VerifyEmail() {
  const { user, setUser, logout, say } = useAuth();
  const nav = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(45); // le code vient d'être envoyé : renvoi possible dans un instant
  const sending = useRef(false);

  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);

  async function verify(value) {
    if (busy || value.length !== 6) return;
    setError(""); setBusy(true);
    try { const d = await api.verifyCode(value); setUser(d.user); say("E-mail vérifié, bienvenue !"); nav("/app", { replace: true }); }
    catch (er) { setError(er.message); setCode(""); } finally { setBusy(false); }
  }
  const onChange = (e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) verify(v); };

  async function resend() {
    if (sending.current || wait > 0) return;
    sending.current = true; setError("");
    try { await api.resendCode(); setWait(60); say("Nouveau code envoyé."); }
    catch (er) { setError(er.message); if (er.status === 429) setWait(Number(er.data?.wait) || 30); } finally { sending.current = false; }
  }

  return (
    <AuthStage img="/photos/love-kiss.jpg" pos="38% 40%" tagline={TAG} kicker="Dernière étape" title="Vérifie ton e-mail" lead={<>Nous avons envoyé un code à 6 chiffres à <b>{user.email}</b>. Saisis-le ci-dessous (valable 10 minutes).</>}>
      <form onSubmit={(e) => { e.preventDefault(); verify(code); }} noValidate>
        {error && <p className="banner err" role="alert">{error}</p>}
        <input className="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} autoFocus value={code} onChange={onChange} placeholder="••••••" aria-label="Code à 6 chiffres" />
        <Btn loading={busy} className="full" disabled={code.length !== 6}>Vérifier mon compte <Icon n="check" size={18} /></Btn>
      </form>
      <p className="swap">Rien reçu ? Regarde aussi dans les courriers indésirables.<br />
        <button type="button" className="textlink" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Renvoyer le code dans ${wait} s` : "Renvoyer le code"}</button></p>
      <p className="swap"><button type="button" className="textlink" onClick={async () => { await logout(); nav("/inscription", { replace: true }); }}>Mauvaise adresse ? Recommencer</button></p>
    </AuthStage>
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
    <AuthStage img="/photos/bj-wax.jpg" pos="50% 50%" tagline={TAG} kicker="Mot de passe" title="Mot de passe oublié" lead="Indique ton e-mail pour recevoir un lien de réinitialisation.">
      {done ? (
        <div className="okbox">
          <Icon n="check" size={26} />
          <p>Si un compte existe pour <b>{email}</b>, un e-mail contenant un lien valable 1 heure vient d'être envoyé.</p>
          <p className="muted small">Rien reçu ? Regarde dans tes courriers indésirables, ou refais une demande dans quelques minutes.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          {!cfg.emailEnabled && <p className="banner err">L'envoi d'e-mails n'est pas encore activé sur ce site.{cfg.contactEmail ? <> Écris-nous à {cfg.contactEmail} pour récupérer ton compte.</> : null}</p>}
          <Field label="Adresse e-mail"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ton@email.com" /></Field>
          {error && <p className="banner err" role="alert">{error}</p>}
          <Btn loading={busy} className="full">Envoyer le lien</Btn>
        </form>
      )}
      <p className="swap"><Link to="/connexion">← Retour à la connexion</Link></p>
    </AuthStage>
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
    <AuthStage img="/photos/bj-wax.jpg" pos="30% 50%" tagline={TAG} kicker="Mot de passe" title="Nouveau mot de passe" lead="Choisis un mot de passe d'au moins 8 caractères.">
      {!token ? <p className="banner err">Lien invalide. <Link to="/mot-de-passe-oublie">Refaire une demande</Link></p> : (
        <form onSubmit={submit} noValidate>
          <Field label="Nouveau mot de passe"><PasswordInput value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} autoComplete="new-password" placeholder="8 caractères minimum" /></Field>
          <Field label="Confirmer"><PasswordInput value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" placeholder="Confirme ton mot de passe" /></Field>
          {error && <p className="banner err" role="alert">{error}</p>}
          <Btn loading={busy} className="full">Modifier le mot de passe</Btn>
        </form>
      )}
    </AuthStage>
  );
}
