import { Link, useNavigate } from "react-router-dom";
import { Icon, Logo } from "../ui.jsx";

export default function Welcome() {
  const nav = useNavigate();
  return (
    <main className="welcome">
      <div className="w-photo" />
      <div className="w-tint" />
      <header className="w-top"><Logo light size={36} /></header>

      <section className="w-body">
        <h1>Bienvenue sur <em>LoveLink</em></h1>
        <button className="btn big" onClick={() => nav("/presentation")}>Commencer <Icon n="chev" size={18} /></button>
        <p className="w-fine"><Link to="/connexion">Déjà membre ? Se connecter</Link></p>
      </section>
    </main>
  );
}
