// Crée les index MongoDB (unicité, rapidité, expiration automatique des sessions) :  npm run db:init
// Le serveur le fait déjà à chaque démarrage ; cette commande sert à le faire à part, par exemple avant un déploiement.
import { connect, close, col } from "./db.js";

try {
  const name = await connect({ log: () => {} });
  const counts = {};
  for (const n of ["users", "sessions", "swipes", "favorites", "messages", "blocks", "reports", "reset_tokens", "support"]) counts[n] = (await col[n].listIndexes().toArray()).length;
  console.log(`Base « ${name} » prête. Index par collection :`, counts);
  await close();
} catch (e) {
  console.error("Erreur :", e.message);
  process.exit(1);
}
