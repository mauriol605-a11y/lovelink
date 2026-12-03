import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";

const SRC = "https://accounts.google.com/gsi/client";
let scriptPromise = null;
function loadScript() {
  if (window.google?.accounts) return Promise.resolve();
  scriptPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC; s.async = true; s.defer = true;
    s.onload = resolve;
    s.onerror = () => { scriptPromise = null; reject(new Error("Impossible de charger le bouton Google.")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}
let configPromise = null;
const getConfig = () => (configPromise ||= fetch("/api/auth/google/config").then((r) => r.json()).catch(() => ({ enabled: false })));

// Bouton officiel « Continuer avec Google » (Google Identity Services). Masqué si Google n'est pas configuré sur le serveur.
// getExtra() renvoie { majeur, referral } au moment du clic (cases cochées dans le formulaire).
export default function GoogleButton({ text = "continue_with", getExtra, onSuccess, onError }) {
  const box = useRef(null);
  const [cfg, setCfg] = useState(null);
  const [ready, setReady] = useState(false);
  const cb = useRef({});
  cb.current = { getExtra, onSuccess, onError };

  useEffect(() => {
    let alive = true;
    getConfig().then(async (c) => {
      if (!alive) return;
      setCfg(c);
      if (!c.enabled) return;
      try {
        await loadScript();
        if (!alive) return;
        window.google.accounts.id.initialize({
          client_id: c.clientId, ux_mode: "popup", auto_select: false,
          callback: async (resp) => {
            if (!resp.credential) return cb.current.onError("Aucune réponse de Google. Réessaie.");
            try { const d = await api.google({ credential: resp.credential, ...(cb.current.getExtra?.() || {}) }); cb.current.onSuccess(d.user, d.created); }
            catch (e) { cb.current.onError(e.message); }
          },
        });
        setReady(true);
      } catch (e) { cb.current.onError(e.message); }
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!ready || !box.current) return;
    const w = Math.min(380, Math.max(220, box.current.parentElement?.clientWidth || 320));
    window.google.accounts.id.renderButton(box.current, { theme: "outline", size: "large", shape: "pill", text, logo_alignment: "left", width: w, locale: "fr" });
  }, [ready, text]);

  if (!cfg?.enabled) return null;
  return (<><div className="g-wrap"><div ref={box} className="g-btn" />{!ready && <span className="muted small">Chargement de Google…</span>}</div><div className="or-div"><span>ou avec ton e-mail</span></div></>);
}
