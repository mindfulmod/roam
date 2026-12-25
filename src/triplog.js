// Logging your own trip as it happens (#/log). This is the real thing, not the sample on the
// story page: it uses the phone's clock, asks for the phone's location only when you tap, and
// keeps every stop on this phone (localStorage), so it works with no signal. Signed in, the same
// page can show a trip logged together with friends instead (TL.shared): its stops are the
// group's visits, and each change goes out as well (tlsync.js, tlgroup.js).
//   - "I'm here" logs the suggested place with the time now and closes the stop before it
//   - "Somewhere else" searches the trip's cities, nearest first, then the whole map
//     (OpenStreetMap), or adds a place by name. A map result that is a guide place (same
//     Wikidata id, or same name a few steps away) is logged as the guide place, so one place
//     keeps one identity however it was found
//   - any stop can be fixed (times, a note) or removed, and each change can be undone
// The location is used once to suggest a place, then dropped. No trail is kept.
const TL_KEY = 'roam-trip-log';
const TL_MAX = 3000;
const TL_NEAR_KM = 0.6;
const TL_OSM = /^(node|way|relation)\/\d{1,12}$/;
let TL = null,
  tlLastPos = null;

const tlStr = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const tlTime = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
const tlNum = (v, lim) => (Number.isFinite(Number(v)) && Math.abs(v) <= lim ? Number(v) : null);
function tlClean(s) {
  const date = validDate(s?.date) ? s.date : '',
    tin = tlTime(s?.in),
    place = validPlace(s?.place) ? s.place : '',
    p = place ? P[place] : null,
    lat = p ? p.lat : tlNum(s?.lat, 90),
    lon = p ? p.lon : tlNum(s?.lon, 180),
    name = p ? p.name : tlStr(s?.name, 60);
  if (!date || !tin || !name || lat === null || lon === null) return null;
  let out = tlTime(s.out);
  if (out && stMins(out) <= stMins(tin)) out = '';
  return {
    uid: typeof s.uid === 'string' && /^[a-z0-9-]{1,40}$/.test(s.uid) ? s.uid : tlUid(),
    date,
    in: tin,
    out,
    left: s.left === true && Boolean(out),
    est: s.est === true,
    place,
    name,
    area: p ? p.area || '' : tlStr(s.area, 60),
    city: p ? p.cityId : validCity(s.city) ? s.city : '',
    lat,
    lon,
    note: tlStr(s.note, 600),
    osm: !p && TL_OSM.test(s?.osm || '') ? s.osm : '',
    local: !p && tlStr(s?.local, 80) && tlStr(s.local, 80) !== name ? tlStr(s.local, 80) : '',
    photos: (Array.isArray(s.photos) ? s.photos : [])
      .filter((x) => TLP_ID.test(x?.id) || BK_UUID.test(x?.id || ''))
      .slice(0, TLP_MAX)
      .map((x) => ({ id: x.id, t: tlTime(x.t), caption: tlStr(x.caption, 140) })),
  };
}
// A shared trip's stops carry the database id from the start, so sending one twice is harmless.
const tlUid = () =>
  TL?.shared ? tsUuid() : 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function tlRead() {
  let text = '';
  try {
    text = localStorage.getItem(TL_KEY) || '';
    return tlParse(text);
  } catch {
    keepBad(TL_KEY, text);
    return { v: 1, stops: [] };
  }
}
function tlParse(text) {
  const raw = JSON.parse(text || 'null');
  const stops = (Array.isArray(raw?.stops) ? raw.stops : [])
    .slice(0, TL_MAX)
    .map(tlClean)
    .filter(Boolean);
  return { v: 1, stops: tlSort(stops) };
}
// Stops another tab logged since this one last looked are laid in, stop by stop (00-keep.js).
function tlTake() {
  try {
    const now = localStorage.getItem(TL_KEY);
    if (TL.shared || !now || now === TL.raw) return false;
    const base = tlParse(TL.raw || '').stops;
    TL.log.stops = tlSort(merge3List(base, TL.log.stops, tlParse(now).stops, (s) => s.uid));
    TL.raw = now;
    return true;
  } catch {
    return false;
  }
}
function tlWrite() {
  tlTake();
  const text = JSON.stringify(TL.log);
  if (keepWrite(TL_KEY, text)) {
    TL.raw = text;
    return true;
  }
  toast('This phone would not save the log. Free some space and try again.');
  return false;
}
window.addEventListener('storage', (e) => {
  if (e.key === TL_KEY && TL && !TL.catch && !$('.modal-backdrop') && !hsBusy() && tlTake())
    tlShow();
});
const tlSort = (list) =>
  list.sort((a, b) => a.date.localeCompare(b.date) || stMins(a.in) - stMins(b.in));
// The phone's own date and time, so a day in Kyoto is Kyoto's day.
const tlPad = (n) => String(n).padStart(2, '0');
const tlToday = (d = new Date()) =>
  `${d.getFullYear()}-${tlPad(d.getMonth() + 1)}-${tlPad(d.getDate())}`;
const tlNow = (d = new Date()) => `${tlPad(d.getHours())}:${tlPad(d.getMinutes())}`;
const tlDay = (date) => TL.log.stops.filter((s) => s.date === date);
// Where you are now: today's last stop with no leaving time (on a shared trip, one you were at).
const tlOpen = () => tlDay(tlToday()).findLast((s) => !s.out && !s.away) || null;
const tlFresh = () => TL.pos && Date.now() - TL.pos.at < 10 * 60e3;

// A stop left open on an earlier day (the phone was put away) is closed an hour after it began.
function tlCloseOld() {
  const today = tlToday();
  let n = 0;
  for (const s of TL.log.stops)
    if (!s.out && s.date < today) {
      s.out = tlT(Math.min(stMins(s.in) + 60, 23 * 60 + 59));
      s.est = true;
      n++;
    }
  if (n) tlWrite();
}
const tlT = (m) => `${tlPad(Math.floor(m / 60))}:${tlPad(Math.round(m) % 60)}`;

