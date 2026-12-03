import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, resizeImage } from "../api.js";
import { useAuth } from "../context.jsx";
import { Btn, Icon } from "../ui.jsx";

function Pick({ label, hint, value, onPick }) {
  return (
    <label className="vpick">
      <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) onPick(await resizeImage(f, 1600).catch(() => null)); e.target.value = ""; }} />
      {value ? <img src={value} alt="" /> : <span><Icon n="camera" size={28} /></span>}
      <b>{label}</b><small>{hint}</small>
    </label>
  );
}

// ───────── Envoi des pièces pour le badge « Profil vérifié » ─────────
export default function Verification() {
  const { user, setUser, say } = useAuth();
  const nav = useNavigate();
  const [selfie, setSelfie] = useState(null);
  const [doc, setDoc] = useState(null);
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { const d = await api.submitVerification(selfie, doc); setUser(d.user); say("Pièces envoyées. Réponse sous 48 h."); nav("/app/boutique", { replace: true }); }
    catch (er) { say(er.message); } finally { setBusy(false); }
  };

  return (
    <section className="page narrow-page">
      <header className="pagebar"><Link to="/app/boutique" className="iconbtn" aria-label="Retour"><Icon n="back" size={22} /></Link><h1>Vérifier mon profil</h1><span className="iconbtn ghost" /></header>
      {!user.verify_paid && <p className="banner err">Réglez d'abord la vérification depuis la <Link to="/app/boutique" className="gold">boutique</Link>.</p>}
      <form onSubmit={send} className="panel">
        <p className="muted small">Ces deux images ne sont vues que par notre équipe, uniquement pour vous vérifier. Elles sont supprimées dès la décision.</p>
        <div className="two vp">
          <Pick label="Selfie" hint="Visage bien visible, de face" value={selfie} onPick={setSelfie} />
          <Pick label="Pièce d'identité" hint="Carte, passeport ou permis lisible" value={doc} onPick={setDoc} />
        </div>
        <Btn loading={busy} className="full" disabled={!selfie || !doc || !user.verify_paid}>Envoyer pour vérification</Btn>
      </form>
    </section>
  );
}
