import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, resizeImage, VILLES, ENVIES, INTERESTS } from "../api.js";
import { useAuth } from "../context.jsx";
import { Btn, Field, Icon, Split, useDraft } from "../ui.jsx";
import Select, { CHERCHE_OPTS, GENRE_OPTS } from "../Select.jsx";

const today = () => new Date().toISOString().slice(0, 10);
const eighteenYearsAgo = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10); };
const ageOf = (s) => { const d = new Date(s); if (Number.isNaN(d.getTime())) return null; const n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--; return a; };

export default function CompleteProfile() {
  const { user, setUser, say, logout } = useAuth();
  const nav = useNavigate();
  // Aucune valeur n'est préremplie : tout vient de l'utilisateur. Le brouillon est gardé si la page est rechargée.
  const [f, setF, clearDraft] = useDraft("ll_profile", { birth_date: "", genre: "", cherche: "", ville: "", quartier: "", envie: "", bio: "", interests: [] });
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
    ville: f.ville ? "" : "Indique ta localisation.",
    envie: f.envie ? "" : "Indique ce que tu cherches.",
  };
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

  async function submit(e) {
    e.preventDefault();
    setTouched({ birth_date: true, genre: true, cherche: true, ville: true, envie: true });
    if (Object.values(errs).some(Boolean)) return;
    setError(""); setBusy(true);
    try {
      const d = await api.updateMe({ ...f, complete: true });
      clearDraft();
      setUser(d.user);
      say(`Bienvenue ${d.user.pseudo} !`);
      nav("/app/decouvrir", { replace: true });
    } catch (er) { setError(er.message); } finally { setBusy(false); }
  }

  const photo = user.photos[0];
  return (
    <Split img="/photos/love-roses-p.jpg" pos="50% 40%" quote="« Les plus belles histoires commencent par un détail. »" cite="Complétez votre profil" wide>
      <div className="cp">
        <header className="cp-head">
          <button className="iconbtn" onClick={logout} aria-label="Quitter"><Icon n="back" size={22} /></button>
          <h1>Complétez votre profil</h1>
          <span className="iconbtn ghost" />
        </header>
        <p className="sub left">Quelques détails pour mieux vous connecter, {user.pseudo}.</p>

        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={addPhoto} />
        <div className="photo-pick">
          {photo ? (
            <div className="pp has" style={{ backgroundImage: `url(${photo.url})` }}>
              <button type="button" onClick={() => removePhoto(photo.id)} aria-label="Supprimer la photo"><Icon n="x" size={14} /></button>
            </div>
          ) : (
            <button type="button" className="pp" onClick={() => file.current.click()} disabled={upBusy}>
              {upBusy ? <span className="spin" /> : <><Icon n="camera" size={30} /><span>Ajouter une photo</span></>}
            </button>
          )}
          {photo && <button type="button" className="textbtn" onClick={() => file.current.click()}>Ajouter une autre photo</button>}
          {user.photos.length > 1 && <p className="muted small">{user.photos.length} photos ajoutées</p>}
        </div>

        <form onSubmit={submit} noValidate>
          <Field icon="calendar" label="Date de naissance" error={show("birth_date")}>
            <input type="date" max={eighteenYearsAgo()} min="1930-01-01" value={f.birth_date} onChange={set("birth_date")} onBlur={blur("birth_date")} />
          </Field>
          <div className="two">
            <Field label="Genre" error={show("genre")}>
              <Select value={f.genre} onChange={set("genre")} onBlur={blur("genre")} options={GENRE_OPTS} />
            </Field>
            <Field label="Je souhaite rencontrer" error={show("cherche")}>
              <Select value={f.cherche} onChange={set("cherche")} onBlur={blur("cherche")} options={CHERCHE_OPTS} />
            </Field>
          </div>
          <div className="two">
            <Field icon="pin" label="Localisation" error={show("ville")}>
              <Select value={f.ville} onChange={set("ville")} onBlur={blur("ville")} options={VILLES} placeholder="Ville" />
            </Field>
            <Field label="Quartier"><input maxLength={40} value={f.quartier} onChange={set("quartier")} placeholder="Facultatif" /></Field>
          </div>
          <Field label="Je cherche" error={show("envie")}>
            <Select value={f.envie} onChange={set("envie")} onBlur={blur("envie")} options={ENVIES} />
          </Field>
          <Field label="À propos de vous">
            <textarea rows={3} maxLength={300} value={f.bio} onChange={set("bio")} placeholder="Parlez-nous de vous…" />
          </Field>

          <span className="flabel">Centres d'intérêt <small>({f.interests.length}/8)</small></span>
          <div className="chips">
            {[...new Set([...INTERESTS, ...f.interests])].map((t) => (
              <button type="button" key={t} className={`chip ${f.interests.includes(t) ? "on" : ""}`} onClick={() => toggle(t)}>{t}</button>
            ))}
          </div>
          <div className="addrow">
            <input value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())} maxLength={24} placeholder="Ajouter un centre d'intérêt" />
            <button type="button" className="roundplus" onClick={addCustom} aria-label="Ajouter"><Icon n="plus" size={18} /></button>
          </div>

          {error && <p className="banner err" role="alert">{error}</p>}
          <Btn loading={busy} className="full">Continuer <Icon n="chev" size={18} /></Btn>
        </form>
      </div>
    </Split>
  );
}
