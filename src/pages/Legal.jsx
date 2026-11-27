import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../ui.jsx";

function Doc({ title, children }) {
  return (
    <div className="doc">
      <header><Link to="/"><Logo /></Link></header>
      <main className="doc-body"><h1>{title}</h1>{children}</main>
      <footer><Link to="/">← Retour à l'accueil</Link></footer>
    </div>
  );
}

export function Terms() {
  return (
    <Doc title="Conditions d'utilisation">
      <p className="muted">Version de démonstration à faire relire par un juriste avant la mise en ligne publique.</p>
      <h2>1. Réservé aux adultes</h2><p>LoveLink est réservé aux personnes de 18 ans et plus. Tout compte dont le titulaire est mineur est supprimé.</p>
      <h2>2. Consentement et respect</h2><p>Aucune pression, aucun harcèlement, aucun message ou image non sollicité. Un « non » est un « non ». Les contrevenants sont bloqués sans préavis.</p>
      <h2>3. Pas d'argent, pas d'arnaque</h2><p>Il est interdit de demander de l'argent, des cadeaux ou des cartes de recharge à un autre membre. Signale tout profil qui le fait.</p>
      <h2>4. Tes contenus</h2><p>Tu ne publies que des photos de toi, dont tu détiens les droits. Les photos d'autres personnes, les contenus violents ou illégaux sont interdits.</p>
      <h2>5. Rencontres en personne</h2><p>Retrouve-toi d'abord dans un lieu public, prévient un proche et protège-toi. LoveLink ne peut pas vérifier l'identité de chaque membre.</p>
      <h2>6. Gratuité</h2><p>Le service est gratuit pour le moment. Toute option payante sera annoncée à l'avance et ne s'appliquera jamais sans ton accord.</p>
    </Doc>
  );
}

export function Privacy() {
  return (
    <Doc title="Politique de confidentialité">
      <p className="muted">Version de démonstration à faire relire par un juriste avant la mise en ligne publique.</p>
      <h2>Ce que nous gardons</h2><p>Ton e-mail, ton mot de passe (chiffré, jamais lisible), les informations de ton profil, tes photos, tes likes, tes matchs et tes messages.</p>
      <h2>Ce que les autres voient</h2><p>Ton pseudo, ton âge, ta ville, ton quartier, ton accroche et tes photos. Jamais ton e-mail.</p>
      <h2>Ce que nous ne faisons pas</h2><p>Nous ne vendons pas tes données et nous ne les partageons pas avec des tiers à des fins publicitaires.</p>
      <h2>Tes droits</h2><p>Tu peux modifier ton profil à tout moment et supprimer ton compte depuis les réglages : tes données sont alors effacées définitivement.</p>
    </Doc>
  );
}

export function Credits() {
  const [c, setC] = useState({});
  useEffect(() => { fetch("/photos/credits.json").then((r) => r.json()).then(setC).catch(() => {}); }, []);
  return (
    <Doc title="Crédits photos">
      <p>Les photos du site viennent de Wikimedia Commons, sous licences libres (CC0, CC BY, CC BY-SA). Merci à leurs auteurs.</p>
      <ul className="credits">
        {Object.entries(c).map(([file, i]) => (
          <li key={file}><a href={i.source} target="_blank" rel="noreferrer">{i.titre}</a> — {i.auteur || "auteur inconnu"} — {i.licence}</li>
        ))}
      </ul>
    </Doc>
  );
}

export function NotFound() {
  return (
    <Doc title="Page introuvable">
      <p>Cette page n'existe pas ou a été déplacée.</p>
      <p><Link to="/">Retourner à l'accueil</Link></p>
    </Doc>
  );
}