// Which city you are in today: the plan's dates first, then where you last logged, then the
// trip city nearest the phone, then the first city of the trip.
function tlCityToday(date = tlToday()) {
  if (S.startDate) {
    const now = new Date(date + 'T12:00:00');
    for (const id of S.trip) {
      const a = cityArrivalDate(id),
        days = S.days[id] || C[id].days;
      if (a && now >= a && now < new Date(a.getTime() + (days + 1) * 864e5)) return id;
    }
  }
  const last = TL.log.stops.findLast((s) => s.city && s.date <= date);
  if (last && last.date === date) return last.city;
  const near = date === tlToday() && tlNearCities()[0];
  if (near) return near;
  return S.trip[0] || last?.city || '';
}
// Trip cities, nearest the phone first. With no trip planned, the nearest guide city.
function tlNearCities() {
  if (!tlFresh()) return [];
  const list = S.trip.length ? S.trip.map((id) => C[id]) : CITIES;
  return list
    .filter((c) => c.lat)
    .sort((a, b) => stKm(TL.pos, a) - stKm(TL.pos, b))
    .slice(0, S.trip.length ? 99 : 1)
    .map((c) => c.id);
}
// What the plan has on a day, in its order.
function tlPlanned(date = tlToday()) {
  const dates = rdDates(),
    d = dates && rdDayList()[tpDays(dates.first, date)];
  return ((d && dyToday(d, date).items) || []).map((p) => p.id);
}
// The places a stop can be: everything in the trip's cities (or today's city). With the phone's
// location unknown, that day's plan comes first, then your saved places.
function tlCandidates(date = tlToday()) {
  const here = date === tlToday(),
    ids = [
      ...new Set([tlCityToday(date), ...S.trip, ...(here ? tlNearCities() : [])].filter(Boolean)),
    ];
  const saved = new Set(S.saved),
    list = ids.flatMap((id) => C[id].items.map((x) => P[x.id]).filter((p) => p?.lat));
  if (here && tlFresh()) return list.sort((a, b) => stKm(TL.pos, a) - stKm(TL.pos, b));
  const city = tlCityToday(date);
  const plan = tlPlanned(date),
    rank = (p) =>
      plan.includes(p.id)
        ? plan.indexOf(p.id) - plan.length
        : (p.cityId === city ? 0 : 2) + (saved.has(p.id) ? 0 : 1);
  return list.sort(
    (a, b) => rank(a) - rank(b) || (popularityRank(a) ?? 999) - (popularityRank(b) ?? 999),
  );
}
function tlSuggest() {
  const done = new Set(tlDay(tlToday()).map((s) => s.place)),
    open = tlOpen(),
    list = tlCandidates().filter((p) => !done.has(p.id) && p.id !== open?.place);
  if (tlFresh()) {
    const p = list[0];
    return p ? { p, km: stKm(TL.pos, p), near: stKm(TL.pos, p) <= TL_NEAR_KM } : null;
  }
  // What Next up says first, then today's other stops, then the city's saved places.
  const city = tlCityToday(),
    dates = rdDates(),
    e = dates && dates.today >= dates.first && dates.today <= dates.last ? nuPick(dates) : null,
    plan =
      (e && !(e.far || e.at >= 1440) && P[nuPlace(e)]) ||
      nuOrder(geStopsToday()).find((x) => !done.has(x.id) && x.id !== open?.place),
    p =
      plan ||
      list.find(
        (x) =>
          x.cityId === city &&
          S.saved.includes(x.id) &&
          !TL.log.stops.some((s) => s.place === x.id && !s.away),
      );
  // A trip with no dates has no days yet: what you saved is the plan.
  return p ? { p, plan: Boolean(plan) || !dates, saved: !plan } : null;
}
const tlKm = (km) =>
  km < 1 ? Math.max(10, Math.round(km * 100) * 10) + ' m' : km.toFixed(km < 10 ? 1 : 0) + ' km';

