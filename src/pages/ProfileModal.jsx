import { useEffect, useState } from "react";
import { Icon, photoStyle, seen } from "../ui.jsx";

// Fiche détaillée d'un profil (depuis Matchs, Favoris, Likes…)
export default function ProfileModal({ u, onClose, actions }) {
  const [i, setI] = useState(0);
  const n = Math.max(u.photos.length, 1);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);

  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <article className="pmodal" role="dialog" aria-modal="true" aria-label={`Profil de ${u.pseudo}`}>
        <div className="pm-photo" style={photoStyle(u, i)}>
          <div className="bars">{Array.from({ length: n }, (_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
          {n > 1 && <>
            <button className="nav l" onClick={() => setI((i - 1 + n) % n)} aria-label="Photo précédente"><Icon n="back" size={22} /></button>
            <button className="nav r" onClick={() => setI((i + 1) % n)} aria-label="Photo suivante"><Icon n="chev" size={22} /></button>
          </>}
          <button className="pm-close" onClick={onClose} aria-label="Fermer"><Icon n="x" size={20} /></button>
          {!u.photos.length && <span className="bigi">{u.pseudo[0]}</span>}
        </div>
        <div className="pm-body">
          <h2>{u.pseudo}, {u.age}</h2>
          <p className="loc"><Icon n="pin" size={16} /> {[u.quartier, u.ville].filter(Boolean).join(" · ")} <span className={`status ${u.online ? "on" : ""}`}>{seen(u)}</span></p>
          <span className="chip fixed">{u.envie}</span>
          {u.bio && <p className="bio-full">{u.bio}</p>}
          {u.interests?.length > 0 && <div className="chips">{u.interests.map((t) => <span key={t} className="chip fixed">{t}</span>)}</div>}
          {u.demo && <p className="muted small">Profil de démonstration</p>}
          <div className="pm-actions">{actions}</div>
        </div>
      </article>
    </div>
  );
}
