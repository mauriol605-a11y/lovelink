// Réglages modifiables depuis l'espace administrateur (prix, essai gratuit, parrainage). Gardés en mémoire, relus toutes les minutes.
import { col } from "./db.js";

export const DEFAULTS = {
  trial_days: 14,
  welcome_hearts: 3,
  referral_days: 7,
  referral_hearts: 3,
  prices: { boost: 500, coeurs: 500, weekend: 1500, diaspora: 5000, verif: 1000 },
};
let cache = structuredClone(DEFAULTS);
const int = (v, d, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : d; };

function merge(saved = {}) {
  const prices = { ...DEFAULTS.prices };
  for (const k of Object.keys(prices)) prices[k] = int(saved.prices?.[k], prices[k], 0, 10_000_000);
  return {
    trial_days: int(saved.trial_days, DEFAULTS.trial_days, 0, 365),
    welcome_hearts: int(saved.welcome_hearts, DEFAULTS.welcome_hearts, 0, 100),
    referral_days: int(saved.referral_days, DEFAULTS.referral_days, 0, 365),
    referral_hearts: int(saved.referral_hearts, DEFAULTS.referral_hearts, 0, 100),
    prices,
  };
}
export const settings = () => cache;
export async function loadSettings() {
  try { cache = merge((await col.settings.findOne({ _id: "main" }))?.value); } catch (e) { console.error("[réglages]", e.message); }
  return cache;
}
export async function saveSettings(input) {
  const next = merge({ ...input, prices: { ...cache.prices, ...(input.prices || {}) } });
  await col.settings.updateOne({ _id: "main" }, { $set: { value: next, updated_at: Date.now() } }, { upsert: true });
  cache = next;
  return next;
}
setInterval(loadSettings, 60000).unref();