// `params` may name a shared trip (?trip=) and a stop on it to show (?stop=).
function renderTripLog(day, params = null) {
  headerActive('trip');
  document.title = 'Log the trip · Tandem Roads';
  tsWatch(false);
  const shared = tgPickLog(params);
  TL = {
    raw: lvGet(TL_KEY),
    log: shared ? { v: 1, stops: [] } : tlRead(),
    day: validDate(day) ? day : tlToday(),
    // The day in the address, kept for drawing the page again (TL.day falls back to today).
    asked: validDate(day) ? day : '',
    pos: tlLastPos,
    shared,
  };
  if (shared) {
    TL.view = tsVisits(shared);
    TL.log.stops = TL.view.visits;
    tsSeen = tsSeenKey(TL.view);
    const stop = tsId(params?.get?.('stop')),
      at = stop && TL.view.visits.find((s) => s.rows.some((r) => r.id === stop));
    if (at) TL.day = at.date;
  } else {
    tlCloseOld();
    tlpTidy(TL.log.stops);
  }
  // The log is the middle stage of a trip: the bar above leads to its plan and its story. The
  // log picker under the heading stands in for the row of your trips, which would repeat it.
  const trip = shared ? tpSharedById(shared) : tlTrip();
  tpRemember(trip, 'log');
  $('#app').innerHTML =
    `<div class="wrap story-page log-page tl-page">${tpBarHtml(trip, 'log', { row: false })}<header class="lg-head"><h1 id="tl-title">${shared ? esc(TL.view.log.trip.title || 'Our trip') : trip.named ? esc(trip.title) : 'Log the trip'}</h1><p class="muted"${!shared && tlSoon() ? ' hidden' : ''}>${shared ? 'Tap "I\'m here" when you arrive somewhere. Everyone on the trip sees it. It is saved on this phone first, signal or not.' : 'Tap "I\'m here" when you arrive somewhere. It is saved on this phone straight away, signal or not.'}</p><div id="tg-bar">${tgBarHtml()}${shared ? tgPeopleHtml() : ''}</div></header>` +
    `<div class="story-layout"><div class="story-mapcol"><div class="story-mapbox"><div id="tl-map" aria-label="Map of the places logged"></div></div><div class="chips story-days" id="tl-days" role="tablist"></div></div>` +
    `<div class="story-timeline lg-panel" id="tl-panel"></div></div>${footer()}</div>`;
  const map = (TL.map = L.map('tl-map', {
    zoomControl: !isMobile(),
    minZoom: 2,
    maxZoom: 18,
    scrollWheelZoom: false,
  }));
  map.createPane('offline-outline');
  map.getPane('offline-outline').style.zIndex = '150';
  worldOutline({
    pane: 'offline-outline',
    style: outlineStyle(),
    interactive: false,
  }).addTo(map);
  if (S.street && navigator.onLine) storyTiles(map);
  const credit = map.attributionControl.getContainer();
  credit.classList.add('st-credit');
  L.DomEvent.disableClickPropagation(credit);
  credit.addEventListener('click', (e) => {
    if (!e.target.closest('a')) credit.classList.toggle('open');
  });
  TL.layer = L.layerGroup().addTo(map);
  const c = C[tlCityToday()];
  map.setView(c ? [c.lat, c.lon] : [30, 10], c ? 12 : 2);
  tlShow();
  tlOffline();
  setTimeout(() => TL?.map === map && (map.invalidateSize(), tlMap()), 120);
  tgWake(shared);
  snResume();
}
// Getting ready for no signal: the trip's cities and photos are kept while there is signal
// (src/offline.js). Skipped when the phone asks to save data.
async function tlOffline() {
  if (!(await offPrepare()) || !TL) return;
  TL.ready = true;
  if (!TL.catch && !$('.modal-backdrop')) tlShow();
}
function tripLogLeave() {
  // As on the story: end a zoom that is under way before the map goes.
  if (TL?.map?._animatingZoom) TL.map._onZoomTransitionEnd();
  TL?.map?.remove();
  tlLastPos = TL?.pos || tlLastPos;
  TL = null;
  tsWatch(false);
}
// The trip on this phone that the open day belongs to (trips.js).
const tlTrip = () => (TL.day !== tlToday() && tpRunOn(TL.day)) || tpPhoneNow();
// The days the log offers, newest first: on a shared trip all of them; on this phone those of the
// trip the open day belongs to, with today while that trip is the one under way.
function tlDates() {
  const today = tlToday();
  if (TL.shared) return [...new Set([today, ...TL.log.stops.map((s) => s.date)])].sort().reverse();
  const runs = tpRunsOf(TL.log.stops),
    now = tpTodayRun(runs, TL.log.stops),
    r = runs.find((x) => x.from <= TL.day && TL.day <= x.to) || now;
  return [...new Set([...(r === now ? [today] : []), ...(r?.days || [])])].sort().reverse();
}
// On this phone the heading and the bar follow the trip of the open day: logging a trip's first
// stop, or opening a day of another trip, changes them.
function tlHead() {
  const t = tlTrip(),
    title = t.named ? t.title : 'Log the trip',
    h = $('#tl-title');
  if (h && h.textContent !== title) h.textContent = title;
  if (tpOn?.sig === tpSig(t)) return;
  tpSwap(t, 'log', { row: false });
  tpRemember(t, 'log');
}
function tlShow() {
  const today = tlToday(),
    dates = tlDates();
  if (!dates.includes(TL.day)) TL.day = dates.includes(today) ? today : dates[0];
  // One day has nothing to switch between, so the row only appears from the second day.
  $('#tl-days').hidden = dates.length < 2;
  $('#tl-days').innerHTML = dates
    .map(
      (d) =>
        `<button class="chip ${d === TL.day ? 'active' : ''}" role="tab" aria-selected="${d === TL.day}" data-action="tl-day" data-id="${d}">${d === today ? 'Today' : esc(stDate(d, { weekday: 'short', day: 'numeric', month: 'short' }))}</button>`,
    )
    .join('');
  $('#tl-panel').innerHTML = TL.catch
    ? tlCatchHtml()
    : (TL.shared ? tgStuckHtml() : '') +
      // On a shared trip, whether your changes reached the others matters on any day.
      (TL.day === today
        ? tlNowHtml()
        : TL.shared
          ? `<p class="tl-saved tl-saved-day" id="tl-sync">${tgSavedHtml()}</p>`
          : '') +
      tlListHtml(TL.day) +
      tlStoryDoor() +
      (TL.day === today && tlSoon() ? '' : tlCatchDoor());
  if (TL.shared) tgHead();
  else tlHead();
  tlpFill($('#tl-panel'));
  snFill($('#tl-panel'));
  tlMap();
}

