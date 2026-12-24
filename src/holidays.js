// Holidays and days off: the small shock of a shut door. People plan a day around a market, a
// museum or a shop and arrive on a public holiday, a Sunday when the shops stay shut, a Monday
// when museums rest, or in a holiday week when every train is full. All of it is known ahead.
//
// - Practical tab (Before you go, after Festivals): the "Holidays and days off" card (id
//   qg-hol). The holidays on your dates in this city (or the next few, without a trip), each a
//   date stamp and what it means here; the big weeks (Golden Week, Obon, Lunar New Year,
//   Ramadan, Holy Week...); the weekly rhythm (Sunday shops, museum days, Friday weekends,
//   Shabbat) as tiles; what a holiday usually means here.
// - Ready to go: "Holidays on your dates" across the trip's cities.
// - Day plan: a small mark on a day that is a holiday or in a big week.
// - Today: a holiday or big week today; in the evening, "Shops shut tomorrow".
//
// Data: data/holidays.json, written by scripts/holiday-dates.py (python-holidays plus the big
// weeks and weekly rhythm written there by hand). build.mjs merges the country's days with the
// city's region into c.hol = {on: shut|mixed|open, w?: [HD_WEEK keys], s?: [[from, to, key]],
// d: [[date, name, flags?]]}; flags 'b' = nearly everything shuts, 'e' = moon date, may move.

const HD_CHECKED = 'Dec 2026';
const HD_SRC = 'https://github.com/vacanza/holidays';

// What a public holiday usually means for a visitor, by country.
const HD_ON = {
  shut: ['Most shops shut', 'Sights often open, and busier'],
  mixed: ['Some shops shut', 'Sights mostly open, and busier'],
  open: ['Banks and offices shut', 'Shops and sights open, busier'],
  big: ['Many places shut', 'Even some sights: check first'],
};
// The weekly rhythm, each [icon, title, sub, weekdays it applies to (0 = Sunday)].
const HD_WEEK = {
  sun: ['bag', 'Shops shut Sundays', 'Supermarkets too: shop on Saturday', [0]],
  sunsoft: ['bag', 'Many shops shut Sundays', 'Tourist streets stay open', [0]],
  mon: ['book', 'Many museums shut Mondays', 'Check before you go', [1]],
  montue: ['book', 'Museums shut Mon or Tue', 'Each picks its own day', [1, 2]],
  fri: ['moon', 'Friday is the weekend', 'Shops open after midday prayers', [5]],
  frinoon: ['clock', 'Some shops shut Friday midday', 'For prayers, about noon to 2', [5]],
  shabbat: [
    'moon',
    'Shabbat: Fri evening to Sat night',
    'Most buses stop, many shops shut',
    [5, 6],
  ],
};
// The same, said on the day.
const HD_WEEK_TODAY = {
  sun: 'Shops shut today',
  sunsoft: 'Many shops shut today',
  mon: 'Many museums shut today',
  montue: 'Some museums shut today',
  fri: 'Friday: the weekend here',
  frinoon: 'Some shops shut at midday',
  shabbat: 'Shabbat today',
};
// The big weeks, each [icon, title, what happens, what helps].
const HD_SEASON = {
  'jp-gw': ['train', 'Golden Week', 'Trains and stays fill up', 'Book seats and beds early'],
  'jp-obon': ['train', 'Obon', 'Trains packed, some small shops shut', 'Book seats early'],
  'jp-ny': [
    'home',
    'New Year break',
    'Many shops and some sights shut',
    'Shrines are full 1–3 Jan',
  ],
  'cn-gw': ['friends', 'Golden Week', 'Sights packed, trains sell out', 'Book early, go early'],
  'cn-may': ['friends', 'May Day break', 'Sights and trains busy', 'Book trains early'],
  lny: ['star', 'Lunar New Year', 'Many shops and eateries shut', 'Trains full just before'],
  chuseok: ['home', 'Chuseok', 'Many shops shut, roads packed', 'Big sights often stay open'],
  ramadan: ['moon', 'Ramadan', 'Many fast from dawn to dusk', 'Eat and drink out of sight by day'],
  ramadan2: ['moon', 'Ramadan', 'Many locals fast by day', 'Cafés stay open, evenings lively'],
  holy: ['star', 'Holy Week', 'Processions; buses and beaches full', 'Many shops shut Thu and Fri'],
  ferragosto: ['sun', 'Ferragosto', 'Some family shops and eateries close', 'Mostly in cities'],
  aout: [
    'sun',
    'August break',
    'Some small shops and bakeries close',
    'A note on the door says when',
  ],
  thanks: ['plane', 'Thanksgiving', 'Flights and roads packed', 'Most shops shut on Thursday'],
};

