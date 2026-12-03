/* Espace administrateur LoveLink : connexion, menu, navigation, notifications en direct */
const state = { admin: null, tab: 'dashboard', refresh: null, counters: { verifications: 0, reports: 0, support: 0 } };
const PERM_OF = { dashboard: 'dashboard', members: 'members', verifications: 'verifications', reports: 'reports', support: 'support', payments: 'payments', team: 'team', audit: 'audit', settings: 'settings', security: null };
const can = perm => !perm || state.admin.perms.includes('*') || state.admin.perms.includes(perm);
const NAV = [
  ['dashboard', 'Tableau de bord', 'home', 'Accueil'],
  ['members', 'Membres', 'users', 'Pilotage'], ['verifications', 'Vérifications', 'badge'], ['reports', 'Signalements', 'flag'], ['support', 'Support', 'chat'],
  ['payments', 'Paiements', 'cash', 'Finances'],
  ['team', 'Équipe', 'shield', 'Administration'], ['audit', 'Journal', 'list'], ['settings', 'Réglages', 'cog'], ['security', 'Mon compte', 'lock'],
];
const PAGES = {
  dashboard: ['Tableau de bord', 'Membres, revenus et activité en temps réel', dashboardPage], members: ['Membres', 'Rechercher, modérer et accompagner les membres', membersPage],
  verifications: ['Vérifications', 'Profils en attente de validation du badge', verificationsPage], reports: ['Signalements', 'Comportements signalés par les membres', reportsPage],
  support: ['Support', 'Messages envoyés par les membres', supportPage], payments: ['Paiements', 'Achats, statuts et exports comptables', paymentsPage],
  team: ['Équipe', 'Comptes et rôles de l’espace administrateur', teamPage], audit: ['Journal d’activité', 'Traçabilité de toutes les actions', auditPage],
  settings: ['Réglages', 'Prix, essai gratuit et parrainage', settingsPage], security: ['Mon compte', 'Mot de passe et sécurité', securityPage],
};
onUnauthorized = () => { stopLive(); state.admin = null; render(); };
const go = tab => { state.tab = tab; try { history.replaceState(null, '', '#' + tab); } catch {} render(); };

/* ----- démarrage ----- */
async function init() {
  try { state.admin = (await api('GET', '/api/admin/me')).admin; } catch { state.admin = null; }
  const h = location.hash.slice(1); if (PAGES[h]) state.tab = h;
  render();
}

