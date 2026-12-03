import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../context.jsx";
import { AuthStage, EMAIL_RE, LegalFooter, PillInput, useDraft, useSiteConfig } from "../ui.jsx";
import GoogleButton from "../GoogleButton.jsx";

const IMG = "/photos/love-beach-p.jpg"; // la photo du couple, en arrière-plan de toutes les pages de connexion
// Après connexion ou inscription : vérification de l'e-mail si besoin, sinon l'appli
const goNext = (nav, user, from) => nav(user.email_verified === false ? "/verification" : from?.startsWith("/app") ? from : "/app", { replace: true });
const Banner = ({ kind = "err", children }) => (children ? <p className={`al-banner ${kind}`} role={kind === "err" ? "alert" : "status"}>{children}</p> : null);
const Btn = ({ busy, children, ...p }) => <button type="submit" className="al-btn" disabled={busy || p.disabled} {...p}>{busy ? "Un instant…" : children}</button>;

// ───────── Connexion ─────────
export function Login() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const er = {
      email: !f.email ? "Saisis ton adresse e-mail." : !EMAIL_RE.test(f.email) ? "Cette adresse e-mail n'a pas l'air correcte." : "",
      password: !f.password ? "Saisis ton mot de passe." : "",
    };
    if (er.email || er.password) return setErrors(er);
    setErrors({}); setBusy(true);
    try {
      const d = await api.login({ email: f.email.trim(), password: f.password, remember: true });
      setUser(d.user);
      goNext(nav, d.user, loc.state?.from);
    } catch (x) { setErrors({ form: x.message }); } finally { setBusy(false); }
  }

  return (
    <AuthStage img={IMG} title="Content de te revoir" lead="Connecte-toi pour retrouver tes matchs et tes messages.">
      <form className="al-form" onSubmit={submit} noValidate>
        <Banner>{errors.form}</Banner>
        <GoogleButton text="continue_with" onSuccess={(u) => { setUser(u); goNext(nav, u, loc.state?.from); }} onError={(m) => setErrors({ form: m })} />
        <PillInput label="Adresse e-mail" icon="mail" type="email" placeholder="Adresse e-mail" autoComplete="email" value={f.email} onChange={set("email")} error={errors.email} />
        <PillInput label="Mot de passe" icon="lock" type="password" placeholder="Mot de passe" autoComplete="current-password" value={f.password} onChange={set("password")} error={errors.password} />
        <p className="al-forgot"><Link to="/mot-de-passe-oublie" style={{ color: "#fff", fontWeight: 600, textDecoration: "underline" }}>Mot de passe oublié ?</Link></p>
        <Btn busy={busy}>Se connecter</Btn>
        <p className="al-foot">Pas encore de compte ? <Link to="/inscription">S'inscrire</Link></p>
        <LegalFooter />
      </form>
    </AuthStage>
  );
}