// Before the trip: the log is months early, so it says when it opens and what it will do, with
// the plan one tap away. Logging still works (a trip that is not planned here), folded under.
function tlSoon() {
  if (tlOpen() || tlDay(tlToday()).length) return null;
  // A trip with friends opens on its own first day, whatever this phone plans.
  const starts = TL.shared && tsTrip(TL.shared)?.starts,
    d = TL.shared
      ? starts && { first: starts, today: tlToday() }
      : typeof rdDates === 'function' && rdDates();
  if (!d || d.today >= d.first) return null;
  const days = Math.round(
    (new Date(d.first + 'T12:00:00Z') - new Date(d.today + 'T12:00:00Z')) / 864e5,
  );
  return { first: d.first, days };
}
function tlSoonHtml(s, card) {
  const left =
      s.days === 1
        ? 'Tomorrow'
        : s.days < 60
          ? `${s.days} days to go`
          : `${Math.round(s.days / 30.44)} months to go`,
    step = (ico, t) => `<li>${icon(ico)}<span>${t}</span></li>`;
  return `<section class="lg-card tl-soon"><p class="lg-kicker">${icon('calendar')} Opens ${esc(stDate(s.first, { weekday: 'short', day: 'numeric', month: 'short' }))}</p><h2>${left}</h2><ol class="tl-soon-steps">${step('pin', 'Tap I’m here at each place')}${step('camera', 'Add a photo or two')}${step('ripple', 'It becomes your story')}</ol><a class="btn light" href="${TL.shared && S.with !== TL.shared ? `#/plan/${TL.shared}` : '#/trip'}">${icon('calendar')} Back to the plan</a></section><details class="tl-early"><summary>Travelling now? Log a place anyway</summary>${card}</details>`;
}
// Home again: nobody is asked where they are any more. What was missed goes in from photos.
function tlOver() {
  if (tlOpen() || tlDay(tlToday()).length) return false;
  const ends = TL.shared ? tsTrip(TL.shared)?.ends : rdDates()?.last;
  return Boolean(ends && tlToday() > ends && tlLogged());
}
const tlLogged = () => TL.log.stops.some((s) => !s.away);
function tlNowHtml() {
  const soon = tlSoon(),
    over = !soon && tlOver(),
    open = tlOpen(),
    city = soon || over ? null : C[tlCityToday()],
    when = stDate(tlToday(), { weekday: 'short', day: 'numeric', month: 'short' });
  const clock = `<div class="lg-clock"><div><span class="eyebrow">${esc(when)}${city ? ' · ' + esc(city.name) : ''}</span><strong>${tpClock(tlNow())}</strong></div><span class="tl-saved" id="tl-sync">${TL.shared ? tgSavedHtml() : `${icon('check')} Saved<span class="tl-saved-where"> on this phone</span>`}</span></div>`;
  if (open) {
    // On a shared trip, a stop someone else logged shows who, and changes to it are suggestions.
    const theirs = TL.shared && !tgCanEdit(open),
      since = `Since ${tpClock(open.in)}${open.area ? ' · ' + esc(open.area) : ''}`;
    return (
      clock +
      `<section class="lg-card"><p class="lg-kicker">${icon('pin')} You are at</p><div class="lg-place">${lgThumb({ id: open.place })}<div><h2>${esc(open.name)}</h2><p class="muted">${since}</p>${TL.shared ? tgStopMeta(open) : ''}</div></div>${TL.shared ? tgStrip(open) : tlStrip(open)}<div class="lg-row">${tlAddPhoto(open, true)}<button class="st-act" data-action="tl-fix" data-id="${open.uid}">${icon('pencil')}<span>${theirs ? 'Note or change' : open.note ? 'Edit the note' : 'Add a note'}</span></button><button class="st-act" data-action="tl-left">${icon('route')}<span>We've left</span></button></div><button class="btn ghost tl-next" data-action="tl-else">${icon('pin')} Moved on? Log the next place</button><p class="filter-note">"We've left" is optional. Without it, the leaving time is the moment ${TL.shared ? 'one of you logs' : 'you log'} the next place.</p></section>`
    );
  }
  const g = tlSuggest(),
    snap = `<div class="sn-logrow">${snLogButton()}</div>`,
    locBtn = `<button class="btn text" data-action="tl-locate">${icon('locate')} ${tlFresh() ? 'Check my location again' : 'Use my location'}</button>`;
  let card;
  if (g)
    card = `<section class="lg-card lg-here"><p class="lg-kicker">${icon(g.plan || g.saved ? 'heart' : 'locate')} ${g.near ? 'You look close to' : g.plan ? 'Next on your plan' : g.saved ? 'One you saved' : `Nearest place we know, ${tlKm(g.km)} away`}</p><div class="lg-place">${lgThumb({ id: g.p.id })}<div><h2>${esc(g.p.name)}</h2><p class="muted">${esc(g.p.area || C[g.p.cityId].name)}</p></div></div><button class="btn lg-big" data-action="tl-here" data-id="${g.p.id}">${icon('pin')} I'm here</button><div class="lg-row tl-alt"><button class="btn text" data-action="tl-else">Somewhere else</button>${locBtn}</div>${snap}</section>`;
  else
    card = `<section class="lg-card lg-here"><p class="lg-kicker">${icon('pin')} Where are you?</p><h2>Log the place you are at</h2><p class="muted">${S.trip.length ? 'Pick from your trip, or add any place.' : 'We find the nearest city, or type any place.'}</p><button class="btn lg-big" data-action="tl-else">${icon('pin')} I'm here</button><div class="lg-row tl-alt">${locBtn}</div>${snap}</section>`;
  if (soon)
    return tlSoonHtml(soon, card + `<p class="filter-note">Location used once, never kept.</p>`);
  if (over)
    return `<section class="lg-card tl-soon"><p class="lg-kicker">${icon('home')} Home again</p><h2>Your log is done</h2><p class="muted">Missed a stop? Add its photo below and it finds its day.</p></section><details class="tl-early"><summary>Still out there? Log a place</summary>${card}</details>`;
  return (
    clock +
    card +
    `<p class="filter-note">Location used once, never kept.</p>` +
    (TL.ready
      ? `<p class="filter-note tl-ready">${icon('check')} Ready for no signal: your trip’s cities and photos are kept on this phone.</p>`
      : '')
  );
}
// Your own log is one person's day, so it uses the app's own orange, not the story's day colours.
const tlInk = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--teal-fill').trim() || '#c8501f';
function tlListHtml(date) {
  const list = tlDay(date),
    color = tlInk();
  if (!list.length)
    return date === tlToday() ? '' : `<p class="lg-aside">Nothing logged on this day.</p>`;
  const mins = list.reduce((a, s) => a + (s.out ? stMins(s.out) - stMins(s.in) : 0), 0);
  return (
    `<h3 class="lg-sub">${date === tlToday() ? 'Today so far' : esc(stDate(date, { weekday: 'long', day: 'numeric', month: 'long' }))}<small>${list.length} ${list.length === 1 ? 'place' : 'places'}${mins ? ' · ' + stDur(mins) : ''}</small></h3>` +
    `<ol class="lg-list tl-list">${list
      .map((s, i) => {
        const when = s.out
          ? `${tpClock(s.in)} to ${s.est ? 'about ' : ''}${tpClock(s.out)} · ${lgSpan(s.in, s.out)}`
          : `${tpClock(s.in)}, ${s.away ? 'still going' : 'here now'}`;
        return TL.shared
          ? `<li style="--day:${color}" id="tl-stop-${s.uid}"><b class="st-num">${i + 1}</b><div><strong>${esc(s.name)}</strong><span>${when}</span>${tgStopMeta(s)}${tgStrip(s)}</div><button class="st-act" data-action="tl-fix" data-id="${s.uid}">${tgCanEdit(s) ? 'Fix' : 'Suggest'}</button></li>`
          : `<li style="--day:${color}"><b class="st-num">${i + 1}</b><div><strong>${esc(s.name)}</strong><span>${when}${s.place ? '' : ' · added by you'}</span>${s.note ? `<p>${esc(s.note)}</p>` : ''}${tlStrip(s)}</div><button class="st-act" data-action="tl-fix" data-id="${s.uid}">Fix</button></li>`;
      })
      .join(
        '',
      )}</ol>${list.some((s) => s.est) ? '<p class="filter-note">Times marked "about" were worked out, not tapped. Fix any of them.</p>' : ''}`
  );
}

