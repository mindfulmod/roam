// Dark and cold trips: a week in Iceland or northern Norway in February goes wrong in ways a summer
// trip never does. The sun is up for a few hours, a road shuts, the lights only show on a clear
// night, and the tour that was meant to find them is called off.
//
// - Daylight: on short days (under WN_SHORT hours) an outdoor stop starts once it is light and is
//   over by sunset where it can be; a sunset stop follows the real sunset. The plan says the hours of
//   light over each city.
// - After dark: places in data/winter.json `night` are an evening beside a day's stops. The plan puts
//   the northern lights on the first full evening, so a called-off night can move to the next.
// - Tonight's sky: Today says how cloudy the dark hours look tonight and which night looks clearer
//   (Open-Meteo, the city's own point). Clouds only: nobody can promise the lights, and nor do we.
// - Roads: on a winter day out of town, the official road map and weather alerts first, and one tap to
//   swap with a day in town.
// - A ticket for a tour that moved: one tap puts it on another evening (tkShow in src/tickets.js).
// - Your own car: S.wheels, the cities where you rent one though the app would not assume it.
//
// Country links (road map, alerts, lights forecast) are in data/wx.json: roads, warn, sky.

const WN_SHORT = 9; // hours of daylight under which the sun sets the day's times
const LN_MONTHS = [9, 10, 11, 12, 1, 2, 3];
const LN_KEY = 'tr-ln-sky';
const LN_FRESH = 2 * 3600e3; // a cloud forecast is asked for again after this
const lnAsked = new Map();

// The sun on one day, in minutes after midnight there: { rise, set, hours, dark, dawn }. `dark` is
// when it is dark enough for the lights (the sun 12° down). Polar night has no rise; null in the
// midnight sun and before the city's time zone is here.
// Every stop and every row of the packing list asks, so a city's day is worked out once.
const wnSuns = new Map();
function wnSun(c, date) {
  if (!c?.lat || !c.tz || !date) return null;
  const key = `${c.lat},${c.lon} ${c.tz} ${date}`;
  if (!wnSuns.has(key)) {
    if (wnSuns.size > 2000) wnSuns.clear();
    wnSuns.set(key, wnSunNow(c, date));
  }
  return wnSuns.get(key);
}
function wnSunNow(c, date) {
  const at = (z, up) => slSun(date, c.lat, c.lon, z, up),
    rise = at(90.833, true),
    set = at(90.833, false),
    dark = at(102, false),
    dawn = at(102, true),
    // Dark after midnight still belongs to this evening.
    late = (m) => (m < 720 ? m + 1440 : m);
  if (rise === Infinity) return null;
  return {
    rise: Number.isFinite(rise) ? slMins(c, rise) : null,
    set: Number.isFinite(set) ? slMins(c, set) : null,
    hours: Number.isFinite(rise) ? (set - rise) / 3600e3 : 0,
    dark: Number.isFinite(dark) ? late(slMins(c, dark)) : null,
    dawn: Number.isFinite(dawn) ? slMins(c, dawn) : null,
  };
}
const wnShort = (c, date) => {
  const s = wnSun(c, date);
  return s && s.rise != null && s.hours < WN_SHORT ? s : null;
};
const wnOutside = (p) =>
  p.kind === 'see' && p.roof !== 'in' && (p.roof === 'out' || p.excursion || p.duration >= 3);

// About when a stop is worth reaching, given `about` from its best hour (nuAbout in src/nextup.js).
function wnAbout(p, about, date) {
  const c = C[p.cityId],
    h = p.hoursIn,
    t = wnSun(c, date);
  if (h?.m.includes(Number(date?.slice(5, 7))))
    about = Math.min(Math.max(about, nuMins(h.open)), nuMins(h.shut) - 15);
  if (!t) return about;
  if (p.night) return t.dark == null ? about : Math.max(about, Math.ceil(t.dark / 15) * 15);
  if (t.rise == null || t.hours >= WN_SHORT) return about;
  if (/sunset|dusk/i.test(p.bestTime || '')) return nuFive(Math.max(t.rise, t.set - 40));
  if (!wnOutside(p)) return about;
  return Math.ceil(Math.max(t.rise, Math.min(about, t.set - p.duration * 60)) / 15) * 15;
}
// A day out by road on a short day: not hours ahead of the light.
const wnSetOff = (c, date, set) => {
  const t = wnShort(c, date);
  return t ? Math.max(set, Math.ceil((t.rise - 90) / 15) * 15) : set;
};
// Did last night's plan or ticket run late?
function wnLateNight(date) {
  const eve = tpShift(date, -1);
  return tkList().some((t) => t.day === eve && P[t.place]?.night);
}

