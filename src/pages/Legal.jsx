import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Logo, useSiteConfig } from "../ui.jsx";

const UPDATED = "30 novembre 2026";

function Doc({ title, children }) {
  return (
    <div className="doc">
      <header><Link to="/"><Logo /></Link></header>
      <main className="doc-body"><h1>{title}</h1><p className="muted small">Dernière mise à jour : {UPDATED}</p>{children}</main>
      <footer><Link to="/">← Retour à l'accueil</Link></footer>
    </div>
  );
}

// Coordonnées de l'éditeur : renseignées dans la configuration du serveur (COMPANY_NAME, CONTACT_EMAIL)
function Contact({ cfg }) {
  return (
    <p>
      Éditeur du service : <b>{cfg.companyName || cfg.siteName}</b>.{" "}
      {cfg.contactEmail ? <>Contact : <a className="gold" href={`mailto:${cfg.contactEmail}`}>{cfg.contactEmail}</a>.</> : <>Contact : rubrique « Aide &amp; Support » de l'application.</>}
    </p>
  );
}

export function Terms() {
  const cfg = useSiteConfig();
  const n = cfg.siteName;
  return (
    <Doc title="Conditions d'utilisation">
      <p>En créant un compte sur {n}, vous acceptez les présentes conditions.</p>
      <Contact cfg={cfg} />

      <h2>1. Le service</h2>
      <p>{n} est un service de mise en relation entre adultes au Bénin. Il permet de créer un profil, de découvrir d'autres membres, de les aimer, de les ajouter à ses favoris et d'échanger des messages lorsque l'envie est réciproque (« match »). Chaque nouveau compte profite de 14 jours d'essai gratuit avec toutes les fonctions. Ensuite, les fonctions de base restent gratuites ; certaines options (Premium, boost, coups de cœur, badge « profil vérifié ») sont payantes, en francs CFA, par Mobile Money via FedaPay. Le prix est affiché avant chaque achat ; il n'y a aucun abonnement ni renouvellement automatique.</p>

      <h2>2. Réservé aux adultes</h2>
      <p>Le service est strictement réservé aux personnes âgées de 18 ans ou plus. Vous confirmez votre majorité à l'inscription et en indiquant votre date de naissance. Tout compte dont le titulaire est mineur est supprimé sans préavis.</p>

      <h2>3. Votre compte</h2>
      <p>Vous fournissez des informations exactes (nom, adresse e-mail, date de naissance, genre, ville). Un seul compte par personne. Vous êtes responsable de la confidentialité de votre mot de passe. Vous pouvez modifier votre profil et supprimer votre compte à tout moment depuis les paramètres.</p>

      <h2>4. Comportement attendu</h2>
      <ul>
        <li>Respect et consentement : aucune pression, aucun harcèlement, aucun message ou image non sollicité. Un « non » est un « non ».</li>
        <li>Interdits : usurpation d'identité, propos haineux, menaces, contenus violents, illégaux ou pornographiques, publicité, démarchage commercial.</li>
        <li>Interdit : demander de l'argent, des cadeaux, des cartes de recharge ou des coordonnées bancaires à un autre membre (arnaques sentimentales).</li>
        <li>Mineurs : toute personne soupçonnée d'être mineure est bloquée immédiatement.</li>
      </ul>

      <h2>5. Vos contenus</h2>
      <p>Vous ne publiez que des photos de vous-même, dont vous détenez les droits. Vous nous accordez le droit de les stocker et de les afficher aux autres membres, dans le seul but de faire fonctionner le service. Vous pouvez les supprimer à tout moment. Il est interdit de publier la photo d'une autre personne sans son accord.</p>

      <h2>6. Modération et sanctions</h2>
      <p>Vous pouvez bloquer ou signaler tout profil depuis une conversation. Les signalements sont conservés pour la modération. En cas de manquement, nous pouvons avertir, suspendre ou supprimer un compte, sans remboursement possible lorsqu'une option payante existera.</p>

      <h2>7. Rencontres en personne</h2>
      <p>{n} ne peut pas vérifier l'identité de chaque membre. Retrouvez-vous d'abord dans un lieu public, prévenez un proche, protégez-vous et ne communiquez jamais d'argent, de code ni de document d'identité. Nous ne sommes pas responsables des rencontres organisées entre membres.</p>

      <h2>8. Disponibilité et responsabilité</h2>
      <p>Nous faisons au mieux pour que le service soit disponible, sans garantie d'accès continu. Dans les limites permises par la loi, notre responsabilité ne peut être engagée pour les dommages indirects ni pour le comportement des membres.</p>

      <h2>9. Données personnelles</h2>
      <p>Le traitement de vos données est décrit dans la <Link to="/confidentialite" className="gold">politique de confidentialité</Link>.</p>

      <h2>10. Évolution des conditions et droit applicable</h2>
      <p>Nous pouvons modifier ces conditions ; les changements importants vous seront signalés dans l'application. Les présentes conditions sont soumises au droit béninois.</p>
    </Doc>
  );
}

export function Privacy() {
  const cfg = useSiteConfig();
  const n = cfg.siteName;
  return (
    <Doc title="Politique de confidentialité">
      <p>Cette page explique quelles données {n} collecte, pourquoi, combien de temps elles sont conservées et comment exercer vos droits.</p>
      <Contact cfg={cfg} />

      <h2>Données collectées</h2>
      <ul>
        <li><b>Compte</b> : nom complet, adresse e-mail, mot de passe (enregistré uniquement sous forme chiffrée, jamais lisible).</li>
        <li><b>Profil</b> : date de naissance (votre âge est calculé et affiché, pas votre date), genre, personnes recherchées, ville, quartier, présentation, centres d'intérêt, photos.</li>
        <li><b>Activité</b> : likes, passes, favoris, matchs, messages, profils bloqués ou signalés, date de dernière activité (pour afficher « En ligne »).</li>
        <li><b>Support</b> : les messages que vous nous écrivez via « Aide &amp; Support ».</li>
        <li><b>Technique</b> : un cookie de session (voir plus bas) et l'adresse IP, utilisée uniquement pour limiter les abus (essais de connexion répétés).</li>
      </ul>

      <h2>Pourquoi ces données</h2>
      <p>Pour créer votre compte, vous proposer des profils compatibles, permettre les conversations, assurer la sécurité et la modération, et répondre à vos demandes. Nous ne vendons pas vos données et ne les partageons pas à des fins publicitaires.</p>

      <h2>Ce que les autres membres voient</h2>
      <p>Votre prénom, votre âge, votre ville et votre quartier, votre présentation, vos centres d'intérêt, vos photos et votre statut « En ligne ». Jamais votre adresse e-mail, votre nom complet ni votre date de naissance.</p>

      <h2>Cookies</h2>
      <p>{n} utilise un seul cookie, strictement nécessaire : le cookie de session qui vous garde connecté. Il dure 30 jours si vous cochez « Se souvenir de moi », sinon jusqu'à la fermeture du navigateur. Aucun cookie publicitaire ni de mesure d'audience n'est utilisé.</p>

      <h2>Hébergement et sous-traitants</h2>
      <p>Les données sont stockées dans une base MongoDB hébergée chez notre prestataire d'hébergement ; les e-mails (récupération du mot de passe) sont envoyés par un prestataire d'envoi. Ces prestataires n'agissent que sur nos instructions.</p>

      <h2>Durée de conservation</h2>
      <p>Votre profil, vos photos, vos messages, vos likes et vos favoris sont conservés tant que votre compte existe et effacés définitivement lorsque vous le supprimez. Les signalements sont conservés pour la modération. Les sessions expirent automatiquement.</p>

      <h2>Sécurité</h2>
      <p>Mots de passe chiffrés, sessions stockées sous forme d'empreinte, connexion chiffrée (HTTPS), limitation des essais de connexion et contrôle des fichiers envoyés.</p>

      <h2>Vos droits</h2>
      <p>Vous pouvez à tout moment consulter et modifier vos informations depuis votre profil, changer votre mot de passe et supprimer votre compte depuis « Confidentialité &amp; sécurité ». Pour toute autre demande (accès, rectification, opposition, effacement), contactez-nous ; vous pouvez aussi saisir l'autorité béninoise de protection des données personnelles (APDP).</p>
    </Doc>
  );
}

export function Credits() {
  const [c, setC] = useState({});
  useEffect(() => { fetch("/photos/credits.json").then((r) => r.json()).then(setC).catch(() => {}); }, []);
  return (
    <Doc title="Crédits photos">
      <p>Les photographies du site proviennent de Wikimedia Commons, sous licences libres (CC0, CC BY, CC BY-SA). Merci à leurs auteurs.</p>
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
      <p><Link to="/" className="gold">Retourner à l'accueil</Link></p>
    </Doc>
  );
}
