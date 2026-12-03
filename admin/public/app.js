/* Espace administrateur LoveLink : connexion, menu, navigation, notifications en direct */
const state = { admin: null, tab: 'dashboard', refresh: null, counters: { verifications: 0, reports: 0, support: 0 } };
const PERM_OF = { dashboard: 'dashboard', members: 'members', verifications: 'verifications', reports: 'reports', support: 'support', payments: 'payments', team: 'team', audit: 'audit', settings: 'settings', security: null };
const can = perm => !perm || state.admin.perms.includes('*') || state.admin.perms.includes(perm);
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
  $app.innerHTML = `<div class="login"><div class="login-card"><div class="brand"><img src="/logo.svg" alt=""><div><b>LoveLink</b><small>Espace administrateur</small></div></div>${inner}</div></div>`;
}
async function loginView() {
  let setup = false, configured = true, firstEver = false;
  try { const s = await api('GET', '/api/admin/setup-status'); setup = s.needed; firstEver = s.needed; configured = s.configured; } catch {}
  let needCode = false, remembered = ''; try { remembered = localStorage.getItem('ll-admin-email') || ''; } catch {}
  const draw = () => {
    loginShell(`<h1>${setup ? 'Première<br>configuration' : 'Bon<br>retour'}</h1><p class="sub">${setup ? 'Créez le compte administrateur principal. Seule l’adresse e-mail autorisée sur le serveur peut le faire.' : 'Connectez-vous pour gérer LoveLink.'}</p>
      ${setup && !configured ? '<div class="msg err">Le serveur n’a pas d’adresse administrateur autorisée (ADMIN_EMAILS).</div>' : ''}
      <form id="f" novalidate><div id="m" aria-live="assertive"></div>
      ${setup ? '<label class="field"><span>Votre nom</span><input name="name" required maxlength="60" autocomplete="name"></label>' : ''}
      <label class="field"><span>Adresse e-mail</span><input name="email" type="email" required autocomplete="username" value="${esc(remembered)}" ${needCode ? 'readonly' : 'autofocus'}></label>
      <label class="field"><span>${setup ? 'Mot de passe (10 caractères minimum, lettres et chiffres)' : 'Mot de passe'}</span><input name="password" type="password" required autocomplete="${setup ? 'new-password' : 'current-password'}"></label>
      ${needCode ? '<label class="field"><span>Code à 6 chiffres de votre application</span><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" autofocus></label>' : ''}
      <button class="btn" type="submit" id="go">${setup ? 'Créer le compte' : 'Connexion'}</button></form>
      ${needCode || firstEver ? '' : `<p class="small muted" style="text-align:center;margin-top:1rem">${setup ? 'Vous avez déjà un compte ?' : 'Première connexion ?'} <a href="#" id="sw">${setup ? 'Se connecter' : 'Créer mon compte'}</a></p>`}`);
    document.getElementById('sw')?.addEventListener('click', e => { e.preventDefault(); setup = !setup; draw(); });
    const f = document.getElementById('f');
    f.onsubmit = async e => {
      e.preventDefault(); const go = document.getElementById('go'); go.disabled = true; const data = Object.fromEntries(new FormData(f));
      try {
        if (setup) { await api('POST', '/api/admin/setup', data); setup = false; }
        const r = await api('POST', '/api/admin/login', data);
        try { localStorage.setItem('ll-admin-email', data.email.trim().toLowerCase()); } catch {}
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
  loginShell('<h1>Double authentification</h1><p class="sub">Obligatoire pour protéger les données des membres.</p><div id="s2"><span class="muted">Préparation…</span></div>');
  api('POST', '/api/admin/2fa/start').then(r => {
    document.getElementById('s2').innerHTML = `<ol class="steps"><li>Installez une application d’authentification (Google Authenticator, Authy, Microsoft Authenticator…).</li><li>Ajoutez un compte et saisissez cette clé :</li></ol><div class="secret">${esc(r.secret.match(/.{1,4}/g).join(' '))}</div>
      <p class="small muted" style="margin:.5rem 0 1rem">Type : basé sur l’heure · 6 chiffres · 30 secondes.</p><form id="f"><div id="m"></div><label class="field"><span>Code affiché par l’application</span><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autofocus autocomplete="one-time-code"></label><button class="btn" type="submit">Activer et continuer</button></form>`;
    document.getElementById('f').onsubmit = async e => { e.preventDefault(); try { await api('POST', '/api/admin/2fa/enable', Object.fromEntries(new FormData(e.target))); state.admin = (await api('GET', '/api/admin/me')).admin; render(); } catch (er) { flash(document.getElementById('m'), er.message); } };
  }).catch(er => { document.getElementById('s2').innerHTML = `<div class="msg err">${esc(er.message)}</div>`; });
}

/* ----- coque de l'application : onglets en haut (ordinateur) et barre d'icônes en bas (mobile) ----- */
const GROUPS = [
  { id: 'home', label: 'Accueil', icon: 'home', pages: ['dashboard'] },
  { id: 'members', label: 'Membres', icon: 'users', pages: ['members'] },
  { id: 'moderation', label: 'Modération', icon: 'flag', pages: ['verifications', 'reports', 'support'] },
  { id: 'finance', label: 'Finances', icon: 'cash', pages: ['payments'] },
  { id: 'admin', label: 'Gestion', icon: 'cog', pages: ['team', 'audit', 'settings', 'security'] },
];
const groupsFor = () => GROUPS.map(g => ({ ...g, pages: g.pages.filter(p => can(PERM_OF[p])) })).filter(g => g.pages.length);
const groupOf = tab => GROUPS.find(g => g.pages.includes(tab));
const badgeOf = key => ({ verifications: state.counters.verifications, reports: state.counters.reports, support: state.counters.support, moderation: state.counters.verifications + state.counters.reports + state.counters.support }[key] || 0);
function paintBadges() {
  document.querySelectorAll('[data-badge]').forEach(e => { const n = badgeOf(e.dataset.badge); e.textContent = n > 99 ? '99+' : n; e.hidden = !n; });
  const total = badgeOf('moderation'); document.querySelectorAll('.tb-bell .dot').forEach(d => d.hidden = !total);
}
function render() {
  if (!state.admin) { stopLive(); return loginView(); }
  if (state.admin.need?.length) { stopLive(); return securitySteps(); }
  const a = state.admin, groups = groupsFor();
  if (!groups.some(g => g.pages.includes(state.tab))) state.tab = groups[0].pages[0];
  const cur = groupOf(state.tab), curVisible = groups.find(g => g.id === cur.id), ini = initials(a.name);
  const groupBtn = (g, cls) => `<button class="${cls}${g.id === cur.id ? ' on' : ''}" data-grp="${g.id}" aria-label="${g.label}" ${g.id === cur.id ? 'aria-current="page"' : ''}>${svgI(g.icon)}<span>${g.label}</span>${g.id === 'moderation' ? '<em data-badge="moderation" hidden></em>' : ''}</button>`;
  const sub = curVisible.pages.length > 1 ? `<nav class="sub-a" aria-label="Sous-pages">${curVisible.pages.map(p => `<button class="${p === state.tab ? 'on' : ''}" data-k="${p}">${esc(PAGES[p][0])}${['verifications', 'reports', 'support'].includes(p) ? `<em data-badge="${p}" hidden></em>` : ''}</button>`).join('')}</nav>` : '';
  $app.innerHTML = `<div class="shell-a">
    <header class="tb-a"><div class="tb-a-in"><button class="brand-a" data-grp="home" aria-label="Accueil"><img src="/logo.svg" alt=""><span><b>LoveLink</b><small>Admin</small></span></button>
      <nav class="tabs-a" id="nav" aria-label="Navigation principale">${groups.map(g => groupBtn(g, 'tab-a')).join('')}</nav>
      <label class="tb-search">${svgI('search')}<input id="gs" type="search" placeholder="Rechercher un membre…  (Ctrl+K)" autocomplete="off" aria-label="Recherche"></label>
      <button class="tb-bell" id="bell" aria-label="Notifications">${svgI('bell')}<i class="dot" hidden></i></button>
      <button class="tb-user" id="um" aria-label="Mon compte"><span class="avatar">${esc(ini)}</span><span class="tb-who"><b>${esc(a.name)}</b><small>${esc(a.role_label)}</small></span></button></div>${sub}</header>
    <div class="content"><header class="page-header" id="hdr"></header><div id="view" style="display:flex;flex-direction:column;gap:1.1rem"></div></div>
    <nav class="bottom-a" aria-label="Navigation mobile">${groups.map(g => groupBtn(g, 'bt-a')).join('')}</nav></div>`;
  const goGroup = id => { const g = groups.find(x => x.id === id); go(g.pages.includes(state.tab) ? state.tab : g.pages[0]); };
  document.querySelectorAll('[data-grp]').forEach(b => b.onclick = () => goGroup(b.dataset.grp));
  document.querySelectorAll('.sub-a [data-k]').forEach(b => b.onclick = () => go(b.dataset.k));
  const popBtn = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = e => { e.stopPropagation(); fn(); }; };
  popBtn('bell', () => popover('bell')); popBtn('um', () => popover('user'));
  const gs = document.getElementById('gs');
  gs.onkeydown = e => { if (e.key !== 'Enter') return; const q = gs.value.trim(); if (!q) return; const n = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const page = Object.keys(PAGES).filter(k => can(PERM_OF[k])).find(k => PAGES[k][0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(n));
    if (page && q.length > 2) { gs.value = ''; return go(page); }
    if (can('members')) { mp.q = q; mp.filter = 'all'; mp.page = 1; gs.value = ''; return go('members'); } gs.placeholder = 'Aucun résultat'; };
  document.addEventListener('keydown', window.__ctrlK ||= e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('gs')?.focus(); } });
  const [title, subtitle, fn] = PAGES[state.tab], hdr = document.getElementById('hdr');
  if (state.tab === 'dashboard') { hdr.className = 'page-header welcome'; hdr.innerHTML = `<div><small>Bienvenue ${esc(a.name.split(' ')[0])}</small><h1>LoveLink Manager</h1><p>Suivez vos membres, vos revenus et la modération en temps réel.</p></div>`; }
  else { hdr.className = 'page-header'; hdr.innerHTML = `<div><small>${esc(cur.label)}</small><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>`; }
  const v = document.getElementById('view'); state.refresh = null;
  v.innerHTML = '<div class="panel"><span class="muted">Chargement…</span></div>';
  paintBadges(); window.scrollTo(0, 0);
  Promise.resolve(fn(v)).catch(e => { v.innerHTML = `<div class="msg err">${esc(e.message)}</div>`; });
  refreshCounters(); startLive();
}

/* ----- cloche et menu utilisateur ----- */
let popEl = null;
function closePop() { popEl?.remove(); popEl = null; }
function popover(kind) {
  const was = popEl?.dataset.k; closePop(); if (was === kind) return;
  popEl = document.createElement('div'); popEl.className = 'pop'; popEl.dataset.k = kind; popEl.addEventListener('click', e => e.stopPropagation());
  if (kind === 'user') popEl.innerHTML = `<h4>${esc(state.admin.name)}</h4><button class="row" data-g="security">${svgI('lock')}Mon compte et sécurité</button><button class="row" id="po">${svgI('user')}Se déconnecter</button>`;
  else { const c = state.counters; popEl.innerHTML = `<h4>À traiter</h4>${[['verifications', 'Vérifications', c.verifications], ['reports', 'Signalements', c.reports], ['support', 'Messages du support', c.support]].filter(x => can(x[0])).map(x => `<a href="#${x[0]}" data-g="${x[0]}">${x[1]}${x[2] ? `<em>${x[2]}</em>` : ' <span class="muted small">rien</span>'}</a>`).join('')}<h4>Alertes en direct</h4><label><input type="checkbox" id="snd" ${sound.on() ? 'checked' : ''} style="width:auto"> Son à chaque événement</label><button class="row" id="snt">Tester le son</button>`; }
  document.querySelector('.shell-a').appendChild(popEl);
  popEl.querySelectorAll('[data-g]').forEach(b => b.onclick = e => { e.preventDefault(); closePop(); go(b.dataset.g); });
  popEl.querySelector('#po')?.addEventListener('click', async () => { try { await api('POST', '/api/admin/logout'); } catch {} stopLive(); closePop(); state.admin = null; render(); });
  popEl.querySelector('#snd')?.addEventListener('change', e => sound.set(e.target.checked)); popEl.querySelector('#snt')?.addEventListener('click', () => sound.play());
}
document.addEventListener('click', closePop);

/* ----- temps réel ----- */
const sound = { on() { try { return localStorage.getItem('ll-admin-son') !== '0'; } catch { return true; } }, set(v) { try { localStorage.setItem('ll-admin-son', v ? '1' : '0'); } catch {} },
  play() { try { const C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(880, c.currentTime); o.frequency.setValueAtTime(1175, c.currentTime + .12); g.gain.setValueAtTime(.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(.25, c.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + .4); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + .42); } catch {} } };
async function refreshCounters() {
  try { state.counters = await api('GET', '/api/admin/counters'); if (state.admin) paintBadges(); } catch {}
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
