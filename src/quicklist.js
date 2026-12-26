// The quick list of a city's places behind "Add places" on a trip stop (its state is in
// src/app/06-trip.js, as the place sheet leads back to it). Part of the last script (TAP_FILES).
const QP_KINDS = [
  ['see', 'Sights'],
  ['eat', 'Food'],
  ['shop', 'Shopping'],
  ['saved', 'Saved'],
];
function qpPlaces(c) {
  const found = forgive(
    c.items
      .map((x) => P[x.id])
      .filter((p) => p && (qpFilter === 'saved' ? saved(p.id) : p.kind === qpFilter)),
    qpQuery,
    'city',
    cityPlaceNames,
    cityPlaceMore,
    (l) => l.sort((a, b) => comparePlaces(a, b, 'popularity')),
  );
  return found;
}
function qpKindLabel(p) {
  if (p.kind === 'eat') return p.cuisine || (p.venueType === 'restaurant' ? 'Restaurant' : 'Food');
  return typesFor(p)[0];
}
function qpRow(p) {
  return `<li class="qp-row"><button class="qp-open" data-action="qp-open" data-id="${p.id}"><span class="qp-thumb">${visualTag(p.id, '', true, true)}</span><span class="qp-text"><strong>${esc(p.name)}</strong><small>${esc([qpKindLabel(p), p.area].filter(Boolean).join(' · '))}</small>${whyMark(p) || `<small class="qp-why">${esc(michelinShort(p) || 'Our pick')}</small>`}</span></button>${saveButton(p.id)}</li>`;
}
function qpChips(c) {
  const n = savedIn(c.id).length;
  return QP_KINDS.filter(
    ([k]) => k === 'saved' || k === qpFilter || c.items.some((x) => P[x.id]?.kind === k),
  )
    .map(
      ([k, t]) =>
        `<button class="chip qp-chip ${qpFilter === k ? 'active' : ''}" data-action="qp-filter" data-id="${k}" aria-pressed="${qpFilter === k}">${icon(QP_ICON[k])}${t}${k === 'saved' ? ` <b class="qp-n">${n}</b>` : ''}</button>`,
    )
    .join('');
}
function qpListHtml(c) {
  const all = qpPlaces(c),
    list = all.slice(0, qpShown);
  if (!all.length)
    return stillNote(
      qpFilter === 'saved' && !qpQuery ? 'case' : 'look',
      qpQuery
        ? `Nothing in ${esc(c.name)} matches “${esc(qpQuery)}”.`
        : qpFilter === 'saved'
          ? 'Nothing saved here yet. Tap a heart to add a place.'
          : 'No places of this kind here yet.',
      '',
      'qp-empty',
    );
  return `<ul class="qp-list">${list.map(qpRow).join('')}</ul>${all.length > list.length ? `<button class="btn light qp-more" data-action="qp-more">Show ${Math.min(30, all.length - list.length)} more of ${all.length - list.length}</button>` : ''}`;
}
function qpSub(c) {
  const n = savedIn(c.id).length;
  return n
    ? `${n} saved for this stop. Tap a heart to add or remove.`
    : 'Tap a heart to add a place to this stop.';
}
function openQuickPlaces(cid, back = false, kind = 'see') {
  if (!validCity(cid)) return;
  if (!withCities([cid], () => openQuickPlaces(cid, back, kind))) return;
  const c = C[cid];
  if (!back || qpCity !== cid) {
    qpFilter = kind;
    qpQuery = '';
    qpShown = 30;
    qpScroll = 0;
  }
  showModal(
    `<div class="modalcontent qp" data-qp="${cid}"><h2 id="modal-heading">Places in ${esc(c.name)}</h2><p class="qp-sub" id="qp-sub">${qpSub(c)}</p><div class="qp-tools"><div class="searchbox">${icon('search')}<input id="qp-search" type="search" placeholder="Search ${esc(c.name)}" aria-label="Search places in ${esc(c.name)}" value="${esc(qpQuery)}" autocomplete="off"></div><div class="chips" id="qp-chips">${qpChips(c)}</div></div><div id="qp-results">${qpListHtml(c)}</div><a class="btn ghost qp-city" href="#/city/${cid}">${icon('compass')} Open the full ${esc(c.name)} page</a></div>`,
    `Places in ${c.name}`,
  );
  qpCity = cid;
  const m = $('.modal');
  m.classList.add('qp-sheet');
  if (back && qpScroll) m.scrollTop = qpScroll;
}
function qpRefresh(list = true) {
  const c = C[qpCity];
  if (!c || !$('.qp')) return;
  if (list) $('#qp-results').innerHTML = qpListHtml(c);
  $('#qp-chips').innerHTML = qpChips(c);
  $('#qp-sub').textContent = qpSub(c);
}
function qpOpenPlace(id) {
  placeList = qpPlaces(C[qpCity]).map((p) => p.id);
  qpScroll = $('.modal-backdrop .modal')?.scrollTop || 0;
  openPlace(id);
}
