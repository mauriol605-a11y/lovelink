/* Outils communs : appels API, mise en forme, icônes, fenêtres, graphiques */
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => new Intl.NumberFormat('fr-FR').format(n ?? 0);
const fcfa = n => nf(n).replace(/ /g, ' ') + ' FCFA';
const TZ = 'Africa/Porto-Novo';
const fmtDate = ms => ms ? new Date(ms).toLocaleDateString('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
const fmtDateTime = ms => ms ? new Date(ms).toLocaleString('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const ago = ms => { if (!ms) return 'jamais'; const s = Math.round((Date.now() - ms) / 1000); if (s < 90) return 'à l’instant'; if (s < 3600) return `il y a ${Math.round(s / 60)} min`; if (s < 86400) return `il y a ${Math.round(s / 3600)} h`; if (s < 86400 * 30) return `il y a ${Math.round(s / 86400)} j`; return fmtDate(ms); };
const initials = n => String(n || '?').split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || '').join('');
const pctTxt = p => p === null || p === undefined ? '' : (p > 0 ? '+' : p < 0 ? '−' : '') + String(Math.abs(p)).replace('.', ',') + ' %';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

class ApiError extends Error { constructor(msg, status, data) { super(msg); this.status = status; this.data = data; } }
let onUnauthorized = () => {};
const api = async (method, url, body) => {
  let r;
  try { r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' }); }
  catch { throw new ApiError('Impossible de joindre le serveur. Vérifiez la connexion.', 0, {}); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && !url.includes('/login') && !url.includes('/setup')) onUnauthorized();
    throw new ApiError(d.error || 'Une erreur est survenue.', r.status, d);
  }
  return d;
};
async function download(url, name) { // fichiers (CSV) : on passe par fetch pour garder le cookie et afficher les erreurs proprement
  const r = await fetch(url, { credentials: 'same-origin' });
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || 'Export impossible.'); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

const NI = {
  home: '<path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10"/>', users: '<circle cx="9" cy="8" r="3"/><path d="M3 19c.6-3.200 3-5 6-5s5.400 1.800 6 5M16 5.500a3 3 0 0 1 0 5.500M18 14.500c1.700.7 2.700 2.200 3 4.500"/>',
  badge: '<path d="M12 2l2.400 2 3.100-.4 1 3 2.700 1.600-.9 3 .9 3-2.700 1.600-1 3-3.100-.4L12 22l-2.400-2-3.100.4-1-3L2.800 15.800l.9-3-.9-3L5.500 8.200l1-3 3.100.4zM8.500 12l2.500 2.500 4.500-5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', chat: '<path d="M4 5h16a1 1 0 011 1v10a1 1 0 01-1 1H10l-5 4v-4H4a1 1 0 01-1-1V6a1 1 0 011-1z"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.600"/>', shield: '<path d="M12 2.500 19 5.500v6c0 5-3.500 9.500-7 10.500-3.500-1-7-5.500-7-10.500v-6L12 2.500Z"/><path d="m9 12 2 2 4-4.500"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900l2.100 2.100M17 17l2.100 2.100M4.900 19.100L7 17M17 7l2.100-2.100"/>',
  lock: '<rect x="4.500" y="10.500" width="15" height="9.500" rx="2.200"/><path d="M7.500 10.500V7.800a4.500 4.500 0 0 1 9 0v2.700"/>', search: '<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.200-4.200"/>',
  bell: '<path d="M6 17h12l-1.600-2.400V10a4.400 4.400 0 0 0-8.800 0v4.600L6 17zM10 20a2 2 0 0 0 4 0"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  heart: '<path d="M12 21s-8-5-8-11a4.500 4.500 0 018-2.800A4.500 4.500 0 0120 10c0 6-8 11-8 11z"/>', star: '<path d="M12 3l2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>', bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  pin: '<path d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>', user: '<circle cx="12" cy="8" r="3.600"/><path d="M4.500 20c.8-4 3.800-6 7.500-6s6.700 2 7.500 6"/>',
};
const svgI = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${NI[n] || ''}</svg>`;

function toast(text, ms = 6000) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(text)}</span><button type="button" aria-label="Fermer">×</button>`;
  t.querySelector('button').onclick = () => t.remove(); document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function modal(html, cls = '') {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true"><button class="modal-x" aria-label="Fermer" type="button">×</button>${html}</div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  bg.querySelector('.modal-x').onclick = close; document.addEventListener('keydown', onKey); document.body.appendChild(bg);
  return { root: bg.querySelector('.modal'), close };
}
const flash = (el, text, ok) => { el.innerHTML = text ? `<div class="msg ${ok ? 'ok' : 'err'}" role="${ok ? 'status' : 'alert'}">${esc(text)}</div>` : ''; };
const confirmBox = (title, text, label = 'Confirmer', danger = false) => new Promise(res => {
  const m = modal(`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="actions" style="margin-top:1rem;justify-content:flex-end"><button class="btn ghost" data-n type="button">Annuler</button><button class="btn ${danger ? 'danger' : ''}" data-y type="button">${esc(label)}</button></div>`, 'narrow');
  m.root.querySelector('[data-n]').onclick = () => { m.close(); res(false); }; m.root.querySelector('[data-y]').onclick = () => { m.close(); res(true); };
});

/* ----- graphiques ----- */
const axisFmt = v => v >= 1e6 ? (Math.round(v / 1e5) / 10).toString().replace('.', ',') + ' M' : v >= 1e3 ? Math.round(v / 1e3) + ' k' : String(Math.round(v));
function barChart(series, { color = '#7A3F95', fmt = nf, W = 640, H = 200 } = {}) {
  const mx = Math.max(1, ...series.map(p => p.v)), pad = 28, bw = (W - pad * 2) / series.length;
  const bars = series.map((p, i) => { const h = Math.max(p.v ? 3 : 0, (p.v / mx) * (H - 50)), x = pad + i * bw + bw * .15, y = H - 24 - h;
    return `<g><title>${esc(p.d.split('-').reverse().join('/'))} : ${esc(fmt(p.v))}</title><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${color}" opacity="${p.v ? .9 : .25}"/>
      ${i % 2 === 0 || series.length < 9 ? `<text x="${(x + bw * .35).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#7D6B78">${p.d.slice(8)}/${p.d.slice(5, 7)}</text>` : ''}</g>`; }).join('');
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Histogramme"><line x1="${pad}" x2="${W - pad}" y1="${H - 24}" y2="${H - 24}" stroke="#E8DBC8"/><text x="${pad}" y="14" font-size="10" fill="#7D6B78">max ${esc(axisFmt(mx))}</text>${bars}</svg></div>`;
}
function lineChart(lines, { W = 640, H = 200 } = {}) { // lines : [{name,color,pts:[{d,v}]}]
  const all = lines.flatMap(l => l.pts.map(p => p.v)), mx = Math.max(1, ...all), pad = 28, n = lines[0].pts.length;
  const X = i => pad + (i * (W - pad * 2)) / Math.max(1, n - 1), Y = v => H - 24 - (v / mx) * (H - 50);
  const paths = lines.map(l => `<path d="${l.pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join('')}" fill="none" stroke="${l.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>${l.pts.map((p, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="3" fill="${l.color}"><title>${esc(l.name)} · ${p.d.split('-').reverse().join('/')} : ${nf(p.v)}</title></circle>`).join('')}`).join('');
  const lab = lines[0].pts.map((p, i) => i % 2 === 0 ? `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#7D6B78">${p.d.slice(8)}/${p.d.slice(5, 7)}</text>` : '').join('');
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbes"><line x1="${pad}" x2="${W - pad}" y1="${H - 24}" y2="${H - 24}" stroke="#E8DBC8"/><text x="${pad}" y="14" font-size="10" fill="#7D6B78">max ${esc(axisFmt(mx))}</text>${paths}${lab}</svg></div>
    <div class="legend">${lines.map(l => `<span><i style="background:${l.color}"></i>${esc(l.name)}</span>`).join('')}</div>`;
}
const COLORS = ['#7A3F95', '#C8963A', '#2E7D5B', '#2A7EC8', '#C4553A', '#4B1E5E'];
const hbars = rows => { const mx = Math.max(1, ...rows.map(r => r.n)), tot = rows.reduce((a, r) => a + r.n, 0) || 1; return `<div class="hbars">${rows.map((r, i) => `<div><div class="hbar-top"><span>${esc(r.label)}</span><span>${nf(r.n)} · ${Math.round(r.n / tot * 100)} %</span></div><div class="hbar-track"><span style="width:${Math.max(2, r.n / mx * 100)}%;--c:${COLORS[i % COLORS.length]}"></span></div></div>`).join('') || '<p class="muted">Pas encore de données.</p>'}</div>`; };
const spark = arr => { const mx = Math.max(1, ...arr.map(p => p.v)); return `<span class="spark" aria-hidden="true">${arr.slice(-10).map((p, i) => `<i style="height:${Math.max(12, p.v / mx * 100)}%"></i>`).join('')}</span>`; };
const pager = (d, key) => d.pages > 1 ? `<div class="pager"><button class="btn ghost small" data-pg="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>← Précédent</button><span>Page ${d.page} sur ${d.pages} · ${nf(d.total)} résultat${d.total > 1 ? 's' : ''}</span><button class="btn ghost small" data-pg="${d.page + 1}" ${d.page >= d.pages ? 'disabled' : ''}>Suivant →</button></div>` : (d.total ? `<div class="pager"><span>${nf(d.total)} résultat${d.total > 1 ? 's' : ''}</span></div>` : '');
const stack = root => root.querySelectorAll('table:not(.stack)').forEach(t => { const heads = [...t.querySelectorAll('thead th')].map(h => h.textContent.trim()); t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, j) => td.setAttribute('data-label', heads[j] || ''))); t.classList.add('stack'); });
const memberAvatar = m => `<span class="avatar" style="${m.photo ? `background-image:url('${esc(m.photo)}')` : ''}">${m.photo ? '' : esc(initials(m.pseudo))}</span>`;
