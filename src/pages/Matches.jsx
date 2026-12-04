import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth, useData } from "../context.jsx";
import { Avatar, Icon, Verified, ago, photoStyle } from "../ui.jsx";
import { MatchOverlay } from "./Discover.jsx";
import ProfileModal from "./ProfileModal.jsx";

export default function Matches() {
  const { say } = useAuth();
  const { matches, likes, likesInfo, refresh } = useData();
  const hidden = Math.max(0, likesInfo.count - likes.length);
  const nav = useNavigate();
  const [info, setInfo] = useState(null);
  const [match, setMatch] = useState(null);
  const newest = matches.find((m) => !m.last_body);
  const talks = matches.filter((m) => m.last_body).slice(0, 4);

  const answer = (u, kind) =>
    api.swipe(u.id, kind).then((d) => { if (d.match) setMatch(d.user); refresh(); }).catch((e) => say(e.message));

  return (
    <section className="page">
      <header className="pagebar"><h1>Mes Matchs <Icon n="heart" fill size={24} className="violet" /></h1></header>

      <div className="d-tabs" role="tablist" aria-label="Mes rencontres">
        <span className="d-tab on" role="tab" aria-selected="true"><Icon n="heart" fill size={17} /> Mes Matchs</span>
        <Link to="/app/favoris" className="d-tab"><Icon n="star" size={17} /> Favoris</Link>
      </div>

      {matches.length === 0 && (
        <div className="emptyview d-empty">
          <img className="d-empty-img" src="/img/matchs-empty.webp" width="740" height="440" alt="" />
          <h2>Pas encore de <em>match</em></h2>
          <p>Crée ton profil, découvre des personnes intéressantes et trouve ton match !</p>
          <Link to="/app/decouvrir" className="btn d-refresh"><Icon n="search" size={22} /> Découvrir des profils <Icon n="chev" size={18} /></Link>
          <Link to="/app/profil/modifier" className="d-tip">
            <img src="/img/tip-bulb2.webp" width="64" height="74" alt="" />
            <span><b>Astuce LoveLink</b><small>Complète ton profil avec une belle photo pour recevoir plus de matchs.</small></span>
            <Icon n="chev" size={20} />
          </Link>
        </div>
      )}

      {matches.length > 0 && (
        <div className="m-row">
          {matches.map((m) => (
            <button key={m.id} onClick={() => setInfo(m)} aria-label={`Profil de ${m.pseudo}`}><Avatar u={m} size={66} ring online={m.online} /><span>{m.pseudo}</span></button>
          ))}
        </div>
      )}

      {newest && (
        <div className="newmatch">
          <Icon n="heart" fill size={90} className="nm-bg" />
          <h3>Vous avez un nouveau match !</h3>
          <p>Vous avez une affinité avec {newest.pseudo}.</p>
          <button className="btn white" onClick={() => setInfo(newest)}>Voir le profil <Icon n="chev" size={17} /></button>
        </div>
      )}

      {talks.length > 0 && (
        <>
          <div className="sec-head"><h2>Vos conversations</h2><Link to="/app/messages" className="link-sm">Voir tout <Icon n="chev" size={14} /></Link></div>
          <div className="convlist">
            {talks.map((m) => (
              <Link key={m.id} to={`/app/messages/${m.id}`} className="conv">
                <Avatar u={m} size={54} online={m.online} />
                <span className="grow"><strong>{m.pseudo}</strong><small className={m.unread ? "unread" : ""}>{m.last_body}</small></span>
                <span className="rt">{ago(m.last_at)}{m.unread > 0 && <em>{m.unread}</em>}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      {likesInfo.locked && hidden > 0 && (
        <Link to="/app/boutique" className="locked-likes">
          <div className="blurfaces" aria-hidden="true"><i /><i /><i /></div>
          <div><h3>{hidden} personne{hidden > 1 ? "s" : ""} {hidden > 1 ? "vous ont" : "vous a"} liké</h3><p>Passez Premium pour les voir et leur répondre tout de suite.</p></div>
          <Icon n="chev" size={18} />
        </Link>
      )}

      {likes.length > 0 && (
        <>
          <div className="sec-head"><h2>Ils vous ont liké</h2><span className="muted small">{likes.length}</span></div>
          <div className="lgrid">
            {likes.map((u) => (
              <article key={u.id} className="lcard" onClick={() => setInfo(u)}>
                <div className="photo" style={photoStyle(u)} />
                {!u.photos.length && <span className="bigi sm">{u.pseudo[0]}</span>}
                <div className="linfo">
                  <h3>{u.pseudo}, {u.age}{u.verified && <Verified size={15} />}</h3><p>{u.super ? "⚡ Coup de cœur · " : ""}{u.ville}</p>
                  <div className="lbtns" onClick={(e) => e.stopPropagation()}>
                    <button className="act nope xs" onClick={() => answer(u, "pass")} aria-label="Passer"><Icon n="x" size={18} /></button>
                    <button className="act love xs" onClick={() => answer(u, "like")} aria-label="Aimer en retour"><Icon n="heart" fill size={18} /></button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {info && (
        <ProfileModal u={info} onClose={() => setInfo(null)}
          actions={matches.some((m) => m.id === info.id)
            ? <button className="btn full" onClick={() => nav(`/app/messages/${info.id}`)}><Icon n="chat" size={18} /> Envoyer un message</button>
            : <><button className="btn ghost" onClick={() => { answer(info, "pass"); setInfo(null); }}><Icon n="x" size={18} /> Passer</button><button className="btn" onClick={() => { answer(info, "like"); setInfo(null); }}><Icon n="heart" fill size={18} /> Aimer</button></>} />
      )}
      {match && <MatchOverlay other={match} onClose={() => setMatch(null)} />}
    </section>
  );
}
