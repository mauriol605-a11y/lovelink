// Bus d'événements : le site public prévient l'espace administrateur (nouvelle inscription, paiement, signalement…)
import { EventEmitter } from "node:events";
export const adminBus = new EventEmitter();
adminBus.setMaxListeners(100);
export const notifyAdmin = (type, data = {}) => { try { adminBus.emit("event", { type, ...data, at: Date.now() }); } catch {} };