/* ----- écrans de connexion ----- */
function loginShell(inner) {
  $app.innerHTML = `<div class="lg4">
    <svg width="0" height="0" aria-hidden="true" style="position:absolute"><defs><clipPath id="lg4wave" clipPathUnits="objectBoundingBox"><path d="M0 0H0.6C0.57 0.1 0.5 0.22 0.5 0.34C0.5 0.46 0.585 0.51 0.58 0.6C0.572 0.69 0.49 0.76 0.5 0.86C0.505 0.93 0.54 0.98 0.56 1H0Z"/></clipPath></defs></svg>
    <div class="lg4-photo" aria-hidden="true"></div>
    <h2 class="lg4-slogan">Chaque rencontre compte,<br>chaque cœur aussi</h2>
    <header class="lg4-top"><span class="lg4-logo"><img src="/logo.svg" alt=""></span><span class="lg4-brand">LOVELINK</span></header>
    <main class="lg4-main">${inner}<p class="lg4-copy">© ${new Date().getFullYear()} LoveLink · Espace administrateur</p></main>
    <svg class="lg4-deco" viewBox="0 0 300 300" aria-hidden="true"><circle cx="185" cy="185" r="150" fill="none" stroke="#E2B04F" stroke-width="1.2"/><circle cx="198" cy="198" r="150" fill="none" stroke="#7A3F95" stroke-width="1.2"/><circle cx="212" cy="215" r="150" fill="#4B1E5E"/><circle cx="262" cy="262" r="78" fill="#E2B04F" opacity=".92"/></svg>
  </div>`;
}
async function loginView() {
  let setup = false, configured = true;
  try { const s = await api('GET', '/api/admin/setup-status'); setup = s.needed; configured = s.configured; } catch {}
  let needCode = false, remembered = ''; try { remembered = localStorage.getItem('ll-admin-email') || ''; } catch {}
  const draw = () => {
    loginShell(`<h1>${setup ? 'Première <br>configuration' : 'Bon <br>retour'}</h1><p class="sub">${setup ? 'Créez le compte administrateur principal. Seule l’adresse e-mail autorisée sur le serveur peut le faire.' : 'Connectez-vous pour gérer LoveLink.'}</p>
      ${setup && !configured ? '<div class="msg err">Le serveur n’a pas d’adresse administrateur autorisée (ADMIN_EMAILS).</div>' : ''}
      <form id="f" novalidate><div id="m" aria-live="assertive"></div>
      ${setup ? '<label class="field"><span>Votre nom</span><input name="name" required maxlength="60" autocomplete="name"></label>' : ''}
      <label class="field"><span>Adresse e-mail</span><input name="email" type="email" required autocomplete="username" value="${esc(remembered)}" ${needCode ? 'readonly' : 'autofocus'}></label>
      <label class="field"><span>${setup ? 'Mot de passe (10 caractères minimum, lettres et chiffres)' : 'Mot de passe'}</span><input name="password" type="password" required autocomplete="${setup ? 'new-password' : 'current-password'}"></label>
      ${needCode ? '<label class="field"><span>Code à 6 chiffres de votre application</span><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" autofocus></label>' : ''}
      <div class="lg4-meta"><label class="lg4-remember"><input type="checkbox" id="rem" checked><span>Se souvenir de moi</span></label>${setup ? '' : '<button type="button" class="lg4-forgot" id="forgot">Mot de passe oublié ?</button>'}</div>
      <p class="lg4-help" id="help" hidden>Contactez un autre administrateur : il peut vous attribuer un nouveau mot de passe provisoire.</p>
      <button class="btn" type="submit" id="go">${setup ? 'Créer le compte' : 'Connexion'}</button></form>`);
    document.getElementById('forgot')?.addEventListener('click', () => { const h = document.getElementById('help'); h.hidden = !h.hidden; });
    const f = document.getElementById('f');
    f.onsubmit = async e => {
      e.preventDefault(); const go = document.getElementById('go'); go.disabled = true; const data = Object.fromEntries(new FormData(f));
      try {
        if (setup) { await api('POST', '/api/admin/setup', data); setup = false; }
        const r = await api('POST', '/api/admin/login', data);
        try { if (document.getElementById('rem')?.checked) localStorage.setItem('ll-admin-email', data.email.trim().toLowerCase()); else localStorage.removeItem('ll-admin-email'); } catch {}
        state.admin = r.admin; state.tab = 'dashboard'; render();
      } catch (er) {
        go.disabled = false;
        if (er.data?.need_code) { needCode = true; remembered = data.email; draw(); document.getElementById('m').innerHTML = '<div class="msg ok">Entrez le code de votre application d’authentification.</div>'; return; }
        flash(document.getElementById('m'), er.message);
      }
    };
  };
  draw();
}
/* étapes de sécurité imposées : changer le mot de passe provisoire, puis activer la double authentification */
function securitySteps() {
  const need = state.admin.need;
  if (need.includes('password')) {
    loginShell(`<h1>Nouveau mot de passe</h1><p class="sub">Votre mot de passe est provisoire : choisissez le vôtre pour continuer.</p><form id="f"><div id="m"></div>
      <label class="field"><span>Mot de passe provisoire</span><input name="current" type="password" required autocomplete="current-password"></label>
      <label class="field"><span>Nouveau mot de passe (10 caractères minimum, lettres et chiffres)</span><input name="password" type="password" required minlength="10" autocomplete="new-password"></label><button class="btn" type="submit">Continuer</button></form>`);
    document.getElementById('f').onsubmit = async e => { e.preventDefault(); try { await api('POST', '/api/admin/password', Object.fromEntries(new FormData(e.target))); state.admin = (await api('GET', '/api/admin/me')).admin; render(); } catch (er) { flash(document.getElementById('m'), er.message); } };
    return;
  }
  state.admin.need = []; render(); // plus d'autre étape imposée
}

