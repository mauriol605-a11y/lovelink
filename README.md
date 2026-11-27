# LoveLink

Application de rencontres entre adultes (18+) pour le Bénin. Tout est gratuit pour le moment.
React + Vite + React Router (site), Node + Express + SQLite (serveur).

## Lancer
    npm install
    npm run dev
Ouvre http://localhost:5173 (l'API tourne sur le port 3001).
En développement, 8 profils de démonstration répondent automatiquement (DEMO_BOTS=1). Ils utilisent des paysages, jamais de faux visages.

## Parcours
1. `/` Bienvenue  →  2. `/presentation` (3 écrans, « Passer » ou « Commencer »)  →  3. `/connexion` ou `/inscription`
4. `/profil/completer` (photo, date de naissance, genre, localisation, présentation, centres d'intérêt)  →  5. `/app/decouvrir`
Dans l'appli : `/app/decouvrir`, `/app/matchs`, `/app/messages(/:id)`, `/app/profil`, `/app/profil/modifier`, `/app/favoris`, `/app/parametres`, `/app/securite`, `/app/aide`.
Aussi : `/mot-de-passe-oublié`, `/reinitialiser`, `/conditions`, `/confidentialite`, `/credits`.

## Structure
    server/db.js       base SQLite (users, user_photos, swipes, favorites, messages, blocks, reports, sessions, reset_tokens, support)
    server/index.js    API (auth, profil en 2 temps, photos, découverte, swipe/undo, favoris, matchs, messages, blocage, signalement, support)
    src/context.jsx    session (AuthProvider) et matchs/likes (DataProvider)
    src/ui.jsx         logo, icônes, champs, boutons, brouillons de formulaire
    src/pages/         une page par écran

## Mise en ligne
    npm run build
    NODE_ENV=production PORT=3001 node server/index.js
En production : profils de démo désactivés, cookie Secure (HTTPS obligatoire). À sauvegarder : server/data.db et server/uploads.
Le lien « mot de passe oublié » est affiché à l'écran uniquement en développement : en production, il faut brancher un service d'e-mail.

## Photos
public/photos : vraies photographies libres de droits (Wikimedia Commons), aucune image générée par IA : silhouettes de couples (aucun visage reconnaissable), tissus wax, paysages du Bénin. Auteurs et licences dans credits.json, affichés sur /credits (CC BY et CC BY-SA : attribution obligatoire). Pour la mise en ligne, si vous voulez des visages, faites un shooting local avec autorisations signées des modèles.
Les vrais membres envoient leurs propres photos.

## Identité visuelle
Aubergine, or et crème, titres en Fraunces (serif chaleureux) et texte en Manrope, motif wax discret. Sur ordinateur, bienvenue, présentation, connexion, inscription et profil à compléter s'affichent en deux volets (photo / formulaire).
