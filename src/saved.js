// Saved (#/saved): every place you kept, easy to find again as the list grows.
//   - Grouped by city, each group led by the city's photo. Cities on your trip come first, in
//     route order, then the rest.
//   - Quick filters on one row: what kind (See, Eat, Shop), Near me (sorts by distance from
//     where you are) and Not planned (places on no trip yet).
//   - Each city's "+ Trip" puts its places on your trip in one tap. Signed in with a trip with
//     friends, it opens a short sheet that can also send them to that trip's plan as ideas.
//   - Big groups show four and fold the rest; a search box appears once there are many.
let svKind = 'all',
  svNear = false,
  svHere = null,
  svOpen = false,
  svQuery = '';
const svWide = new Set();
const SV_KINDS = [
  ['all', 'All', 'heart'],
  ['see', 'See', 'eye'],
  ['eat', 'Eat', 'food'],
  ['shop', 'Shop', 'bag'],
];
// A big group shows one or two rows of tiles (2 a row on phones, 3 wider) and folds the rest.
const svShow = () => (matchMedia('(min-width: 761px)').matches ? 6 : 4),
  svFold = () => svShow() + 2;

// Open trips with friends that a saved place can go to as an idea (plan.js), soonest first.
function svGroupTrips() {
  if (!bkSignedIn()) return [];
  return tsTrips()
    .filter((row) => !tsStore()?.trips[row.id]?.planGone && tpShared(row).now !== 'story')
    .sort((a, b) => (a.starts || '9999').localeCompare(b.starts || '9999'));
}
// Everything saved, places and shopping spots alike, as one list.
function svItems() {
  return [
    ...S.saved.filter(validPlace).map((id) => ({ ...P[id], shop: false })),
    ...S.shops
      .filter((id) => SHOPS[id] && C[SHOPS[id].cityId])
      .map((id) => {
        const x = SHOPS[id],
          c = C[x.cityId];
        return { ...x, kind: 'shop', shop: true, lat: c.lat, lon: c.lon };
      }),
  ];
}
// On a plan already: its city is on your trip, or it is an idea on a trip with friends.
function svPlanned(x, groups) {
  return inTrip(x.cityId) || (!x.shop && groups.some((t) => plIdeaOf(t.id, x.id)));
}
// Words a saved place can be found by: its names, what it is, where it is. Accents and case
// don't matter, every word typed must be there, and kinds answer to everyday words ("temple"
// finds a shrine kept as Spiritual).
const SV_TYPE_WORDS = {
  Spiritual: 'temple shrine church mosque cathedral monastery',
  Art: 'museum gallery',
  Nature: 'park garden beach lake',
  Viewpoint: 'view lookout',
  Food: 'food restaurant',
  Shopping: 'shop market',
  History: 'old historic',
};
const svWords = new Map();
function svText(x) {
  if (!svWords.has(x.id)) {
    const c = C[x.cityId];
    svWords.set(
      x.id,
      plain(
        [
          x.name,
          x.local?.name,
          x.area,
          x.cuisine,
          x.summary,
          ...(x.mustOrder || []),
          ...(x.experienceTypes || []).map((t) => t + ' ' + (SV_TYPE_WORDS[t] || '')),
          x.kind === 'eat' ? 'eat food' : x.kind === 'shop' ? 'shop shopping' : '',
          c.name,
          c.local?.name,
          c.country,
        ].join(' '),
      ),
    );
  }
  return svWords.get(x.id);
}
function svMatch(x, groups) {
  const q = plain(svQuery);
  return (
    (svKind === 'all' || x.kind === svKind) &&
    (!svOpen || !svPlanned(x, groups)) &&
    (!q || q.split(' ').every((w) => (' ' + svText(x)).includes(' ' + w)))
  );
}
const svKm = (x) => (svNear && svHere ? hav(svHere, x) : null);

