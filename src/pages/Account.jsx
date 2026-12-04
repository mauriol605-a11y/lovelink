import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, VILLES, ENVIES } from "../api.js";
import { useAuth } from "../context.jsx";
import { Avatar, Btn, Field, Icon, PasswordInput } from "../ui.jsx";
import Select, { CHERCHE_OPTS } from "../Select.jsx";

function Top({ title }) {
  return <header className="pagebar"><Link to="/app/profil" className="iconbtn" aria-label="Retour"><Icon n="back" size={22} /></Link><h1>{title}</h1><span className="iconbtn ghost" /></header>;
}

// ───────── Paramètres : préférences de découverte et compte ─────────
export function Settings() {
  const { user, setUser, say } = useAuth();
  const [p, setP] = useState({ cherche: user.cherche, age_min: user.age_min, age_max: user.age_max, envie: user.envie, ville: user.ville });
  const [busy, setBusy] = useState(false);
  const bad = +p.age_min < 18 || +p.age_max > 99 || +p.age_min > +p.age_max;

  const save = async (e) => {
    e.preventDefault();
    if (bad) return say("La tranche d'âge doit être comprise entre 18 et 99 ans.");
    setBusy(true);
    try { const d = await api.updateMe({ cherche: p.cherche, age_min: +p.age_min, age_max: +p.age_max }); setUser(d.user); say("Préférences enregistrées."); }
    catch (er) { say(er.message); } finally { setBusy(false); }
  };

  return (
    <section className="page narrow-page">
      <Top title="Paramètres" />
      <form onSubmit={save} className="panel">
        <h3>Préférences de découverte</h3>
        <Field label="Je souhaite rencontrer"><Select value={p.cherche} onChange={(e) => setP({ ...p, cherche: e.target.value })} options={CHERCHE_OPTS} /></Field>
        <div className="two">
          <Field label="Âge minimum"><input type="number" min="18" max="99" value={p.age_min} onChange={(e) => setP({ ...p, age_min: e.target.value })} /></Field>
          <Field label="Âge maximum"><input type="number" min="18" max="99" value={p.age_max} onChange={(e) => setP({ ...p, age_max: e.target.value })} /></Field>
        </div>
        {bad && <p className="ferr">La tranche d'âge doit être comprise entre 18 et 99 ans.</p>}
        <Btn loading={busy} className="full mt">Enregistrer</Btn>
      </form>

      <div className="panel">
        <h3>Compte</h3>
        <div className="kv"><span>Nom</span><b>{user.nom}</b></div>
        <div className="kv"><span>E-mail</span><b>{user.email}</b></div>
        <div className="kv"><span>Localisation</span><b>{[user.quartier, user.ville].filter(Boolean).join(", ")}</b></div>
        <Link to="/app/profil/modifier" className="btn ghost full mt">Modifier mon profil</Link>
      </div>
    </section>
  );
}

// ───────── Confidentialité et sécurité ─────────
export function Security() {
  const { user, setUser, say } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [blocked, setBlocked] = useState(null);
  const [del, setDel] = useState({ open: false, password: "" });
  const [delBusy, setDelBusy] = useState(false);
  // Lien direct depuis le menu Profil : « /app/securite#supprimer » ouvre la confirmation
  useEffect(() => {
    if (window.location.hash !== "#supprimer") return;
    setDel({ open: true, password: "" });
    setTimeout(() => document.getElementById("supprimer")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
  }, []);

  useEffect(() => { api.blocks().then((d) => setBlocked(d.users)).catch(() => setBlocked([])); }, []);

  const savePw = async (e) => {
    e.preventDefault();
    if (pw.next.length < 8) return say("Le nouveau mot de passe doit faire au moins 8 caractères.");
    if (pw.next !== pw.confirm) return say("Les mots de passe ne correspondent pas.");
    setPwBusy(true);
    try { await api.changePassword(pw.current, pw.next); setPw({ current: "", next: "", confirm: "" }); say("Mot de passe modifié."); }
    catch (er) { say(er.message); } finally { setPwBusy(false); }
  };
  const unblock = async (u) => { try { await api.unblock(u.id); setBlocked((b) => b.filter((x) => x.id !== u.id)); say(`${u.pseudo} est débloqué(e).`); } catch (e) { say(e.message); } };
  const remove = async (e) => {
    e.preventDefault();
    setDelBusy(true);
    try { await (user.google ? api.deleteAccount("", del.password) : api.deleteAccount(del.password)); setUser(null); nav("/", { replace: true }); } catch (er) { say(er.message); setDelBusy(false); }
  };

  return (
    <section className="page narrow-page">
      <Top title="Confidentialité & sécurité" />

      <div className="panel">
        <h3>Ce que les autres voient</h3>
        <p className="muted small">Votre prénom ({user.pseudo}), votre âge, votre ville et votre quartier, votre présentation, vos centres d'intérêt et vos photos. Jamais votre e-mail ni votre nom complet.</p>
        <p className="muted small">Lisez la <Link to="/confidentialite" className="gold">politique de confidentialité</Link> et les <Link to="/conditions" className="gold">conditions</Link>.</p>
      </div>

      <form onSubmit={savePw} className="panel">
        <h3>Mot de passe</h3>
        <Field icon="lock" label="Mot de passe actuel"><PasswordInput value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" /></Field>
        <Field icon="lock" label="Nouveau mot de passe"><PasswordInput value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" placeholder="8 caractères minimum" /></Field>
        <Field icon="lock" label="Confirmer"><PasswordInput value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" /></Field>
        <Btn loading={pwBusy} className="full mt" disabled={!pw.current || !pw.next}>Changer le mot de passe</Btn>
      </form>

      <div className="panel">
        <h3>Profils bloqués</h3>
        {blocked === null ? <span className="spin" /> : blocked.length === 0 ? <p className="muted small">Vous n'avez bloqué personne.</p> : blocked.map((u) => (
          <div key={u.id} className="blk"><Avatar u={u} size={40} /><b className="grow">{u.pseudo}</b><button className="btn ghost small" onClick={() => unblock(u)}>Débloquer</button></div>
        ))}
      </div>

      <div className="panel">
        <h3>Conseils de sécurité</h3>
        <ul className="tips">
          <li>Retrouvez-vous d'abord dans un lieu public et prévenez un proche.</li>
          <li>N'envoyez jamais d'argent, même pour une « urgence ».</li>
          <li>Ne partagez pas vos codes, votre mot de passe ni vos documents d'identité.</li>
          <li>Un « non » est un « non » : signalez tout comportement insistant.</li>
        </ul>
      </div>

      <div className="panel danger" id="supprimer">
        <h3>Supprimer mon compte</h3>
        <p className="muted small">Votre profil, vos photos, vos matchs et vos messages seront effacés définitivement.</p>
        {!del.open ? <button className="btn ghost dng" onClick={() => setDel({ open: true, password: "" })}>Supprimer mon compte</button> : (
          <form onSubmit={remove}>
            {user.google
              ? <Field icon="lock" label="Tapez SUPPRIMER pour confirmer"><input value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} autoComplete="off" placeholder="SUPPRIMER" /></Field>
              : <Field icon="lock" label="Confirmez avec votre mot de passe"><PasswordInput value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} autoComplete="current-password" /></Field>}
            <div className="row-btns"><button type="button" className="btn ghost" onClick={() => setDel({ open: false, password: "" })}>Annuler</button><Btn loading={delBusy} className="dng solid" disabled={user.google ? del.password.trim().toUpperCase() !== "SUPPRIMER" : !del.password}>Supprimer définitivement</Btn></div>
          </form>
        )}
      </div>
    </section>
  );
}

