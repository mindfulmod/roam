// Where a trip's poster is asked for, made and kept. The drawing itself is src/poster.js, which comes
// with the skylines the first time one is needed.
//   poOf(t)    what the poster of trip t (src/trips.js) shows: its cities, their months, who travels
//   poTag()    an <img> to put on a page. A poster made before is there at once; a new one is drawn
//              after the page has, one at a time, and kept as a picture on this phone.
// A poster is known by everything on it, so a changed trip gets a new one and the same trip never
// changes, but for the evening: in dark mode a page shows it after sunset, windows lit. The tall one,
// made to be sent, is always the day's. Photos the travellers took themselves always go before it (poOwn).
const PO_KEEP = 'tr-posters',
  PO_MOST = 60,
  PO_SHAPES = { land: [1200, 800], tall: [1200, 1240], small: [600, 600, 216] };
const PO_BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const poUrls = new Map(), // finished pictures of this visit, by key
  poAsks = new Map(), // what to draw, by key
  poShown = new Map(), // what stands on the page, by slot, to change with the light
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
  // Before the Kaaba and the Prophet's Mosque: no cartoon faces, and plain ground (src/poster.js).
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
    // The log knows only you until it has been fetched: whichever names more of you.
    const active = (x) => (x?.travellers || []).filter((y) => y.status === 'active'),
      from = active(plan).length > active(log?.log).length ? plan : log?.log,
      on = active(from)
        .map((x) => ({ id: x.id, name: x.name, color: tgColor(from, x.id) }))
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

const poKey = (spec, shape, night) => {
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
  return `${shape}${night ? '-eve' : ''}-${a.toString(36)}${b.toString(36)}`;
};
const poWords = (spec) => {
  const m = spec.cities[0].m;
  return `Drawn poster of the trip: ${listNames(spec.cities.map((x) => C[x.id].name))}${m ? `, ${MONTHS_LONG[m - 1]}` : ''}`;
};
// spec: from poOf(), or null. `or`: what to show when there is no poster, or it cannot be made.
let poTimer = 0;
function poTag(spec, shape, or = '', named = true) {
  if (!spec) return or;
  const night = shape !== 'tall' && isDark(),
    key = poKey(spec, shape, night),
    slot = `${spec.key} ${shape}`,
    url = poUrls.get(key);
  if (url) poLast.set(slot, url);
  else {
    poAsks.set(key, { spec, shape, slot, or, night });
    // Turning a new poster into a picture takes a phone a moment: only once the page is at rest.
    poTimer ||= window.requestIdleCallback
      ? requestIdleCallback(poFill, { timeout: 1200 })
      : setTimeout(poFill, 300);
  }
  const src = url || poLast.get(slot);
  if (shape !== 'tall') poShown.set(slot, { spec, shape, or, named });
  return `<img class="poster po-${shape}${src ? '' : ' po-wait'}" src="${src || PO_BLANK}"${url ? '' : ` data-poster="${key}"`}${shape === 'tall' ? '' : ` data-slot="${esc(slot)}"`} alt="${named ? esc(poWords(spec)) : ''}" width="${PO_SHAPES[shape][0]}" height="${PO_SHAPES[shape][1]}" decoding="async">`;
}
// A trip's small picture in a row: a photo its travellers took (the best day's, once they say which
// that was), else its poster, else the place photo it had, else the road.
const poShots = new Map(); // photo id -> { trip, or }, waiting to be read from the phone
function poOwnShot(t) {
  const all = (t.run ? t.run.stops : (t.id && tsVisits(t.id)?.visits) || [])
      .flatMap((s) => s.photos)
      .filter((p) => !p.hidden)
      .map((p) => p.id),
    v = all.length && t.story?.startsWith('#/story/') ? wuGet(t.story.slice(8)) : null;
  return [v?.day[v.best], ...Object.values(v?.day || {}), ...(v?.fav || []), all[0]].find((x) =>
    all.includes(x),
  );
}
function poRow(t) {
  const place = t.cover && (PHOTO[t.cover] || P[t.cover]),
    or = poTag(
      poOf(t),
      'small',
      place ? photoTag(t.cover, '', true, true) : `<i>${icon('route')}</i>`,
      false,
    ),
    shot = poOwnShot(t);
  if (!shot) return or;
  poShots.set(shot, { trip: t.id, or });
  setTimeout(poShow);
  return `<img class="photo" data-own="${esc(shot)}" src="${PO_BLANK}" alt="" decoding="async">`;
}
function poShow() {
  for (const img of $$('img[data-own]')) {
    const id = img.dataset.own,
      { trip, or } = poShots.get(id);
    delete img.dataset.own;
    tlpUrl(id, trip).then(
      (url) => (img.src = url),
      () => {
        // Not on this phone, and no signal to fetch it: the poster.
        img.outerHTML = or;
        poFill();
      },
    );
  }
}
// Dark mode went on or off (applyTheme in src/theme.js): the other picture, in place.
function poLight() {
  for (const img of $$('img[data-slot]')) {
    const was = poShown.get(img.dataset.slot);
    if (was) img.outerHTML = poTag(was.spec, was.shape, was.or, was.named);
  }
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
      const url = ask && (await poMade(key, ask.spec, ask.shape, ask.night).catch(() => ''));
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
async function poMade(key, spec, shape, night) {
  if (poUrls.has(key)) return poUrls.get(key);
  let kept = await (window.caches ? caches.open(PO_KEEP).catch(() => null) : null);
  const at = new URL('poster/' + key, location.href.split('#')[0]).href,
    hit = await kept?.match(at).catch(() => null);
  let blob = hit && (await hit.blob());
  if (!blob) {
    const cv = await poDraw(spec, shape, undefined, night);
    // Drawn without its countries' patterns, for want of signal: good for now, drawn again next time.
    if (cv.plain) kept = null;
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
// The drawing itself comes with the skylines (poCanvas in src/poster.js).
const poDraw = (...ask) => skylineLoad().then(() => poCanvas(...ask));

// ---------------------------------------------------------------- one to send
// The Share tab's poster: the drawing in a printed margin with the trip's name under it
// (poSheetMake in src/keepsake.js), sent as a picture through the phone's own share menu.
const poSheetHtml = (trip) => {
  const spec = poOf(trip);
  return spec
    ? `<div class="sharepanel po-share"><h2>Your poster</h2><button type="button" class="po-stage" data-action="po-send" aria-label="Send the poster">${poTag(spec, 'tall')}</button><div class="actions"><button class="btn" data-action="po-send">${icon('share')} Send it</button><button class="btn ghost" data-action="po-save">${icon('download')} Save</button></div></div>`
    : '';
};
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-action="po-send"], [data-action="po-save"]')?.dataset.action;
  if (a)
    keepsakeLoad()
      .then(() => poHand(a === 'po-send'))
      .catch(() => toast('The poster did not load. Check your connection and try again.'));
});
