// Where a trip's poster is asked for, made and kept. The drawing itself is src/poster.js, which comes
// with the skylines the first time one is needed.
//   poOf(t)    what the poster of trip t (src/trips.js) shows: its cities, their months, who travels
//   poTag()    an <img> to put on a page. A poster made before is there at once; a new one is drawn
//              after the page has, one at a time, and kept as a picture on this phone.
// A poster is known by everything on it, so a changed trip gets a new one and the same trip never
// changes. Photos the travellers took themselves always go before it (poOwn).
const PO_KEEP = 'tr-posters',
  PO_MOST = 40,
  PO_SHAPES = { land: [1200, 800], tall: [1200, 1240], small: [600, 600, 216] };
const PO_BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const poUrls = new Map(), // finished pictures of this visit, by key
  poAsks = new Map(), // what to draw, by key
  poLast = new Map(); // the last picture shown for a trip in a shape, held while a new one is drawn
const poOwn = (id) => Boolean(id && PHOTO[id]?.own);

const poMonth = (date) => (date ? Number(date.slice(5, 7)) : 0);
// cities: [{ id, days }] in order; from: the first day, or ''.
function poSpec({ key, name, cities, from, who = [], more = 0 }) {
  const stops = [],
    at = new Map();
  let d = from;
  for (const { id, days } of cities) {
    if (validCity(id)) {
      if (at.has(id)) at.get(id).n += days;
      else {
        const x = { id, m: poMonth(d), n: days };
        at.set(id, x);
        stops.push(x);
      }
    }
    if (d) d = tpShift(d, days + 1);
  }
  if (!stops.length) return null;
  // Before the Kaaba and the Prophet's Mosque: no cartoon faces, and plain ground (poCanvas).
  const holy = stops.some((x) => PO_HOLY.includes(x.id)),
    main = stops.reduce((a, b) => (b.n > a.n ? b : a)),
    // Six cities fit on a poster: the longest stays of a longer trip.
    keep = new Set([...stops].sort((a, b) => b.n - a.n).slice(0, 6));
  return {
    key,
    name,
    // The month and not the day: the first day is often moved, and logged a day late.
    seed: from ? from.slice(0, 7) : '',
    ids: stops.map((x) => x.id),
    cities: stops.filter((x) => keep.has(x)).map(({ id, m }) => ({ id, m })),
    main: main.id,
    who: [
      ...who.map((p) => {
        const code = p.face ?? fcOf(p.id);
        return fcRead(code) && !holy
          ? { f: code, c: p.color }
          : { c: p.color, i: [...String(p.name || '').trim()][0]?.toUpperCase() || '' };
      }),
      // Travellers the app knows no more of than that they come: a plain stone each.
      ...Array.from({ length: Math.max(0, more) }, (_, i) => ({ c: PO_STONES[i % 4] })),
    ].slice(0, 8),
  };
}
// You, as you made yourself: a plain stone until you pick a face or give a name.
const poMe = () =>
  bkSignedIn()
    ? fcMe()
    : { id: '', name: SOCS.profile?.name || '', color: fcMe().color, face: fcOwn() };
const PO_HOLY = ['mecca', 'medina'];
const PO_STONES = ['#3f6d8c', '#4d6b4a', '#d99a2b', '#8a4a62'];
const poPlanCities = (trip, days) =>
  trip.filter(validCity).map((id) => ({ id, days: days[id] || C[id].days }));
function poOf(t) {
  if (!t || t.sample) return null;
  const base = { key: t.key, name: t.title, who: [poMe()] },
    plan = t.id ? plStored(t.id) : null,
    log = t.id ? tsVisits(t.id) : null;
  if (t.id) {
    const on = (log?.log.travellers || plan?.travellers || [])
      .filter((x) => x.status === 'active')
      .map((x) => ({ id: x.id, name: x.name, color: acctColor(x.id) }))
      // The same order on every friend's phone.
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    if (on.length) base.who = on;
  }
  if (t.plan === '#/trip' && S.trip.length)
    return poSpec({
      ...base,
      cities: poPlanCities(S.trip, S.days),
      from: S.startDate || t.from,
      more: t.id ? 0 : S.people - 1,
    });
  if (t.aside)
    return poSpec({
      ...base,
      cities: poPlanCities(t.aside.trip, t.aside.days),
      from: t.from,
      more: (t.aside.people || 1) - 1,
    });
  if (plan?.route?.cities?.length)
    return poSpec({
      ...base,
      cities: plan.route.cities.map((c) => ({ id: c.city, days: c.days })),
      from: plan.route.starts || t.from,
    });
  const stops = t.run ? t.run.stops : log?.visits || [],
    days = new Map();
  for (const s of [...stops].sort((a, b) => a.date.localeCompare(b.date)))
    if (validCity(s.city)) days.set(s.city, (days.get(s.city) || new Set()).add(s.date));
  return poSpec({
    ...base,
    cities: [...days].map(([id, d]) => ({ id, days: d.size })),
    from: t.from,
  });
}
// The poster of a story of your own, or null: a friend's has only names, and the sample has photos.
const poOfStory = (id) => poOf(tpOfStory(id));

