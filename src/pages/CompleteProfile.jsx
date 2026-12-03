import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, resizeImage, VILLES, ENVIES, INTERESTS } from "../api.js";
import { useAuth } from "../context.jsx";
import { AuthStage, Icon, useDraft } from "../ui.jsx";
import Select, { CHERCHE_OPTS, GENRE_OPTS } from "../Select.jsx";

const today = () => new Date().toISOString().slice(0, 10);
const eighteenYearsAgo = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10); };
const ageOf = (s) => { const d = new Date(s); if (Number.isNaN(d.getTime())) return null; const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; };

// Champ en pilule contenant n'importe quel contrôle (liste déroulante, date…), même style que les pages de connexion
const Pill = ({ icon, error, children }) => (
  <div className="al-group">
    <div className={`al-pill ${error ? "err" : ""}`}>{icon && <Icon n={icon} size={20} />}{children}</div>
    {error && <p className="al-err" role="alert">{error}</p>}
  </div>
);

export default function CompleteProfile() {
  const { user, setUser, say, logout } = useAuth();
  const nav = useNavigate();
  // Aucune valeur n'est préremplie : tout vient de l'utilisateur. Le brouillon est gardé si la page est rechargée.
  const [f, setF, clearDraft] = useDraft("ll_profile", { birth_date: "", genre: "", cherche: "", ville: "", quartier: "", envie: "", bio: "", interests: [], step: 1 });
  const [custom, setCustom] = useState("");
  const [touched, setTouched] = useState({});
  const [busy, setBusy] = useState(false);
  const [upBusy, setUpBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef(null);

  const age = f.birth_date ? ageOf(f.birth_date) : null;
  const errs = {
    birth_date: !f.birth_date ? "Indique ta date de naissance." : age === null || f.birth_date > today() ? "Date de naissance invalide." : age < 18 ? "Il faut avoir 18 ans ou plus." : age > 99 ? "Date de naissance invalide." : "",
    genre: f.genre ? "" : "Indique ton genre.",
    cherche: f.cherche ? "" : "Indique qui tu souhaites rencontrer.",
    photos: user.photos.length >= 3 ? "" : "Ajoute 3 photos pour continuer.",
    ville: f.ville ? "" : "Indique ta localisation.",
    envie: f.envie ? "" : "Indique ce que tu cherches.",
  };
  const STEP_KEYS = { 1: ["photos", "birth_date", "genre", "cherche"], 2: ["ville", "envie"], 3: [] };
  const step = f.step || 1;
  const show = (k) => (touched[k] ? errs[k] : "");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  const toggle = (t) => setF((p) => ({ ...p, interests: p.interests.includes(t) ? p.interests.filter((x) => x !== t) : p.interests.length < 8 ? [...p.interests, t] : p.interests }));
  const addCustom = () => {
    const t = custom.trim().slice(0, 24);
    if (t) setF((p) => (p.interests.includes(t) || p.interests.length >= 8 ? p : { ...p, interests: [...p.interests, t] }));
    setCustom("");
  };

  async function addPhoto(e) {
    const f0 = e.target.files?.[0];
    e.target.value = "";
    if (!f0) return;
    setUpBusy(true);
    try { const d = await api.addPhoto(await resizeImage(f0)); setUser(d.user); } catch (er) { say(er.message); } finally { setUpBusy(false); }
  }
  async function removePhoto(id) { try { const d = await api.deletePhoto(id); setUser(d.user); } catch (er) { say(er.message); } }

  const goStep = (n) => { setError(""); setF((p) => ({ ...p, step: n })); window.scrollTo(0, 0); };
  async function submit(e) {
    e.preventDefault();
    const keys = STEP_KEYS[step];
    setTouched((t) => ({ ...t, ...Object.fromEntries(keys.map((k) => [k, true])) }));
    if (keys.some((k) => errs[k])) return;
    if (step < 3) return goStep(step + 1); // page suivante
    // dernière page : on vérifie tout avant d'envoyer
    const bad = Object.keys(errs).find((k) => errs[k]);
    if (bad) { setTouched({ photos: true, birth_date: true, genre: true, cherche: true, ville: true, envie: true }); return goStep(STEP_KEYS[1].includes(bad) ? 1 : 2); }
    setError(""); setBusy(true);
    try {
      const { step: _s, ...profile } = f;
      const d = await api.updateMe({ ...profile, complete: true });
      clearDraft();
      setUser(d.user);
      say(`Bienvenue ${d.user.pseudo} !`);
      nav("/app/decouvrir", { replace: true });
    } catch (er) { setError(er.message); } finally { setBusy(false); }
  }

  const photo = user.photos[0];
  const TITLES = { 1: ["Parle-nous de toi", "Tes 3 photos, ta date de naissance et ce que tu cherches."], 2: ["Où te trouves-tu ?", "Ta ville, ton quartier et un petit mot sur toi."], 3: ["Tes centres d'intérêt", "Choisis jusqu'à 8 passions pour trouver des profils qui te ressemblent."] };
  return (
    <AuthStage img="/photos/love-roses-p.jpg" onClose={step === 1 ? logout : () => goStep(step - 1)} title={TITLES[step][0]} lead={TITLES[step][1]}>
      <div className="al-steps" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} aria-label={`Étape ${step} sur 3`}>
        {[1, 2, 3].map((n) => <i key={n} className={n <= step ? "on" : ""} />)}<span>Étape {step} sur 3</span>
      </div>
      <form className="al-form" onSubmit={submit} noValidate>
        {step === 1 && (
          <>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={addPhoto} />
            <div className="al-photos3">
              {[0, 1, 2].map((i) => {
                const ph = user.photos[i];
                return ph ? (
                  <div key={ph.id} className="al-ph has" style={{ backgroundImage: `url(${ph.url})` }}>
                    <button type="button" onClick={() => removePhoto(ph.id)} aria-label="Supprimer la photo"><Icon n="x" size={14} /></button>
                  </div>
                ) : (
                  <button key={i} type="button" className="al-ph" onClick={() => file.current.click()} disabled={upBusy}>
                    {upBusy && i === user.photos.length ? <span className="spin" /> : <><Icon n="camera" size={24} /><span>Photo {i + 1}</span></>}
                  </button>
                );
              })}
            </div>
            <p className={`al-photonote ${touched.photos && errs.photos ? "bad" : ""}`}>{errs.photos && touched.photos ? errs.photos : `${Math.min(user.photos.length, 3)}/3 photos obligatoires`}</p>
            <Pill icon="calendar" error={show("birth_date")}>
              <input type="date" aria-label="Date de naissance" max={eighteenYearsAgo()} min="1930-01-01" value={f.birth_date} onChange={set("birth_date")} onBlur={blur("birth_date")} />
            </Pill>
            <Pill icon="user" error={show("genre")}><Select value={f.genre} onChange={set("genre")} onBlur={blur("genre")} options={GENRE_OPTS} placeholder="Je suis…" label="Genre" /></Pill>
            <Pill icon="heart" error={show("cherche")}><Select value={f.cherche} onChange={set("cherche")} onBlur={blur("cherche")} options={CHERCHE_OPTS} placeholder="Je souhaite rencontrer…" label="Je souhaite rencontrer" /></Pill>
          </>
        )}
        {step === 2 && (
          <>
            <Pill icon="pin" error={show("ville")}><Select value={f.ville} onChange={set("ville")} onBlur={blur("ville")} options={VILLES} placeholder="Ma ville" label="Ville" /></Pill>
            <Pill icon="home"><input maxLength={40} value={f.quartier} onChange={set("quartier")} placeholder="Quartier (facultatif)" aria-label="Quartier" /></Pill>
            <Pill icon="star" error={show("envie")}><Select value={f.envie} onChange={set("envie")} onBlur={blur("envie")} options={ENVIES} placeholder="Je cherche…" label="Je cherche" /></Pill>
            <textarea className="al-area" rows={4} maxLength={300} value={f.bio} onChange={set("bio")} placeholder="À propos de toi (facultatif)" aria-label="À propos de toi" />
          </>
        )}
        {step === 3 && (
          <>
            <p className="al-label">Centres d'intérêt <small>({f.interests.length}/8)</small></p>
            <div className="al-chips">
              {[...new Set([...INTERESTS, ...f.interests])].map((t) => (
                <button type="button" key={t} className={`al-chip ${f.interests.includes(t) ? "on" : ""}`} onClick={() => toggle(t)}>{t}</button>
              ))}
            </div>
            <div className="al-pill">
              <input value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())} maxLength={24} placeholder="Ajouter un centre d'intérêt" aria-label="Ajouter un centre d'intérêt" />
              <button type="button" className="al-plus" onClick={addCustom} aria-label="Ajouter"><Icon n="plus" size={18} /></button>
            </div>
          </>
        )}

        {error && <p className="al-banner err" role="alert">{error}</p>}
        <button type="submit" className="al-btn" disabled={busy}>{busy ? "Un instant…" : step < 3 ? "Continuer" : "Terminer"}</button>
        {step > 1 && <p className="al-foot"><button type="button" className="al-link" onClick={() => goStep(step - 1)}>Retour</button></p>}
      </form>
    </AuthStage>
  );
}
