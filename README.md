# LoveLink

Application de rencontres entre adultes (18+) pour le Bénin : bienvenue, présentation, inscription, profil, découverte par cartes, matchs, messagerie, favoris, paramètres et sécurité. Tout est gratuit pour le moment.

**Technologies** : React + Vite + React Router (site) · Node.js + Express (serveur) · **MongoDB** (base de données, photos comprises via GridFS) · Nodemailer (e-mails).
Aucune donnée fictive : il n'y a ni faux profil ni robot. Les membres sont de vrais inscrits.

## Démarrer en local
Prérequis : **Node.js 22.13 ou plus** (`node -v`).

    npm install
    npm run dev

Ouvre http://localhost:5173. Le premier lancement télécharge un MongoDB local de développement (environ 800 Mo, une seule fois) puis le démarre automatiquement ; tes données restent dans `server/.mongodata`.
Pour utiliser ta propre base à la place (par exemple MongoDB Atlas), renseigne `MONGODB_URI` dans `.env` (voir plus bas).

| Commande | Rôle |
|---|---|
| `npm run dev` | site (port 5173) + serveur (port 3001) + MongoDB local |
| `npm run build` | compile le site dans `dist/` |
| `npm start` | mode production : sert le site compilé et l'API |
| `npm run test:api` | teste tout le backend sur un vrai MongoDB (128 vérifications) |
| `npm run db:init` | crée les index MongoDB |
| `npm run db:start` / `db:reset` | lance / remet à zéro le MongoDB local de développement |

Si le site affiche « Impossible de joindre le serveur » : l'API n'est pas lancée. Utilise `npm run dev` (et non `npm run web` seul) et vérifie qu'aucun ancien processus n'occupe les ports 3001, 5173 ou 27018.

## Configuration (variables d'environnement)
Copie `.env.example` en `.env` (`Copy-Item .env.example .env` sous PowerShell) puis remplis-le. Sur un hébergeur, les mêmes noms se saisissent dans l'écran « Environment ». Le fichier `.env` n'est jamais envoyé sur GitHub.

| Variable | Rôle | Obligatoire en production |
|---|---|---|
| `NODE_ENV` | `production` en ligne (HTTPS strict, cookie `Secure`) | oui (ou `npm start`) |
| `MONGODB_URI` | adresse de la base MongoDB | **oui** |
| `PUBLIC_URL` | adresse publique du site (liens des e-mails, ex. `https://www.lovelink.bj`) | **oui** |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | envoi des e-mails (mot de passe oublié) | **oui** pour la récupération de compte |
| `COMPANY_NAME`, `CONTACT_EMAIL` | éditeur et contact affichés dans Conditions et Confidentialité | recommandé |
| `PORT` | port du serveur (3001 par défaut ; la plupart des hébergeurs le fournissent) | non |
| `SITE_NAME` | nom du site (LoveLink) | non |
| `TRUST_PROXY`, `ALLOWED_ORIGINS`, `MONGODB_DB`, `MONGODB_POOL_MAX` | réglages avancés | non |

## Mettre le site en ligne

### 1. Créer la base MongoDB (Atlas, gratuit)
1. Crée un compte sur https://www.mongodb.com/atlas puis un cluster gratuit (région proche : Europe).
2. *Database Access* : crée un utilisateur avec mot de passe. *Network Access* : autorise l'adresse de ton hébergeur (ou `0.0.0.0/0` si l'hébergeur n'a pas d'IP fixe, avec un mot de passe solide).
3. *Connect → Drivers* : copie l'adresse `mongodb+srv://…` et ajoute le nom de la base : `…mongodb.net/lovelink?retryWrites=true&w=majority`. C'est ta `MONGODB_URI`.

### 2. Configurer l'envoi d'e-mails
Crée un compte chez un service d'envoi (Brevo, Mailjet, Amazon SES, Postmark…), valide ton adresse ou ton domaine d'expédition, puis renseigne `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` et `MAIL_FROM`. Sans cela, personne ne peut récupérer un mot de passe oublié.

