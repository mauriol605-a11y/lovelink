import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth, useData } from "../context.jsx";
import { Avatar, Icon, Logo } from "../ui.jsx";

const ITEMS = [["decouvrir", "Découvrir", "home"], ["matchs", "Matchs", "heart"], ["messages", "Messages", "chat"], ["profil", "Profil", "user"]];

function Bell() {
  const { matches, likesInfo, unread } = useData();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const fresh = matches.filter((m) => !m.last_body);
  const total = fresh.length + likesInfo.count + unread;
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div className="bell" ref={ref}>
      <button className="iconbtn" onClick={() => setOpen(!open)} aria-label="Notifications" aria-expanded={open}>
        <Icon n="bell" size={22} />{total > 0 && <span className="bell-dot" />}
      </button>
      {open && (
        <div className="pop" onClick={() => setOpen(false)}>
          <h4>Notifications</h4>
          {total === 0 && <p className="muted small pad">Rien de nouveau pour le moment.</p>}
          {unread > 0 && <Link to="/app/messages"><Icon n="chat" size={18} /> {unread} message{unread > 1 ? "s" : ""} non lu{unread > 1 ? "s" : ""}</Link>}
          {fresh.slice(0, 3).map((m) => <Link key={m.id} to={`/app/messages/${m.id}`}><Icon n="heart" fill size={18} /> Nouveau match avec {m.pseudo}</Link>)}
          {likesInfo.count > 0 && <Link to="/app/matchs"><Icon n="star" fill size={18} /> {likesInfo.count} personne{likesInfo.count > 1 ? "s" : ""} {likesInfo.count > 1 ? "vous ont" : "vous a"} liké</Link>}
        </div>
      )}
    </div>
  );
}

export default function Shell() {
  const { user, logout } = useAuth();
  const { likesInfo, unread } = useData();
  const loc = useLocation();
  const inChat = /^\/app\/messages\/\d+/.test(loc.pathname);
  const subpage = /^\/app\/(profil\/|favoris|parametres|securite|aide|boutique|verification)/.test(loc.pathname);
  const badge = { matchs: likesInfo.count, messages: unread };
  const left = Math.max(0, Math.ceil((user.premium_until - Date.now()) / 86400000));

  return (
    <div className={`app ${inChat ? "in-chat" : ""} ${subpage ? "in-sub" : ""}`}>
      <aside className="rail">
        <Link to="/app" className="rail-logo"><Logo size={36} /></Link>
        <nav>
          {ITEMS.map(([to, label, ic]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "on" : "")}>
              {({ isActive }) => (<><Icon n={ic} size={22} fill={isActive && ic === "heart"} /><span>{label}</span>{badge[to] > 0 && <em>{badge[to] > 9 ? "9+" : badge[to]}</em>}</>)}
            </NavLink>
          ))}
          <NavLink to="parametres" className={({ isActive }) => (isActive ? "on" : "")}><Icon n="gear" size={22} /><span>Paramètres</span></NavLink>
        </nav>
        <div className="rail-me">
          <NavLink to="profil" className="who"><Avatar u={user} size={40} /><span><b>{user.pseudo}</b><small>{user.ville}</small></span></NavLink>
          <button onClick={logout} aria-label="Se déconnecter" title="Se déconnecter"><Icon n="out" size={19} /></button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Link to="/app"><Logo size={34} /></Link>
          <div className="topbar-r"><Bell /><Link to="profil"><Avatar u={user} size={38} className="topbar-av" /></Link></div>
        </header>
        {!subpage && !inChat && (user.on_trial || !user.premium) && (
          <Link to="/app/boutique" className={`trialbar ${user.premium ? "" : "ended"}`}>
            <span className="trial-pill"><Icon n="star" fill size={15} />
            {user.premium ? `Essai gratuit : ${left} jour${left > 1 ? "s" : ""} restant${left > 1 ? "s" : ""}` : "Essai terminé : passez Premium pour revoir qui vous a liké"}
            <Icon n="chev" size={14} /></span>
          </Link>
        )}
        <main className="stage"><Outlet /></main>
      </div>

      <nav className="tabbar">
        {ITEMS.map(([to, label, ic]) => (
          <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "on" : "")}>
            {({ isActive }) => (<><Icon n={ic} size={23} fill={isActive && ic === "heart"} /><span>{label}</span>{badge[to] > 0 && <em>{badge[to] > 9 ? "9+" : badge[to]}</em>}</>)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