// ───────── Aide et support ─────────
const FAQ = [
  ["C'est gratuit ?", "Les 14 premiers jours sont entièrement gratuits (Premium inclus). Ensuite, les likes, les matchs, les favoris et la messagerie restent gratuits ; voir qui vous a liké, le retour arrière et les filtres se débloquent avec un pass, et le boost, les coups de cœur et le badge vérifié s'achètent à l'unité, en Mobile Money."],
  ["Comment fonctionne le parrainage ?", "Partagez votre code (Boutique). Quand un ami s'inscrit avec et termine son profil, vous gagnez chacun 7 jours de Premium et 3 coups de cœur."],
  ["Qui peut voir mon profil ?", "Les membres de LoveLink, avec votre prénom, votre âge, votre ville, vos photos et votre présentation. Jamais votre e-mail."],
  ["Comment annuler un « Passer » ?", "Sur l'écran Découvrir, le bouton « retour arrière » annule votre dernier swipe, tant qu'il n'a pas donné de match."],
  ["Comment bloquer ou signaler quelqu'un ?", "Ouvrez la conversation, touchez les trois points puis « Bloquer » ou « Signaler ». Vous pouvez débloquer dans Confidentialité & sécurité."],
  ["Comment supprimer mon compte ?", "Dans Confidentialité & sécurité, tout en bas. La suppression est définitive."],
];

export function Help() {
  const { say } = useAuth();
  const [f, setF] = useState({ subject: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await api.support(f.subject, f.message); setSent(true); setF({ subject: "", message: "" }); say("Message envoyé. Nous vous répondrons vite."); }
    catch (er) { say(er.message); } finally { setBusy(false); }
  };

  return (
    <section className="page narrow-page">
      <Top title="Aide & Support" />
      <div className="panel">
        <h3>Questions fréquentes</h3>
        {FAQ.map(([q, a]) => <details key={q} className="qa"><summary>{q}<Icon n="plus" size={18} /></summary><p>{a}</p></details>)}
      </div>
      <form onSubmit={send} className="panel">
        <h3>Contacter le support</h3>
        {sent && <p className="banner ok">Votre message a bien été envoyé.</p>}
        <Field label="Objet"><input required minLength={3} maxLength={80} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Ex. : problème de connexion" /></Field>
        <Field label="Message"><textarea required minLength={10} maxLength={2000} rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Décrivez votre problème…" /></Field>
        <Btn loading={busy} className="full mt">Envoyer</Btn>
      </form>
    </section>
  );
}