/* ----- coque de l'application ----- */
function render() {
  if (!state.admin) { stopLive(); return loginView(); }
  if (state.admin.need?.length) { stopLive(); return securitySteps(); }
  const a = state.admin, items = NAV.filter(i => can(PERM_OF[i[0]]));
  if (!items.some(i => i[0] === state.tab)) state.tab = items[0][0];
  const badge = { verifications: state.counters.verifications, reports: state.counters.reports, support: state.counters.support };
  const nav = items.map(i => `${i[3] ? `<p class="nav-group">${i[3]}</p>` : ''}<button class="nav-link ${state.tab === i[0] ? 'on' : ''}" data-k="${i[0]}">${svgI(i[2])}<span>${i[1]}</span>${badge[i[0]] ? `<em>${badge[i[0]]}</em>` : ''}</button>`).join('');
  const ini = initials(a.name), total = state.counters.verifications + state.counters.reports + state.counters.support;
  $app.innerHTML = `<div class="app-shell"><aside class="sidebar" aria-label="Navigation"><div class="sb-brand"><img src="/logo.svg" alt=""><span><strong>LOVELINK</strong><small>Espace administrateur</small></span></div><nav class="side-nav" id="nav">${nav}</nav>
      <div class="sb-foot"><div class="user-chip"><span class="avatar">${esc(ini)}</span><span class="user-meta"><b>${esc(a.name)}</b><small>${esc(a.role_label)}</small></span><button class="btn-out" id="out">Se déconnecter</button></div></div></aside><button class="backdrop" id="bd" aria-label="Fermer le menu"></button>
    <div class="main"><div class="topbar"><label class="tb-search">${svgI('search')}<input id="gs" type="search" placeholder="Rechercher un membre, une page…  (Ctrl+K)" autocomplete="off" aria-label="Recherche"></label><span class="tb-sp"></span>
        <button class="tb-bell" id="bell" aria-label="Notifications">${svgI('bell')}${total ? '<i class="dot"></i>' : ''}</button>
        <button class="tb-user" id="um"><span class="avatar">${esc(ini)}</span><span><b>${esc(a.name)}</b><small>${esc(a.role_label)}</small></span></button></div>
      <div class="mobile-bar"><button class="nav-toggle" id="tg" aria-label="Menu"><svg viewBox="0 0 24 24">${NI.menu}</svg></button><b>LoveLink Admin</b><button class="tb-bell" id="bell2" aria-label="Notifications" style="background:transparent;border-color:rgba(255,255,255,.25);color:#fff">${svgI('bell')}${total ? '<i class="dot"></i>' : ''}</button></div>
      <div class="content"><header class="page-header" id="hdr"></header><div id="view" style="display:flex;flex-direction:column;gap:1.1rem"></div></div></div></div>`;
  const shell = $app.firstElementChild;
  document.getElementById('tg').onclick = () => shell.classList.toggle('nav-open'); document.getElementById('bd').onclick = () => shell.classList.remove('nav-open');
  document.getElementById('out').onclick = async () => { try { await api('POST', '/api/admin/logout'); } catch {} stopLive(); state.admin = null; render(); };
  document.querySelectorAll('#nav [data-k]').forEach(b => b.onclick = () => go(b.dataset.k));
  const popBtn = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = e => { e.stopPropagation(); fn(); }; };
  popBtn('bell', () => popover('bell')); popBtn('bell2', () => popover('bell')); popBtn('um', () => popover('user'));
  const gs = document.getElementById('gs');
  gs.onkeydown = async e => { if (e.key !== 'Enter') return; const q = gs.value.trim(); if (!q) return; const n = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const page = items.find(i => i[1].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(n));
    if (page && q.length > 2) { gs.value = ''; return go(page[0]); }
    if (can('members')) { mp.q = q; mp.filter = 'all'; mp.page = 1; gs.value = ''; return go('members'); } gs.placeholder = 'Aucun résultat'; };
  document.addEventListener('keydown', window.__ctrlK ||= e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('gs')?.focus(); } });
  const [title, sub, fn] = PAGES[state.tab], grp = (() => { let g = ''; for (const i of NAV) { if (i[3]) g = i[3]; if (i[0] === state.tab) break; } return g; })();
  const hdr = document.getElementById('hdr');
  if (state.tab === 'dashboard') { hdr.className = 'page-header welcome'; hdr.innerHTML = `<div><small>Bienvenue ${esc(a.name.split(' ')[0])}</small><h1>LoveLink Manager</h1><p>Suivez vos membres, vos revenus et la modération en temps réel.</p></div>`; }
  else { hdr.className = 'page-header'; hdr.innerHTML = `<div><small>${esc(grp)}</small><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>`; }
  const v = document.getElementById('view'); state.refresh = null;
  v.innerHTML = '<div class="panel"><span class="muted">Chargement…</span></div>';
  Promise.resolve(fn(v)).catch(e => { v.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; });
  refreshCounters(); startLive();
}

