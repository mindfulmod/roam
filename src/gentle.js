// Gentle days: travelling with little ones or with older parents. The worries are the same few:
// too much in a day, nowhere to sit, a nap or a rest that never comes, a long walk to the gate,
// and not knowing which sights suit the family. Surveys of older travellers put physical limits
// first among what keeps them home (AARP travel research 2025: mobility and stamina); parents of
// young kids name keeping them happy and finding a rest (see src/kids.js for the sources).
//
// What this adds, on top of With kids (src/kids.js) and Easy on the legs (src/legs.js):
// - "Older or slower walkers" (S.gentle): a trip setting and a switch on the legs card. The plan
//   keeps two things a day and two hours less (06-trip.js citySchedule), and Go easy on my legs
//   turns on (rides past 10 min on foot).
// - A rest after lunch in the day plan, between the morning and afternoon stops, when little ones
//   (under 6) or slower walkers are along: back to the stay, or a sit-down near the stops.
//   Far from the stay (Belém) both sights come first and the way back after them, or the rest is
//   a seat near by: never a ride home and out again.
// - One real climb a day (06-trip.js cityAuto, edges.js), and no first stop before 9 (nextup.js).
// - Today: the same rest, leading around midday, and in Next up from the morning's last tick, or
//   1 pm, until 3 (gnRestNext).
// - "Some go on" (gnApart*): two want the castle, two want a chair. The ones who go pick a place, a
//   steep one first, and when to be back at the stay; Next up then says when to leave. It needs no
//   account and no second phone: parents get it as a plain message. On a trip shared in the app
//   the group's own way to split up opens instead (src/split.js).
// - Kids along: "Kids like it" on the city's kid sights in the day plan and the place sheet.
// - Ready to go: "Help at the airport" (free wheelchair or a ride to the gate, asked 48 h ahead).
// - Pack: shoes already walked in, and a cushion for long rides.

const GN_REST = '1–3 pm';
const GN_PACE = 'Gentle days: two things, a rest after lunch, rides past 10 min on foot';

// Does this trip want a rest after lunch: little ones or slower walkers along.
function gnRestDay() {
  return S.kids === 'small' || Boolean(S.gentle);
}

// Trip settings and the legs card both set it; on also turns on Go easy on my legs.
function gnSet(on) {
  S.gentle = Boolean(on);
  if (on && typeof ezSetEasy === 'function') ezSetEasy(true);
  persist();
}

// On the legs card, when the city is on the trip: one pill, pressed when slower walkers are along.
function gnSetHtml(c) {
  if (!S.trip.includes(c.id)) return '';
  return `<div class="kd-along gn-along" role="group" aria-label="Slower walkers on this trip"><span>${icon('calendar')}Older parents or slower walkers?</span><button type="button" class="kd-set gn-set" data-action="gn-set" aria-pressed="${Boolean(S.gentle)}">Plan gentle days</button></div>`;
}

// Where the rest falls: after how many of the day's stops, and whether back at the stay or on a seat
// near by. `at` holds the times set by hand.
const GN_FAR = 25; // minutes from the stay past which nobody rides home and out again
function gnRestAt(c, items, at = null) {
  const half = Math.ceil(items.length / 2),
    base = nuPoint(S.stays[c.id]) || nuPoint(c),
    away = (p) => (base && nuPoint(p) ? mvLeg(base, p, c).min : 0);
  if (!items.some((p) => away(p) > GN_FAR)) return { after: half, home: true };
  const am =
    items.every((p) => away(p) > GN_FAR && timeRank(p) < 4 && !at?.[p.id]) &&
    plannedHours(items) <= 4;
  return am ? { after: items.length, home: true } : { after: half, home: false };
}