// ---------------------------------------------------------------- the plan
// The app's own days (src/app/06-trip.js): on a short day the stops go in the order the light allows.
function wnDays(c, sch) {
  const from = S.startDate && tkFirstDay(c.id);
  if (!from || !cityReady(c.id)) return sch;
  const bins = sch.bins.map((b, i) => {
    const date = tpShift(from, i);
    if (b.agreed || b.curated || b.rite || b.items.length < 2 || !wnShort(c, date)) return b;
    const at = new Map(b.items.map((p) => [p, nuAbout(p, date)]));
    return { ...b, items: [...b.items].sort((x, y) => at.get(x) - at.get(y)) };
  });
  return { ...sch, bins };
}
// Over a city's days: "Light 9:40 am to 5:50 pm".
function wnLightHtml(c, date) {
  const s = wnSun(c, date);
  if (!s || s.hours >= WN_SHORT) return '';
  return `<p class="wn-light">${icon('sun')}${s.rise == null ? 'No sunrise on these days' : `Light ${esc(slClock(s.rise, true))} to ${esc(slClock(s.set, true))}`}</p>`;
}

// ---------------------------------------------------------------- the northern lights
const lnPlace = (c) => (c?.items || []).find((p) => p.night === 'lights') || null;
const lnSeason = (date) => LN_MONTHS.includes(Number(date.slice(5, 7)));
// The trip's evenings in a city, in season and dark enough: [YYYY-MM-DD]. The night before the flight
// home counts; the last evening of all is spent on the way home.
function lnNights(c, from = '') {
  const dates = rdDates();
  if (!dates || !lnPlace(c)) return [];
  return rdDayList()
    .map((d, i) => [d, tpShift(dates.first, i)])
    .filter(
      ([d, day]) =>
        (d.to || d.city) === c &&
        !d.night &&
        day < dates.last &&
        day >= from &&
        lnSeason(day) &&
        wnSun(c, day)?.dark != null,
    )
    .map(([, day]) => day);
}
function lnAll() {
  try {
    return JSON.parse(localStorage.getItem(LN_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
// One evening's sky, over its dark hours from 6 pm to 2 am: { pct, best } with the clearest two hours
// in a row, or null when the forecast does not reach it.
function lnSky(c, day) {
  const f = lnAll()[c.id]?.h,
    t = wnSun(c, day);
  if (!f || t?.dark == null) return null;
  const next = tpShift(day, 1),
    hours = [];
  for (let h = Math.max(18, Math.floor(t.dark / 60)); h < 26; h++) {
    const v = f[`${h < 24 ? day : next}T${String(h % 24).padStart(2, '0')}`];
    if (Number.isFinite(v)) hours.push([h, v]);
  }
  if (hours.length < 3) return null;
  let best = null;
  for (let i = 1; i < hours.length; i++) {
    const v = (hours[i - 1][1] + hours[i][1]) / 2;
    if (!best || v < best.v) best = { v, h: hours[i - 1][0] };
  }
  return { pct: Math.round(hours.reduce((n, [, v]) => n + v, 0) / hours.length), best };
}
const lnWord = (pct) => (pct < 35 ? 'Mostly clear' : pct < 70 ? 'Some cloud' : 'Mostly cloudy');
async function lnFetch(c) {
  const old = lnAll()[c.id];
  if ((old && Date.now() - old.at < LN_FRESH) || navigator.onLine === false) return;
  if (Date.now() - (lnAsked.get(c.id) || 0) < LN_FRESH) return;
  lnAsked.set(c.id, Date.now());
  try {
    const q = new URLSearchParams({
        latitude: c.lat.toFixed(2),
        longitude: c.lon.toFixed(2),
        hourly: 'cloud_cover',
        timezone: 'auto',
        forecast_days: '5',
      }),
      r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
    if (!r.ok) return;
    const j = await r.json(),
      h = {};
    (j.hourly?.time || []).forEach((t, i) => {
      const v = j.hourly.cloud_cover?.[i];
      if (Number.isFinite(v)) h[t.slice(0, 13)] = v;
    });
    if (!Object.keys(h).length) return;
    // Cities left behind drop off.
    lvSet(LN_KEY, JSON.stringify({ [c.id]: { at: Date.now(), h } }));
    const el = $(`.ln-today[data-city="${c.id}"]`);
    if (el) el.outerHTML = lnTodayHtml(c, el.dataset.date);
  } catch {
    // No signal: the dark hours and the official forecast's link still stand.
  }
}
// Today, from noon: tonight's sky, and a clearer night if there is one.
function lnTodayHtml(c, date) {
  const nights = lnNights(c, date);
  if (nights[0] !== date) return '';
  lnFetch(c);
  const dark = `Dark from ${slClock(wnSun(c, date).dark, true)}`,
    sky = lnSky(c, date),
    other = nights
      .slice(1)
      .map((n) => [n, lnSky(c, n)?.pct])
      .filter(([, v]) => v != null)
      .sort((a, b) => a[1] - b[1])[0],
    say = !sky
      ? `${dark} · check the sky first`
      : other && other[1] <= sky.pct - 25
        ? `${lnDay(other[0])} looks clearer`
        : sky.pct >= 70 && sky.best.v >= 60
          ? dark
          : `Clearest about ${slClock(sky.best.h * 60)} · ${dark.toLowerCase()}`;
  return `<button type="button" class="rd-line tp-today ln-today" data-action="ln-open" data-id="${c.id}" data-city="${c.id}" data-date="${date}">${icon('star')}<span><b>${sky ? `Tonight’s sky: ${lnWord(sky.pct).toLowerCase()}` : 'Northern lights tonight?'}</b><small>${esc(say)}</small></span></button>`;
}
const lnDay = (day) => {
  const w = tkDayWord(day);
  return /^To/.test(w)
    ? w
    : dateGB(new Date(day + 'T12:00:00Z'), { weekday: 'long', timeZone: 'UTC' });
};
function lnNightsHtml(c, from = '') {
  const held = tkList().filter((t) => P[t.place]?.night === 'lights' && P[t.place].cityId === c.id);
  return `<ul class="ln-nights">${lnNights(c, from)
    .map((day) => {
      const t = wnSun(c, day),
        sky = lnSky(c, day),
        mine = held.find((x) => x.day === day);
      return `<li><b>${esc(tkDayWord(day))}</b><span>${sky ? `<i class="ln-bar" aria-hidden="true"><i style="width:${100 - sky.pct}%"></i></i>${lnWord(sky.pct)}` : `Dark from ${esc(slClock(t.dark, true))}`}</span>${mine ? `<small>${icon('ticket')}${mine.at ? esc(tpClock(mine.at)) : 'Booked'}</small>` : ''}</li>`;
    })
    .join('')}</ul>`;
}
const lnSkyLink = (c) => (c.wx?.sky ? external(c.wx.sky[1], `${esc(c.wx.sky[0])} ↗`) : '');
function lnOpen(id) {
  const c = C[id];
  if (!c) return;
  const today = tlToday(),
    from = rdDates()?.first <= today ? today : '',
    known = lnNights(c, from).some((d) => lnSky(c, d)),
    step = ([ico, t, s]) =>
      `<li><span class="wx-ico">${icon(ico)}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`;
  showModal(
    `<div class="wx-sheet ln-sheet"><h2>Northern lights, ${esc(c.name)}</h2>${lnNightsHtml(c, from)}<ol class="wx-steps">${[
      ['moon', 'Dark and clear', 'Clouds hide them, however strong they are'],
      ['calendar', 'Go on the first clear night', 'Keep the later ones to try again'],
      ['ticket', 'Tour called off?', 'Ask for another night, then change the day on your ticket'],
      ['shirt', 'Your warmest layers', 'You stand still for hours'],
    ]
      .map(step)
      .join(
        '',
      )}</ol><p class="wx-link">${icon('eye')}<span>${[lnSkyLink(c), c.wx?.roads && external(c.wx.roads[1], `${esc(c.wx.roads[0])} ↗`)].filter(Boolean).join(' · ')}</span></p><p class="pk-foot">${known ? `Clouds by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CC BY 4.0) · ` : ''}Nobody can promise the lights</p></div>`,
    `Northern lights, ${c.name}`,
  );
}
// Ready to go: how many dark evenings, and to book the first.
function lnReadyRow() {
  const cities = [...new Set(S.trip)].map((id) => C[id]).filter((c) => c && lnNights(c).length);
  if (!cities.length) return null;
  const n = cities.reduce((s, c) => s + lnNights(c).length, 0),
    held = tkTrip().some((t) => P[t.place]?.night === 'lights');
  return {
    id: 'lights',
    ico: 'star',
    title: 'Northern lights',
    short: held
      ? 'Tour booked'
      : n > 1
        ? `${n} dark evenings · take a tour early on`
        : 'One dark evening',
    more: `${cities.map((c) => `<p><b>${esc(c.name)}</b> ${icon('moon')} Dark from ${esc(slClock(wnSun(c, lnNights(c)[0]).dark, true))}. <button type="button" class="inline-link" data-action="ln-open" data-id="${c.id}">Its evenings</button></p>`).join('')}<p>They need a clear sky, so nobody can promise them. A tour on your first evening leaves the others to try again. Ask what happens if it is called off.</p>`,
    auto: held,
  };
}

// ---------------------------------------------------------------- roads
const wnRoads = (c, date) =>
  Boolean(c?.wx?.roads && c.wx.storm?.kind === 'winter') &&
  c.wx.storm.m.includes(Number(date.slice(5, 7)));
const wnAway = (c, d) => (d?.items || []).find((p) => hav(S.stays[c.id] || c, p) > 40);
// A later day in the same city with nothing booked on it, one in town first; else another day out,
// as roads shut one at a time: [n today, n then, date].
function wnSwapDay(c, date) {
  const from = tkFirstDay(c.id),
    n = tpDays(from, date),
    bins = citySchedule(c).bins,
    held = (day) => tkList().some((t) => t.day === day && t.kind !== 'stay');
  if (!bins[n] || held(date)) return null;
  const free = bins
    .map((b, m) => [b, m, tpShift(from, m)])
    .filter(
      ([b, m, day]) =>
        m > n && b.items.length && day !== rdDates()?.last && !held(day) && !b.blockDays,
    );
  const to = free.find(([b]) => !wnAway(c, b)) || free[0];
  return to ? [n + 1, to[1] + 1, to[2]] : null;
}
function wnSwap(city, n, m) {
  const was = structuredClone(S.agreed[city] || null),
    bins = citySchedule(C[city]).bins,
    [a, b] = [dyStops(bins[n - 1]), dyStops(bins[m - 1])];
  dySet(city, n, b);
  dySet(city, m, a);
  toast(`Swapped with ${dyWords(city, m)}.`, {
    label: 'Undo',
    run() {
      // On a shared trip the days go back to the others too.
      if (dyShared()) {
        dySet(city, n, a);
        dySet(city, m, b);
        return;
      }
      if (was) S.agreed[city] = was;
      else delete S.agreed[city];
      persist();
      dyRedraw();
    },
  });
}
// Today (or, the evening before, tomorrow) goes out of town on winter roads.
function wnRoadHtml(c, d, date, eve = false) {
  const p = !d?.to && wnRoads(c, date) && wnAway(c, d);
  if (!p) return '';
  const swap = !eve && wnSwapDay(c, date);
  return `<div class="rd-line wn-road">${icon('car')}<span><b>${eve ? 'Tomorrow: check the roads' : 'Check the roads first'}</b><small>They can close with little warning</small><span class="wn-links">${external(c.wx.roads[1], `${esc(c.wx.roads[0])} ↗`)}${c.wx.warn ? external(c.wx.warn[1], 'Alerts ↗') : ''}${swap ? `<button type="button" class="inline-link" data-action="wn-swap" data-id="${c.id}" data-n="${swap[0]}" data-key="${swap[1]}">Swap with ${esc(lnDay(swap[2]).replace(/^T(?=o)/, 't'))}</button>` : ''}</span></span></div>`;
}

// ---------------------------------------------------------------- a rental car of your own
const wnRents = (c) => S.wheels.includes(c.id);
// Ready to go: days out of town where a car is one way and a tour the other. Asked once.
const wnCarCities = () =>
  [...new Set(S.trip)]
    .map((id) => C[id])
    .filter(
      (c) =>
        c?.drive &&
        c.country !== dvHome() &&
        dvCar(c) === 1 &&
        !c.drive.hire &&
        (wnRents(c) ||
          citySchedule(c).bins.some((b) => {
            const p = wnAway(c, b);
            return p && (!p.reach || p.reach.by === 'car') && (!p.road || p.road.by === 'car');
          })),
    );
const wnCarOn = (c) =>
  `<label class="wn-car"><input type="checkbox" data-wheels="${c.id}"${wnRents(c) ? ' checked' : ''}><span>A rental car in ${esc(shortName(c))}</span></label>`;
function wnReadyRow() {
  const cities = wnCarCities();
  if (!cities.length) return null;
  const on = cities.filter(wnRents);
  return {
    id: 'wheels',
    ico: 'car',
    title: 'Days out of town',
    short: on.length
      ? `Rental car in ${listNames(on.map(shortName))}`
      : 'By tour, or your own car?',
    more: `${cities.map(wnCarOn).join('')}<p>Tick it, and the times and the cost go by car.</p>`,
    auto: on.length > 0,
  };
}

// ---------------------------------------------------------------- a ticket that moved
// Evenings (or days) a ticket for a place could move to: chips under the ticket.
function wnMoveHtml(t) {
  const p = P[t.place],
    dates = rdDates(),
    today = tlToday();
  if (!p || !t.day || !dates || t.day < today || (p.kind !== 'see' && !p.night)) return '';
  const days = rdDayList()
    .map((d, i) => [d, tpShift(dates.first, i)])
    .filter(
      ([d, day]) =>
        d.city.id === p.cityId && !d.to && day >= today && day !== t.day && day < dates.last,
    )
    .slice(0, 6);
  if (!days.length) return '';
  return `<details class="soft-fold wn-moved"><summary>Called off, or moved?</summary><p>Once they agree, pick the new day.</p><div class="wn-days">${days.map(([, day]) => `<button type="button" class="btn light small" data-action="wn-move" data-id="${t.id}" data-key="${day}">${esc(tkDayWord(day))}</button>`).join('')}</div></details>`;
}
function wnMove(id, day) {
  const was = tkList(),
    t = was.find((x) => x.id === id);
  if (!t || !tkWrite(was.map((x) => (x.id === id ? { ...x, day } : x)))) return;
  tkShow(id);
  tkChanged();
  toast(`Moved to ${tkDayWord(day).replace(/^To/, 'to')}. Check the time with them.`, {
    label: 'Undo',
    run() {
      tkWrite(was);
      if ($('.tk-sheet')) tkShow(id);
      tkChanged();
    },
  });
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action]'),
    a = b?.dataset.action;
  if (a === 'ln-open') lnOpen(b.dataset.id);
  else if (a === 'wn-swap') wnSwap(b.dataset.id, Number(b.dataset.n), Number(b.dataset.key));
  else if (a === 'wn-move') wnMove(b.dataset.id, b.dataset.key);
});
document.addEventListener('change', (e) => {
  const id = e.target.dataset?.wheels;
  if (!id || !validCity(id)) return;
  S.wheels = e.target.checked ? [...new Set([...S.wheels, id])] : S.wheels.filter((x) => x !== id);
  persist();
  rerenderTrip();
});
