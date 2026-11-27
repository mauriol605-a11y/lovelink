import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, resizeImage, VILLES, ENVIES, INTERESTS } from "../api.js";
import { useAuth } from "../context.jsx";
import { Btn, Field, Icon } from "../ui.jsx";
import Select, { CHERCHE_OPTS, GENRE_OPTS } from "../Select.jsx";

export default function EditProfile() {
  const { user, setUser, say } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ nom: user.nom, genre: user.genre, cherche: user.cherche, ville: user.ville, quartier: user.quartier || "", envie: user.envie, bio: user.bio || "", interests: user.interests });
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [upBusy, setUpBusy] = useState(false);
  const file = useRef(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (t) => setF((p) => ({ ...p, interests: p.interests.includes(t) ? p.interests.filter((x) => x !== t) : p.interests.length < 8 ? [...p.interests, t] : p.interests }));
  const addCustom = () => { const t = custom.trim().slice(0, 24); if (t) setF((p) => (p.interests.includes(t) || p.interests.length >= 8 ? p : { ...p, interests: [...p.interests, t] })); setCustom(""); };

  const save = async (e) => {
    e.preventDefault();
    if (f.nom.trim().length < 2) return say("Indique ton nom complet.");
    setBusy(true);
    try { const d = await api.updateMe(f); setUser(d.user); say("Profil enregistré."); nav("/app/profil"); }
    catch (er) { say(er.message); } finally { setBusy(false); }
  };
  const add = async (e) => {
    const f0 = e.target.files?.[0];
    e.target.value = "";
    if (!f0) return;
    setUpBusy(true);
    try { const d = await api.addPhoto(await resizeImage(f0)); setUser(d.user); } catch (er) { say(er.message); } finally { setUpBusy(false); }
  };
  const del = async (id) => { try { const d = await api.deletePhoto(id); setUser(d.user); } catch (er) { say(er.message); } };
  const slots = Array.from({ length: 6 }, (_, i) => user.photos[i] || null);

  return (
    <section className="page narrow-page">
      <header className="pagebar"><Link to="/app/profil" className="iconbtn" aria-label="Retour"><Icon n="back" size={22} /></Link><h1>Modifier mon profil</h1><span className="iconbtn ghost" /></header>

      <h3 className="sec">Mes photos</h3>
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={add} />
      <div className="pgrid">
        {slots.map((p, i) => p ? (
          <div key={p.id} className="slot has" style={{ backgroundImage: `url(${p.url})` }}>
            <button onClick={() => del(p.id)} aria-label="Supprimer la photo"><Icon n="x" size={14} /></button>
            {i === 0 && <em>Principale</em>}
          </div>
        ) : (
          <button key={i} className="slot add" disabled={upBusy} onClick={() => file.current.click()} aria-label="Ajouter une photo">{upBusy ? <span className="spin" /> : <Icon n="plus" size={26} />}</button>
        ))}
      </div>
      <p className="hint">Jusqu'à 6 photos. La première est celle que tout le monde voit en premier.</p>

      <form onSubmit={save}>
        <h3 className="sec">À propos de moi</h3>
        <Field label="Présentation"><textarea rows={4} maxLength={300} value={f.bio} onChange={set("bio")} placeholder="Parlez-nous de vous…" /></Field>
        <p className="count">{f.bio.length}/300</p>

        <h3 className="sec">Centres d'intérêt <small>({f.interests.length}/8)</small></h3>
        <div className="chips">{[...new Set([...INTERESTS, ...f.interests])].map((t) => <button type="button" key={t} className={`chip ${f.interests.includes(t) ? "on" : ""}`} onClick={() => toggle(t)}>{t}</button>)}</div>
        <div className="addrow">
          <input value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustom())} maxLength={24} placeholder="Ajouter un centre d'intérêt" />
          <button type="button" className="roundplus" onClick={addCustom} aria-label="Ajouter"><Icon n="plus" size={18} /></button>
        </div>

        <h3 className="sec">Mes informations</h3>
        <Field icon="user" label="Nom complet (visible par vous seul)"><input required minLength={2} maxLength={60} value={f.nom} onChange={set("nom")} /></Field>
        <div className="two">
          <Field label="Genre"><Select value={f.genre} onChange={set("genre")} options={GENRE_OPTS} /></Field>
          <Field label="Je souhaite rencontrer"><Select value={f.cherche} onChange={set("cherche")} options={CHERCHE_OPTS} /></Field>
        </div>
        <div className="two">
          <Field icon="pin" label="Localisation"><Select value={f.ville} onChange={set("ville")} options={VILLES} /></Field>
          <Field label="Quartier"><input maxLength={40} value={f.quartier} onChange={set("quartier")} /></Field>
        </div>
        <Field label="Je cherche"><Select value={f.envie} onChange={set("envie")} options={ENVIES} /></Field>
        <p className="hint">Date de naissance : {user.birth_date ? new Date(user.birth_date).toLocaleDateString("fr-FR") : "—"}. Elle ne peut pas être modifiée.</p>
        <Btn loading={busy} className="full mt">Enregistrer</Btn>
      </form>
    </section>
  );
}
