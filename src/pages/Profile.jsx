import { Link } from "react-router-dom";
import { useAuth, useData } from "../context.jsx";
import { Avatar, Icon, Verified } from "../ui.jsx";

export default function Profile() {
  const { user, logout } = useAuth();
  const { unread } = useData();
  const rows = [
    ["/app/matchs", "heart", "Mes matchs", 0, true],
    ["/app/messages", "chat", "Mes messages", unread, false],
    ["/app/favoris", "star", "Mes favoris", 0, true],
    ["/app/boutique", "star", user.premium ? (user.on_trial ? "Essai gratuit · Boutique" : "Premium · Boutique") : "Boutique & Premium", 0, false],
    ["/app/boutique", "gift", "Parrainer un ami", 0, false],
    ...(user.admin ? [["/app/admin", "badge", "Vérifications (équipe)", 0, false]] : []),
    ["/app/parametres", "gear", "Paramètres", 0, false],
    ["/app/securite", "shield", "Confidentialité & sécurité", 0, false],
    ["/app/aide", "help", "Aide & Support", 0, false],
  ];

  return (
    <section className="page narrow-page">
      <div className="ph">
        <div className="ph-cover" aria-hidden="true" />
        <Avatar u={user} size={116} ring className="ph-av" />
        <h1>{user.pseudo}, {user.age} {user.verified && <Verified size={24} />}</h1>
        <p className="muted loc"><Icon n="pin" size={15} /> {[user.quartier, user.ville].filter(Boolean).join(" · ")}</p>
        {user.bio ? <p className="ph-bio">{user.bio}</p> : <p className="ph-bio muted">Ajoutez une présentation pour vous faire remarquer.</p>}
        {user.interests.length > 0 && <div className="chips center">{user.interests.map((t) => <span key={t} className="chip fixed">{t}</span>)}</div>}
        <Link to="/app/profil/modifier" className="btn"><Icon n="edit" size={17} /> Modifier mon profil</Link>
      </div>

      <div className="menu-list">
        {rows.map(([to, ic, label, badge]) => (
          <Link key={label} to={to}><Icon n={ic} size={21} fill={ic === "heart" || ic === "star"} className="pink" /><span>{label}</span>{badge > 0 && <em>{badge}</em>}<Icon n="chev" size={16} className="chev" /></Link>
        ))}
        <button onClick={logout}><Icon n="out" size={21} className="pink" /><span>Déconnexion</span></button>
      </div>
    </section>
  );
}