function svChips(items, groups) {
  const n = (k) => items.filter((x) => k === 'all' || x.kind === k).length,
    open = items.filter((x) => !svPlanned(x, groups)).length,
    kinds = SV_KINDS.filter(([k]) => k === 'all' || k === svKind || n(k));
  return `${
    kinds.length > 2
      ? kinds
          .map(
            ([k, t, ic]) =>
              `<button class="chip sv-chip${svKind === k ? ' active' : ''}" data-action="sv-kind" data-id="${k}" aria-pressed="${svKind === k}">${icon(ic)}${t}<b>${n(k)}</b></button>`,
          )
          .join('')
      : ''
  }${
    items.length > 1 || svNear
      ? `<button class="chip sv-chip${svNear ? ' active' : ''}" data-action="sv-near" aria-pressed="${svNear}">${icon('locate')}Near me</button>`
      : ''
  }${
    (open && open < items.length) || svOpen
      ? `<button class="chip sv-chip${svOpen ? ' active' : ''}" data-action="sv-open" aria-pressed="${svOpen}">${icon('route')}Not planned<b>${open}</b></button>`
      : ''
  }`;
}

function svTile(x, km) {
  const far =
    km === null || km > 50
      ? ''
      : `<span class="sv-far">${icon(km <= 3 ? 'walk' : 'pin')}${distanceText(km)}</span>`;
  if (!x.shop) return placeCard(P[x.id], far);
  return `<article class="shopcard">${shopSave(x.id)}<div class="shopcard-top"><span class="pill gray">${icon('bag')} Shopping</span><small>${esc(x.area)}</small></div><h4>${esc(x.name)}</h4><p>${esc(x.summary)}</p>${external(shopMapsUrl(C[x.cityId], x), icon('pin') + ' Google Maps', 'inline-link shopmap')}</article>`;
}

function svTripButton(cid, groups) {
  const c = C[cid];
  if (inTrip(cid)) {
    const stop = `<span class="sv-stop">${icon('route')}Stop ${S.trip.indexOf(cid) + 1}</span>`;
    return groups.length
      ? `${stop}<button class="iconbtn sv-send" data-action="sv-move" data-id="${cid}" aria-label="Send ${esc(c.name)} places to a trip">${icon('share')}</button>`
      : stop;
  }
  return `<button class="btn small sv-add" data-action="sv-move" data-id="${cid}" aria-label="Add ${esc(c.name)} to a trip">${icon('plus')}Trip</button>`;
}

function svGroupHtml(cid, list, all, groups) {
  const c = C[cid],
    wide = svWide.has(cid) || list.length <= svFold() || svQuery,
    shown = wide ? list : list.slice(0, svShow()),
    places = shown.filter((x) => !x.shop),
    shops = shown.filter((x) => x.shop),
    km = svNear && svHere ? Math.min(...list.map((x) => hav(svHere, x))) : null,
    n = all.filter((x) => x.cityId === cid).length;
  return `<section class="savedgroup sv-group" id="sv-${cid}"><div class="sv-head${inTrip(cid) ? ' on' : ''}"><a class="sv-cover" href="#/city/${cid}" aria-label="${esc(c.name)}: ${n} saved">${photoTag(cid)}<span class="sv-name"><strong>${esc(c.name)}</strong><small>${icon('heart')}${list.length < n ? `${list.length} of ${n}` : n}${km === null ? '' : ` · ${distanceText(km)}`}</small></span></a><div class="sv-trip">${svTripButton(cid, groups)}</div></div>${
    places.length
      ? `<div class="placegrid pics">${places.map((x) => svTile(x, svKm(x))).join('')}</div>`
      : ''
  }${shops.length ? `<div class="shopgrid savedshops">${shops.map((x) => svTile(x, null)).join('')}</div>` : ''}${
    shown.length < list.length
      ? `<button class="sv-more" data-action="sv-wide" data-id="${cid}">${list
          .slice(svShow(), svShow() + 3)
          .map(
            (x) =>
              `<span class="sv-peek">${x.shop ? icon('bag') : visualTag(x.id, '', true, true)}</span>`,
          )
          .join('')}<span>Show all ${list.length}</span></button>`
      : ''
  }</section>`;
}