// The map shows the day you are looking at: numbered pins joined in order, and a blue dot for
// the phone while its location is fresh. Nothing is drawn on top of the map.
function tlMap() {
  if (!TL?.map) return;
  const { map, layer } = TL,
    all = !TL.catch && TL.day === tlToday() && tlOver(), // home again: the whole trip
    list = TL.catch ? tlCatchPins() : all ? TL.log.stops.filter((s) => !s.away) : tlDay(TL.day),
    color = tlInk(),
    pts = list.map((s) => [s.lat, s.lon]);
  layer.clearLayers();
  if (!TL.catch && TL.day === tlToday() && tlSoon()) return tlSoonMap(color);
  if (pts.length > 1) L.polyline(pts, { color, weight: 3, opacity: 0.9 }).addTo(layer);
  list.forEach((s, i) =>
    L.marker([s.lat, s.lon], {
      title: s.name,
      keyboard: false,
      icon: L.divIcon({
        className: '',
        html: `<div class="st-pin" style="--day:${color}">${i + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
    }).addTo(layer),
  );
  if (tlFresh() && TL.day === tlToday()) {
    L.marker([TL.pos.lat, TL.pos.lon], {
      title: 'Where you are',
      keyboard: false,
      icon: L.divIcon({
        className: '',
        html: '<div class="lg-you"></div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
    }).addTo(layer);
    pts.push([TL.pos.lat, TL.pos.lon]);
  }
  if (!pts.length) return;
  if (pts.length === 1) return map.setView(pts[0], 15, { animate: false });
  map.fitBounds(L.latLngBounds(pts), {
    padding: [44, 44],
    maxZoom: 15,
    animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
}
// Before the trip the map shows the road ahead: the trip's cities in order, named, dashed between,
// in place of a close-up of the first city with nothing on it.
function tlSoonMap(color) {
  const { map, layer } = TL,
    cities = S.trip.map((id) => C[id]).filter(Boolean),
    pts = cities.map((c) => [c.lat, c.lon]);
  if (!pts.length) return;
  if (pts.length > 1)
    L.polyline(pts, { color, weight: 3, opacity: 0.8, dashArray: '2 8' }).addTo(layer);
  cities.forEach((c, i) =>
    L.marker([c.lat, c.lon], {
      title: c.name,
      keyboard: false,
      icon: L.divIcon({
        className: '',
        html: `<div class="st-pin tl-soon-pin" style="--day:${color}">${i + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
    }).addTo(layer),
  );
  // Names as layers of their own, so clearing the layer takes them too.
  cities.forEach((c) =>
    L.tooltip({ permanent: true, direction: 'right', offset: [14, 0], className: 'tl-soon-tip' })
      .setLatLng([c.lat, c.lon])
      .setContent(esc(c.name))
      .addTo(layer),
  );
  if (pts.length === 1) return map.setView(pts[0], 10, { animate: false });
  map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 10, animate: false });
}

// Every change goes through here: snapshot, change, save, redraw, and offer to undo. On a shared
// trip the change is worked out by comparing before and after, and queued to send.
function tlChange(fn, msg) {
  if (TL.shared) {
    const was = JSON.parse(JSON.stringify(TL.log.stops));
    fn();
    return tgQueue(tsDiff(TL.view.log, was, TL.log.stops), msg);
  }
  const before = JSON.stringify(TL.log.stops);
  fn();
  tlSort(TL.log.stops);
  if (!tlWrite()) {
    TL.log.stops = JSON.parse(before);
    return tlShow();
  }
  tlShow();
  toast(msg, {
    label: 'Undo',
    run() {
      if (!TL) return;
      TL.log.stops = JSON.parse(before);
      tlWrite();
      tlShow();
    },
  });
}
function tlHere(stop) {
  const now = tlNow(),
    today = tlToday(),
    // The first place logged in a country on this trip gets its stamp pressed on the screen.
    city = C[stop.place ? P[stop.place]?.cityId : stop.city],
    newCountry = city && !TL.log.stops.some((s) => C[s.city]?.country === city.country);
  tlChange(
    () => {
      const open = tlOpen();
      if (open && TL.shared) {
        // Shared: the open stop ends by itself when the next one begins. A slip within the same
        // minute replaces it, but only when it is yours alone.
        if (open.in === now && open.rows?.length === 1 && open.mine)
          TL.log.stops.splice(TL.log.stops.indexOf(open), 1);
      } else if (open) {
        // Logged within the same minute: a slip, so the new place replaces the open one.
        if (open.in === now) TL.log.stops.splice(TL.log.stops.indexOf(open), 1);
        else Object.assign(open, { out: now, est: false });
      }
      TL.log.stops.push(tlClean({ ...stop, uid: tlUid(), date: today, in: now, out: '' }));
      TL.day = today;
    },
    `${stop.name || P[stop.place]?.name} logged at ${tpClock(now)}.`,
  );
  if (newCountry && TL.log.stops.some((s) => s.city === city.id))
    mvBigStamp(city, stDate(today, { day: 'numeric', month: 'short', year: 'numeric' }));
  if (stStacked()) window.scrollTo({ top: 0 });
}
const tlPlaceStop = (p) => ({ place: p.id });
// A place chosen in the picker: logged now, given to a catch-up group, or put in a suggestion.
function tlPicked(stop) {
  if (TL.picking === 'fix') tgFixPlace(stop);
  else if (TL.picking >= 0) tlCatchPlace(stop);
  else tlHere(stop);
}
function tlLocate() {
  if (!navigator.geolocation) return toast('This browser cannot share your location.');
  toast('Finding where you are…', null, 10000);
  navigator.geolocation.getCurrentPosition(
    (g) => {
      if (!TL) return;
      // Kept in memory only, for ten minutes, to suggest a place. Never saved.
      TL.pos = { lat: g.coords.latitude, lon: g.coords.longitude, at: Date.now() };
      $('.toast')?.remove();
      tlShow();
    },
    (e) => {
      if (!TL) return;
      toast(
        e.code === 1
          ? 'Location is off for this site. You can still choose the place yourself.'
          : 'Could not find your location. You can still choose the place yourself.',
      );
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
  );
}
// "Somewhere else": a search over the trip's cities, nearest first when the location is known.
// With `g`, it chooses the place for a catch-up group instead of logging one now.
function tlElse(g = -1) {
  const now = g < 0 && tlFresh();
  TL.picking = g;
  showModal(
    `<div class="modalcontent lg-modal tl-modal"><h2 id="modal-heading">${g < 0 ? 'Where are you?' : 'Where was this?'}</h2><p class="lead">${now ? 'Nearest first.' : g < 0 && tlPlanned().length ? 'Today’s plan first, then your saved places.' : 'Your saved places first, then the most visited.'}</p><input class="tl-search" type="search" placeholder="Search places" aria-label="Search places" autocomplete="off" maxlength="60"><ul class="lg-pick" id="tl-pick">${tlPickHtml('')}</ul><div class="tl-world" id="tl-world" hidden><button class="btn light small" data-action="tl-world">${icon('search')} <span>Search the whole map</span></button><ul class="lg-pick" id="tl-world-list"></ul><p class="filter-note">Your search words and the city go to <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>’s search. Your location does not. Map data © OpenStreetMap contributors.</p></div><form class="lg-add tl-add"><label for="tl-newplace">Not listed? Add it yourself</label><div><input id="tl-newplace" maxlength="60" placeholder="Name of the place" autocomplete="off" required><button class="btn small">Add</button></div><p class="filter-note">${now ? 'It is pinned where you are standing.' : 'It is pinned in the middle of the city. You can move it later.'} ${TL.shared ? 'Everyone on the trip sees it.' : 'Only you see it.'}</p></form></div>`,
    g < 0 ? 'Where are you?' : 'Where was this?',
  );
}
// The day a place is being chosen for: a catch-up group's, a stop's (for a suggestion), or today.
const tlPickDate = () =>
  TL.picking === 'fix'
    ? TL.log.stops.find((s) => s.uid === TL.fixing?.uid)?.date || tlToday()
    : TL.picking >= 0
      ? TL.catch.groups[TL.picking].date
      : tlToday();
function tlPickHtml(q) {
  const open = TL.picking === -1 ? tlOpen()?.place : '',
    list = forgive(
      tlCandidates(tlPickDate()).filter((p) => p.id !== open),
      q,
      'tlpick',
      (p) => [p.name, p.local?.name, p.area],
    ).slice(0, 30);
  if (!list.length) return `<li class="tl-none">No match in your trip’s cities. Add it below.</li>`;
  return list
    .map(
      (p) =>
        `<li><button data-action="tl-choose" data-id="${p.id}">${lgThumb({ id: p.id })}<span><strong>${esc(p.name)}</strong><small>${esc(p.area || C[p.cityId].name)}${TL.picking < 0 && tlFresh() ? ' · ' + tlKm(stKm(TL.pos, p)) : S.saved.includes(p.id) ? ' · saved' : ''}</small></span></button></li>`,
    )
    .join('');
}
// ---------- The whole map: OpenStreetMap search (Nominatim), one search per tap ----------
// Its rules: no search-as-you-type, at most one request a second, and credit the data.
const TL_NOMINATIM = 'https://nominatim.openstreetmap.org/search';
let tlWorldAt = 0;
const tlPlain = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
async function tlWorld(q) {
  q = q.trim().slice(0, 60);
  const list = $('#tl-world-list');
  if (q.length < 3 || !list) return;
  if (!navigator.onLine)
    return toast('Searching the whole map needs signal. Add the place yourself for now.');
  if (Date.now() - tlWorldAt < 1100) return;
  tlWorldAt = Date.now();
  const c = C[tlCityToday(tlPickDate())],
    params = new URLSearchParams({
      q,
      format: 'jsonv2',
      limit: '8',
      namedetails: '1',
      extratags: '1',
      'accept-language': 'en',
    });
  // Around the city you are in (not your exact spot), so "station" finds the near one.
  if (c) {
    params.set(
      'viewbox',
      [c.lon - 0.4, c.lat + 0.4, c.lon + 0.4, c.lat - 0.4].map((v) => v.toFixed(3)).join(','),
    );
    params.set('bounded', '1');
  }
  list.innerHTML = '<li class="tl-none">Searching the map…</li>';
  let rows;
  try {
    const res = await fetch(`${TL_NOMINATIM}?${params}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(res.status);
    rows = await res.json();
  } catch {
    if (list.isConnected)
      list.innerHTML =
        '<li class="tl-none">The map search did not answer. Try again, or add the place yourself.</li>';
    return;
  }
  if (!TL || !list.isConnected) return;
  TL.world = (Array.isArray(rows) ? rows : []).map(tlFromOsm).filter(Boolean);
  list.innerHTML = TL.world.length
    ? TL.world
        .map((r, i) => {
          const g = tlMatch(r);
          return `<li><button data-action="tl-osm" data-i="${i}">${g ? lgThumb({ id: g.place }) : `<span class="tl-osmpin">${icon('pin')}</span>`}<span><strong>${esc(g ? P[g.place].name : r.name)}</strong><small>${esc(g ? 'In the guide' : [r.local, r.area].filter(Boolean).join(' · '))}${TL.picking < 0 && tlFresh() ? ' · ' + tlKm(stKm(TL.pos, r)) : ''}</small></span></button></li>`;
        })
        .join('')
    : `<li class="tl-none">The map has nothing called that${c ? ' near ' + esc(c.name) : ''}. Add it yourself below.</li>`;
}
// One Nominatim row as a stop of your own, with its OpenStreetMap id kept as its identity.
function tlFromOsm(r) {
  const lat = Number(r?.lat),
    lon = Number(r?.lon),
    nd = r?.namedetails || {},
    name = tlStr(
      nd['name:en'] || r?.name || nd.name || String(r?.display_name || '').split(',')[0],
      60,
    );
  if (!name || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
  const osm = `${r.osm_type}/${r.osm_id}`,
    local = tlStr(nd.name, 80),
    parts = String(r.display_name || '')
      .split(',')
      .map((x) => x.trim()),
    near = CITIES.map((x) => [x, stKm(x, { lat, lon })]).sort((a, b) => a[1] - b[1])[0];
  return {
    name,
    local: local && tlPlain(local) !== tlPlain(name) ? local : '',
    area: tlStr(parts.slice(1, 3).join(', '), 60) || 'From the map',
    city: near && near[1] < 60 ? near[0].id : '',
    lat,
    lon,
    osm: TL_OSM.test(osm) ? osm : '',
    wikidata: /^Q\d{1,12}$/.test(r.extratags?.wikidata || '') ? r.extratags.wikidata : '',
  };
}
// A map result that is already a guide place: the same Wikidata item, or the same name
// within 250 m. Then it is logged as the guide place, never as a second copy of it.
function tlMatch(r) {
  let best = null;
  for (const c of CITIES) {
    if (stKm(c, r) > 80) continue;
    for (const x of c.items) {
      const p = P[x.id];
      if (!p?.lat) continue;
      if (r.wikidata && p.wikidata === r.wikidata) return tlPlaceStop(p);
      const n = tlPlain(r.name),
        same =
          n &&
          (tlPlain(p.name) === n ||
            tlPlain(p.local?.name) === n ||
            (r.local && tlPlain(p.local?.name) === tlPlain(r.local)));
      if (same && stKm(p, r) < 0.25) best ||= tlPlaceStop(p);
    }
  }
  return best;
}
function tlFix(uid) {
  const s = TL.log.stops.find((x) => x.uid === uid);
  if (!s) return;
  // Someone else's stop on a shared trip: the change goes to them as a suggestion.
  if (TL.shared && !tgCanEdit(s)) return tgSuggest(uid);
  // A stop friends logged too stays when you remove your part of it.
  const others = TL.shared ? s.rows.filter((r) => r.by && r.by !== tsMe()).map((r) => r.by) : [];
  showModal(
    `<div class="modalcontent lg-modal tl-modal"><h2 id="modal-heading">${esc(s.name)}</h2><p class="lead">${esc(stDate(s.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</p><form class="lg-times tl-fix" data-id="${s.uid}"><label>Arrived<input type="time" name="in" value="${s.in}" required></label><label>Left<input type="time" name="out" value="${s.out}" ${s.out ? 'required' : ''}></label>${tlFixPhotos(s)}<label class="tl-note">Note<textarea name="note" maxlength="600" rows="3" placeholder="What happened here?">${esc(s.note)}</textarea></label><div class="actions"><button class="btn">Save</button><button type="button" class="btn text tl-remove" data-action="tl-remove" data-id="${s.uid}">${others.length ? 'Remove what you logged' : 'Remove this stop'}</button></div></form>${others.length ? `<p class="filter-note">${esc(tgNames([...new Set(others)].map((id) => tgName(TL.view.log, id))))} logged it too, so the stop stays with their part.</p>` : ''}${s.out ? '' : '<p class="filter-note">Leave "Left" empty while you are still here.</p>'}</div>`,
    'Fix the stop',
  );
  tlpFill($('.tl-modal'));
}
// The fix sheet's photos: each with a remove button, then the way to add more, or, when the stop
// holds five, how to make room (removing one keeps the sheet open, so a swap is two taps).
const tlFixPhotos = (s) =>
  `<div class="tl-note tl-fixphotos"><span>Photos <small>${s.photos.length} of ${TLP_MAX}</small></span><div class="tl-strip">${s.photos.map((x) => `<span class="tl-shot">${tlpImg(x.id)}${x.mine === false ? '' : `<button type="button" data-action="tl-unphoto" data-id="${s.uid}" data-k="${esc(x.id)}" aria-label="Remove this photo">${icon('close')}</button>`}</span>`).join('')}</div>${tlAddPhoto(s, false, s.photos.some((x) => x.mine !== false) ? 'Tap × on one to make room.' : '')}</div>`;
// A stop's photos as a row of small squares, and the button that adds more.
const tlStrip = (s) =>
  s.photos.length
    ? `<div class="tl-strip">${s.photos.map((x) => tlpImg(x.id)).join('')}</div>`
    : '';
const tlAddPhoto = (s, swap = false, room = '') =>
  s.photos.length < TLP_MAX
    ? `<label class="st-act tl-addphoto">${icon('camera')}<span>${s.photos.length ? `${s.photos.length} of ${TLP_MAX} photos` : 'Add a photo'}</span><input type="file" accept="image/*" multiple data-uid="${s.uid}"></label>`
    : swap
      ? `<button class="st-act tl-addphoto" data-action="tl-fix" data-id="${s.uid}">${icon('camera')}<span>${TLP_MAX} of ${TLP_MAX} · swap one</span></button>`
      : `<p class="tl-fullnote">A place holds ${TLP_MAX}.${room ? ' ' + room : ''}</p>`;
async function tlPhotos(input) {
  const s = TL?.log.stops.find((x) => x.uid === input.dataset.uid),
    files = [...(input.files || [])];
  input.value = '';
  if (!s || !files.length) return;
  const room = TLP_MAX - s.photos.length;
  toast('Adding…', null, 20000);
  const kept = await tlpAdd(files, room);
  if (!TL) return;
  const fresh = TL.log.stops.find((x) => x.uid === s.uid);
  if (!kept.length || !fresh)
    return toast('That photo could not be added. Try another, or free some space.');
  const extra = files.length - room,
    first = !TL.shared && !tlDay(tlToday()).some((x) => x.photos.length);
  kept.forEach((x) => snNew.add(x.id));
  navigator.vibrate?.(12);
  closeModal('user');
  tlChange(
    () => fresh.photos.push(...kept.map((x) => ({ id: x.id, t: x.t, caption: '' }))),
    (first && fresh.date === tlToday()
      ? `Today’s first photo, at ${fresh.name}.`
      : `${kept.length} ${kept.length === 1 ? 'photo' : 'photos'} added to ${fresh.name}.`) +
      (extra > 0
        ? ` A stop holds ${TLP_MAX}, so ${extra} ${extra === 1 ? 'was' : 'were'} left out.`
        : ''),
  );
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-action^="tl-"]');
  if (!b || !TL) return;
  const a = b.dataset.action;
  if (a === 'tl-day') {
    TL.day = b.dataset.id;
    TL.catch = null;
    history.replaceState(history.state, '', TL.day === tlToday() ? '#/log' : `#/log/${TL.day}`);
    tlShow();
  } else if (a === 'tl-here' && validPlace(b.dataset.id)) tlHere(tlPlaceStop(P[b.dataset.id]));
  else if (a === 'tl-else') tlElse();
  else if (a.startsWith('tl-c-')) tlCatchAction(a, b);
  else if (a === 'tl-locate') tlLocate();
  else if (a === 'tl-world') tlWorld($('.tl-search')?.value || '');
  else if (a === 'tl-osm') {
    const r = TL.world?.[Number(b.dataset.i)];
    if (!r) return;
    closeModal('user');
    tlPicked(tlMatch(r) || r);
  } else if (a === 'tl-choose' && validPlace(b.dataset.id)) {
    closeModal('user');
    tlPicked(tlPlaceStop(P[b.dataset.id]));
  } else if (a === 'tl-left') {
    const open = tlOpen();
    if (!open) return;
    const now = tlNow();
    if (open.in === now) return toast('You only just arrived. Fix the times if you need to.');
    tlChange(
      () => Object.assign(open, { out: now, left: true, est: false }),
      `Left ${open.name} at ${tpClock(now)}.`,
    );
  } else if (a === 'tl-fix') tlFix(b.dataset.id);
  else if (a === 'tl-unphoto') {
    const s = TL.log.stops.find((x) => x.uid === b.dataset.id);
    if (!s) return;
    tlChange(() => (s.photos = s.photos.filter((x) => x.id !== b.dataset.k)), 'Photo removed.');
    // The sheet stays open with the photos redrawn, so the add button is right there for a swap.
    const box = $('.tl-modal .tl-fixphotos'),
      now = TL?.log.stops.find((x) => x.uid === b.dataset.id);
    if (!box || !now) return closeModal('user');
    box.outerHTML = tlFixPhotos(now);
    tlpFill($('.tl-modal'));
  } else if (a === 'tl-remove') {
    const s = TL.log.stops.find((x) => x.uid === b.dataset.id);
    if (!s) return;
    closeModal('user');
    tlChange(() => TL.log.stops.splice(TL.log.stops.indexOf(s), 1), `${s.name} removed.`);
  }
});
document.addEventListener('change', (ev) => {
  if (TL && ev.target.matches('.tl-addphoto input')) tlPhotos(ev.target);
});
document.addEventListener('input', (ev) => {
  if (TL && ev.target.matches('.tl-search')) {
    $('#tl-pick').innerHTML = tlPickHtml(ev.target.value);
    $('#tl-world').hidden = ev.target.value.trim().length < 3;
    $('#tl-world-list').innerHTML = '';
  }
});
document.addEventListener('submit', (ev) => {
  const f = ev.target;
  if (!TL || !f.closest('.tl-modal')) return;
  ev.preventDefault();
  if (f.matches('.tl-add')) {
    const name = tlStr($('#tl-newplace').value, 60);
    if (!name) return;
    const c = C[tlCityToday(tlPickDate())],
      at = TL.picking < 0 && tlFresh() ? TL.pos : c;
    if (!at) return toast('Share your location or plan a trip first, so we know where to pin it.');
    closeModal('user');
    const same = tlCandidates(tlPickDate()).find(
      (p) =>
        tlPlain(p.name) === tlPlain(name) || (p.local && tlPlain(p.local.name) === tlPlain(name)),
    );
    tlPicked(
      same
        ? tlPlaceStop(same)
        : { name, area: 'Added by you', city: c?.id || '', lat: at.lat, lon: at.lon },
    );
  } else if (f.matches('.tl-fix')) {
    const s = TL.log.stops.find((x) => x.uid === f.dataset.id),
      v = Object.fromEntries(new FormData(f));
    if (!s) return;
    const tin = tlTime(v.in),
      out = tlTime(v.out);
    if (!tin) return toast('Add the time you arrived.');
    if (out && stMins(out) <= stMins(tin))
      return toast('The leaving time has to be after the arrival.');
    if (!out && (s.out || s.date !== tlToday() || tlOpen() !== s))
      return toast('Add the time you left.');
    closeModal('user');
    tlChange(
      () =>
        Object.assign(s, {
          in: tin,
          out,
          est: false,
          left: Boolean(out),
          note: tlStr(v.note, 600),
        }),
      'Saved.',
    );
  }
});
