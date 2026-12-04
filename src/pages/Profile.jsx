import { Link } from "react-router-dom";
import { useAuth, useData } from "../context.jsx";
import { Avatar, Icon, Verified } from "../ui.jsx";

export default function Profile() {
  const { user, logout } = useAuth();
  const { unread, matches } = useData();
  const boost = (user.boost_until || 0) > Date.now();
  // [lien, icône, libellé, pastille numérique, couleur de l'icône, étiquette]
  const rows = [
    ["/app/matchs", "heart", "Mes matchs", 0, "#6E258C"],
    ["/app/messages", "chat", "Mes messages", unread, "#6E258C"],
    ["/app/favoris", "star", "Mes favoris", 0, "#6E258C"],
    ["/app/boutique", "crown", user.premium ? (user.on_trial ? "Essai gratuit · Boutique" : "Premium · Boutique") : "Premium - Boutique", 0, "#D1972C", user.premium ? "" : "Pro"],
    ["/app/boutique", "gift", "Parrainer un ami", 0, "#6C258A"],
    ["/app/parametres", "gear", "Paramètres", 0, "#6E258C"],
    ["/app/securite", "shield", "Confidentialité & sécurité", 0, "#672384"],
    ["/app/aide", "help", "Aide & Support", 0, "#6E258C"],
    ["/app/securite#supprimer", "trash", "Supprimer mon compte", 0, "#6E258C"],
  ];

  return (
    <section className="page narrow-page pf">
      <div className="pf-card">
        <Icon n="heart" size={64} className="pf-h pf-h1" /><Icon n="heart" fill size={34} className="pf-h pf-h2" /><Icon n="heart" fill size={26} className="pf-h pf-h3" />
        <div className="pf-photo">
          <Avatar u={user} size={112} className="pf-av" />
          <Link to="/app/profil/modifier" className="pf-cam" aria-label="Changer mes photos"><Icon n="camera" size={17} /></Link>
        </div>
        <h1>{user.pseudo}, {user.age} {user.verified && <Verified size={22} />}</h1>
        <p className="pf-loc"><Icon n="pin" size={16} /> {[user.quartier, user.ville].filter(Boolean).join(" · ")}</p>
        <p className="pf-bio">{user.bio || "Ajoutez une présentation pour vous faire remarquer."}</p>
        <div className="pf-stats">
          <Link to="/app/matchs"><Icon n="heart" fill size={18} /> {matches.length} Match{matches.length > 1 ? "s" : ""}</Link>
          <Link to="/app/boutique"><Icon n="star" fill size={18} /> {boost ? "Boost actif" : "Boost"}</Link>
        </div>
      </div>

      <Link to="/app/profil/modifier" className="pf-edit"><Icon n="edit" size={20} /> <span>Modifier mon profil</span> <Icon n="chev" size={18} /></Link>

      <div className="menu-list pf-menu">
        {rows.map(([to, ic, label, badge, color, tag]) => (
          <Link key={label} to={to}><Icon n={ic} size={24} fill={ic === "heart" || ic === "star" || ic === "crown"} className="pf-ic" style={{ color }} /><span>{label}</span>{tag && <b className="pf-tag">{tag}</b>}{badge > 0 && <em>{badge}</em>}<Icon n="chev" size={16} className="chev" /></Link>
        ))}
        <button onClick={logout}><Icon n="out" size={24} className="pf-ic" style={{ color: "#6D258C" }} /><span>Déconnexion</span><Icon n="chev" size={16} className="chev" /></button>
      </div>
    </section>
  );
}
