/* Pages de l'espace administrateur */
const kc = (ico, tone, label, value, unit, foot = '', sp = '') => `<div class="kc"><span class="kc-ico t-${tone}">${svgI(ico)}</span><div class="kc-body"><span class="kc-label">${label}</span><span class="kc-value">${value}${unit ? ` <small>${unit}</small>` : ''}</span><span class="kc-foot">${foot}${sp}</span></div></div>`;
const trendB = p => p === null || p === undefined ? '' : `<span class="trend${p < 0 ? ' down' : ''}">${p < 0 ? '▼' : '▲'} ${pctTxt(p)}</span>`;
const PRODUCT_LABEL = { boost: 'Boost 24 h', coeurs: '5 coups de cœur', weekend: 'Pass Week-end', diaspora: 'Pass Diaspora', verif: 'Badge vérifié' };
const STATUS_PAY = { paid: ['Payé', 'ok'], pending: ['En attente', 'gold'], failed: ['Échoué', 'bad'], refunded: ['Remboursé', 'info'] };
const emptyBox = (t, s) => `<div class="empty"><b>${esc(t)}</b>${esc(s || '')}</div>`;

/* ===== Tableau de bord ===== */
async function dashboardPage(v) {
  const d = await api('GET', '/api/admin/dashboard'), m = d.members, r = d.revenue;
  const q = d.queues;
  const queues = [['verifications', 'Vérifications à traiter', q.verifications, 'verifications', 'badge'], ['reports', 'Signalements ouverts', q.reports, 'reports', 'flag'], ['support', 'Messages du support', q.support, 'support', 'chat']]
    .filter(x => can(x[3])).map(x => `<button class="queue ${x[2] ? 'alert' : ''}" data-go="${x[3]}"><span class="kc-ico t-${x[2] ? 'red' : 'green'}" style="width:2.4rem;height:2.4rem">${svgI(x[4])}</span><b>${nf(x[2])}</b><span>${x[1]}</span></button>`).join('');
  let html = queues ? `<div class="g-kpi">${queues}</div>` : '';
  if (m) {
    html += `<div class="g-kpi">
      ${kc('users', 'plum', 'Membres inscrits', nf(m.total), '', `${nf(m.profile_done)} profils complétés`)}
      ${kc('trend', 'violet', 'Nouveaux aujourd’hui', nf(m.new_today), '', `${trendB(m.trend_day)} vs hier · ${nf(m.new_week)} cette semaine`, spark(m.signups))}
      ${kc('clock', 'blue', 'Actifs sur 24 h', nf(m.active_24h), '', `${nf(m.online)} en ligne maintenant`)}
      ${kc('star', 'gold', 'Premium & essai', nf(m.premium + m.on_trial), '', `${nf(m.premium)} payants · ${nf(m.on_trial)} en essai`)}
      ${kc('badge', 'green', 'Profils vérifiés', nf(m.verified), '', `${nf(m.suspended)} suspendu${m.suspended > 1 ? 's' : ''}`)}
      ${kc('heart', 'red', 'Matchs', nf(m.total_matches), '', 'depuis le début')}
    </div>`;
  }
  if (r) html += `<div class="g-kpi">
      ${kc('cash', 'green', 'Revenus aujourd’hui', fcfa(r.day), '', trendB(r.trend_day) + ' vs hier')}
      ${kc('cash', 'gold', 'Revenus du mois', fcfa(r.month), '', `${trendB(r.trend_month)} vs mois dernier · ${nf(r.n_month)} achats`, spark(r.series))}
      ${kc('cash', 'plum', 'Revenus de l’année', fcfa(r.year), '', `Total depuis le début : ${fcfa(r.all)}`)}
    </div>`;
  if (m) html += `<div class="grid g2">
      <section class="panel"><div class="panel-head"><h2>Inscriptions (14 jours)</h2></div>${barChart(m.signups)}</section>
      <section class="panel"><div class="panel-head"><h2>Activité (14 jours)</h2></div>${lineChart([{ name: 'Likes', color: '#C4553A', pts: m.likes }, { name: 'Messages', color: '#2A7EC8', pts: m.messages }])}</section></div>`;
  if (r) html += `<div class="grid g2"><section class="panel"><div class="panel-head"><h2>Revenus (14 jours)</h2></div>${barChart(r.series, { color: '#2E7D5B', fmt: fcfa })}</section>
      <section class="panel"><div class="panel-head"><h2>Ventes du mois par produit</h2></div>${r.by_product.length ? hbars(r.by_product.map(p => ({ label: PRODUCT_LABEL[p.product] || p.product, n: p.amount }))) : emptyBox('Aucun achat ce mois-ci')}</section></div>`;
  if (m) html += `<div class="grid g3">
      <section class="panel"><div class="panel-head"><h2>Villes</h2></div>${hbars(m.cities.slice(0, 6))}</section>
      <section class="panel"><div class="panel-head"><h2>Âges</h2></div>${hbars(m.ages)}<div class="panel-head" style="margin-top:1rem"><h2>Genres</h2></div>${hbars(m.genders.map(g => ({ ...g, label: { homme: 'Hommes', femme: 'Femmes', autre: 'Autres' }[g.label] || g.label })))}</section>
      <section class="panel"><div class="panel-head"><h2>Parcours des membres</h2></div><div class="funnel">${[['Inscrits', m.funnel.registered], ['Profil complété', m.funnel.profile_done], ['Ont liké quelqu’un', m.funnel.swiped], ['Ont acheté', m.funnel.purchased]].map(([l, n]) => `<div><span style="width:${Math.max(18, n / Math.max(1, m.funnel.registered) * 100)}%">${l} · ${nf(n)}</span><small>${Math.round(n / Math.max(1, m.funnel.registered) * 100)} %</small></div>`).join('')}</div></section></div>
    <div class="grid g2"><section class="panel"><div class="panel-head"><h2>Dernières inscriptions</h2><span class="sp"></span>${can('members') ? '<button class="btn ghost small" data-go="members">Tous les membres</button>' : ''}</div>
      <div class="table-wrap"><table><thead><tr><th>Membre</th><th>Ville</th><th>Inscrit</th></tr></thead><tbody>${m.recent.map(u => `<tr class="click" data-member="${u.id}"><td><div class="who">${memberAvatar(u)}<div><b>${esc(u.pseudo)}</b><small>${esc(u.nom)}</small></div></div></td><td>${esc(u.ville || '—')}${u.profile_done ? '' : ' <span class="badge">profil incomplet</span>'}</td><td>${ago(u.created_at)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Aucune inscription.</td></tr>'}</tbody></table></div></section>
      ${r ? `<section class="panel"><div class="panel-head"><h2>Derniers paiements</h2><span class="sp"></span><button class="btn ghost small" data-go="payments">Tous les paiements</button></div>
      <div class="table-wrap"><table><thead><tr><th>Membre</th><th>Produit</th><th class="n">Montant</th><th>Quand</th></tr></thead><tbody>${r.recent.map(o => `<tr><td>${esc(o.who)}</td><td>${esc(PRODUCT_LABEL[o.product] || o.product)}</td><td class="n">${fcfa(o.amount)}</td><td>${ago(o.paid_at)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucun paiement.</td></tr>'}</tbody></table></div></section>` : ''}</div>`;
  try { const h = await api('GET', '/api/admin/health');
    html += `<section class="panel"><div class="panel-head"><h2>État du système</h2></div><div class="health grid g3" style="gap:.4rem 2rem">
      <div><span>Base de données</span><b>${h.database.ok ? `<span class="badge ok">En ligne · ${h.database.ms} ms</span>` : '<span class="badge bad">Hors ligne</span>'}</b></div>
      <div><span>Photos</span><b>${esc(h.photos)}</b></div><div><span>Paiements FedaPay</span><b>${h.payments ? '<span class="badge ok">Actifs</span>' : '<span class="badge gold">Non configurés</span>'}</b></div>
      <div><span>E-mails</span><b>${h.emails ? '<span class="badge ok">Actifs</span>' : '<span class="badge gold">Non configurés</span>'}</b></div>
      <div><span>Serveur actif depuis</span><b>${h.uptime_s > 3600 ? Math.round(h.uptime_s / 3600) + ' h' : Math.round(h.uptime_s / 60) + ' min'}</b></div><div><span>Mémoire · Node</span><b>${h.memory_mb} Mo · ${esc(h.node)}</b></div></div></section>`; } catch {}
  v.innerHTML = html;
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  v.querySelectorAll('[data-member]').forEach(b => b.onclick = () => memberModal(b.dataset.member, () => state.refresh?.()));
  stack(v);
}

/* ===== Membres ===== */
const mp = { q: '', filter: 'all', sort: 'recent', page: 1 };
const FILTERS = [['all', 'Tous'], ['trial', 'En essai'], ['premium', 'Premium'], ['verified', 'Vérifiés'], ['reported', 'Signalés'], ['suspended', 'Suspendus'], ['incomplete', 'Profil incomplet']];
async function membersPage(v) {
  v.innerHTML = `<section class="panel"><div class="toolbar"><input type="search" id="mq" placeholder="Rechercher : nom, e-mail, ville, identifiant…" value="${esc(mp.q)}" aria-label="Rechercher un membre">
    <select id="ms" aria-label="Trier"><option value="recent">Plus récents</option><option value="active">Dernière activité</option><option value="name">Prénom A→Z</option></select></div>
    <div class="chips" id="mf" style="margin-bottom:.9rem">${FILTERS.map(([k, l]) => `<button class="chip ${mp.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div><div id="ml"><span class="muted">Chargement…</span></div></section>`;
  const sel = v.querySelector('#ms'); sel.value = mp.sort;
  const load = async () => {
    const d = await api('GET', '/api/admin/members?' + new URLSearchParams({ q: mp.q, filter: mp.filter, sort: mp.sort, page: mp.page }));
    v.querySelector('#ml').innerHTML = d.items.length ? `<div class="table-wrap"><table><thead><tr><th>Membre</th><th>Ville</th><th>Âge</th><th>Inscrit</th><th>Activité</th><th>Statut</th></tr></thead><tbody>${d.items.map(u => `<tr class="click" data-id="${u.id}"><td><div class="who">${memberAvatar(u)}<div><b>${esc(u.pseudo)} ${u.verified ? '<span class="badge gold">✔ vérifié</span>' : ''}</b><small>${esc(u.email)}</small></div></div></td><td>${esc(u.ville || '—')}</td><td>${u.age ?? '—'}</td><td>${fmtDate(u.created_at)}</td><td>${ago(u.last_seen)}</td>
      <td>${u.suspended ? '<span class="badge bad">Suspendu</span> ' : ''}${u.reports ? `<span class="badge bad">${u.reports} signalement${u.reports > 1 ? 's' : ''}</span> ` : ''}${u.premium ? '<span class="badge ok">Premium</span>' : ''}${u.profile_done ? '' : ' <span class="badge">incomplet</span>'}</td></tr>`).join('')}</tbody></table></div>${pager(d)}` : emptyBox('Aucun membre trouvé', 'Essayez un autre filtre ou une autre recherche.');
    v.querySelectorAll('[data-id]').forEach(r => r.onclick = () => memberModal(r.dataset.id, load));
    v.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { mp.page = +b.dataset.pg; load(); });
    stack(v);
  };
  state.refresh = load; load().catch(e => v.querySelector('#ml').innerHTML = `<div class="msg err">${esc(e.message)}</div>`);
  v.querySelector('#mq').oninput = debounce(e => { mp.q = e.target.value.trim(); mp.page = 1; load(); });
  sel.onchange = () => { mp.sort = sel.value; mp.page = 1; load(); };
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { mp.filter = b.dataset.f; mp.page = 1; v.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b)); load(); });
}

