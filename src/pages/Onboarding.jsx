import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Logo } from "../ui.jsx";

const SLIDES = [
  { img: "/photos/love-beach-p.jpg", pos: "50% 68%", kicker: "Compatibilité", title: "Découvrez des profils compatibles", text: "Explorez des personnes qui partagent vos centres d'intérêt, près de chez vous." },
  { img: "/photos/love-silhouette.jpg", pos: "42% 55%", kicker: "Conversation", title: "Discutez librement", text: "Échangez des messages, brisez la glace et apprenez à vous connaître." },
  { img: "/photos/love-kiss.jpg", pos: "38% 40%", kicker: "Connexion", title: "Trouvez votre âme sœur", text: "Créez des liens sincères et vivez une belle histoire." },
];

// Présentation en 3 écrans : la photo occupe toute la page (même principe que les pages de connexion)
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
    <main className="ob">
      {SLIDES.map((x, k) => <div key={x.img} className={`ob-bg ${k === i ? "on" : ""}`} style={{ backgroundImage: `url(${x.img})`, backgroundPosition: x.pos }} aria-hidden="true" />)}
      <div className="ob-veil" aria-hidden="true" />
      <header className="ob-top"><Logo light size={30} /><button className="ob-skip" onClick={() => nav("/connexion")}>Passer</button></header>
      <div className="ob-copy" key={i}>
        <p className="ob-kicker">{s.kicker} · {i + 1}/{SLIDES.length}</p>
        <h1>{s.title}</h1>
        <p>{s.text}</p>
      </div>
      <footer className="ob-foot">
        <div className="ob-dots">{SLIDES.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="ob-actions">
          {i > 0 && <button className="ob-back" onClick={prev}>Précédent</button>}
          <button className="al-btn ob-next" onClick={next}>{last ? "Commencer" : "Suivant"}</button>
        </div>
      </footer>
    </main>
  );
}
