import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, VILLES, ENVIES } from "../api.js";
import { useAuth, useData } from "../context.jsx";
import { Avatar, Btn, Field, Icon, Verified, photoStyle } from "../ui.jsx";
import Select from "../Select.jsx";
import ProfileModal from "./ProfileModal.jsx";

// ───── Écran « C'est un match ! » ─────
export function MatchOverlay({ other, onClose }) {
  const { user, say } = useAuth();
  const nav = useNavigate();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { if (text.trim()) await api.send(other.id, text.trim()); nav(`/app/messages/${other.id}`); } catch (er) { say(er.message); setBusy(false); }
  };
  return (
    <div className="match" role="dialog" aria-modal="true">
      <div className="hearts" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ "--i": i }}>♥</i>)}</div>
      <p className="kicker">Vous vous plaisez</p>
      <h2>C'est un match !</h2>
      <p className="msub">Vous et {other.pseudo} avez envie de vous parler.</p>
      <div className="match-faces"><Avatar u={user} size={132} className="mf l" /><Avatar u={other} size={132} className="mf r" /></div>
      <form onSubmit={go}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrivez un premier message…" maxLength={500} />
        <Btn loading={busy} className="full white">{text.trim() ? "Envoyer" : "Ouvrir la conversation"}</Btn>
      </form>
      <button className="textbtn light" onClick={onClose}>Continuer à découvrir</button>
    </div>
  );
}

// ───── Carte ─────
function Card({ u, top, x = 0, y = 0, drag, gone, handlers, depth = 0, onInfo }) {
  const [idx, setIdx] = useState(0);
  const n = Math.max(u.photos.length, 1);
  const like = Math.min(1, Math.max(0, x) / 90);
  const nope = Math.min(1, Math.max(0, -x) / 90);
  const style = top
    ? { transform: `translate(${x}px,${y}px) rotate(${x / 22}deg)`, zIndex: 5 }
    : { transform: `scale(${1 - depth * 0.05}) translateY(${depth * 14}px)`, zIndex: 4 - depth };

  return (
    <article className={`card ${top ? "top" : "behind"} ${drag ? "dragging" : ""} ${gone ? "gone" : ""}`} style={style}>
      <div className="photo" style={photoStyle(u, idx)} />
      {!u.photos.length && <span className="bigi">{u.pseudo[0]}</span>}
      {top && (
        <>
          <div className="bars">{Array.from({ length: n }, (_, k) => <i key={k} className={k === idx ? "on" : ""} />)}</div>
          <div className="grab" {...handlers}
            onPointerUp={(e) => {
              if (handlers.onPointerUp(e) === false) {
                const r = e.currentTarget.getBoundingClientRect();
                const left = e.clientX - r.left < r.width * 0.4;
                setIdx((i) => Math.min(n - 1, Math.max(0, i + (left ? -1 : 1))));
              }
            }} />
          <span className="stamp s-like" style={{ opacity: like }}>LIKE</span>
          <span className="stamp s-nope" style={{ opacity: nope }}>NOPE</span>
        </>
      )}
      <div className="cinfo">
        <div className="nm"><h3>{u.pseudo}, {u.age}</h3>{u.verified && <Verified />}{u.super && <span className="tag-super"><Icon n="bolt" size={13} /> Coup de cœur</span>}{u.online && <span className="dot-on inline" title="En ligne" />}</div>
        <p className="loc"><Icon n="pin" size={15} /> {[u.quartier, u.ville].filter(Boolean).join(" · ")}</p>
        {u.bio && <p className="bio">{u.bio}</p>}
        <div className="cchips"><span className="chip fixed">{u.envie}</span>{u.interests?.slice(0, 2).map((t) => <span key={t} className="chip fixed soft">{t}</span>)}</div>
        {top && <button className="infobtn" onClick={() => onInfo(u)} aria-label="Voir le profil complet"><Icon n="info" size={20} /></button>}
      </div>
    </article>
  );
}