// The rest between the morning and the afternoon. Back to the stay when it is on file; a
// sit-down near the stops when one of our places is close (src/legs.js ezRestPick).
function gnRestHtml(c, items, at = null) {
  if (!gnRestDay() || !items || items.length < 2) return '';
  const stay = S.stays[c.id],
    where = gnRestAt(c, items, at),
    last = items[where.after - 1],
    pick = typeof ezRestPick === 'function' ? ezRestPick(c, items) : null,
    nap = S.kids === 'small' ? ' · a nap for little ones' : '';
  const place =
    where.after === items.length
      ? ''
      : pick
        ? `<button type="button" class="ez-rest gn-spot" data-action="place" data-id="${pick.p.id}"><span class="ez-rpic" aria-hidden="true">${photoTag(pick.p.id, '', true, true)}</span><span><small>${icon('bench')}Or sit down nearby</small><b>${esc(pick.p.name)}</b><small>About ${pick.min} min from ${esc(pick.near.name)}</small></span></button>`
        : where.home || !nuPoint(last)
          ? ''
          : `<a class="ez-rest gn-spot" href="${esc(ezCafes(last))}" target="_blank" rel="noopener noreferrer"><span class="ez-rpic ez-bench" aria-hidden="true">${icon('bench')}</span><span><b>Cafés near ${esc(last.name)}</b><small>In Maps ↗</small></span></a>`;
  return `<div class="gn-rest" role="note"><span class="gn-badge" aria-hidden="true">${icon('moon')}</span><span class="gn-words"><b>Rest after lunch</b><small>${GN_REST} · ${where.home ? `back to ${stay ? esc(stay.label) : 'your stay'}` : 'a seat near by, your stay is far'}${nap}</small></span></div>${place}`;
}

// Today, around midday: the same rest, with the way back to the stay. Next up says it once the
// morning is behind you.
function gnTodayHtml(c, d, date) {
  if (!gnRestDay() || d.to || !(d.items || []).length) return '';
  const dates = rdDates(),
    up = dates && nuPick(dates)?.id;
  if (up === `rest-${date}` || gnApart()) return '';
  const stay = S.stays[c.id],
    home = !d.items.some((p) => p.excursion) && gnRestAt(c, d.items, d.day?.at).home;
  return `<div class="gn-today"><p class="rd-line gn-line">${icon('moon')}<span><b>Rest after lunch</b> · ${GN_REST}${home ? '' : ' · a seat near by'}${S.kids === 'small' ? ' · little ones nap' : ''}</span></p>${stay && home ? `<button type="button" class="btn light small" data-action="rd-stay" data-id="${c.id}">${icon('home')} Back to my stay</button>` : ''}</div>`;
}
// The rest as a line of its own in Next up: from noon once the morning's stops are ticked, else from
// 1 pm, until 3. Null when it is not time, or it was ticked off.
function gnRestNext(mins, items, been, c, d, today) {
  if (!gnRestDay() || d.to || !items.length || mins < 720 || mins >= 900) return null;
  const id = `rest-${today}`;
  if (nuDone(today).includes(id)) return null;
  const bed = nuPoint(S.stays[c.id]),
    out = items.some((p) => p.excursion),
    at = gnRestAt(c, items, d.day?.at),
    am = items.slice(0, at.after),
    open = items.filter((p) => !been.has(p.id));
  // Out of town all day: the day keeps its own pace, and Today says to sit down.
  if (out || (mins < 780 && am.some((p) => !been.has(p.id)))) return null;
  return {
    id,
    title: 'Rest after lunch',
    ico: 'moon',
    go: at.home ? bed : null,
    way: `${at.home ? `Back to ${S.stays[c.id]?.label || 'your stay'}` : 'A seat near by'}, until about 3 pm`,
    then: open[0]?.name || '',
    part: S.people > 1 && at.home ? (geTrip() ? 'ge-meet' : 'gn-part') : '',
    quiet: true,
  };
}