### 3. Choisir l'hébergement
- **Render (le plus simple)** : « New + → Blueprint », choisis ce dépôt GitHub (le fichier `render.yaml` est prêt), puis renseigne `MONGODB_URI`, `PUBLIC_URL`, `SMTP_*`, `COMPANY_NAME`, `CONTACT_EMAIL`. HTTPS et nom de domaine inclus.
- **Serveur (VPS) avec Docker** :

      cp .env.example .env            # puis remplis PUBLIC_URL, SMTP_*, COMPANY_NAME, CONTACT_EMAIL
      DOMAIN=www.lovelink.bj docker compose --profile https up -d --build

  Cela démarre le site, MongoDB et Caddy (HTTPS automatique Let's Encrypt). Le domaine doit pointer vers l'IP du serveur, ports 80 et 443 ouverts. Les données sont dans le volume `mongo-data`.
  Sauvegarde : `docker compose exec mongo mongodump --archive --gzip --db lovelink > sauvegarde.gz`
- **Autre hébergeur Node.js** (Railway, Fly.io, Scalingo…) : commande de build `npm ci --include=dev && npm run build`, commande de démarrage `npm start`, plus les variables ci-dessus.

### 4. Vérifier
Ouvre `https://ton-domaine/api/health` : tu dois voir `{"ok":true,"db":"mongodb"}`. Crée un compte, complète le profil, envoie une photo, puis teste « Mot de passe oublié ».

## Ce qui est déjà en place pour la production
- **Données** : photos stockées dans MongoDB (rien à sauvegarder à part, rien ne se perd à un redéploiement) ; sessions et liens de réinitialisation expirent automatiquement (index TTL) ; suppression de compte en cascade.
- **Sécurité** : mots de passe hachés (scrypt) ; sessions et jetons stockés sous forme d'empreinte ; cookie `HttpOnly`, `SameSite`, `Secure` ; en-têtes de sécurité et CSP ; protection CSRF par vérification d'origine ; limitation des essais de connexion, des inscriptions et des demandes de mot de passe ; validation des photos (type réel et taille).
- **Exploitation** : `/api/health` pour la supervision, arrêt propre du serveur, journal sans données personnelles, image Docker minimale avec contrôle de santé, intégration continue GitHub (compilation + tests à chaque envoi).
- **Référencement** : titre, description, balises de partage, favicon, `robots.txt`, manifeste.

## Avant l'ouverture au public
- Renseigner `COMPANY_NAME` et `CONTACT_EMAIL`, et faire relire par un juriste les pages Conditions et Confidentialité (adaptées au fonctionnement réel du site) au regard de la loi béninoise.
- Mettre en place la modération : les signalements sont dans la collection `reports`, les messages au support dans `support`.
- Planifier des sauvegardes (Atlas les propose ; sinon `mongodump`).
- Ajouter la vérification des profils (selfie) si tu veux limiter les faux comptes.

## Structure
    server/index.js        API : comptes, profils, photos (GridFS), découverte, likes, matchs, messages, favoris, sécurité, support
    server/db.js           connexion MongoDB, collections, index
    server/mailer.js       envoi d'e-mails (SMTP, ou fichiers pour les tests)
    server/dev-db.js       MongoDB local pour le développement et les tests
    server/smoke-test.mjs  test automatique du backend
    src/                   site React (pages, composants, contexte)
    public/                photos libres de droits, icône, robots.txt
    Dockerfile, docker-compose.yml, Caddyfile, render.yaml, .github/workflows/ci.yml

## Photos
Vraies photographies libres de droits (Wikimedia Commons), sans visages reconnaissables : silhouettes, mains, tissus wax. Auteurs et licences dans `public/photos/credits.json`, affichés sur `/credits` (CC BY et CC BY-SA : attribution obligatoire). Les membres envoient leurs propres photos.
