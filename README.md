# LoveLink

Application de rencontres entre adultes (18+) pour le Bénin. Tout est gratuit pour le moment.
Site : React + Vite + React Router. Serveur : Node.js + Express + SQLite (`node:sqlite`, aucune base à installer).

## Prérequis
Node.js **22.13 ou plus récent** (vérifier avec `node -v`).

## Lancer en développement
    npm install
    npm run dev
Ouvre http://localhost:5173. L'API tourne sur le port 3001 (le site la contacte automatiquement).
En développement, 8 profils de démonstration aiment en retour et répondent aux messages. Ils utilisent des paysages, jamais de faux visages.
Si une erreur « Impossible de joindre le serveur » apparaît : c'est que l'API n'est pas lancée. Utilise `npm run dev` (et non `npm run web` seul), et vérifie qu'aucun ancien processus n'occupe les ports 3001 ou 5173.

## Configuration du backend (variables d'environnement)
Copie `.env.example` en `.env` puis adapte (le fichier `.env` n'est jamais envoyé sur GitHub) :

    Copy-Item .env.example .env        # PowerShell
    cp .env.example .env               # macOS / Linux / Git Bash

| Variable | Rôle | Par défaut |
|---|---|---|
| `PORT` | port de l'API | `3001` |
| `NODE_ENV` | `development` ou `production` | `development` |
| `DEMO_BOTS` | profils de démonstration (`1` oui, `0` non) | `1` en dév., `0` en prod. |
| `DB_FILE` | chemin du fichier SQLite | `server/data.db` |

## Vérifier que le backend fonctionne
    npm run test:api
Lance un serveur temporaire (port 3099, base à part) et exécute 76 vérifications : inscription, profil, découverte, likes, matchs, messages, favoris, blocage, signalement, photos, mot de passe, récupération par lien, sessions, suppression de compte. Il se nettoie tout seul et ne touche pas à ta vraie base.

## Mise en ligne
    npm install
    npm run build
    npm start
`npm start` active le mode production : profils de démo désactivés, cookie de session `Secure` (le site doit donc être servi en **HTTPS**), et le serveur sert lui-même le site compilé (`dist`).
À sauvegarder régulièrement : `server/data.db` et le dossier `server/uploads` (photos des membres).
Le lien « mot de passe oublié » n'est affiché à l'écran qu'en développement : en production, il faut brancher un service d'envoi d'e-mails.

## Parcours et pages
1. `/` Bienvenue → 2. `/presentation` (3 écrans) → 3. `/connexion` ou `/inscription` → 4. `/profil/completer` → 5. `/app/decouvrir`
Dans l'appli : `/app/decouvrir`, `/app/matchs`, `/app/messages` (`/:id`), `/app/profil`, `/app/profil/modifier`, `/app/favoris`, `/app/parametres`, `/app/securite`, `/app/aide`.
Aussi : `/mot-de-passe-oublie`, `/reinitialiser`, `/conditions`, `/confidentialite`, `/credits`.

## Structure
    server/index.js        API (auth, profil, photos, découverte, swipe, favoris, matchs, messages, sécurité, support)
    server/db.js           base SQLite et migration automatique d'une ancienne base
    server/smoke-test.mjs  test automatique de l'API
    src/context.jsx        session (AuthProvider) et matchs/likes (DataProvider)
    src/api.js             client d'API
    src/ui.jsx, Select.jsx composants (logo, icônes, champs, menu déroulant)
    src/pages/             une page par écran
    public/photos          photos libres de droits (crédits dans credits.json)

## Identité visuelle
Aubergine, or et crème. Titres en Fraunces, texte en Manrope, motif wax discret. Sur ordinateur, bienvenue, présentation, connexion, inscription et profil à compléter s'affichent en deux volets (photo / formulaire).

## Photos
Vraies photographies libres de droits (Wikimedia Commons), aucune image générée par IA : silhouettes de couples (aucun visage reconnaissable), tissus wax, paysages du Bénin.
Auteurs et licences dans `public/photos/credits.json`, affichés sur `/credits` (CC BY et CC BY-SA : attribution obligatoire).
Pour des visages, faire un shooting local avec autorisations signées des modèles.

## Avant l'ouverture publique
Vérification des profils (selfie), traitement des signalements (table `reports`), envoi d'e-mails pour la récupération du mot de passe, textes légaux relus par un juriste, conformité à la loi béninoise, hébergement en HTTPS.
