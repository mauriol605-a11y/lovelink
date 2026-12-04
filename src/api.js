let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function call(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new Error("Impossible de joindre le serveur. Vérifie ta connexion.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Session expirée : retour à la connexion (sauf pendant l'authentification elle-même)
    if (res.status === 401 && !url.startsWith("/api/auth/") && url !== "/api/me/password" && !(method === "DELETE" && url === "/api/me")) onUnauthorized();
    const e = new Error(data.error || "Une erreur est survenue.");
    e.status = res.status;
    e.data = data;
    throw e;
  }
  return data;
}

export const api = {
  // compte
  me: () => call("GET", "/api/me"),
  register: (b) => call("POST", "/api/auth/register", b),
  login: (b) => call("POST", "/api/auth/login", b),
  logout: () => call("POST", "/api/auth/logout"),
  forgot: (email) => call("POST", "/api/auth/forgot", { email }),
  reset: (token, password) => call("POST", "/api/auth/reset", { token, password }),
  updateMe: (b) => call("PUT", "/api/me", b),
  changePassword: (current, next) => call("PUT", "/api/me/password", { current, next }),
  deleteAccount: (password, confirm) => call("DELETE", "/api/me", { password, confirm }),
  addPhoto: (image) => call("POST", "/api/me/photos", { image }),
  deletePhoto: (id) => call("DELETE", `/api/me/photos/${id}`),
  // découverte
  discover: (q) => call("GET", "/api/discover?" + new URLSearchParams(q)),
  swipe: (to, kind, heart = false) => call("POST", "/api/swipe", { to, kind, heart }),
  undo: () => call("POST", "/api/swipe/undo"),
  likes: () => call("GET", "/api/likes"),
  favorites: () => call("GET", "/api/favorites"),
  addFavorite: (id) => call("POST", `/api/favorites/${id}`),
  removeFavorite: (id) => call("DELETE", `/api/favorites/${id}`),
  // discussions
  matches: () => call("GET", "/api/matches"),
  messages: (id, after = 0) => call("GET", `/api/messages/${id}?after=${after}`),
  send: (id, body) => call("POST", `/api/messages/${id}`, { body }),
  // vérification par code et Google
  verifyCode: (code) => call("POST", "/api/auth/verify", { code }),
  resendCode: () => call("POST", "/api/auth/resend"),
  google: (b) => call("POST", "/api/auth/google", b),
  // boutique, paiements, vérification, parrainage
  billing: () => call("GET", "/api/billing"),
  orders: () => call("GET", "/api/pay/orders"),
  checkout: (product) => call("POST", "/api/pay/checkout", { product }),
  confirmPay: (order) => call("POST", "/api/pay/confirm", { order }),
  simulatePay: (order) => call("POST", "/api/pay/simulate", { order }),
  submitVerification: (selfie, doc) => call("POST", "/api/me/verification", { selfie, doc }),
  adminVerifs: () => call("GET", "/api/admin/verifications"),
  adminDecide: (id, decision, note) => call("POST", `/api/admin/verifications/${id}`, { decision, note }),
  // sécurité et aide
  blocks: () => call("GET", "/api/blocks"),
  block: (id) => call("POST", `/api/block/${id}`),
  unblock: (id) => call("DELETE", `/api/block/${id}`),
  report: (id, reason) => call("POST", `/api/report/${id}`, { reason }),
  support: (subject, message) => call("POST", "/api/support", { subject, message }),
};

// Réduit la photo avant l'envoi (max 1200 px, JPEG)
export function resizeImage(file, max = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.86));
    };
    img.onerror = () => reject(new Error("Ce fichier n'est pas une image lisible."));
    img.src = url;
  });
}

export const VILLES = ["Cotonou", "Abomey-Calavi", "Porto-Novo", "Parakou", "Bohicon", "Ouidah", "Natitingou", "Autre"];
export const ENVIES = ["Une relation sérieuse", "En vue du mariage", "Faire connaissance", "Sortir et partager des moments", "Des amitiés sincères"];
export const INTERESTS = ["Voyage", "Musique", "Sport", "Cinéma", "Cuisine", "Danse", "Lecture", "Mode", "Plage", "Sorties", "Soirées", "Jeux vidéo", "Photographie", "Art", "Fitness", "Humour", "Nature"];
