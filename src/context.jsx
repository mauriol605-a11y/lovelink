import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, setUnauthorizedHandler } from "./api.js";

// ───────── Authentification ─────────
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = vérification de la session en cours
  const [toast, setToast] = useState("");
  const timer = useRef();

  const say = useCallback((m) => {
    setToast(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3200);
  }, []);

  useEffect(() => {
    api.me().then((d) => setUser(d.user)).catch(() => setUser(null));
    setUnauthorizedHandler(() => setUser(null));
  }, []);

  const refreshUser = useCallback(() => api.me().then((d) => setUser(d.user)).catch(() => {}), []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, setUser, refreshUser, logout, say }), [user, refreshUser, logout, say]);
  return (
    <AuthCtx.Provider value={value}>
      {children}
      <div className={`toast ${toast ? "show" : ""}`} role="status">{toast}</div>
    </AuthCtx.Provider>
  );
}

// ───────── Matchs et likes (mis à jour toutes les 6 s) ─────────
const DataCtx = createContext(null);
export const useData = () => useContext(DataCtx);

export function DataProvider({ children }) {
  const [matches, setMatches] = useState([]);
  const [likes, setLikes] = useState([]);
  const [likesInfo, setLikesInfo] = useState({ locked: false, count: 0 });

  const refresh = useCallback(() => {
    api.matches().then((d) => setMatches(d.matches)).catch(() => {});
    api.likes().then((d) => { setLikes(d.users); setLikesInfo({ locked: !!d.locked, count: d.count ?? d.users.length }); }).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 6000);
    const vis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [refresh]);

  const unread = matches.reduce((n, m) => n + (m.unread || 0), 0);
  const value = useMemo(() => ({ matches, likes, likesInfo, unread, refresh }), [matches, likes, likesInfo, unread, refresh]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}