// "19 Jul"; "29 Apr–5 May".
const hdDate = (d) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
const hdSpan = (a, b) => (a === b ? hdDate(a) : `${hdDate(a)}–${hdDate(b)}`);
const hdWeekday = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const hdAdd = (d, n) => {
  const x = new Date(d + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const HD_WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The holiday on a date here: {date, name, big, moon}, or null.
function hdOn(c, date) {
  const x = c?.hol?.d?.find((h) => h[0] === date);
  if (!x) return null;
  // "Labor Day" is how the United States writes it; everywhere else reads as the rest of the app does.
  const name = c.country === 'United States' ? x[1] : x[1].replace(/\bLabor\b/g, 'Labour');
  return { date, name, big: /b/.test(x[2] || ''), moon: /e/.test(x[2] || '') };
}
// The festival on a date here, for those held on the same days every year (`on` in a city's
// `events`): {what, sub, name}, or null. A parade past the door is worth knowing before the day.
function hdFest(c, date) {
  const day = String(date || '').slice(5);
  for (const e of c?.events || [])
    for (const o of e.on || []) if (o.from <= day && day <= o.to) return { ...o, name: e.name };
  return null;
}
// The big weeks that hold a date: [{from, to, key}].
const hdSeasons = (c, date) =>
  (c?.hol?.s || [])
    .filter(([a, b]) => a <= date && date <= b)
    .map(([from, to, key]) => ({ from, to, key }));
// The weekly rhythm that touches a date: HD_WEEK keys.
const hdWeekly = (c, date) =>
  (c?.hol?.w || []).filter((k) => HD_WEEK[k]?.[3].includes(hdWeekday(date)));
// What a holiday means here: [title, sub].
const hdMeans = (c, h) => HD_ON[h.big ? 'big' : c.hol.on] || HD_ON.open;
// A holiday next to a weekend makes a long weekend: trains and stays fill up.
const hdLong = (c, h) => {
  const wd = hdWeekday(h.date);
  return (wd === 1 || wd === 5) && !hdOn(c, hdAdd(h.date, wd === 1 ? -3 : 3));
};

// The trip's days with their dates and where you sleep: [{date, city}]. Empty without dates.
function hdTripDays() {
  if (!S.startDate || !S.trip.length || typeof rdDayList !== 'function') return [];
  return rdDayList().map((d, i) => ({ date: hdAdd(S.startDate, i), city: d.to || d.city }));
}
// The dates this card looks at: the trip's days in this city, else the next few weeks.
function hdWindow(c) {
  const mine = hdTripDays()
    .filter((d) => d.city?.id === c.id)
    .map((d) => d.date);
  if (mine.length) return { dates: mine, trip: true };
  const today = tlToday(),
    m = typeof budgetMonth === 'function' ? budgetMonth() : 0;
  let from = today;
  // A month picked on home: from its first day, this year or next.
  if (m) {
    const y = Number(today.slice(0, 4)),
      first = `${y}-${String(m).padStart(2, '0')}-01`;
    from =
      first.slice(0, 7) >= today.slice(0, 7)
        ? first > today
          ? first
          : today
        : `${y + 1}${first.slice(4)}`;
  }
  return { dates: Array.from({ length: 45 }, (_, i) => hdAdd(from, i)), trip: false };
}

// The holidays and big weeks among some dates, in date order.
function hdFind(c, dates) {
  const days = dates.map((d) => hdOn(c, d)).filter(Boolean),
    seen = new Set(),
    seasons = [];
  for (const d of dates)
    for (const s of hdSeasons(c, d))
      if (!seen.has(s.key + s.from)) {
        seen.add(s.key + s.from);
        seasons.push(s);
      }
  return { days, seasons };
}

// --------------------------------------------------------------------------------- the card
const hdStamp = (d) =>
  `<span class="hd-stamp" aria-hidden="true"><small>${HD_WD[hdWeekday(d)]}</small><b>${Number(d.slice(8, 10))}</b><small>${MONTHS[Number(d.slice(5, 7)) - 1]}</small></span>`;
const hdFestRow = (f, date, where = '') =>
  `<li class="hd-day hd-festday">${hdStamp(date)}<span><b>${esc(f.what)}</b><small>${esc([where, f.sub].filter(Boolean).join(' · '))}</small></span></li>`;
function hdDayRow(c, h, where = '') {
  const [t, s] = hdMeans(c, h),
    long = !h.big && hdLong(c, h);
  return `<li class="hd-day${h.big ? ' hd-big' : ''}">${hdStamp(h.date)}<span><b>${esc(h.name)}</b><small>${esc([where, t, long ? 'Long weekend: trains busy' : s, h.moon ? 'Moon date, may move a day' : ''].filter(Boolean).join(' · '))}</small></span></li>`;
}
function hdSeasonRow(s, where = '') {
  const [ico, t, a, b] = HD_SEASON[s.key];
  return `<li class="hd-season">${icon(ico)}<span><b>${esc(t)}</b><small class="hd-when">${esc([where, hdSpan(s.from, s.to)].filter(Boolean).join(' · '))}</small><small>${esc(a)}</small><small>${esc(b)}</small></span></li>`;
}

function holidaysHtml(c) {
  const h = c?.hol;
  if (!h) return '';
  const win = hdWindow(c),
    found = hdFind(c, win.dates),
    rows = [
      ...found.seasons.map((s) => hdSeasonRow(s)),
      ...found.days.slice(0, 5).map((x) => hdDayRow(c, x)),
    ];
  const head = win.trip ? 'On your dates' : 'Coming up';
  const none = win.trip ? 'No holidays on your dates here' : 'No holidays in the next few weeks';
  const week = (h.w || []).map((k) => HD_WEEK[k]);
  const on = HD_ON[h.on];
  // The big weeks of the next year that the list above did not show.
  const today = tlToday(),
    later = (h.s || [])
      .filter(
        ([a, b, k]) =>
          b >= today &&
          a <= hdAdd(today, 400) &&
          !found.seasons.some((s) => s.key === k && s.from === a),
      )
      .map(([from, to, key]) => ({ from, to, key }));
  const shutAhead = h.on === 'shut' || (h.w || []).includes('sun');
  return `<section class="hdcard" id="qg-hol" aria-labelledby="hd-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('calendar')}</span><div><h3 id="hd-h-${c.id}">Holidays and days off</h3><p>When doors may be shut</p></div></header><h4 class="mv-sub">${head}</h4>${rows.length ? `<ul class="hd-list">${rows.join('')}</ul>` : `<p class="hd-none">${icon('check')}<span>${esc(none)}</span></p>`}${week.length ? `<h4 class="mv-sub">Every week</h4><ul class="rm-tiles hd-week">${week.map(([i, b, s]) => `<li class="rm-tile">${icon(i)}<b>${esc(b)}</b><small>${esc(s)}</small></li>`).join('')}</ul>` : ''}<h4 class="mv-sub">On a holiday here</h4><ul class="rm-rows"><li>${icon('calendar')}<span><b>${esc(on[0])}</b><small>${esc(on[1])}</small></span></li>${shutAhead ? `<li>${icon('bag')}<span><b>Shut tomorrow?</b><small>Buy water and snacks the day before</small></span></li>` : ''}</ul>${later.length ? `<details class="lv-fold hd-later" data-keep="hd-later"><summary>${icon('star')}Big weeks this year${icon('down')}</summary><ul class="hd-list">${later.map((s) => hdSeasonRow(s)).join('')}</ul></details>` : ''}<p class="mv-fine">${[`Checked ${esc(HD_CHECKED)}`, 'Hours on the day can differ', external(HD_SRC, 'Dates ↗')].join(' · ')}</p></section>`;
}

// The tile's fact on the Practical board: the next holiday or big week, and the weekly rule.
function hdFact(c) {
  const h = c?.hol;
  if (!h) return '';
  const win = hdWindow(c),
    f = hdFind(c, win.dates),
    s = f.seasons[0],
    d = f.days[0],
    first =
      s && (!d || s.from <= d.date)
        ? `${HD_SEASON[s.key][1]}, ${hdDate(s.from > win.dates[0] ? s.from : win.dates[0])}`
        : d
          ? `${d.name}, ${hdDate(d.date)}`
          : win.trip
            ? 'No holidays on your dates'
            : '';
  const w = h.w?.[0] && HD_WEEK[h.w[0]][1];
  return prLines(first, w);
}

// ----------------------------------------------------------------------------- Ready to go
function hdReadyRow() {
  const days = hdTripDays();
  if (!days.length) return null;
  const hits = [],
    seen = new Set();
  for (const { date, city } of days) {
    const f = hdFest(city, date);
    if (f && !seen.has(city.id + f.what)) {
      seen.add(city.id + f.what);
      hits.push({ date, city, f });
    }
    if (!city?.hol) continue;
    for (const s of hdSeasons(city, date)) {
      const id = `${city.country}|${s.key}|${s.from}`;
      if (!seen.has(id)) {
        seen.add(id);
        hits.push({ date: s.from < days[0].date ? days[0].date : s.from, city, s });
      }
    }
    const h = hdOn(city, date);
    if (h) hits.push({ date, city, h });
  }
  hits.sort((a, b) => a.date.localeCompare(b.date) || (a.s ? -1 : 1));
  const names = [
    ...new Set(hits.map((x) => (x.s ? HD_SEASON[x.s.key][1] : x.f ? x.f.name : x.h.name))),
  ];
  const short = !hits.length
    ? 'No holidays on your dates'
    : names.length > 2
      ? `${names.slice(0, 2).join(', ')} +${names.length - 2}`
      : listNames(names);
  // The weekly rhythm for each country, once.
  const week = new Map();
  for (const { city } of days)
    if (city?.hol?.w && !week.has(city.country)) week.set(city.country, city.hol.w);
  const many = new Set(days.map((d) => d.city?.id)).size > 1;
  const more = `${hits.length ? `<ul class="hd-list">${hits.map((x) => (x.s ? hdSeasonRow(x.s, many ? x.city.name : '') : x.f ? hdFestRow(x.f, x.date, many ? x.city.name : '') : hdDayRow(x.city, x.h, many ? x.city.name : ''))).join('')}</ul>` : ''}${[
    ...week,
  ]
    .map(
      ([n, ks]) =>
        `<p class="hd-wk">${icon(HD_WEEK[ks[0]][0])}<span><b>${esc(ks.map((k) => HD_WEEK[k][1]).join(' · '))}</b>${week.size > 1 ? `<small>${esc(n)}</small>` : ''}</span></p>`,
    )
    .join('')}`;
  return {
    id: 'hol',
    ico: 'calendar',
    title: hits.some((x) => x.f) ? 'Festivals and holidays' : 'Holidays on your dates',
    short,
    more,
  };
}

// ------------------------------------------------------------------------------- day plan
// A short mark beside a day's date: the holiday, or the big week it falls in.
// The day's festival, under its title and again inside the open card.
function hdFestPeek(c, date) {
  const f = hdFest(c, date);
  return f ? `<small class="day-peek hd-fest-peek">${icon('lantern')}${esc(f.what)}</small>` : '';
}
function hdFestHtml(c, date) {
  const f = hdFest(c, date);
  return f
    ? `<a class="hd-fest" href="#/city/${c.id}?tab=arrival&card=events">${icon('lantern')}<span><b>${esc(f.what)}</b><small>${esc(f.sub)}</small></span>${icon('arrow')}</a>`
    : '';
}
// On Today in the evening: tomorrow's, where you wake up.
function hdFestTomorrow(next, date) {
  const f = hdFest(next, hdAdd(date, 1)),
    now = hdFest(next, date);
  return f && f.what !== now?.what
    ? `<p class="hd-fest">${icon('lantern')}<span><b>Tomorrow: ${esc(f.what)}</b><small>${esc(f.sub)}</small></span></p>`
    : '';
}
function hdDayPill(c, date) {
  if (!c?.hol || !date) return '';
  const h = hdOn(c, date),
    s = hdSeasons(c, date)[0],
    t = h ? h.name : s ? HD_SEASON[s.key][1] : '';
  return t
    ? `<small class="hd-pill${h?.big ? ' hd-big' : ''}">${icon('calendar')}${esc(t.length > 26 ? t.slice(0, 24) + '…' : t)}</small>`
    : '';
}

// ----------------------------------------------------------------------------------- Today
// A holiday, a big week or the weekly rule today.
function hdTodayHtml(here, date) {
  if (!here?.hol) return '';
  const h = hdOn(here, date),
    s = hdSeasons(here, date)[0],
    w = hdWeekly(here, date).filter(
      (k) => !['fri', 'shabbat'].includes(k) || hdWeekday(date) === 5,
    )[0];
  let b, sm;
  if (h) [b, sm] = [`${h.name} today`, hdMeans(here, h).join(' · ')];
  else if (s)
    [b, sm] = [`${HD_SEASON[s.key][1]} here`, `${HD_SEASON[s.key][2]} · ${HD_SEASON[s.key][3]}`];
  else if (w) [b, sm] = [HD_WEEK_TODAY[w], HD_WEEK[w][2]];
  else return '';
  return `<button type="button" class="rd-line hd-today${h || s ? ' hd-real' : ''}" data-action="qg-jump" data-id="${here.id}" data-key="hol">${icon('calendar')}<span><b>${esc(b)}</b><small>${esc(sm)}</small></span>${icon('arrow')}</button>`;
}
// In the evening: shops shut tomorrow (a holiday where shops shut, or a shut Sunday).
function hdTomorrowHtml(here, date) {
  if (!here?.hol) return '';
  const t = hdAdd(date, 1),
    h = hdOn(here, t),
    sun = hdWeekly(here, t).find((k) => k === 'sun' || k === 'sunsoft');
  if (!(h && (h.big || here.hol.on !== 'open')) && !sun) return '';
  const why = h ? h.name : 'Sunday';
  return `<p class="rd-line hd-today">${icon('bag')}<span><b>Shops shut tomorrow</b><small>${esc(why)} · Buy water and snacks today</small></span></p>`;
}