async function memberModal(id, onChange) {
  let d; try { d = await api('GET', '/api/admin/members/' + id); } catch (e) { return toast(e.message); }
  const u = d.member, s = d.stats, isAdmin = state.admin.role === 'admin';
  const now = Date.now();
  const m = modal(`<div class="who" style="gap:1rem;margin-bottom:1rem">${memberAvatar(u).replace('class="avatar"', 'class="avatar" style="width:4rem;height:4rem;font-size:1.2rem;' + (u.photo ? `background-image:url('${esc(u.photo)}')` : '') + '"')}<div><h2 style="margin:0;padding:0">${esc(u.pseudo)}${u.verified ? ' <span class="badge gold">✔ vérifié</span>' : ''}</h2><small class="muted">${esc(u.nom)} · ${esc(u.email)}</small><div style="margin-top:.3rem">${u.suspension ? '<span class="badge bad">Suspendu</span> ' : ''}${u.premium ? '<span class="badge ok">Premium / essai</span> ' : ''}${u.profile_done ? '' : '<span class="badge">profil incomplet</span>'}</div></div></div>
    ${u.suspension ? `<div class="msg err">Suspendu${u.suspension.until ? ' jusqu’au ' + fmtDate(u.suspension.until) : ' (sans limite de durée)'} — motif : ${esc(u.suspension.reason)}</div>` : ''}
    <div class="actions" style="margin-bottom:1rem">
      ${u.suspension ? '<button class="btn ghost" data-a="unsuspend">Réactiver le compte</button>' : '<button class="btn danger ghost" data-a="suspend">Suspendre</button>'}
      <button class="btn gold" data-a="gift">Offrir Premium / cœurs</button>
      <button class="btn ghost" data-a="verified">${u.verified ? 'Retirer le badge' : 'Donner le badge vérifié'}</button>
      <button class="btn ghost" data-a="reset">Lien de nouveau mot de passe</button>
      ${isAdmin ? '<button class="btn danger" data-a="delete">Supprimer le compte</button>' : ''}</div>
    <div class="grid g2">
      <div><h3 style="margin:.2rem 0 .4rem">Profil</h3>
        <div class="kv"><span>Âge · genre</span><b>${u.age ?? '—'} ans · ${esc(u.genre || '—')}</b></div><div class="kv"><span>Ville</span><b>${esc([u.quartier, u.ville].filter(Boolean).join(', ') || '—')}</b></div>
        <div class="kv"><span>Recherche</span><b>${esc(u.cherche)} · ${esc(u.envie)}</b></div><div class="kv"><span>Inscrit le</span><b>${fmtDateTime(u.created_at)}</b></div><div class="kv"><span>Dernière activité</span><b>${ago(u.last_seen)}</b></div>
        ${u.bio ? `<p class="small" style="margin:.6rem 0">« ${esc(u.bio)} »</p>` : ''}${u.interests.length ? `<div class="chips">${u.interests.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>` : ''}
        <h3 style="margin:1rem 0 .4rem">Photos (${u.photos.length})</h3>${u.photos.length ? `<div class="photos">${u.photos.map(p => `<figure><img src="${esc(p.url)}" alt="" loading="lazy"><button data-photo="${p.id}" title="Supprimer cette photo" type="button">×</button></figure>`).join('')}</div>` : '<p class="muted small">Aucune photo.</p>'}</div>
      <div><h3 style="margin:.2rem 0 .4rem">Activité</h3>
        <div class="kv"><span>Likes envoyés / reçus</span><b>${nf(s.likes_out)} / ${nf(s.likes_in)}</b></div><div class="kv"><span>Coups de cœur reçus</span><b>${nf(s.hearts_in)}</b></div>
        <div class="kv"><span>Messages envoyés / reçus</span><b>${nf(s.messages_out)} / ${nf(s.messages_in)}</b></div><div class="kv"><span>Blocages faits / subis</span><b>${s.blocks_out} / ${s.blocks_in}</b></div>
        <div class="kv"><span>Signalements reçus / faits</span><b>${s.reports_in} / ${s.reports_out}</b></div>
        <h3 style="margin:1rem 0 .4rem">Abonnement</h3>
        <div class="kv"><span>Essai gratuit jusqu’au</span><b>${fmtDate(u.trial_ends)}</b></div><div class="kv"><span>Premium payé jusqu’au</span><b>${u.premium_until && u.premium_until > now ? fmtDate(u.premium_until) : '—'}</b></div>
        <div class="kv"><span>Coups de cœur</span><b>${u.hearts}</b></div><div class="kv"><span>Boost</span><b>${u.boost_until && u.boost_until > now ? 'jusqu’au ' + fmtDateTime(u.boost_until) : '—'}</b></div>
        <div class="kv"><span>Badge vérifié</span><b>${{ approved: 'Obtenu', pending: 'En cours d’examen', rejected: 'Refusé', none: u.verify_paid ? 'Payé, pièces non envoyées' : 'Non demandé' }[u.verification] || '—'}</b></div>
        <div class="kv"><span>Code de parrainage</span><b>${esc(u.ref_code || '—')} · ${u.referral_count} parrainé${u.referral_count > 1 ? 's' : ''}</b></div>${u.referred_by ? `<div class="kv"><span>Parrainé par</span><b>${esc(u.referred_by.pseudo)}</b></div>` : ''}</div></div>
    ${d.reports.length ? `<h3 style="margin:1rem 0 .4rem">Signalements reçus</h3>${d.reports.map(r => `<div class="kv"><span>${fmtDate(r.at)} · ${r.status === 'closed' ? 'classé' : 'ouvert'}</span><b>${esc(r.reason)}</b></div>`).join('')}` : ''}
    ${d.orders.length ? `<h3 style="margin:1rem 0 .4rem">Achats</h3><div class="table-wrap"><table><thead><tr><th>Date</th><th>Produit</th><th class="n">Montant</th><th>Statut</th></tr></thead><tbody>${d.orders.map(o => `<tr><td>${fmtDate(o.at)}</td><td>${esc(o.label)}</td><td class="n">${fcfa(o.amount)}</td><td><span class="badge ${(STATUS_PAY[o.status] || [])[1] || ''}">${(STATUS_PAY[o.status] || [o.status])[0]}</span></td></tr>`).join('')}</tbody></table></div>` : ''}<div id="mm"></div>`, 'wide');
  const done = () => { m.close(); onChange?.(); };
  const act = (a, fn) => m.root.querySelector(`[data-a=${a}]`)?.addEventListener('click', fn);
  act('suspend', () => formModal('Suspendre ce membre', `<label class="field"><span>Motif (visible par le membre)</span><textarea name="reason" required minlength="3" maxlength="300"></textarea></label><label class="field"><span>Durée en jours (0 = sans limite)</span><input name="days" type="number" min="0" max="3650" value="7"></label>`, 'Suspendre', async f => { await api('POST', `/api/admin/members/${id}/suspend`, f); toast('Compte suspendu.'); done(); }, true));
  act('unsuspend', async () => { try { await api('POST', `/api/admin/members/${id}/unsuspend`); toast('Compte réactivé.'); done(); } catch (e) { toast(e.message); } });
  act('gift', () => formModal('Offrir des avantages', `<div class="row2"><label class="field"><span>Jours de Premium</span><input name="days" type="number" min="0" max="365" value="7"></label><label class="field"><span>Coups de cœur</span><input name="hearts" type="number" min="0" max="100" value="3"></label></div><label class="field"><span>Heures de boost</span><input name="boost_hours" type="number" min="0" max="72" value="0"></label><label class="field"><span>Motif (pour le journal)</span><input name="note" maxlength="120" placeholder="Ex. : geste commercial"></label>`, 'Offrir', async f => { await api('POST', `/api/admin/members/${id}/gift`, f); toast('Avantages ajoutés.'); done(); }));
  act('verified', async () => { try { await api('POST', `/api/admin/members/${id}/verified`, { value: !u.verified }); toast(u.verified ? 'Badge retiré.' : 'Badge accordé.'); done(); } catch (e) { toast(e.message); } });
  act('reset', async () => { try { const r = await api('POST', `/api/admin/members/${id}/reset-link`); const x = modal(`<h2>Lien de nouveau mot de passe</h2><p class="muted">Valable 1 heure. ${r.sent ? 'Il a aussi été envoyé par e-mail au membre.' : 'Aucun e-mail n’a été envoyé : transmettez ce lien au membre par un autre moyen.'}</p><div class="secret" style="font-size:.8rem;letter-spacing:0">${esc(r.link)}</div><div class="actions" style="margin-top:1rem"><button class="btn" id="cp" type="button">Copier le lien</button></div>`, 'narrow'); x.root.querySelector('#cp').onclick = () => navigator.clipboard?.writeText(r.link).then(() => toast('Lien copié.')); } catch (e) { toast(e.message); } });
  act('delete', () => formModal('Supprimer définitivement ce compte', `<p class="muted">Profil, photos, matchs et messages seront effacés. Les paiements restent dans l’historique comptable. Cette action est irréversible.</p><label class="field"><span>Tapez le prénom « ${esc(u.pseudo)} » pour confirmer</span><input name="confirm" required autocomplete="off"></label>`, 'Supprimer', async f => { await api('DELETE', `/api/admin/members/${id}`, f); toast('Compte supprimé.'); done(); }, true));
  m.root.querySelectorAll('[data-photo]').forEach(b => b.onclick = async () => { if (!await confirmBox('Supprimer cette photo ?', 'Elle sera retirée du profil du membre.', 'Supprimer', true)) return; try { await api('DELETE', `/api/admin/members/${id}/photos/${b.dataset.photo}`, { reason: 'modération' }); toast('Photo supprimée.'); m.close(); memberModal(id, onChange); onChange?.(); } catch (e) { toast(e.message); } });
  stack(m.root);
}
/* petite fenêtre de formulaire réutilisable */
function formModal(title, fields, label, submit, danger = false) {
  const m = modal(`<h2>${esc(title)}</h2><form novalidate>${fields}<div id="fm"></div><div class="actions" style="margin-top:.8rem;justify-content:flex-end"><button class="btn ghost" type="button" data-c>Annuler</button><button class="btn ${danger ? 'danger' : ''}" type="submit">${esc(label)}</button></div></form>`, 'narrow');
  m.root.querySelector('[data-c]').onclick = m.close;
  const form = m.root.querySelector('form');
  form.onsubmit = async e => { e.preventDefault(); const btn = form.querySelector('[type=submit]'); btn.disabled = true;
    try { await submit(Object.fromEntries(new FormData(form))); m.close(); } catch (er) { flash(m.root.querySelector('#fm'), er.message); btn.disabled = false; } };
  return m;
}

/* ===== Vérifications ===== */
async function verificationsPage(v) {
  const load = async () => {
    const d = await api('GET', '/api/admin/verifications');
    v.innerHTML = d.items.length ? `<div class="grid g2">${d.items.map(x => `<section class="panel"><div class="panel-head"><div class="who">${memberAvatar(x)}<div><b>${esc(x.pseudo)} · ${esc(x.nom)}</b><small>${x.age ?? '—'} ans · ${esc(x.ville || '—')} · demandé ${ago(x.at)}</small></div></div></div>
      <div class="row2"><figure style="margin:0"><img class="vimg" src="/api/admin/verifications/${x.id}/selfie" alt="Selfie"><figcaption class="small muted">Selfie</figcaption></figure><figure style="margin:0"><img class="vimg" src="/api/admin/verifications/${x.id}/doc" alt="Pièce d’identité"><figcaption class="small muted">Pièce d’identité</figcaption></figure></div>
      <p class="small muted" style="margin-top:.6rem">Vérifiez que le visage du selfie correspond à la pièce et à la photo du profil, et que la date de naissance donne au moins 18 ans.</p>
      <div class="actions" style="margin-top:.6rem;justify-content:flex-end"><button class="btn danger ghost" data-rej="${x.id}">Refuser</button><button class="btn" data-ok="${x.id}">Valider le badge</button></div></section>`).join('')}</div>` : `<section class="panel">${emptyBox('Aucune demande en attente', 'Les nouvelles demandes apparaîtront ici automatiquement.')}</section>`;
    v.querySelectorAll('[data-ok]').forEach(b => b.onclick = async () => { b.disabled = true; try { await api('POST', '/api/admin/verifications/' + b.dataset.ok, { decision: 'approve' }); toast('Profil vérifié.'); refreshCounters(); load(); } catch (e) { toast(e.message); b.disabled = false; } });
    v.querySelectorAll('[data-rej]').forEach(b => b.onclick = () => formModal('Refuser la demande', `<label class="field"><span>Motif (visible par le membre)</span><textarea name="note" maxlength="200">Pièces illisibles ou non conformes. Vous pouvez renvoyer vos documents.</textarea></label>`, 'Refuser', async f => { await api('POST', '/api/admin/verifications/' + b.dataset.rej, { decision: 'reject', note: f.note }); toast('Demande refusée.'); refreshCounters(); load(); }, true));
  };
  state.refresh = load; await load();
}

/* ===== Signalements ===== */
const rp = { status: 'open', page: 1 };
async function reportsPage(v) {
  v.innerHTML = `<section class="panel"><div class="chips" style="margin-bottom:.9rem">${[['open', 'Ouverts'], ['closed', 'Classés'], ['all', 'Tous']].map(([k, l]) => `<button class="chip ${rp.status === k ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}</div><div id="rl"></div></section>`;
  const load = async () => {
    const d = await api('GET', '/api/admin/reports?' + new URLSearchParams(rp));
    v.querySelector('#rl').innerHTML = d.items.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Membre signalé</th><th>Signalé par</th><th>Motif</th><th>Statut</th></tr></thead><tbody>${d.items.map(r => `<tr class="click" data-id="${r.id}"><td>${fmtDate(r.at)}</td><td><div class="who">${memberAvatar(r.to)}<div><b>${esc(r.to.pseudo)}</b>${r.against_total > 1 ? `<small style="color:var(--danger)">${r.against_total} signalements</small>` : ''}</div></div></td><td>${esc(r.from.pseudo)}</td><td>${esc(r.reason.length > 70 ? r.reason.slice(0, 70) + '…' : r.reason)}</td><td>${r.status === 'closed' ? '<span class="badge">Classé</span>' : '<span class="badge bad">Ouvert</span>'}</td></tr>`).join('')}</tbody></table></div>${pager(d)}` : emptyBox('Aucun signalement', 'Tout est calme.');
    v.querySelectorAll('[data-id]').forEach(r => r.onclick = () => reportModal(r.dataset.id, () => { refreshCounters(); load(); }));
    v.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { rp.page = +b.dataset.pg; load(); }); stack(v);
  };
  state.refresh = load; load().catch(e => v.querySelector('#rl').innerHTML = `<div class="msg err">${esc(e.message)}</div>`);
  v.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { rp.status = b.dataset.s; rp.page = 1; v.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); load(); });
}
async function reportModal(id, onChange) {
  let d; try { d = await api('GET', '/api/admin/reports/' + id); } catch (e) { return toast(e.message); }
  const r = d.report, isAdmin = state.admin.role === 'admin';
  const person = (u, role) => u ? `<div class="panel" style="box-shadow:none"><p class="small muted">${role}</p><div class="who" style="margin:.3rem 0">${memberAvatar(u)}<div><b>${esc(u.pseudo)}${u.verified ? ' ✔' : ''}</b><small>${esc(u.email)}</small></div></div><button class="btn ghost small" data-m="${u.id}">Voir la fiche</button></div>` : '<div class="panel muted">Compte supprimé</div>';
  const m = modal(`<h2>Signalement du ${fmtDate(r.at)} ${r.status === 'closed' ? '<span class="badge">Classé</span>' : '<span class="badge bad">Ouvert</span>'}</h2>
    <div class="msg err" style="background:#fbf1da;color:#6b4b0e">« ${esc(r.reason)} »</div>
    <div class="row2">${person(d.reporter, 'Signalé par')}${person(d.reported, 'Membre signalé')}</div>
    ${d.others.length ? `<p class="small muted" style="margin:.6rem 0">Autres signalements contre ce membre : ${d.others.map(o => `${fmtDate(o.at)} (« ${esc(o.reason.slice(0, 40))} »)`).join(' · ')}</p>` : ''}
    ${d.warnings.length ? `<p class="small muted">Avertissements déjà envoyés : ${d.warnings.map(w => fmtDate(w.at)).join(', ')}</p>` : ''}
    <div id="conv" style="margin:.8rem 0"><button class="btn ghost small" id="lc">Lire la conversation entre les deux membres</button><span class="small muted"> (consultation enregistrée dans le journal)</span></div>
    ${r.status === 'closed' ? `<div class="msg ok">Traité par ${esc(r.handled_by || '—')} le ${fmtDateTime(r.handled_at)} — ${esc({ close: 'classé sans suite', warn: 'avertissement envoyé', suspend: 'compte suspendu', delete: 'compte supprimé' }[r.action] || r.action || '')}${r.note ? ' · ' + esc(r.note) : ''}</div>` : `<form id="rf"><div class="row2"><label class="field"><span>Décision</span><select name="action" id="ra"><option value="close">Classer sans suite</option><option value="warn">Avertir le membre</option><option value="suspend">Suspendre le compte</option>${isAdmin ? '<option value="delete">Supprimer le compte</option>' : ''}</select></label><label class="field" id="rd" hidden><span>Durée en jours (0 = sans limite)</span><input name="days" type="number" min="0" value="7"></label></div>
      <label class="field"><span id="rnl">Note interne</span><textarea name="note" maxlength="300"></textarea></label><div id="rm"></div><div class="actions" style="justify-content:flex-end"><button class="btn" type="submit">Enregistrer la décision</button></div></form>`}`, 'wide');
  m.root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => memberModal(b.dataset.m, onChange));
  m.root.querySelector('#lc')?.addEventListener('click', async () => { try { const c = await api('GET', `/api/admin/reports/${id}?conversation=1`); m.root.querySelector('#conv').innerHTML = c.conversation.length ? `<div class="chat">${c.conversation.map(x => `<div class="bubble ${x.from === 'reported' ? 'r' : ''}"><small>${x.from === 'reported' ? 'Membre signalé' : 'Auteur du signalement'} · ${fmtDateTime(x.at)}</small>${esc(x.body)}</div>`).join('')}</div>` : '<p class="muted small">Aucun message échangé.</p>'; } catch (e) { toast(e.message); } });
  const ra = m.root.querySelector('#ra');
  if (ra) { ra.onchange = () => { m.root.querySelector('#rd').hidden = ra.value !== 'suspend'; m.root.querySelector('#rnl').textContent = { close: 'Note interne', warn: 'Message d’avertissement (envoyé au membre)', suspend: 'Motif de la suspension (visible par le membre)', delete: 'Note interne' }[ra.value]; };
    m.root.querySelector('#rf').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (f.action === 'delete' && !await confirmBox('Supprimer ce compte ?', 'Cette action est irréversible.', 'Supprimer', true)) return;
      try { await api('POST', '/api/admin/reports/' + id, f); toast('Décision enregistrée.'); m.close(); onChange?.(); } catch (er) { flash(m.root.querySelector('#rm'), er.message); } }; }
}

/* ===== Support ===== */
const sp = { status: 'new', page: 1 };
async function supportPage(v) {
  v.innerHTML = `<section class="panel"><div class="chips" style="margin-bottom:.9rem">${[['new', 'À traiter'], ['answered', 'Répondus'], ['closed', 'Fermés'], ['all', 'Tous']].map(([k, l]) => `<button class="chip ${sp.status === k ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}</div><div id="sl"></div></section>`;
  const load = async () => {
    const d = await api('GET', '/api/admin/support?' + new URLSearchParams(sp));
    v.querySelector('#sl').innerHTML = d.items.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Membre</th><th>Objet</th><th>Aperçu</th><th>Statut</th></tr></thead><tbody>${d.items.map(t => `<tr class="click" data-id="${t.id}"><td>${fmtDate(t.at)}</td><td>${esc(t.pseudo)}</td><td><b>${esc(t.subject)}</b></td><td class="muted">${esc(t.preview)}</td><td>${{ new: '<span class="badge bad">Nouveau</span>', answered: '<span class="badge ok">Répondu</span>', closed: '<span class="badge">Fermé</span>' }[t.status] || ''}</td></tr>`).join('')}</tbody></table></div>${pager(d)}` : emptyBox('Aucun message', 'Rien à traiter pour le moment.');
    v.querySelectorAll('[data-id]').forEach(r => r.onclick = () => ticketModal(r.dataset.id, () => { refreshCounters(); load(); }));
    v.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { sp.page = +b.dataset.pg; load(); }); stack(v);
  };
  state.refresh = load; load().catch(e => v.querySelector('#sl').innerHTML = `<div class="msg err">${esc(e.message)}</div>`);
  v.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sp.status = b.dataset.s; sp.page = 1; v.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); load(); });
}
async function ticketModal(id, onChange) {
  let d; try { d = await api('GET', '/api/admin/support/' + id); } catch (e) { return toast(e.message); }
  const t = d.ticket;
  const m = modal(`<h2>${esc(t.subject)}</h2><p class="small muted">${d.member ? `De <a href="#" data-m="${d.member.id}">${esc(d.member.pseudo)}</a> (${esc(d.member.email)})` : 'Compte supprimé'} · ${fmtDateTime(t.at)}</p>
    <div class="bubble" style="max-width:100%;margin:.8rem 0;white-space:pre-wrap">${esc(t.message)}</div>
    ${t.replies.map(r => `<div class="bubble r" style="max-width:100%;margin:.5rem 0;white-space:pre-wrap"><small>${esc(r.by)} · ${fmtDateTime(r.at)} · ${r.emailed ? 'envoyé par e-mail' : 'non envoyé par e-mail'}</small>${esc(r.body)}</div>`).join('')}
    <form id="tf"><label class="field"><span>Votre réponse</span><textarea name="message" required minlength="3" maxlength="4000" rows="5"></textarea></label><div id="tm"></div>
    <p class="small muted">La réponse part par e-mail si l’envoi d’e-mails est configuré ; sinon elle est seulement enregistrée ici.</p>
    <div class="actions" style="justify-content:flex-end"><button class="btn ghost" type="button" id="tc">${t.status === 'closed' ? 'Rouvrir' : 'Fermer sans répondre'}</button><button class="btn" type="submit">Envoyer la réponse</button></div></form>`, 'wide');
  m.root.querySelector('[data-m]')?.addEventListener('click', e => { e.preventDefault(); memberModal(e.target.dataset.m); });
  m.root.querySelector('#tc').onclick = async () => { try { await api('POST', `/api/admin/support/${id}/status`, { status: t.status === 'closed' ? 'new' : 'closed' }); m.close(); onChange?.(); } catch (e) { toast(e.message); } };
  m.root.querySelector('#tf').onsubmit = async e => { e.preventDefault(); try { const r = await api('POST', `/api/admin/support/${id}/reply`, Object.fromEntries(new FormData(e.target))); toast(r.emailed ? 'Réponse envoyée par e-mail.' : 'Réponse enregistrée (e-mail non configuré).'); m.close(); onChange?.(); } catch (er) { flash(m.root.querySelector('#tm'), er.message); } };
}

/* ===== Paiements ===== */
const pp = { from: '', to: '', product: '', status: '', q: '', page: 1 };
async function paymentsPage(v) {
  v.innerHTML = `<section class="panel"><div class="toolbar"><input type="search" id="pq" placeholder="Référence, membre, e-mail…" value="${esc(pp.q)}"><label class="small muted">Du <input type="date" id="pf" value="${pp.from}"></label><label class="small muted">au <input type="date" id="pt" value="${pp.to}"></label>
    <select id="pr"><option value="">Tous les produits</option>${Object.entries(PRODUCT_LABEL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><select id="ps"><option value="">Tous les statuts</option><option value="paid">Payés</option><option value="pending">En attente</option><option value="failed">Échoués</option><option value="refunded">Remboursés</option></select>
    <span class="sp" style="flex:1"></span><button class="btn gold" id="px">Exporter en CSV</button></div><div id="psum"></div><div id="pl"><span class="muted">Chargement…</span></div></section>`;
  v.querySelector('#pr').value = pp.product; v.querySelector('#ps').value = pp.status;
  const load = async () => {
    const d = await api('GET', '/api/admin/payments?' + new URLSearchParams(pp));
    v.querySelector('#psum').innerHTML = `<div class="msg ok" style="background:#f4ecfa;color:var(--plum)">${nf(d.paid_count)} paiement${d.paid_count > 1 ? 's' : ''} réglé${d.paid_count > 1 ? 's' : ''} sur cette sélection : <b>${fcfa(d.paid_amount)}</b></div>`;
    const can2 = state.admin.role !== 'moderateur';
    v.querySelector('#pl').innerHTML = d.items.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Référence</th><th>Membre</th><th>Produit</th><th class="n">Montant</th><th>Statut</th><th></th></tr></thead><tbody>${d.items.map(o => { const st = STATUS_PAY[o.status] || [o.status, '']; return `<tr><td>${fmtDateTime(o.at)}</td><td><code>${esc(o.reference)}</code></td><td>${o.member ? esc(o.member.pseudo) + `<br><small class="muted">${esc(o.member.email)}</small>` : '—'}</td><td>${esc(o.label)}</td><td class="n">${fcfa(o.amount)}</td><td><span class="badge ${st[1]}">${st[0]}</span>${o.refund_note ? `<br><small class="muted">${esc(o.refund_note)}</small>` : ''}</td>
      <td class="n">${o.fedapay_id && o.status !== 'paid' && o.status !== 'refunded' ? `<button class="btn ghost small" data-re="${o.id}">Revérifier</button>` : ''} ${o.status === 'paid' && can2 ? `<button class="btn ghost small danger" data-rf="${o.id}">Remboursé</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>${pager(d)}` : emptyBox('Aucun paiement', 'Aucun achat ne correspond à ces filtres.');
    v.querySelectorAll('[data-re]').forEach(b => b.onclick = async () => { b.disabled = true; try { const r = await api('POST', `/api/admin/payments/${b.dataset.re}/recheck`); toast('Statut chez FedaPay : ' + ({ paid: 'payé', pending: 'en attente', failed: 'échoué' }[r.status] || r.status)); load(); } catch (e) { toast(e.message); b.disabled = false; } });
    v.querySelectorAll('[data-rf]').forEach(b => b.onclick = () => formModal('Marquer comme remboursé', `<p class="muted small">Le remboursement lui-même se fait dans le tableau de bord FedaPay. Ici, on le note pour la comptabilité.</p><label class="field"><span>Motif</span><input name="note" required maxlength="200"></label>`, 'Enregistrer', async f => { await api('POST', `/api/admin/payments/${b.dataset.rf}/refund`, f); toast('Remboursement noté.'); load(); }));
    v.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { pp.page = +b.dataset.pg; load(); }); stack(v);
  };
  state.refresh = load; load().catch(e => v.querySelector('#pl').innerHTML = `<div class="msg err">${esc(e.message)}</div>`);
  const bind = (id, key) => v.querySelector(id).addEventListener(id === '#pq' ? 'input' : 'change', debounce(e => { pp[key] = e.target.value.trim(); pp.page = 1; load(); }, id === '#pq' ? 350 : 0));
  bind('#pq', 'q'); bind('#pf', 'from'); bind('#pt', 'to'); bind('#pr', 'product'); bind('#ps', 'status');
  v.querySelector('#px').onclick = async () => { try { await download('/api/admin/payments/export?' + new URLSearchParams({ ...pp, page: '' }), 'lovelink-paiements.csv'); } catch (e) { toast(e.message); } };
}

/* ===== Équipe ===== */
async function teamPage(v) {
  const load = async () => {
    const d = await api('GET', '/api/admin/team'), roles = d.roles;
    v.innerHTML = `<section class="panel"><div class="panel-head"><h2>Comptes de l’équipe</h2><span class="sp"></span><button class="btn" id="tn">Ajouter un membre de l’équipe</button></div>
      <div class="table-wrap"><table><thead><tr><th>Nom</th><th>Rôle</th><th>Double auth.</th><th>Dernière connexion</th><th>État</th><th></th></tr></thead><tbody>${d.items.map(u => `<tr><td><div class="who"><span class="avatar">${esc(initials(u.name))}</span><div><b>${esc(u.name)}${u.primary ? ' <span class="badge gold">principal</span>' : ''}</b><small>${esc(u.email)}</small></div></div></td><td>${esc(u.role_label)}</td><td>${u.totp ? '<span class="badge ok">Activée</span>' : '<span class="badge gold">À activer</span>'}</td><td>${ago(u.last_login)}</td><td>${u.active ? '<span class="badge ok">Actif</span>' : '<span class="badge bad">Désactivé</span>'}</td><td class="n"><button class="btn ghost small" data-e="${u.id}">Modifier</button></td></tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin-top:.8rem"><b>Rôles</b> — Administrateur : tout. Modérateur : membres, vérifications, signalements, support. Comptable : tableau de bord et paiements.</p></section>`;
    stack(v);
    const roleOpts = sel => roles.map(r => `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${esc(r.label)}</option>`).join('');
    v.querySelector('#tn').onclick = () => formModal('Nouveau compte', `<label class="field"><span>Nom</span><input name="name" required maxlength="60"></label><label class="field"><span>Adresse e-mail (identifiant)</span><input name="email" type="email" required></label><label class="field"><span>Rôle</span><select name="role">${roleOpts('moderateur')}</select></label><label class="field"><span>Mot de passe provisoire (10 caractères minimum, lettres et chiffres)</span><input name="password" type="text" required minlength="10" autocomplete="off"></label><p class="small muted">La personne devra le changer et activer la double authentification à sa première connexion.</p>`, 'Créer le compte', async f => { await api('POST', '/api/admin/team', f); toast('Compte créé.'); load(); });
    v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const u = d.items.find(x => x.id === b.dataset.e), locked = u.primary || u.id === state.admin.id;
      const m = formModal(`Modifier ${u.name}`, `<label class="field"><span>Nom</span><input name="name" value="${esc(u.name)}" maxlength="60"></label><label class="field"><span>Rôle</span><select name="role" ${locked ? 'disabled' : ''}>${roleOpts(u.role)}</select></label><label class="field"><span>État</span><select name="active" ${locked ? 'disabled' : ''}><option value="1" ${u.active ? 'selected' : ''}>Actif</option><option value="0" ${u.active ? '' : 'selected'}>Désactivé</option></select></label><label class="field"><span>Nouveau mot de passe provisoire (facultatif)</span><input name="password" type="text" autocomplete="off" placeholder="Laisser vide pour ne pas changer"></label><label class="small"><input type="checkbox" name="reset_2fa" style="width:auto"> Réinitialiser la double authentification</label>${locked ? '<p class="small muted">Le rôle et l’état de ce compte ne peuvent pas être modifiés.</p>' : ''}<div class="actions" style="margin-top:.8rem">${locked ? '' : '<button class="btn danger ghost small" type="button" id="td">Supprimer ce compte</button>'}</div>`, 'Enregistrer', async f => { const body = { name: f.name }; if (!locked) { body.role = f.role; body.active = f.active === '1'; } if (f.password) body.password = f.password; if (f.reset_2fa) body.reset_2fa = true; await api('PATCH', '/api/admin/team/' + u.id, body); toast('Compte mis à jour.'); load(); });
      m.root.querySelector('#td')?.addEventListener('click', async () => { if (!await confirmBox('Supprimer ce compte ?', `${u.name} n’aura plus accès à l’espace administrateur.`, 'Supprimer', true)) return; try { await api('DELETE', '/api/admin/team/' + u.id); m.close(); toast('Compte supprimé.'); load(); } catch (e) { toast(e.message); } }); });
  };
  state.refresh = load; await load();
}

/* ===== Journal ===== */
const AUDIT_FR = { 'login': 'Connexion', 'login.failed': 'Connexion refusée', 'password.change': 'Mot de passe modifié', '2fa.enable': 'Double authentification activée', '2fa.disable': 'Double authentification désactivée', 'setup.admin.create': 'Compte principal créé',
  'member.suspend': 'Membre suspendu', 'member.unsuspend': 'Membre réactivé', 'member.delete': 'Membre supprimé', 'member.gift': 'Avantages offerts', 'member.verify': 'Badge accordé', 'member.unverify': 'Badge retiré', 'member.photo.delete': 'Photo supprimée', 'member.reset-link': 'Lien de mot de passe créé',
  'verification.approve': 'Vérification validée', 'verification.reject': 'Vérification refusée', 'verification.view': 'Pièces consultées', 'report.close': 'Signalement traité', 'report.view.conversation': 'Conversation consultée', 'support.reply': 'Réponse au support', 'support.status': 'Statut support modifié',
  'payment.recheck': 'Paiement revérifié', 'payment.refund': 'Remboursement noté', 'export.payments': 'Export des paiements', 'export.audit': 'Export du journal', 'team.create': 'Compte équipe créé', 'team.update': 'Compte équipe modifié', 'team.delete': 'Compte équipe supprimé', 'settings.update': 'Réglages modifiés' };
const BAD = new Set(['login.failed', 'member.delete', 'member.suspend', 'team.delete', 'payment.refund']);
const KEYS = { member: 'Membre', pseudo: 'Pseudo', reason: 'Motif', days: 'Jours', email: 'E-mail', jours: 'Jours', coeurs: 'Cœurs', boost_h: 'Boost (h)', motif: 'Motif', role: 'Rôle', reference: 'Référence', montant: 'Montant', statut: 'Statut', lignes: 'Lignes', source: 'Source', report: 'Signalement', action: 'Décision', membre: 'Membre', note: 'Note', ticket: 'Ticket', sujet: 'Sujet', de: 'De', vers: 'Vers', messages: 'Messages', why: 'Raison', need: 'Étapes' };
const auditDetail = d => !d ? '' : typeof d === 'object' ? Object.entries(d).filter(([k, x]) => x !== '' && x !== null && x !== undefined && k !== 'member' && !(Array.isArray(x) && !x.length)).map(([k, x]) => `${KEYS[k] || k} : ${typeof x === 'object' ? (k === 'avant' || k === 'apres' ? '…' : JSON.stringify(x)) : x === true ? 'oui' : x === false ? 'non' : x}`).join(' · ') : String(d);
const ap = { q: '', u: '', c: '', page: 1 };
async function auditPage(v) {
  v.innerHTML = `<section class="panel"><div class="toolbar"><input type="search" id="aq" placeholder="Rechercher…" value="${esc(ap.q)}"><select id="au"><option value="">Toute l’équipe</option></select><select id="ac"><option value="">Toutes les catégories</option><option value="connexion">Connexions</option><option value="membres">Membres</option><option value="moderation">Modération</option><option value="finances">Finances</option><option value="equipe">Équipe</option><option value="reglages">Réglages</option></select><span style="flex:1"></span><button class="btn gold" id="ax">Exporter en CSV</button></div><div id="al"></div></section>`;
  const load = async () => {
    const d = await api('GET', '/api/admin/audit?' + new URLSearchParams(ap));
    const su = v.querySelector('#au'); if (su.options.length === 1) { d.users.forEach(n => su.add(new Option(n, n))); su.value = ap.u; }
    v.querySelector('#al').innerHTML = d.items.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Qui</th><th>Action</th><th>Détail</th></tr></thead><tbody>${d.items.map(a => `<tr><td style="white-space:nowrap">${esc(a.at)}</td><td>${esc(a.user || '—')}</td><td><span class="badge ${BAD.has(a.action) ? 'bad' : ''}">${esc(AUDIT_FR[a.action] || a.action)}</span></td><td class="small">${esc(auditDetail(a.detail))}${a.detail?.member ? ` <code class="muted">${esc(a.detail.member)}</code>` : ''}</td></tr>`).join('')}</tbody></table></div>${pager(d)}` : emptyBox('Aucune entrée');
    v.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => { ap.page = +b.dataset.pg; load(); }); stack(v);
  };
  state.refresh = load; load().catch(e => v.querySelector('#al').innerHTML = `<div class="msg err">${esc(e.message)}</div>`);
  v.querySelector('#ac').value = ap.c;
  v.querySelector('#aq').oninput = debounce(e => { ap.q = e.target.value.trim(); ap.page = 1; load(); });
  v.querySelector('#au').onchange = e => { ap.u = e.target.value; ap.page = 1; load(); }; v.querySelector('#ac').onchange = e => { ap.c = e.target.value; ap.page = 1; load(); };
  v.querySelector('#ax').onclick = async () => { try { await download('/api/admin/audit/export?' + new URLSearchParams({ q: ap.q, u: ap.u, c: ap.c }), 'lovelink-journal.csv'); } catch (e) { toast(e.message); } };
}

/* ===== Réglages ===== */
async function settingsPage(v) {
  const d = await api('GET', '/api/admin/settings'), s = d.settings;
  v.innerHTML = `<form class="grid g2" id="sf"><section class="panel"><div class="panel-head"><h2>Prix (FCFA)</h2></div>${d.products.map(p => `<label class="field"><span>${esc(p.label)}</span><input name="price_${p.id}" type="number" min="0" step="50" value="${s.prices[p.id]}"></label>`).join('')}</section>
    <section class="panel"><div class="panel-head"><h2>Essai gratuit et parrainage</h2></div>
      <label class="field"><span>Durée de l’essai gratuit (jours)</span><input name="trial_days" type="number" min="0" max="365" value="${s.trial_days}"></label>
      <label class="field"><span>Coups de cœur offerts à l’inscription</span><input name="welcome_hearts" type="number" min="0" max="100" value="${s.welcome_hearts}"></label>
      <label class="field"><span>Parrainage : jours de Premium offerts (parrain et filleul)</span><input name="referral_days" type="number" min="0" max="365" value="${s.referral_days}"></label>
      <label class="field"><span>Parrainage : coups de cœur offerts (parrain et filleul)</span><input name="referral_hearts" type="number" min="0" max="100" value="${s.referral_hearts}"></label>
      <p class="small muted">Les changements s’appliquent tout de suite aux nouveaux achats et aux nouvelles inscriptions. Les achats déjà réglés ne changent pas.</p><div id="sm"></div><div class="actions" style="justify-content:flex-end"><button class="btn" type="submit">Enregistrer</button></div></section></form>`;
  v.querySelector('#sf').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), prices = {};
    for (const p of d.products) prices[p.id] = +f['price_' + p.id];
    try { await api('PUT', '/api/admin/settings', { trial_days: +f.trial_days, welcome_hearts: +f.welcome_hearts, referral_days: +f.referral_days, referral_hearts: +f.referral_hearts, prices }); flash(v.querySelector('#sm'), 'Réglages enregistrés.', true); } catch (er) { flash(v.querySelector('#sm'), er.message); } };
}

/* ===== Sécurité du compte ===== */
async function securityPage(v) {
  const a = state.admin;
  v.innerHTML = `<div class="grid g2"><form class="panel" id="pf"><div class="panel-head"><h2>Changer mon mot de passe</h2></div>
    <label class="field"><span>Mot de passe actuel</span><input name="current" type="password" required autocomplete="current-password"></label>
    <label class="field"><span>Nouveau mot de passe (10 caractères minimum, lettres et chiffres)</span><input name="password" type="password" required minlength="10" autocomplete="new-password"></label><div id="pm"></div><button class="btn" type="submit">Enregistrer</button></form>
    <section class="panel"><div class="panel-head"><h2>Mon compte</h2></div><div class="kv"><span>Nom</span><b>${esc(a.name)}</b></div><div class="kv"><span>E-mail</span><b>${esc(a.email)}</b></div><div class="kv"><span>Rôle</span><b>${esc(a.role_label)}</b></div><div class="kv"><span>Double authentification</span><b>${a.totp ? '<span class="badge ok">Activée</span>' : '<span class="badge gold">Non activée</span>'}</b></div>
    <div class="actions" style="margin:.6rem 0"><button class="btn ${a.totp ? 'ghost danger' : 'gold'} small" id="t2" type="button">${a.totp ? 'Désactiver la double authentification' : 'Activer la double authentification (facultatif)'}</button></div>
    <ul class="steps" style="margin-top:1rem"><li>Ne partagez jamais votre mot de passe ni vos codes.</li><li>Déconnectez-vous sur un ordinateur partagé.</li><li>Toutes vos actions sont enregistrées dans le journal.</li></ul></section></div>`;
  v.querySelector('#t2').onclick = async () => {
    if (a.totp) return formModal('Désactiver la double authentification', '<p class="muted">Votre compte ne sera plus protégé que par votre mot de passe.</p><label class="field"><span>Votre mot de passe</span><input name="password" type="password" required autocomplete="current-password"></label>', 'Désactiver', async f => { await api('POST', '/api/admin/2fa/disable', f); state.admin = (await api('GET', '/api/admin/me')).admin; toast('Double authentification désactivée.'); render(); }, true);
    try { const r = await api('POST', '/api/admin/2fa/start');
      const m = modal(`<h2>Activer la double authentification</h2><ol class="steps"><li>Installez Google Authenticator, Authy ou Microsoft Authenticator.</li><li>Ajoutez un compte avec cette clé (type : basé sur l’heure) :</li></ol><div class="secret">${esc(r.secret.match(/.{1,4}/g).join(' '))}</div><form id="tf2" style="margin-top:1rem"><div id="tm2"></div><label class="field"><span>Code à 6 chiffres affiché par l’application</span><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"></label><div class="actions" style="justify-content:flex-end"><button class="btn" type="submit">Activer</button></div></form>`, 'narrow');
      m.root.querySelector('#tf2').onsubmit = async e => { e.preventDefault(); try { await api('POST', '/api/admin/2fa/enable', Object.fromEntries(new FormData(e.target))); state.admin = (await api('GET', '/api/admin/me')).admin; m.close(); toast('Double authentification activée.'); render(); } catch (er) { flash(m.root.querySelector('#tm2'), er.message); } };
    } catch (e) { toast(e.message); }
  };
  v.querySelector('#pf').onsubmit = async e => { e.preventDefault(); try { await api('POST', '/api/admin/password', Object.fromEntries(new FormData(e.target))); flash(v.querySelector('#pm'), 'Mot de passe modifié. Vos autres sessions ont été fermées.', true); e.target.reset(); } catch (er) { flash(v.querySelector('#pm'), er.message); } };
}