const poKey = (spec, shape) => {
  const { seed, ids, cities, main, who } = spec,
    // A small one shows one city and nobody, so it is the same whoever comes.
    says = JSON.stringify([
      SKY_FILE,
      seed,
      ids,
      shape === 'small' ? cities.find((x) => x.id === main) : [cities, main, who],
    ]);
  let a = 5381,
    b = 52711;
  for (let i = 0; i < says.length; i++) {
    const c = says.charCodeAt(i);
    a = (Math.imul(a, 33) ^ c) >>> 0;
    b = (Math.imul(b, 31) + c) >>> 0;
  }
  return `${shape}-${a.toString(36)}${b.toString(36)}`;
};
const poWords = (spec) => {
  const m = spec.cities[0].m;
  return `Drawn poster of the trip: ${listNames(spec.cities.map((x) => C[x.id].name))}${m ? `, ${MONTHS_LONG[m - 1]}` : ''}`;
};
// spec: from poOf(), or null. `or`: what to show when there is no poster, or it cannot be made.
let poTimer = 0;
function poTag(spec, shape, or = '', named = true) {
  if (!spec) return or;
  const key = poKey(spec, shape),
    slot = `${spec.key} ${shape}`,
    url = poUrls.get(key);
  if (url) poLast.set(slot, url);
  else {
    poAsks.set(key, { spec, shape, slot, or });
    poTimer ||= setTimeout(poFill, 60);
  }
  const src = url || poLast.get(slot);
  return `<img class="poster po-${shape}${src ? '' : ' po-wait'}" src="${src || PO_BLANK}"${url ? '' : ` data-poster="${key}"`} alt="${named ? esc(poWords(spec)) : ''}" width="${PO_SHAPES[shape][0]}" height="${PO_SHAPES[shape][1]}" decoding="async">`;
}
let poBusy = false;
async function poFill() {
  poTimer = 0;
  if (poBusy) return;
  poBusy = true;
  try {
    for (;;) {
      const img = $('img[data-poster]');
      if (!img) break;
      const key = img.dataset.poster,
        ask = poAsks.get(key);
      const url = ask && (await poMade(key, ask.spec, ask.shape).catch(() => ''));
      for (const x of $$(`img[data-poster="${key}"]`)) {
        delete x.dataset.poster;
        if (url) {
          poLast.set(ask.slot, url);
          x.src = url;
          x.classList.remove('po-wait');
          x.classList.add('po-in');
        } else if (ask?.or) x.outerHTML = ask.or;
      }
      poAsks.delete(key);
    }
  } finally {
    poBusy = false;
  }
}
// The finished picture: from this visit, from an earlier one, or drawn now.
async function poMade(key, spec, shape) {
  if (poUrls.has(key)) return poUrls.get(key);
  const kept = await (window.caches ? caches.open(PO_KEEP).catch(() => null) : null),
    at = new URL('poster/' + key, location.href.split('#')[0]).href,
    hit = await kept?.match(at).catch(() => null);
  let blob = hit && (await hit.blob());
  if (!blob) {
    const cv = await poCanvas(spec, shape);
    blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.9));
    if (!blob) throw new Error('no picture');
    kept
      ?.put(at, new Response(blob, { headers: { 'content-type': 'image/jpeg' } }))
      .then(() => kept.keys())
      .then((all) => Promise.all(all.slice(0, -PO_MOST).map((r) => kept.delete(r))))
      .catch(() => {});
  }
  const url = URL.createObjectURL(blob);
  poUrls.set(key, url);
  return url;
}
// Draws a poster onto a canvas, `px` wide.
async function poCanvas(spec, shape, px = PO_SHAPES[shape][2] || PO_SHAPES[shape][0]) {
  const [w, h] = PO_SHAPES[shape],
    small = shape === 'small',
    list = small ? spec.cities.filter((x) => x.id === spec.main) : spec.cities,
    lands = {};
  await Promise.all([
    skylineLoad(),
    ...list.map((x) => loadCity(x.id)),
    ...[...new Set(list.filter((x) => !PO_HOLY.includes(x.id)).map((x) => C[x.id].country))].map(
      (land) =>
        poLand(landUrl(land)).then(
          (svg) => (lands[land] = svg),
          () => {}, // plain hills with no signal
        ),
    ),
  ]);
  if (typeof posterSvg !== 'function' || list.some((x) => !C[x.id].skyline))
    throw new Error('no skyline');
  // The page's own work goes first.
  await new Promise((ok) =>
    window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 400 }) : setTimeout(ok, 30),
  );
  const svg = posterSvg(
      {
        seed: spec.seed,
        ids: spec.ids,
        cities: list.map((x) => ({ c: C[x.id], m: x.m, main: x.id === spec.main })),
        who: spec.who.map((p) => ({ color: p.c, pic: poStone(p) })),
      },
      lands,
      w,
      h,
    ),
    img = new Image(),
    cv = document.createElement('canvas');
  await new Promise((ok, no) => {
    img.onload = ok;
    img.onerror = no;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  cv.width = px;
  cv.height = Math.round((px * h) / w);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}
// The single-file build has the patterns inside it.
const poLand = async (url) =>
  url.startsWith('data:')
    ? decodeURIComponent(url.slice(url.indexOf(',') + 1))
    : fetch(url).then((r) => (r.ok ? r.text() : ''));
const poStone = (p) =>
  (p.f ? fcPic(p.f) : fcStoneShape(p.c)).replace(/^<svg[^>]*>|<\/svg>$/g, '') +
  (p.i
    ? `<text x="50" y="86" text-anchor="middle" font-size="42" font-weight="700" fill="${fcInk}" font-family="system-ui,sans-serif">${esc(p.i)}</text>`
    : '');

// ---------------------------------------------------------------- one to send
// The Share tab's poster: the drawing in a printed margin with the trip's name under it
// (ksPosterSheet in src/keepsake.js), sent as a picture through the phone's own share menu.
let poSheet = null; // { key, blob, url }
const poSheetHtml = (trip) => {
  const spec = poOf(trip);
  return spec
    ? `<div class="sharepanel po-share"><h2>Your poster</h2><button type="button" class="po-stage" data-action="po-send" aria-label="Send the poster">${poTag(spec, 'tall')}</button><div class="actions"><button class="btn" data-action="po-send">${icon('share')} Send it</button><button class="btn ghost" data-action="po-save">${icon('download')} Save</button></div></div>`
    : '';
};
async function poSheetMake() {
  const trip = tpOfPlan(),
    spec = poOf(trip),
    key = spec && [poKey(spec, 'tall'), trip.title, trip.from, trip.to].join(' ');
  if (!spec) return null;
  if (poSheet?.key === key) return poSheet;
  const [art] = await Promise.all([poCanvas(spec, 'tall'), keepsakeLoad()]),
    cv = await ksPosterSheet(art, {
      title: listNames(S.trip.filter(validCity).map((id) => shortName(C[id]))),
      when: trip.starts ? tpRange(trip.starts, trip.ends) : '',
    }),
    blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
  if (!blob) return null;
  if (poSheet) URL.revokeObjectURL(poSheet.url);
  return (poSheet = { key, blob, url: URL.createObjectURL(blob) });
}
async function poHand(send) {
  const p = await poSheetMake().catch(() => null);
  if (!p) return toast('The poster did not load. Check your connection and try again.');
  const file = new File([p.blob], 'trip-poster.jpg', { type: 'image/jpeg' });
  if (send && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      if (e?.name === 'AbortError') return; // closed without sending
    }
  }
  const a = document.createElement('a');
  a.href = p.url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  toast('Poster saved.');
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-action="po-send"], [data-action="po-save"]')?.dataset.action;
  if (a) poHand(a === 'po-send');
});