// ---------------------------------------------------------------- some rest, some go on
// This phone only: { at: minutes, go: place id or '' }, for the day it was set.
const gnApartKey = () => `tr-apart:${tlToday()}`;
function gnApart() {
  try {
    const a = JSON.parse(lvGet(gnApartKey()) || 'null');
    if (!a || !Number.isFinite(a.at)) return null;
    const over = nuMins(tlNow()) >= a.at + NU_GRACE || nuDone(tlToday()).includes(gnApartKey());
    return over ? null : { at: a.at, go: validPlace(a.go) ? a.go : '' };
  } catch {
    return null;
  }
}
// Next up while apart: the place, then when to leave to be back.
function gnApartNext(mins, been, from, here) {
  const a = gnApart();
  if (!a) return null;
  const stay = S.stays[here.id],
    bed = nuPoint(stay),
    p = a.go ? P[a.go] : null,
    start = nuPoint(p) || from,
    back = {
      at: a.at,
      id: gnApartKey(),
      title: `Back to ${stay?.label || 'the others'}`,
      ico: 'friends',
      go: bed,
      by: bed && start && start !== bed ? nuFive(nuBy(a.at, start, bed, here)) : null,
    };
  if (!p || been.has(p.id) || (back.by ?? a.at) - mins <= SPL_LEAVE) return back;
  return {
    title: p.name,
    ico: 'pin',
    place: p.id,
    go: nuPoint(p),
    way: from && nuPoint(p) ? mvLegWords(mvLeg(from, p, here)) : '',
    later: { at: a.at, title: 'back with the others' },
  };
}
// What to do meanwhile: short stops near the stay that are on no other day, the steep ones first,
// since those are what the others are glad to miss, then the other sights, then markets and bites.
function gnAhead(c, day) {
  const base = nuPoint(S.stays[c.id]) || c,
    planned = new Set(rdDayList().flatMap((d) => (d.items || []).map((p) => p.id)));
  return c.items
    .map((x) => P[x.id])
    .filter(
      (p) =>
        !p.excursion &&
        p.duration <= 2 &&
        timeRank(p) < 5 &&
        !planned.has(p.id) &&
        !S.visited.includes(p.id) &&
        !crShutOn(p, day) &&
        !wkShutOn(p, day) &&
        nuPoint(p) &&
        mvLeg(base, p, c).min <= GN_FAR,
    )
    .sort(
      (a, b) =>
        (b.legs?.[0] === 2) - (a.legs?.[0] === 2) ||
        (b.kind === 'see') - (a.kind === 'see') ||
        (a.priority || 9) - (b.priority || 9) ||
        hav(base, a) - hav(base, b),
    )
    .slice(0, 4);
}
let gnForm = { go: '', at: 0 };
function gnPartSheet() {
  const c = C[geCityToday()],
    now = nuMins(tlNow()),
    first = Math.ceil((now + 60) / 30) * 30,
    times = [0, 30, 60, 120].map((x) => first + x).filter((t) => t < 1320);
  if (!times.includes(gnForm.at)) gnForm.at = times.find((t) => t >= 930) || times.at(-1);
  const chip = (on, key, val, ico, label, small = '') =>
    `<button type="button" class="ge-chip${on ? ' on' : ''}" data-action="gn-pick" data-key="${key}" data-id="${esc(val)}" aria-pressed="${on}">${icon(ico)}<span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</span></button>`;
  return `<div class="modalcontent gn-part"><h2 tabindex="-1">Some of us go on</h2><p>The others rest at ${esc(S.stays[c.id]?.label || 'the stay')}.</p><p class="ge-q">${icon('route')} Where to?</p><div class="ge-chips" role="group" aria-label="Where to?">${gnAhead(
    c,
    tlToday(),
  )
    .map((p) =>
      chip(
        gnForm.go === p.id,
        'go',
        p.id,
        p.legs?.[0] === 2 ? 'stairs' : 'pin',
        p.name,
        p.legs?.[0] === 2 ? 'A real climb' : '',
      ),
    )
    .join(
      '',
    )}${chip(!gnForm.go, 'go', '', 'walk', 'Just a wander')}</div><p class="ge-q">${icon('clock')} Back by</p><div class="ge-chips" role="group" aria-label="Back by">${times.map((t) => chip(gnForm.at === t, 'at', t, 'clock', lvClock(t))).join('')}</div><div class="actions"><button type="button" class="btn" data-action="gn-go">${icon('check')} Set it</button><button type="button" class="btn light" data-action="gn-tell">${icon('share')} Set it and tell them</button></div></div>`;
}
function gnPartSet() {
  lvSet(gnApartKey(), JSON.stringify(gnForm));
  closeModal();
  brDraw();
}
// Plain words for someone without the app.
function gnPartWords() {
  const stay = S.stays[geCityToday()];
  return `Have a good rest. ${gnForm.go ? `We’re at ${P[gnForm.go].name}` : 'We’re out for a wander'}, back ${stay ? `at ${stay.label} ` : ''}by ${lvClock(gnForm.at)}.`;
}
function gnTodayNow() {
  const h = new Date().getHours();
  return h >= 11 && h < 15;
}

// Kids along: is this one of the city's sights kids enjoy (data/kids.json places).
function gnKidPlace(p) {
  if (!S.kids || !p) return false;
  const c = C[p.cityId];
  return Boolean(c?.kids?.places?.includes(p.id));
}
function gnKidPill(p) {
  return gnKidPlace(p) ? `<span class="pill gn-kid">${icon('kids')}Kids like it</span>` : '';
}
function gnPlaceHtml(p) {
  return gnKidPlace(p)
    ? `<p class="gn-kidline">${icon('kids')}<span><b>Good with kids</b><small>One of our picks for little ones here</small></span></p>`
    : '';
}

