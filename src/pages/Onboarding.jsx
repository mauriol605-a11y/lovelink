import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon, Logo } from "../ui.jsx";

const SLIDES = [
  { img: "/photos/love-beach-p.jpg", pos: "50% 68%", kicker: "Compatibilité", title: "Découvrez des profils compatibles", text: "Explorez des personnes qui partagent vos centres d'intérêt, près de chez vous." },
  { img: "/photos/love-silhouette.jpg", pos: "42% 55%", kicker: "Conversation", title: "Discutez librement", text: "Échangez des messages, brisez la glace et apprenez à vous connaître." },
  { img: "/photos/love-kiss.jpg", pos: "38% 40%", kicker: "Connexion", title: "Trouvez votre âme sœur", text: "Créez des liens sincères et vivez une belle histoire." },
];

export default function Onboarding() {
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;
  const next = () => (last ? nav("/connexion") : setI(i + 1));
  const prev = () => setI(Math.max(0, i - 1));
  const s = SLIDES[i];

  useEffect(() => {
    const k = (e) => { if (e.key === "ArrowRight") next(); if (e.key === "ArrowLeft") prev(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <main className="onb">
      <div className="onb-img">
        {SLIDES.map((x, k) => <div key={x.img} className={`onb-ph ${k === i ? "on" : ""}`} style={{ backgroundImage: `url(${x.img})`, backgroundPosition: x.pos }} />)}
        <div className="onb-shade" />
      </div>

      <div className="onb-panel">
        <header className="onb-top"><Logo size={30} /><button className="skip" onClick={() => nav("/connexion")}>Passer</button></header>
        <div className="onb-copy" key={i}>
          <p className="kicker">{s.kicker} · {i + 1}/{SLIDES.length}</p>
          <h1>{s.title}</h1>
          <p>{s.text}</p>
        </div>
        <footer className="onb-foot">
          {i > 0 ? <button className="textbtn" onClick={prev}><Icon n="back" size={16} /> Précédent</button> : <span />}
          <div className="dots">{SLIDES.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
          <button className="btn small" onClick={next}>{last ? "Commencer" : "Suivant"} <Icon n="chev" size={16} /></button>
        </footer>
      </div>
    </main>
  );
}
