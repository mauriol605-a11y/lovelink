// MongoDB local pour le DÉVELOPPEMENT et les tests : démarre un vrai serveur MongoDB quand aucune MONGODB_URI n'est fournie.
// Les données sont gardées dans server/.mongodata. En production, ce fichier n'est jamais utilisé.
// Utilisation directe :  npm run db:start   (laisse la base tourner)   |   npm run db:reset   (repart d'une base vide)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEV = {
  port: Number(process.env.DEV_DB_PORT || 27018),
  dir: path.join(here, ".mongodata"),
  db: "lovelink",
};
export const devUri = `mongodb://127.0.0.1:${DEV.port}/${DEV.db}`;

async function canConnect(uri) {
  const c = new MongoClient(uri, { serverSelectionTimeoutMS: 1500 });
  try { await c.connect(); await c.db().command({ ping: 1 }); await c.close(); return true; } catch { await c.close().catch(() => {}); return false; }
}

// Démarre (ou réutilise) le MongoDB local.
export async function ensureDevDatabase({ log = console.log } = {}) {
  let mem = null;
  if (!(await canConnect(devUri))) {
    let MongoMemoryServer;
    try {
      ({ MongoMemoryServer } = await import("mongodb-memory-server"));
    } catch {
      throw new Error(
        "Aucune base MongoDB disponible. Renseigne MONGODB_URI dans le fichier .env (MongoDB Atlas, par exemple), " +
        "ou lance « npm install » pour installer le MongoDB de développement."
      );
    }
    fs.mkdirSync(DEV.dir, { recursive: true });
    log(`[base de données] démarrage de MongoDB local sur le port ${DEV.port} (le premier lancement télécharge MongoDB, soyez patient)…`);
    mem = await MongoMemoryServer.create({ instance: { port: DEV.port, dbPath: DEV.dir, storageEngine: "wiredTiger" } });
  }
  return {
    uri: devUri,
    stop: async () => { if (mem) await mem.stop({ doCleanup: false }); },
  };
}

// ───── Mode ligne de commande ─────
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const handle = await ensureDevDatabase();
  if (process.argv.includes("--reset")) {
    const c = new MongoClient(devUri);
    await c.connect();
    await c.db(DEV.db).dropDatabase();
    await c.close();
    console.log("Base de développement remise à zéro.");
    await handle.stop();
    process.exit(0);
  }
  console.log(`MongoDB de développement prêt : ${devUri}`);
  console.log("Laisse cette fenêtre ouverte (Ctrl+C pour arrêter).");
  const stop = async () => { await handle.stop(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  setInterval(() => {}, 1 << 30);
}