// Help on and off the train, where a country runs it for free. Checked Dec 2026 on renfe.com.
const GN_RAIL = {
  Spain: {
    name: 'Adif Acerca',
    tel: '+34917744040',
    show: '+34 917 744 040',
    url: 'https://www.renfe.com/es/en/travel/informacion-util/servicio-de-asistencia',
  },
};
function gnRailHtml() {
  const on = new Set(
    S.trip.slice(1).flatMap((id, i) => {
      const [a, b] = [C[S.trip[i]], C[id]];
      return a.country === b.country && !tvDrive(a, b) && tvWord(a, b) === 'train'
        ? [a.country]
        : [];
    }),
  );
  return [...on]
    .filter((k) => GN_RAIL[k])
    .map((k) => {
      const r = GN_RAIL[k];
      return `<p>${icon('train')} <b>Trains in ${esc(k)}</b>: ${esc(r.name)} helps you to your seat, free. Ask when you book, or call <a href="tel:${r.tel}">${r.show}</a> at least 12 hours before. ${external(r.url, 'renfe.com ↗')}</p>`;
    })
    .join('');
}

// Before you book a room (src/room.js card, and Places to sleep in Ready to go).
function gnRoomRows() {
  return [
    ['lift', 'A lift all the way to the room'],
    ['drop', 'A walk-in shower'],
    S.people > 2 && ['key', 'Rooms on the same floor'],
  ].filter(Boolean);
}
const gnRoomHtml = () =>
  S.gentle
    ? `<p class="gn-ask">${icon('chat')}<span>Ask before you book: ${esc(listNames(gnRoomRows().map(([, t]) => t.replace(/^A /, 'a ').replace(/^R/, 'r'))))}</span></p>`
    : '';

// Ready to go (src/ready.js): help at the airport, when slower walkers are along.
function gnReadyRow() {
  if (!S.gentle) return null;
  return {
    id: 'assist',
    ico: 'plane',
    title: 'Help at the airport',
    short: 'Free · ask 48 h before you fly',
    more: `${gnRailHtml()}<p>A wheelchair or a ride to the gate, help through security, boarding first. It’s free.</p><p>Ask the airline when you book, at the latest 48 hours before. Bringing a walker or chair? Tell them too.</p><p>${external('https://otc-cta.gc.ca/eng/publication/accessible-travel-all-everywhere', 'Planning ahead, otc-cta.gc.ca ↗')}</p>`,
  };
}

// The packing list (src/pack.js): two things that make long days kinder on older legs.
function gnPackRows() {
  if (!S.gentle) return [];
  return [
    { id: 'gn-shoes', ico: 'shoe', title: 'Shoes they’ve already walked in', why: [] },
    { id: 'gn-cushion', ico: 'bench', title: 'A small cushion for long rides', why: [] },
  ];
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="gn-set"]');
  if (!b) return;
  gnSet(!S.gentle);
  for (const x of $$('.gn-set')) x.setAttribute('aria-pressed', String(S.gentle));
  // The legs switch beside it turns on with it.
  if (S.gentle)
    for (const x of $$('.ez-easy')) {
      x.setAttribute('aria-pressed', 'true');
      const s = x.querySelector('small');
      if (s) s.textContent = 'On: a ride past 10 min on foot';
    }
  toast(
    S.gentle
      ? 'Gentle days in your plan, with a rest after lunch.'
      : 'Days back to your usual pace.',
  );
});
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="gn-"]');
  if (!b) return;
  const { action, key, id } = b.dataset;
  if (action === 'gn-part') {
    gnForm = { go: gnAhead(C[geCityToday()], tlToday())[0]?.id || '', at: 0 };
    showModal(gnPartSheet(), 'Some of us go on');
  } else if (action === 'gn-pick') {
    gnForm[key] = key === 'at' ? Number(id) : id;
    $('.gn-part').outerHTML = gnPartSheet();
    $(`.gn-part [data-key="${key}"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  } else if (action === 'gn-go') gnPartSet();
  else if (action === 'gn-tell') {
    const text = gnPartWords();
    gnPartSet();
    sfSend(text, 'Copied. Paste it to the others.');
  }
});