/* ----- cloche et menu utilisateur ----- */
let popEl = null;
function closePop() { popEl?.remove(); popEl = null; }
function popover(kind) {
  const was = popEl?.dataset.k; closePop(); if (was === kind) return;
  popEl = document.createElement('div'); popEl.className = 'pop'; popEl.dataset.k = kind; popEl.addEventListener('click', e => e.stopPropagation());
  if (kind === 'user') popEl.innerHTML = `<button class="row" data-g="security">${svgI('lock')}Mon compte</button><button class="row" id="po">${svgI('menu')}Se déconnecter</button>`;
  else { const c = state.counters; popEl.innerHTML = `<h4>À traiter</h4>${[['verifications', 'Vérifications', c.verifications], ['reports', 'Signalements', c.reports], ['support', 'Messages du support', c.support]].filter(x => can(x[0])).map(x => `<a href="#${x[0]}" data-g="${x[0]}">${x[1]}${x[2] ? `<em>${x[2]}</em>` : ' <span class="muted small">rien</span>'}</a>`).join('')}<h4>Alertes en direct</h4><label><input type="checkbox" id="snd" ${sound.on() ? 'checked' : ''} style="width:auto"> Son à chaque événement</label><button class="row" id="snt">Tester le son</button>`; }
  document.querySelector('.main').appendChild(popEl);
  popEl.querySelectorAll('[data-g]').forEach(b => b.onclick = e => { e.preventDefault(); closePop(); go(b.dataset.g); });
  popEl.querySelector('#po')?.addEventListener('click', () => document.getElementById('out').click());
  popEl.querySelector('#snd')?.addEventListener('change', e => sound.set(e.target.checked)); popEl.querySelector('#snt')?.addEventListener('click', () => sound.play());
}
document.addEventListener('click', closePop);

/* ----- temps réel ----- */
const sound = { on() { try { return localStorage.getItem('ll-admin-son') !== '0'; } catch { return true; } }, set(v) { try { localStorage.setItem('ll-admin-son', v ? '1' : '0'); } catch {} },
  play() { try { const C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(880, c.currentTime); o.frequency.setValueAtTime(1175, c.currentTime + .12); g.gain.setValueAtTime(.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(.25, c.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + .4); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .42); } catch {} } };
async function refreshCounters() {
  try { const c = await api('GET', '/api/admin/counters'); const changed = JSON.stringify(c) !== JSON.stringify(state.counters); state.counters = c;
    if (changed && state.admin) { document.querySelectorAll('#nav .nav-link').forEach(b => { b.querySelector('em')?.remove(); const n = c[b.dataset.k]; if (n) b.insertAdjacentHTML('beforeend', `<em>${n}</em>`); });
      const t = c.verifications + c.reports + c.support; document.querySelectorAll('.tb-bell').forEach(b => { b.querySelector('.dot')?.remove(); if (t) b.insertAdjacentHTML('beforeend', '<i class="dot"></i>'); }); } } catch {}
}
const EVENT_TEXT = { signup: e => `Nouvelle inscription : ${e.pseudo}`, payment: e => `Paiement reçu : ${PRODUCT_LABEL[e.product] || e.product} (${fcfa(e.amount)})`, report: e => `Nouveau signalement : ${e.reason}`, support: e => `Nouveau message du support : ${e.subject}`, verification: e => `Demande de vérification : ${e.pseudo}` };
const EVENT_PERM = { signup: 'members', payment: 'payments', report: 'reports', support: 'support', verification: 'verifications' };
const EVENT_PAGE = { signup: 'members', payment: 'payments', report: 'reports', support: 'support', verification: 'verifications' };
let es = null, poll = null;
function startLive() {
  if (es || !state.admin) return;
  try {
    es = new EventSource('/api/admin/stream');
    for (const type of Object.keys(EVENT_TEXT)) es.addEventListener(type, ev => {
      const e = JSON.parse(ev.data); if (!can(EVENT_PERM[type])) return;
      if (sound.on() && type !== 'signup') sound.play(); toast(EVENT_TEXT[type](e)); refreshCounters();
      if (state.tab === 'dashboard' || state.tab === EVENT_PAGE[type]) { clearTimeout(window.__rv); window.__rv = setTimeout(async () => { const y = scrollY; try { await state.refresh?.(); if (state.tab === 'dashboard') await PAGES.dashboard[2](document.getElementById('view')); scrollTo(0, y); } catch {} }, 500); }
    });
  } catch {}
  poll = setInterval(refreshCounters, 45000); // filet de sécurité si la connexion en direct se coupe
}
function stopLive() { try { es?.close(); } catch {} es = null; clearInterval(poll); poll = null; }
init();