function svBody() {
  const groups = svGroupTrips(),
    all = svItems(),
    list = all.filter((x) => svMatch(x, groups)),
    byCity = new Map();
  if (svNear && svHere) list.sort((a, b) => hav(svHere, a) - hav(svHere, b));
  for (const x of list) {
    if (!byCity.has(x.cityId)) byCity.set(x.cityId, []);
    byCity.get(x.cityId).push(x);
  }
  if (!list.length)
    return `<div class="sv-none">${icon('search')}<p>Nothing saved fits these.</p><button class="btn light small" data-action="sv-clear">Show everything</button></div>`;
  const draw = (ids) => ids.map((id) => svGroupHtml(id, byCity.get(id), all, groups)).join('');
  // Near me: closest first, trip or not.
  if (svNear && svHere) return draw([...byCity.keys()]);
  const trip = S.trip.filter((id) => byCity.has(id)),
    rest = [...byCity.keys()]
      .filter((id) => !inTrip(id))
      .sort((a, b) => byCity.get(b).length - byCity.get(a).length);
  const band = (ic, title, ids) =>
    ids.length ? `<h2 class="sv-band">${icon(ic)}${title}</h2>${draw(ids)}` : '';
  return (
    band('route', 'On your trip', trip) +
    (trip.length ? band('compass', 'Another time', rest) : draw(rest))
  );
}

// With a trip planned, the first places offered are its own: the best of each city in turn, not
// famous sights in countries the trip does not go to.
function svTripStarters(n) {
  const lists = S.trip.map((id) => topFive(id).filter((p) => !ART[p.id])),
    out = [];
  for (let i = 0; out.length < n && lists.some((l) => l[i]); i++)
    for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
  return out;
}
function renderSaved() {
  headerActive('saved');
  const all = svItems(),
    cities = new Set(all.map((x) => x.cityId));
  if (!all.length) {
    const n = matchMedia('(min-width: 761px)').matches ? 3 : 4,
      mine = svTripStarters(n);
    $('#app').innerHTML =
      `<div class="wrap savedpage"><div class="pagehead"><div><h1>Saved</h1><p>Tap ${icon('heart')} on any place to keep it here.</p></div></div><div class="rowhead"><h2>${mine.length ? `For ${esc(tpCities(S.trip))}` : 'Start with one of these'}</h2></div><div class="placegrid pics">${(mine.length
        ? mine
        : starterPlaces(n)
      )
        .map((p) => placeCard(p))
        .join(
          '',
        )}</div><div class="actions trip-start"><a href="#/" class="btn">Explore more ${icon('arrow')}</a></div>${footer()}</div>`;
    return;
  }
  const groups = svGroupTrips(),
    chips = svChips(all, groups);
  $('#app').innerHTML =
    `<div class="wrap savedpage sv"><div class="pagehead"><div><h1>Saved</h1><p class="sv-count">${icon('heart')}${all.length} ${icon('pin')}${cities.size} ${cities.size === 1 ? 'city' : 'cities'}</p></div></div><div class="sv-bar"${chips ? '' : ' hidden'}>${
      all.length >= 8
        ? `<div class="searchbox sv-search">${icon('search')}<input id="sv-search" type="search" placeholder="Find a saved place" aria-label="Find a saved place" value="${esc(svQuery)}" autocomplete="off"></div>`
        : ''
    }<div class="sv-chips" id="sv-chips" role="toolbar" aria-label="Show">${chips}</div></div><div id="sv-list">${svBody()}</div>${footer()}</div>`;
}
// Redraw the list and the chips' counts, not the search box (it keeps its focus).
function svRedraw() {
  const el = $('#sv-list');
  if (!el) return renderSaved();
  el.innerHTML = svBody();
  $('#sv-chips').innerHTML = svChips(svItems(), svGroupTrips());
}

