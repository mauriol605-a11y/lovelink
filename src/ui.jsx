import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

const GRADS = [
  "linear-gradient(135deg,#4B1E5E,#5E3072)", "linear-gradient(135deg,#6C2888,#DBAC56)", "linear-gradient(135deg,#32133F,#6C2888)",
  "linear-gradient(135deg,#664F27,#C8963A)", "linear-gradient(135deg,#5E3072,#C8963A)", "linear-gradient(135deg,#522A63,#712690)",
];
// Les identifiants sont des chaînes hexadécimales : on en tire un nombre pour choisir la couleur.
export const gradFor = (id) => { let h = 0; for (const c of String(id ?? "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return GRADS[h % GRADS.length]; };

// ───── Logo : cœur en contour + maillon ─────
export function LogoMark({ size = 36, light = false }) {
  const body = light ? "#FBF6EC" : "#4B1E5E";
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M20 34S5 25 5 14.500C5 9.800 8.600 6.500 12.800 6.500c3 0 5.400 1.500 7.200 4.200 1.800-2.700 4.200-4.200 7.200-4.200C31.400 6.500 35 9.800 35 14.500 35 25 20 34 20 34z" fill={body} />
      <path d="M15.500 18.500l3-3a3.200 3.200 0 014.500 4.500l-1.200 1.200M24.500 21.500l-3 3a3.200 3.200 0 01-4.500-4.500l1.200-1.200" stroke="#DBAC56" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
export const Logo = ({ size = 34, light = false }) => (
  <span className={`logo ${light ? "light" : ""}`}><LogoMark size={size} light={light} /><b>Love<i>Link</i></b></span>
);

// Pages de connexion / inscription : même design que la page de connexion de monpermis.bj
// (une seule colonne centrée : logo, titre, champs en pilule, gros bouton vert), la photo en arrière-plan sur toute la page.
export function AuthStage({ img = "/photos/love-beach-p.jpg", title, lead, closeTo = "/presentation", onClose, children }) {
  return (
    <div className="al-root">
      <div className="al-bg" style={{ backgroundImage: `url(${img})` }} aria-hidden="true" />
      <div className="al-veil" aria-hidden="true" />
      {onClose
        ? <button type="button" className="al-close" onClick={onClose} aria-label="Retour"><Icon n="back" size={22} /></button>
        : <Link to={closeTo} className="al-close" aria-label="Fermer"><Icon n="x" size={22} /></Link>}
      <main className="al-scroll">
        <div className="al-column">
          <Link to="/" className="al-logo" aria-label="LoveLink"><LogoMark size={46} light /><span>Love<i>Link</i></span></Link>
          <h1 className="al-title">{title}</h1>
          {lead && <p className="al-subtitle">{lead}</p>}
          {children}
        </div>
      </main>
    </div>
  );
}
// Champ en pilule : icône à gauche, texte d'aide seul, œil pour les mots de passe, anneau vert quand on écrit
export function PillInput({ icon, label, error, type = "text", ...props }) {
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  return (
    <div className="al-group">
      <div className={`al-pill ${error ? "err" : ""}`}>
        {icon && <Icon n={icon} size={20} />}
        <input aria-label={label} type={isPw && show ? "text" : type} placeholder={props.placeholder ?? label} {...props} />
        {isPw && <button type="button" className="al-eye" onClick={() => setShow(!show)} aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}><Icon n={show ? "eye" : "eyeoff"} size={20} /></button>}
      </div>
      {error && <p className="al-err" role="alert">{error}</p>}
    </div>
  );
}
export const LegalFooter = () => (
  <nav className="al-legal" aria-label="Informations légales">
    <Link to="/conditions">Conditions d'utilisation</Link><span aria-hidden="true">·</span>
    <Link to="/confidentialite">Confidentialité</Link><span aria-hidden="true">·</span>
    <Link to="/credits">Crédits</Link>
  </nav>
);

// Page en deux volets (ordinateur) : photo à gauche, formulaire à droite. Sur mobile : bandeau photo puis formulaire.
export function Split({ img, pos = "50% 30%", quote, cite, wide = false, children }) {
  return (
    <main className="split">
      <aside className="split-img" style={{ "--img": `url(${img})`, "--pos": pos }}>
        <Link to="/" className="si-logo" aria-label="Accueil"><Logo light size={34} /></Link>
        {quote && <figure><blockquote>{quote}</blockquote>{cite && <figcaption>{cite}</figcaption>}</figure>}
      </aside>
      <section className="split-form">
        <Link to="/" className="back-home"><Icon n="back" size={18} /> Accueil</Link>
        <div className={`sf-box ${wide ? "wide" : ""}`}>{children}</div>
      </section>
    </main>
  );
}

// ───── Icônes (trait fin, style minimaliste) ─────
const P = {
  back: "M15 5l-7 7 7 7", chev: "M9 5l7 7-7 7", mail: "M3 6h18v12H3zM3 7l9 7 9-7", lock: "M6 11h12v9H6zM8 11V8a4 4 0 018 0v3",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  eyeoff: "M3 3l18 18M10.600 6.200A9.700 9.700 0 0112 6c6 0 10 6 10 6a17 17 0 01-3.100 3.800M6.700 7.700C4 9.500 2 12 2 12s4 7 10 7c1.500 0 2.900-.4 4.100-1M9.900 9.900a3 3 0 004.200 4.200",
  camera: "M3 8h4l2-3h6l2 3h4v12H3zM12 17a4 4 0 100-8 4 4 0 000 8z", check: "M4 12l5 5L20 6",
  heart: "M12 21s-8-5-8-11a4.500 4.500 0 018-2.800A4.500 4.500 0 0120 10c0 6-8 11-8 11z", x: "M6 6l12 12M18 6L6 18",
  undo: "M3 12a9 9 0 109-9 9 9 0 00-6.700 3L3 8M3 3v5h5",
  star: "M12 3l2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z",
  sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
  bell: "M6 17v-6a6 6 0 0112 0v6l2 2H4zM10 21a2 2 0 004 0", home: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z",
  chat: "M4 5h16a1 1 0 011 1v10a1 1 0 01-1 1H10l-5 4v-4H4a1 1 0 01-1-1V6a1 1 0 011-1z",
  gear: "M10.3 4.300c.4-1.800 2.900-1.800 3.400 0a1.700 1.700 0 002.600 1.100c1.500-.9 3.300.8 2.400 2.400a1.700 1.700 0 001.100 2.600c1.800.4 1.800 2.900 0 3.400a1.700 1.700 0 00-1.100 2.600c.9 1.500-.8 3.300-2.400 2.400a1.700 1.700 0 00-2.600 1.100c-.4 1.800-2.900 1.800-3.400 0a1.700 1.700 0 00-2.600-1.100c-1.500.9-3.300-.8-2.400-2.400a1.700 1.700 0 00-1.100-2.600c-1.800-.4-1.800-2.900 0-3.400a1.700 1.700 0 001.100-2.600c-.9-1.500.8-3.300 2.400-2.400 1 .6 2.300.1 2.600-1.100zM9 12a3 3 0 106 0 3 3 0 00-6 0",
  shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z", help: "M12 22a10 10 0 100-20 10 10 0 000 20zM9.100 9a3 3 0 015.800 1c0 2-3 3-3 3M12 17h.01",
  out: "M9 4H5a1 1 0 00-1 1v14a1 1 0 001 1h4M16 8l4 4-4 4M20 12H9", send: "M22 2L11 13M22 2l-7 20-4-9-9-4z", plus: "M12 5v14M5 12h14",
  pin: "M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z", smile: "M12 22a10 10 0 100-20 10 10 0 000 20zM8 14s1.500 2 4 2 4-2 4-2M9 9h.01M15 9h.01",
  dots: "M12 5v.01M12 12v.01M12 19v.01", info: "M12 11v6M12 7v.01", edit: "M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4",
  bolt: "M13 2L4 14h7l-1 8 9-12h-7z", gift: "M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9S9 9 8.500 6.500 11 3 12 9zM12 9s3 0 3.500-2.500S13 3 12 9z",
  badge: "M12 2l2.400 2 3.100-.4 1 3 2.700 1.600-.9 3 .9 3-2.700 1.600-1 3-3.100-.4L12 22l-2.400-2-3.100.4-1-3L2.800 15.800l.9-3-.9-3L5.500 8.200l1-3 3.100.4zM8.500 12l2.500 2.500 4.500-5",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.300-4.300", flame: "M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  filter: "M3 5h18l-7 8v6l-4-2v-4z", crown: "M3 8l4 4 5-7 5 7 4-4-2 11H5z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4", users: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 3.100a4 4 0 010 7.800M22 21c0-3-1.500-5-4-5.700",
};
export function Icon({ n, size = 22, fill = false, className = "", style }) {
  const f = fill && (n === "heart" || n === "star" || n === "crown");
  return (
    <svg className={`ic ${className}`} style={style} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={f ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={P[n]} />
    </svg>
  );
}

// ───── Badge « profil vérifié » ─────
export const Verified = ({ size = 18 }) => <span className="vbadge" title="Profil vérifié" aria-label="Profil vérifié"><Icon n="badge" size={size} /></span>;

// ───── Avatar ─────
export function Avatar({ u, size = 48, ring = false, online = false, className = "" }) {
  const style = u.photo ? { backgroundImage: `url(${u.photo})` } : { backgroundImage: gradFor(u.id) };
  return (
    <span className={`avatar ${ring ? "ring" : ""} ${className}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>
      <span className="avatar-in" style={style}>{!u.photo && <i>{u.pseudo?.[0]}</i>}</span>
      {online && <span className="dot-on" />}
    </span>
  );
}
export const photoStyle = (u, idx = 0) => {
  const p = u.photos?.[idx]?.url;
  return p ? { backgroundImage: `url(${p})` } : { backgroundImage: gradFor(u.id) };
};

// ───── Formulaire ─────
export function Field({ icon, label, error, children, className = "" }) {
  return (
    <div className={`field ${error ? "bad" : ""} ${className}`}>
      {label && <span className="flabel">{label}</span>}
      <div className="fbox">{icon && <Icon n={icon} size={19} className="ficon" />}{children}</div>
      {error && <p className="ferr" role="alert">{error}</p>}
    </div>
  );
}
export function PasswordInput({ value, onChange, placeholder, autoComplete, onBlur }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <input type={show ? "text" : "password"} value={value} onChange={onChange} onBlur={onBlur} placeholder={placeholder} autoComplete={autoComplete} />
      <button type="button" className="eye" onClick={() => setShow(!show)} aria-label={show ? "Cacher le mot de passe" : "Afficher le mot de passe"}><Icon n={show ? "eyeoff" : "eye"} size={19} /></button>
    </>
  );
}
export function Btn({ loading, children, className = "", ...p }) {
  return <button {...p} disabled={loading || p.disabled} className={`btn ${className}`}>{loading ? <span className="spin" aria-label="Chargement" /> : children}</button>;
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Mémorise un brouillon de formulaire (les infos saisies sont conservées si on revient en arrière ou si on recharge)
export function useDraft(key, initial) {
  const [v, setV] = useState(() => {
    try { return { ...initial, ...JSON.parse(sessionStorage.getItem(key) || "{}") }; } catch { return initial; }
  });
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(v)); }, [key, v]);
  const clear = () => sessionStorage.removeItem(key);
  return [v, setV, clear];
}

export function ago(ts) {
  if (!ts) return "";
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return new Date(ts).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (s < 172800) return "Hier";
  return new Date(ts).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}
export const hhmm = (ts) => new Date(ts).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
export function seen(u) {
  if (u.online) return "En ligne";
  if (!u.last_seen) return "Hors ligne";
  const m = Math.floor((Date.now() - u.last_seen) / 60000);
  if (m < 60) return `Vu il y a ${Math.max(m, 1)} min`;
  const h = Math.floor(m / 60);
  return h < 24 ? `Vu il y a ${h} h` : `Vu il y a ${Math.floor(h / 24)} j`;
}

// Apparition douce au défilement
export function Reveal({ children, delay = 0, className = "" }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return setOn(true);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${on ? "in" : ""} ${className}`} style={{ "--d": `${delay}ms` }}>{children}</div>;
}

// Réglages publics du site (nom, éditeur, e-mail de contact, envoi d'e-mails actif) fournis par le serveur
let configPromise = null;
export function useSiteConfig() {
  const [cfg, setCfg] = useState(null);
  useEffect(() => {
    configPromise ||= fetch("/api/config").then((r) => r.json()).catch(() => ({}));
    configPromise.then(setCfg);
  }, []);
  return { siteName: "LoveLink", companyName: "", contactEmail: "", emailEnabled: true, ...(cfg || {}) };
}
