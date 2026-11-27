import { useEffect, useRef, useState } from "react";
import { Icon } from "./ui.jsx";

// Menu déroulant stylisé : remplace la liste native du navigateur.
// Clavier : flèches haut/bas, Entrée ou Espace pour choisir, Échap pour fermer.
export const GENRE_OPTS = [
  { value: "homme", label: "Un homme" },
  { value: "femme", label: "Une femme" },
  { value: "autre", label: "Autre" },
];
export const CHERCHE_OPTS = [
  { value: "femmes", label: "Des femmes" },
  { value: "hommes", label: "Des hommes" },
  { value: "tous", label: "Tout le monde" },
];

export default function Select({ value, onChange, options, placeholder = "Sélectionner", onBlur, label }) {
  const opts = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [up, setUp] = useState(false);
  const root = useRef(null);
  const list = useRef(null);
  const idx = opts.findIndex((o) => o.value === value);
  const cur = idx >= 0 ? opts[idx] : null;

  const close = () => { setOpen(false); onBlur?.(); };
  const openMenu = () => {
    const r = root.current.getBoundingClientRect();
    setUp(window.innerHeight - r.bottom < 290 && r.top > 290); // s'ouvre vers le haut s'il n'y a pas la place en bas
    setHi(idx >= 0 ? idx : 0);
    setOpen(true);
  };
  const pick = (o) => {
    onChange({ target: { value: o.value } });
    close();
    root.current.querySelector("button").focus();
  };

  useEffect(() => {
    if (!open) return;
    const out = (e) => root.current && !root.current.contains(e.target) && close();
    document.addEventListener("mousedown", out);
    return () => document.removeEventListener("mousedown", out);
  });
  useEffect(() => { if (open) list.current?.children[hi]?.scrollIntoView({ block: "nearest" }); }, [hi, open]);

  const key = (e) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(opts.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (opts[hi]) pick(opts[hi]); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") close();
  };

  return (
    <div className={`sel ${open ? "open" : ""}`} ref={root}>
      <button type="button" className="sel-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? close() : openMenu())} onKeyDown={key}>
        <span className={cur ? "" : "ph"}>{cur ? cur.label : placeholder}</span>
        <Icon n="chev" size={16} className="sel-chev" />
      </button>
      {open && (
        <ul className={`sel-pop ${up ? "up" : ""}`} role="listbox" ref={list}>
          {opts.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value}
              className={`${o.value === value ? "on" : ""} ${i === hi ? "hi" : ""}`}
              onMouseEnter={() => setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o)}>
              <span>{o.label}</span>{o.value === value && <Icon n="check" size={16} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
