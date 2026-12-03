import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../context.jsx";
import { Icon } from "../ui.jsx";

// ───────── Revue des demandes de badge (équipe LoveLink) ─────────
export default function Admin() {
  const { user, say } = useAuth();
  const [items, setItems] = useState(null);
  const load = useCallback(() => api.adminVerifs().then((d) => setItems(d.items)).catch((e) => { say(e.message); setItems([]); }), [say]);
  useEffect(() => { if (user.admin) load(); }, [user.admin, load]);
  if (!user.admin) return <Navigate to="/app/profil" replace />;

  const decide = async (it, decision) => {
    const note = decision === "reject" ? window.prompt("Motif du refus (visible par le membre) :", "Pièces illisibles ou non conformes.") : "";
    if (decision === "reject" && note === null) return;
    try { await api.adminDecide(it.id, decision, note); say(decision === "approve" ? "Profil vérifié." : "Demande refusée."); load(); } catch (e) { say(e.message); }
  };

  return (
    <section className="page narrow-page">
      <header className="pagebar"><Link to="/app/profil" className="iconbtn" aria-label="Retour"><Icon n="back" size={22} /></Link><h1>Vérifications</h1><span className="iconbtn ghost" /></header>
      {items === null && <span className="spin" />}
      {items?.length === 0 && <p className="muted center-t">Aucune demande en attente.</p>}
      {items?.map((it) => (
        <article key={it.id} className="panel">
          <h3>{it.nom} <small className="muted">({it.pseudo})</small></h3>
          <p className="muted small">Envoyé le {new Date(it.at).toLocaleString("fr-FR")}</p>
          <div className="two vp">
            <figure><img className="vimg" src={`/api/admin/verifications/${it.id}/selfie`} alt="Selfie" /><figcaption className="small muted">Selfie</figcaption></figure>
            <figure><img className="vimg" src={`/api/admin/verifications/${it.id}/doc`} alt="Pièce d'identité" /><figcaption className="small muted">Pièce d'identité</figcaption></figure>
          </div>
          {it.photo && <p className="small muted">Photo de profil : <a className="gold" href={it.photo} target="_blank" rel="noreferrer">voir</a></p>}
          <div className="row-btns"><button className="btn ghost dng" onClick={() => decide(it, "reject")}>Refuser</button><button className="btn" onClick={() => decide(it, "approve")}>Valider</button></div>
        </article>
      ))}
    </section>
  );
}
