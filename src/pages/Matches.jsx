import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth, useData } from "../context.jsx";
import { Avatar, Icon, ago, photoStyle } from "../ui.jsx";
import { MatchOverlay } from "./Discover.jsx";
import ProfileModal from "./ProfileModal.jsx";

export default function Matches() {
  const { say } = useAuth();
  const { matches, likes, refresh } = useData();
  const nav = useNavigate();
  const [info, setInfo] = useState(null);
  const [match, setMatch] = useState(null);
  const newest = matches.find((m) => !m.last_body);
  const talks = matches.filter((m) => m.last_body).slice(0, 4);

  const answer = (u, kind) =>
    api.swipe(u.id, kind).then((d) => { if (d.match) setMatch(d.user); refresh(); }).catch((e) => say(e.message));

  return (
    <section className="page">
      <header className="pagebar"><h1>Mes Matchs <Icon n="heart" fill size={22} className="pink" /></h1></header>

      {matches.length === 0 && (
        <div className="emptyview">
          <div className="empty-ic"><Icon n="heart" fill size={38} /></div>
          <h2>Pas encore de match</h2>
          <p>Aimez des profils : dès que l'envie est réciproque, votre match apparaît ici.</p>
          <Link to="/app/decouvrir" className="btn">Découvrir des profils</Link>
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

      {likes.length > 0 && (
        <>
          <div className="sec-head"><h2>Ils vous ont liké</h2><span className="muted small">{likes.length}</span></div>
          <div className="lgrid">
            {likes.map((u) => (
              <article key={u.id} className="lcard" onClick={() => setInfo(u)}>
                <div className="photo" style={photoStyle(u)} />
                {!u.photos.length && <span className="bigi sm">{u.pseudo[0]}</span>}
                <div className="linfo">
                  <h3>{u.pseudo}, {u.age}</h3><p>{u.ville}</p>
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