function svLocate() {
  if (!navigator.geolocation) return toast('This browser cannot share your location.');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      svHere = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      svNear = true;
      svRedraw();
    },
    () => toast('Location is off, so places stay by city.'),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  );
}

// "+ Trip" on a city: straight onto your trip, or, with a trip with friends open, a choice.
function svMove(cid) {
  const groups = svGroupTrips();
  if (!groups.length) {
    if (!inTrip(cid)) toggleTrip(cid);
    return;
  }
  const c = C[cid],
    mine = S.saved.filter((id) => validPlace(id) && P[id].cityId === cid),
    route = S.trip.length ? tpTitle(S.trip.map((id) => shortName(C[id]))) : '';
  const row = (to, pic, title, sub, done) =>
    `<li><button class="sv-to${done ? ' done' : ''}" data-action="sv-to" data-id="${cid}" data-to="${to}"${done ? ' disabled' : ''}><span class="sv-to-pic">${pic}</span><span class="sv-to-text"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>${icon(done ? 'check' : 'plus')}</button></li>`;
  const rows = [
    row(
      'mine',
      photoTag(S.trip[0] || cid),
      S.trip.length ? 'Your trip' : 'A new trip',
      inTrip(cid)
        ? `${c.name} is on it`
        : route
          ? `${route}, then ${c.name}`
          : `Starts in ${c.name}`,
      inTrip(cid),
    ),
    ...groups.map((t) => {
      const had = mine.filter((id) => plIdeaOf(t.id, id)).length;
      return row(
        t.id,
        icon('friends'),
        t.title,
        had === mine.length
          ? 'Already ideas there'
          : `${mine.length - had} as ${mine.length - had === 1 ? 'an idea' : 'ideas'} for the group`,
        !mine.length || had === mine.length,
      );
    }),
  ];
  showModal(
    `<div class="modalcontent sv-move"><h2 id="modal-heading">${esc(c.name)}</h2>${mine.length ? `<p class="sv-move-n">${icon('heart')}${mine.length} saved</p>` : ''}<ul class="sv-tos">${rows.join('')}</ul></div>`,
    `Plan ${c.name}`,
  );
}
function svTo(cid, to) {
  if (to === 'mine') {
    closeModal();
    if (!inTrip(cid)) toggleTrip(cid);
    return;
  }
  const ids = S.saved.filter((id) => validPlace(id) && P[id].cityId === cid && !plIdeaOf(to, id));
  if (!ids.length) return closeModal();
  const rows = ids.map((id) => ({
    id: tsUuid(),
    kind: 'idea',
    title: P[id].name,
    place_id: id,
    city_id: cid,
  }));
  const ok = plQueue(
    to,
    rows.flatMap((row) => [
      { k: 'p:add', row },
      { k: 'p:vote', item: row.id, option: '' },
    ]),
  );
  closeModal();
  if (!ok) return;
  toast(
    `${ids.length === 1 ? P[ids[0]].name : `${ids.length} places`} sent to ${tsTrip(to)?.title || 'the trip'}.`,
    {
      label: 'Undo',
      run: () =>
        plQueue(
          to,
          rows.map((row) => ({ k: 'p:del', item: row.id })),
        ),
    },
  );
  svRedraw();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="sv-"]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'sv-kind') svKind = b.dataset.id;
  else if (a === 'sv-near') {
    if (svNear) svNear = false;
    else if (svHere) svNear = true;
    else return svLocate();
  } else if (a === 'sv-open') svOpen = !svOpen;
  else if (a === 'sv-clear') {
    svKind = 'all';
    svOpen = false;
    svQuery = '';
    const q = $('#sv-search');
    if (q) q.value = '';
  } else if (a === 'sv-wide') svWide.add(b.dataset.id);
  else if (a === 'sv-move') return svMove(b.dataset.id);
  else if (a === 'sv-to') return svTo(b.dataset.id, b.dataset.to);
  else return;
  svRedraw();
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'sv-search') return;
  svQuery = e.target.value;
  const el = $('#sv-list');
  if (el) el.innerHTML = svBody();
});