// ───────── Inscription : 1) qui es-tu ? 2) mot de passe (comme monpermis.bj) ─────────
export function Register() {
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [qs] = useSearchParams();
  // Prénom, nom, e-mail et parrainage sont conservés si l'on revient en arrière (jamais le mot de passe)
  const [d, setD] = useDraft("ll_register", { prenom: "", nom: "", email: "", referral: (qs.get("ref") || "").toUpperCase(), majeur: false, step: 1 });
  const [pw, setPw] = useState({ password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });

  function next(e) {
    e.preventDefault();
    const er = {
      prenom: d.prenom.trim().length < 2 ? "Indique ton prénom." : "",
      nom: d.nom.trim().length < 2 ? "Indique ton nom." : "",
      email: !d.email ? "Saisis ton adresse e-mail." : !EMAIL_RE.test(d.email) ? "Cette adresse e-mail n'a pas l'air correcte." : "",
      terms: d.majeur ? "" : "Tu dois confirmer avoir 18 ans ou plus et accepter les conditions.",
    };
    if (Object.values(er).some(Boolean)) return setErrors(er);
    setErrors({}); setD({ ...d, step: 2 });
  }
  async function submit(e) {
    e.preventDefault();
    const er = {
      password: pw.password.length < 8 ? "Au moins 8 caractères." : "",
      confirm: !pw.confirm ? "Confirme ton mot de passe." : pw.confirm !== pw.password ? "Les mots de passe ne correspondent pas." : "",
    };
    if (er.password || er.confirm) return setErrors(er);
    setErrors({}); setBusy(true);
    try {
      const r = await api.register({ nom: `${d.prenom.trim()} ${d.nom.trim()}`, email: d.email.trim(), password: pw.password, majeur: true, referral: d.referral.trim() || undefined });
      sessionStorage.removeItem("ll_register");
      setUser(r.user);
      goNext(nav, r.user);
    } catch (x) { setErrors({ form: x.message }); if (x.status === 409 || /parrainage/i.test(x.message)) setD({ ...d, step: 1 }); } finally { setBusy(false); }
  }

  return (
    <AuthStage img={IMG} title={d.step === 1 ? "Crée ton compte" : "Mot de passe"}
      lead={d.step === 1 ? "Quelques infos et tu rejoins la communauté. 14 jours d'essai gratuit." : "Choisis un mot de passe pour sécuriser ton compte."}>
      {d.step === 1 ? (
        <form className="al-form" onSubmit={next} noValidate>
          <Banner>{errors.form}</Banner>
          <GoogleButton text="signup_with" getExtra={() => ({ majeur: d.majeur, referral: d.referral.trim() || undefined })}
            onSuccess={(u) => { sessionStorage.removeItem("ll_register"); setUser(u); goNext(nav, u); }}
            onError={(m) => setErrors((x) => ({ ...x, form: m, terms: d.majeur ? x.terms : "Coche d'abord la case ci-dessous pour t'inscrire avec Google." }))} />
          <PillInput label="Prénom" icon="user" placeholder="Prénom" autoComplete="given-name" maxLength={30} value={d.prenom} onChange={set("prenom")} error={errors.prenom} />
          <PillInput label="Nom" icon="user" placeholder="Nom" autoComplete="family-name" maxLength={30} value={d.nom} onChange={set("nom")} error={errors.nom} />
          <PillInput label="Adresse e-mail" icon="mail" type="email" placeholder="Adresse e-mail" autoComplete="email" value={d.email} onChange={set("email")} error={errors.email} />
          <PillInput label="Code de parrainage (facultatif)" icon="gift" placeholder="Code de parrainage (facultatif)" autoCapitalize="characters" maxLength={12} value={d.referral} onChange={(e) => setD({ ...d, referral: e.target.value.toUpperCase() })} />
          <label className="al-check"><input type="checkbox" checked={d.majeur} onChange={(e) => setD({ ...d, majeur: e.target.checked })} /><span>J'ai 18 ans ou plus et j'accepte les <Link to="/conditions" target="_blank" rel="noopener noreferrer">conditions d'utilisation</Link></span></label>
          {errors.terms && <p className="al-err" style={{ marginTop: -6 }}>{errors.terms}</p>}
          <Btn>Continuer</Btn>
          <p className="al-foot">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>
          <LegalFooter />
        </form>
      ) : (
        <form className="al-form" onSubmit={submit} noValidate>
          <Banner>{errors.form}</Banner>
          <PillInput label="Mot de passe" icon="lock" type="password" placeholder="Mot de passe (8 caractères minimum)" autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} error={errors.password} />
          <PillInput label="Confirmer" icon="lock" type="password" placeholder="Confirme ton mot de passe" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} error={errors.confirm} />
          <Btn busy={busy}>S'inscrire</Btn>
          <p className="al-foot"><button type="button" className="al-link" onClick={() => { setErrors({}); setD({ ...d, step: 1 }); }}>Retour</button></p>
          <LegalFooter />
        </form>
      )}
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
    <AuthStage img={IMG} closeTo="/connexion" title="Vérifie ton e-mail" lead={<>Nous avons envoyé un code à 6 chiffres à <b>{user.email}</b> (valable 10 minutes).</>}>
      <form className="al-form" onSubmit={(e) => { e.preventDefault(); verify(code); }} noValidate>
        <Banner>{error}</Banner>
        <input className="al-otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} autoFocus value={code} onChange={onChange} placeholder="••••••" aria-label="Code à 6 chiffres" />
        <Btn busy={busy} disabled={code.length !== 6}>Vérifier mon compte</Btn>
        <p className="al-foot">Rien reçu ? Regarde aussi dans les courriers indésirables.<br />
          <button type="button" className="al-link" onClick={resend} disabled={wait > 0} style={{ opacity: wait > 0 ? 0.7 : 1 }}>{wait > 0 ? `Renvoyer le code dans ${wait} s` : "Renvoyer le code"}</button></p>
        <p className="al-foot"><button type="button" className="al-link" onClick={async () => { await logout(); nav("/inscription", { replace: true }); }}>Mauvaise adresse ? Recommencer</button></p>
        <LegalFooter />
      </form>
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
    <AuthStage img={IMG} closeTo="/connexion" title="Mot de passe oublié" lead="Indique ton e-mail pour recevoir un lien de réinitialisation.">
      <form className="al-form" onSubmit={submit} noValidate>
        {done ? (
          <Banner kind="ok">Si un compte existe pour <b>{email}</b>, un e-mail contenant un lien valable 1 heure vient d'être envoyé. Rien reçu ? Regarde dans tes courriers indésirables.</Banner>
        ) : (
          <>
            {!cfg.emailEnabled && <Banner>L'envoi d'e-mails n'est pas encore activé sur ce site.{cfg.contactEmail ? ` Écris-nous à ${cfg.contactEmail} pour récupérer ton compte.` : ""}</Banner>}
            <Banner>{error}</Banner>
            <PillInput label="Adresse e-mail" icon="mail" type="email" placeholder="Adresse e-mail" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Btn busy={busy}>Envoyer le lien</Btn>
          </>
        )}
        <p className="al-foot"><Link to="/connexion">Retour à la connexion</Link></p>
        <LegalFooter />
      </form>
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
    <AuthStage img={IMG} closeTo="/connexion" title="Nouveau mot de passe" lead="Choisis un mot de passe d'au moins 8 caractères.">
      {!token ? <Banner>Lien invalide. <Link to="/mot-de-passe-oublie">Refaire une demande</Link></Banner> : (
        <form className="al-form" onSubmit={submit} noValidate>
          <Banner>{error}</Banner>
          <PillInput label="Nouveau mot de passe" icon="lock" type="password" placeholder="Nouveau mot de passe" autoComplete="new-password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} />
          <PillInput label="Confirmer" icon="lock" type="password" placeholder="Confirme ton mot de passe" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          <Btn busy={busy}>Modifier le mot de passe</Btn>
        </form>
      )}
    </AuthStage>
  );
}
