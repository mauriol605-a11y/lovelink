import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { useAuth, useData } from "../context.jsx";
import { Btn, Icon, photoStyle } from "../ui.jsx";
import ProfileModal from "./ProfileModal.jsx";

export default function Favorites() {
  const { say } = useAuth();
  const { matches } = useData();
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [info, setInfo] = useState(null);

  useEffect(() => { api.favorites().then((d) => setList(d.users)).catch((e) => { say(e.message); setList([]); }); }, [say]);
  const remove = async (u) => {
    try { await api.removeFavorite(u.id); setList((l) => l.filter((x) => x.id !== u.id)); setInfo(null); say(`${u.pseudo} retiré des favoris.`); } catch (e) { say(e.message); }
  };

  return (
    <section className="page narrow-page wide">
      <header className="pagebar"><Link to="/app/profil" className="iconbtn" aria-label="Retour"><Icon n="back" size={22} /></Link><h1>Mes favoris</h1><span className="iconbtn ghost" /></header>
      {list === null && <div className="radar small"><span className="spin big" /></div>}
      {list && list.length === 0 && (
        <div className="emptyview">
          <div className="empty-ic"><Icon n="star" fill size={36} /></div>
          <h2>Aucun favori</h2>
          <p>Touchez l'étoile sur un profil pour le retrouver ici.</p>
          <Link to="/app/decouvrir" className="btn">Découvrir des profils</Link>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="lgrid">
          {list.map((u) => (
            <article key={u.id} className="lcard" onClick={() => setInfo(u)}>
              <div className="photo" style={photoStyle(u)} />
              {!u.photos.length && <span className="bigi sm">{u.pseudo[0]}</span>}
              <div className="linfo"><h3>{u.pseudo}, {u.age}</h3><p>{u.ville}</p></div>
            </article>
          ))}
        </div>
      )}
      {info && (
        <ProfileModal u={info} onClose={() => setInfo(null)} actions={<>
          <Btn className="ghost" onClick={() => remove(info)}><Icon n="star" size={17} /> Retirer</Btn>
          {matches.some((m) => m.id === info.id) && <button className="btn" onClick={() => nav(`/app/messages/${info.id}`)}><Icon n="chat" size={17} /> Message</button>}
        </>} />
      )}
    </section>
  );
}