// ───── Pile de cartes ─────
function Deck({ initial, onSwipe, onEmpty, onInfo }) {
  const { user, say } = useAuth();
  const nav = useNavigate();
  const [queue, setQueue] = useState(initial);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState(false);
  const [gone, setGone] = useState(false);
  const start = useRef({ x: 0, y: 0 });
  const moved = useRef(false);
  const busy = useRef(false);
  const top = queue[0];

  useEffect(() => { if (!top) onEmpty(); }, [top, onEmpty]);

  const decide = useCallback((kind, heart = false) => {
    if (!queue[0] || busy.current) return;
    if (heart && !(user.hearts > 0)) { say("Plus de coup de cœur : rendez-vous à la boutique."); nav("/app/boutique"); return; }
    busy.current = true;
    const u = queue[0];
    setGone(true);
    setPos(kind === "like" ? { x: 800, y: 40 } : { x: -800, y: 40 });
    onSwipe(u, kind, heart);
    setTimeout(() => { setQueue((q) => q.slice(1)); setPos({ x: 0, y: 0 }); setGone(false); busy.current = false; }, 300);
  }, [queue, onSwipe, user.hearts, say, nav]);

  const rewind = async () => {
    if (busy.current) return;
    try { const d = await api.undo(); setQueue((q) => [d.user, ...q]); } catch (e) { say(e.message); if (e.status === 402) nav("/app/boutique"); }
  };
  const favorite = async () => {
    if (!top) return;
    try {
      if (top.fav) await api.removeFavorite(top.id); else await api.addFavorite(top.id);
      setQueue((q) => q.map((u, i) => (i === 0 ? { ...u, fav: !u.fav } : u)));
      say(top.fav ? `${top.pseudo} retiré des favoris.` : `${top.pseudo} ajouté aux favoris.`);
    } catch (e) { say(e.message); }
  };

  useEffect(() => {
    const k = (e) => {
      if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
      if (e.key === "ArrowRight") decide("like");
      if (e.key === "ArrowLeft") decide("pass");
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [decide]);

  const handlers = {
    onPointerDown: (e) => { if (busy.current) return; start.current = { x: e.clientX, y: e.clientY }; moved.current = false; setDrag(true); e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e) => {
      if (!drag) return;
      const dx = e.clientX - start.current.x, dy = e.clientY - start.current.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved.current = true;
      setPos({ x: dx, y: dy * 0.3 });
    },
    onPointerUp: () => {
      if (!drag) return true;
      setDrag(false);
      if (!moved.current) { setPos({ x: 0, y: 0 }); return false; } // simple touche : photo suivante
      if (pos.x > 110) decide("like"); else if (pos.x < -110) decide("pass"); else setPos({ x: 0, y: 0 });
      return true;
    },
    onPointerCancel: () => { setDrag(false); setPos({ x: 0, y: 0 }); },
  };

  if (!top) return null;
  return (
    <>
      <div className="deck-area">
        <div className="deck">
          {queue.slice(1, 3).map((u, k) => <Card key={u.id} u={u} depth={k + 1} />).reverse()}
          <Card key={top.id} u={top} top x={pos.x} y={pos.y} drag={drag} gone={gone} handlers={handlers} onInfo={onInfo} />
        </div>
      </div>
      <div className="actions">
        <button className="act dark" onClick={rewind} aria-label="Retour arrière" title="Retour arrière"><Icon n="undo" size={22} /></button>
        <button className="act nope" onClick={() => decide("pass")} aria-label="Passer" title="Passer (←)"><Icon n="x" size={30} /></button>
        <button className="act love" onClick={() => decide("like")} aria-label="Aimer" title="Aimer (→)"><Icon n="heart" fill size={30} /></button>
        <button className="act gold" onClick={() => decide("like", true)} aria-label={`Coup de cœur (${user.hearts} restants)`} title={`Coup de cœur : ${user.hearts} restant(s)`}><Icon n="bolt" size={22} /><em>{user.hearts}</em></button>
        <button className={`act dark ${top.fav ? "fav" : ""}`} onClick={favorite} aria-label="Ajouter aux favoris" aria-pressed={!!top.fav} title="Favoris"><Icon n="star" fill={!!top.fav} size={22} /></button>
      </div>
    </>
  );
}

export default function Discover() {
  const { user, say, refreshUser } = useAuth();
  const { refresh } = useData();
  const [users, setUsers] = useState(null);
  const [ville, setVille] = useState("");
  const [envie, setEnvie] = useState("");
  const [onglet, setOnglet] = useState("decouvrir");
  const [verifie, setVerifie] = useState(false);
  const [filters, setFilters] = useState(false);
  const [match, setMatch] = useState(null);
  const [info, setInfo] = useState(null);
  const [empty, setEmpty] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let alive = true;
    setUsers(null); setEmpty(false);
    api.discover({ onglet, ville, envie, verifie: verifie ? "1" : "" }).then((d) => alive && setUsers(d.users)).catch((e) => { say(e.message); alive && setUsers([]); });
    return () => { alive = false; };
  }, [onglet, ville, envie, verifie, round, say]);

  const onSwipe = useCallback((u, kind, heart) => {
    api.swipe(u.id, kind, heart).then((d) => { if (d.match) setMatch(d.user); refresh(); if (heart) refreshUser(); }).catch((e) => say(e.message));
  }, [refresh, refreshUser, say]);
  const onEmpty = useCallback(() => setEmpty(true), []);
  const none = users && (users.length === 0 || empty);

  return (
    <section className="discover">
      <div className="d-tabs" role="tablist" aria-label="Catégories">
        {[["decouvrir", "Découvrir", "heart"], ["ligne", "En ligne", "users"], ["populaires", "Populaires", "flame"]].map(([k, label, ic]) => (
          <button key={k} role="tab" aria-selected={onglet === k} className={`d-tab ${onglet === k ? "on" : ""}`} onClick={() => { setOnglet(k); setEmpty(false); }}>
            <Icon n={ic} size={17} fill={onglet === k && ic === "heart"} /> {label}
          </button>
        ))}
        <Link to="/app/favoris" className="d-tab"><Icon n="star" size={17} /> Favoris</Link>
      </div>
      <div className="d-filters">
        <div className="chips"><button className={`chip ${verifie ? "on" : ""}`} onClick={() => setVerifie(!verifie)} aria-pressed={verifie}><Icon n="badge" size={15} /> Vérifiés</button></div>
        <button className="iconbtn" onClick={() => setFilters(true)} aria-label="Filtres de recherche"><Icon n="sliders" size={22} />{(ville || envie) && <span className="bell-dot" />}</button>
      </div>

      {users === null && <div className="radar"><span /><span /><span /><Avatar u={user} size={90} ring /><p>On cherche des personnes près de vous…</p></div>}
      {users && users.length > 0 && !empty && <Deck key={users.map((u) => u.id).join()} initial={users} onSwipe={onSwipe} onEmpty={onEmpty} onInfo={setInfo} />}
      {none && (
        <div className="emptyview d-empty">
          <img className="d-empty-img" src="/img/discover-empty.webp" width="660" height="450" alt="" />
          <h2>Plus personne à <em>découvrir</em></h2>
          <p>Profitez de votre moment ! Revenez plus tard pour découvrir de nouvelles personnes.</p>
          <div className="d-sep" aria-hidden="true"><i /><Icon n="heart" size={18} fill /><i /></div>
          <button className="btn d-refresh" onClick={() => { setVille(""); setEnvie(""); setVerifie(false); setOnglet("decouvrir"); setEmpty(false); setRound((n) => n + 1); }}><Icon n="search" size={22} /> Actualiser</button>
          <Link to="/app/profil/modifier" className="d-tip">
            <img src="/img/tip-bulb.webp" width="64" height="70" alt="" />
            <span><b>Conseil</b><small>Complétez votre profil pour attirer plus de personnes !</small></span>
            <Icon n="chev" size={20} />
          </Link>
        </div>
      )}

      {filters && (
        <div className="sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && setFilters(false)}>
          <div className="sheet">
            <h3>Filtres de recherche</h3>
            {!user.premium && <p className="banner err">Les filtres de ville et d'envie font partie de Premium. <Link to="/app/boutique" className="gold">Voir la boutique</Link></p>}
            <Field label="Ville"><Select value={ville} onChange={(e) => setVille(e.target.value)} options={[{ value: "", label: "Toutes les villes" }, ...VILLES]} /></Field>
            <Field label="Ce qu'ils cherchent"><Select value={envie} onChange={(e) => setEnvie(e.target.value)} options={[{ value: "", label: "Peu importe" }, ...ENVIES]} /></Field>
            <div className="row-btns">
              <button className="btn ghost" onClick={() => { setVille(""); setEnvie(""); }}>Réinitialiser</button>
              <button className="btn" onClick={() => setFilters(false)}>Appliquer</button>
            </div>
          </div>
        </div>
      )}
      {match && <MatchOverlay other={match} onClose={() => setMatch(null)} />}
      {info && <ProfileModal u={info} onClose={() => setInfo(null)} />}
    </section>
  );
}
