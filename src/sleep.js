// Sleep well: a tired traveller worries about everything else more. Most bad nights away have a
// few plain causes known ahead: light at 4 am through thin curtains, a hot room with no air con,
// the dawn call to prayer, a street that stays loud past midnight, and the first night itself
// (half the brain keeps watch somewhere new, Brown University 2016; it passes by night two).
//
// - Practical tab: a "Sleeping well" tile under Arriving: when it gets light and dark, how warm
//   the nights are, what you may hear, the quieter areas to stay in, what to ask at check-in.
// - Ready to go: "Sleep well" when a trip city has early light, hot nights, a dawn call or loud
//   streets, with a line per city.
// - Pack list: earplugs and an eye mask, for those trips.
// - Today: in the evening, tonight's light and sounds; on a first night somewhere new, a calm word.
// - The sheet (slOpen): the trip's cities, check-in asks, first nights and the bag.
//
// Sunrise, sunset and dawn come from the sun's place (the NOAA way), at the city's latitude and
// longitude, on the trip's night there (else mid-month of the month picked, else today), in the
// city's own time zone. Dawn call: the twilight angle the local authority uses for Fajr. Data:
// data/sleep.json, built in as const SLEEP.

const SL = typeof SLEEP !== 'undefined' ? SLEEP : { noAir: [], call: {}, late: [], cities: {} };
const SL_EARLY = 5 * 60 + 30, // light before 5:30 am wakes most people with thin curtains
  SL_LATE = 21 * 60 + 30, // still light at 9:30 pm
  SL_HOT = 22, // nights this warm or more: air con matters (the Sleep Foundation's room is ~18°)
  SL_WARM_DAY = 26; // days this hot in a land of few air cons: check the room has it

// The moment (UTC ms) the sun crosses zenith angle z (90.833 = sunrise/sunset, 90 + a = dawn at
// a degrees below), rising or setting, on a calendar date at a place. +Infinity: the sun stays up
// all day; -Infinity: it never gets that high.
function slSun(date, lat, lon, z, rise) {
  const d0 = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)),
    n = Math.round(d0 / 864e5 + 2440587.5 - lon / 360) - 2451545,
    Js = n - lon / 360,
    rad = Math.PI / 180,
    M = (357.5291 + 0.98560028 * Js) % 360,
    C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad),
    L = (M + C + 180 + 102.9372) % 360,
    Jt = 2451545 + Js + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad),
    dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad)),
    phi = lat * rad,
    cw = (Math.cos(z * rad) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cw < -1) return Infinity;
  if (cw > 1) return -Infinity;
  const w = Math.acos(cw) / rad;
  return (Jt + (rise ? -w : w) / 360 - 2440587.5) * 864e5;
}

// Minutes after local midnight in the city at a moment.
function slMins(c, ms) {
  const off = c.tz && typeof jlOffset === 'function' ? jlOffset(c.tz, ms) : 0,
    d = new Date(ms + off * 6e4);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
// "4:25 am", "9:48 pm"; around: rounded to 5 minutes.
function slClock(m, around = false) {
  if (around) m = Math.round(m / 5) * 5;
  m = ((m % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60),
    mm = m % 60;
  return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}

const slAdd = (date, n) => {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// The night to talk about: the first trip night in this city, else mid-month of the month
// picked, else today.
function slDate(c) {
  if (S.startDate && S.trip.includes(c.id) && typeof rdDayList === 'function') {
    const i = rdDayList().findIndex((d) => (d.to || d.city).id === c.id);
    if (i >= 0) return slAdd(S.startDate, i);
  }
  const m = typeof budgetMonth === 'function' ? budgetMonth() : 0,
    now = new Date();
  if (m) {
    const y = now.getFullYear() + (m < now.getMonth() + 1 ? 1 : 0);
    return `${y}-${String(m).padStart(2, '0')}-15`;
  }
  return typeof jlToday === 'function' ? jlToday(now) : now.toISOString().slice(0, 10);
}

const slCallAngle = (c) =>
  SL.call?.cities?.[c.id] ??
  (SL.call?.not?.includes(c.id) ? undefined : SL.call?.countries?.[c.country]);

// What a night in this city is like on a date: light, warmth, sounds. Each row says what helps.
// row: { k, ico, b, s, ear, mask, why } (why: true when it is worth packing or asking for).
function slInfo(c, date = slDate(c)) {
  // Without its time zone (details not loaded yet) the hours would be wrong: say nothing.
  if (!c?.tz || !Number.isFinite(c.lat) || !Number.isFinite(c.lon)) return null;
  const rows = [],
    m = Number(date.slice(5, 7)) - 1,
    rise = slSun(date, c.lat, c.lon, 90.833, true),
    set = slSun(date, c.lat, c.lon, 90.833, false);
  let early = false;
  // Light: the hours of dark, and an eye mask when it comes early or stays late.
  if (rise === Infinity)
    rows.push({
      k: 'light',
      ico: 'sun',
      b: 'Light all night',
      s: 'An eye mask helps a lot',
      mask: 1,
    });
  else if (rise === -Infinity)
    rows.push({
      k: 'light',
      ico: 'moon',
      b: 'Dark nearly all day',
      s: 'Get out in the midday light',
    });
  else {
    const r = slMins(c, rise),
      st = slMins(c, set);
    early = r < SL_EARLY;
    const late = st > SL_LATE;
    rows.push({
      k: 'light',
      ico: early || late ? 'sun' : 'moon',
      b: `Light ${slClock(r, true)} to ${slClock(st, true)}`,
      s: early
        ? 'Early light: shut the curtains, or an eye mask'
        : late
          ? 'Light late: an eye mask helps'
          : 'Dark nights',
      mask: early || late ? 1 : 0,
      short: early ? `light by ${slClock(r, true)}` : late ? `light till ${slClock(st, true)}` : '',
    });
  }
  // Nights: how warm, and air con where many hotels have none.
  const lo = c.climate?.lo?.[m],
    hi = c.climate?.hi?.[m];
  if (Number.isFinite(lo)) {
    const noAir = SL.noAir?.includes(c.country) && hi >= SL_WARM_DAY,
      hot = lo >= SL_HOT;
    rows.push({
      k: 'warm',
      ico: hot || noAir ? 'thermo' : 'moon',
      b: `Nights about ${Math.round(lo)}°`,
      s: noAir
        ? 'Many hotels here have no air con: check before booking'
        : hot
          ? 'Warm: pick a room with air con'
          : lo <= 5
            ? 'Cold out, rooms heated'
            : 'Comfortable nights',
      why: noAir || hot,
      short: noAir ? 'check for air con' : hot ? `${Math.round(lo)}° nights` : '',
    });
  }
  // The dawn call to prayer, where it is heard across town.
  const a = slCallAngle(c);
  if (a) {
    const dawn = slSun(date, c.lat, c.lon, 90 + a, true);
    if (Number.isFinite(dawn))
      rows.push({
        k: 'call',
        ico: 'dome',
        b: `Dawn call to prayer, about ${slClock(slMins(c, dawn), true)}`,
        s: 'Loud near a mosque: earplugs, or a room facing away',
        ear: 1,
        short: `dawn call ${slClock(slMins(c, dawn), true)}`,
      });
  }
  if (SL.late?.includes(c.country))
    rows.push({
      k: 'late',
      ico: 'friends',
      b: 'Streets lively past midnight',
      s: 'Ask for a room at the back or on a courtyard',
      ear: 1,
      short: 'late streets',
    });
  for (const [ico, b, s] of SL.cities?.[c.id] || [])
    rows.push({ k: 'city', ico, b, s, ear: 1, short: b.toLowerCase() });
  const quiet = (c.stayAreas?.areas || [])
    .map((x, i) => ({ ...x, i }))
    .filter((x) => x.for?.includes('quiet'));
  const keen = rows.filter((r) => r.mask || r.ear || r.why);
  return {
    c,
    date,
    rows,
    quiet,
    keen,
    ear: rows.some((r) => r.ear),
    mask: rows.some((r) => r.mask),
  };
}

// "Tokyo: light by 4:25 am, 24° nights"
const slShort = (x) => {
  const bits = x.keen.map((r) => r.short).filter(Boolean);
  return bits.length ? `${x.c.name}: ${bits.slice(0, 2).join(', ')}` : '';
};

const slRows = (rows) =>
  `<ul class="lv-list sl-rows">${rows
    .map(
      (r) =>
        `<li class="sl-${r.k}${r.mask || r.ear || r.why ? ' sl-keen' : ''}">${icon(r.ico)}<span><b>${esc(r.b)}</b><small>${esc(r.s)}</small></span></li>`,
    )
    .join('')}</ul>`;

// Asking costs nothing and helps most: the quiet rooms go to those who ask.
const SL_ASK = [
  ['stairs', 'A high floor'],
  ['lift', 'Away from the lift'],
  ['home', 'Back or courtyard side'],
];
const slAsk = () =>
  `<h4 class="mv-sub">Ask at check-in</h4><ul class="dl-chips sl-ask">${SL_ASK.map(
    ([i, t]) => `<li>${icon(i)}<span><b>${esc(t)}</b></span></li>`,
  ).join('')}</ul>`;

const SL_FIRST = [
  ['friends', 'Lighter sleep the first night is normal', 'It settles by night two'],
  ['heart', 'Bring a bit of home', 'Your pillowcase, the same bedtime'],
  ['thermo', 'Room cool, about 18°', ''],
  ['sun', 'Outside early', 'Nap under 30 min'],
  ['phone', 'Steady sound covers noise', 'A fan, or rain on your phone'],
];

// The tile on the Practical tab.
function sleepHtml(c) {
  const x = slInfo(c);
  if (!x) return '';
  const areas = x.quiet.length
    ? `<h4 class="mv-sub">Quieter areas to stay</h4><div class="sl-areas">${x.quiet
        .slice(0, 3)
        .map(
          (a) =>
            `<button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="ws-${c.id}-${a.i}">${icon('pin')} ${esc(a.name)}</button>`,
        )
        .join('')}</div>`
    : '';
  const when =
    S.trip.includes(c.id) && S.startDate
      ? 'Your first night here'
      : `In ${new Date(x.date + 'T12:00:00Z').toLocaleString('en', { month: 'long', timeZone: 'UTC' })}`;
  return `<section class="sleepcard" id="qg-sleep" aria-labelledby="sl-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('moon')}</span><div><h3 id="sl-h-${c.id}">Sleeping well</h3><p>${esc(when)}</p></div></header>${slRows(x.rows)}${areas}${slAsk()}<div class="fd-actions"><button type="button" class="btn small light" data-action="sl-open" data-id="${c.id}">${icon('moon')} First nights</button></div></section>`;
}
// The tile's fact: the first thing worth knowing, else the hours of dark.
function slFact(c) {
  const x = slInfo(c);
  if (!x) return '';
  const k = x.keen.find((r) => r.k !== 'light') || x.keen[0];
  return prLines(x.rows[0]?.b, k && k.k !== 'light' ? k.b.replace(/,.*$/, '') : '');
}

// The trip's cities in order, each once.
const slTripCities = () => [...new Set(S.trip)].map((id) => C[id]).filter(Boolean);

let slFrom = '';
function slSheet() {
  const list = slTripCities().length ? slTripCities() : [C[slFrom]].filter(Boolean);
  if (slFrom && C[slFrom] && !list.includes(C[slFrom])) list.unshift(C[slFrom]);
  const cities = list
    .map((c) => slInfo(c))
    .filter(Boolean)
    .map(
      (x) =>
        `<details class="lv-fold sl-city" data-keep="sl-${x.c.id}"${x.c.id === (slFrom || list[0]?.id) ? ' open' : ''}><summary>${icon(x.keen.length ? 'sun' : 'moon')}<b>${esc(x.c.name)}</b>${x.keen.length ? `<span class="sl-n">${x.keen.length}</span>` : ''}${icon('down')}</summary>${slRows(x.rows)}${x.quiet.length ? `<p class="mv-tip">${icon('pin')}<span>Quieter: ${esc(listNames(x.quiet.slice(0, 3).map((a) => a.name)))}</span></p>` : ''}</details>`,
    )
    .join('');
  const srcs = (SL.sources || []).map((s) => external(s.url, esc(s.title) + ' ↗'));
  return `<div class="fl-sheet sl-sheet"><h2>Sleep well</h2>${cities}${slAsk()}<h3 class="dl-h">${icon('moon')}First nights</h3>${rsList(SL_FIRST)}<h3 class="dl-h">${icon('bag')}In the bag</h3>${rsList(
    [
      ['ban', 'Earplugs', ''],
      ['eye', 'An eye mask', ''],
    ],
  )}<details class="soft-fold"><summary>Sources</summary><p class="pk-foot">${['Sun times worked out for the date; usual nights from NASA POWER', ...srcs].join(' · ')}</p></details></div>`;
}
function slOpen(from = '') {
  slFrom = from;
  showModal(slSheet(), 'Sleep well');
  // A trip city whose details have not loaded yet joins the sheet once they come.
  const wait = slTripCities().filter((c) => !c.tz);
  if (wait.length)
    Promise.all(wait.map((c) => loadCity(c.id)))
      .then(() => {
        const el = $('.sl-sheet');
        if (el) el.outerHTML = slSheet();
      })
      .catch(() => {});
}

// Ready to go: a line per trip city where nights need a little help.
function slReadyRow() {
  const all = slTripCities()
    .map((c) => slInfo(c))
    .filter((x) => x?.keen.length);
  if (!all.length) return null;
  const ear = all.some((x) => x.ear),
    mask = all.some((x) => x.mask),
    air = all.some((x) => x.rows.some((r) => r.why));
  // Cities with the same kind of nights share a line of small facts; Tips has each one's hours. One
  // city's facts are on the row.
  const say = (r) =>
      r.k === 'light'
        ? /^light by/.test(r.short)
          ? 'Early light'
          : r.short
            ? 'Light late'
            : r.b
        : r.k === 'warm'
          ? r.short === 'check for air con'
            ? 'Often no air con'
            : 'Warm nights'
          : r.k === 'call'
            ? 'Dawn call to prayer'
            : r.b,
    by = new Map();
  for (const x of all) {
    const bits = x.keen.map((r) => `<span class="pm">${icon(r.ico)}${esc(say(r))}</span>`).join('');
    by.set(bits, [...(by.get(bits) || []), x.c.name]);
  }
  const rows =
    all.length === 1 && all[0].keen.length < 3
      ? ''
      : `<ul class="ez-rows sl-ready">${[...by]
          .slice(0, 5)
          .map(
            ([bits, names]) =>
              `<li><span class="sl-rc"><b>${esc(listNames(names))}</b><span class="pm-bits">${bits}</span></span></li>`,
          )
          .join('')}</ul>`;
  return {
    id: 'sleep',
    ico: 'moon',
    title: 'Sleep well',
    short:
      all.length === 1
        ? slShort(all[0])
        : `${all.length} cities: ${[ear && 'earplugs', mask && 'eye mask', air && 'air con'].filter(Boolean).join(', ')}`,
    more: `${rows}<button class="btn light small" data-action="sl-open">${icon('moon')} Tips</button>`,
  };
}

// Pack list: earplugs and an eye mask for the trips that need them.
function slPackRow() {
  const all = slTripCities()
    .map((c) => slInfo(c))
    .filter((x) => x && (x.ear || x.mask));
  if (!all.length) return null;
  const ear = all.some((x) => x.ear),
    mask = all.some((x) => x.mask);
  return {
    id: 'sleep',
    ico: 'moon',
    title: ear && mask ? 'Earplugs and an eye mask' : ear ? 'Earplugs' : 'An eye mask',
    why: all.map((x) => x.c.name),
  };
}

// Today, in the evening: tonight's light and sounds, and a calm word on a first night somewhere new.
function slTodayHtml(here, d, i, date) {
  const x = slInfo(here, date);
  if (!x) return '';
  const first = i === 0 || Boolean(d.to),
    k = x.keen.filter((r) => r.k !== 'light' || r.mask);
  if (!k.length && !first) return '';
  const b = k.length
    ? k
        .map((r) => r.short || r.b)
        .filter(Boolean)
        .slice(0, 2)
        .join(', ')
    : 'first night here';
  const s = first ? 'Lighter sleep the first night is normal' : k[0].s;
  return `<button type="button" class="rd-line sl-today" data-action="sl-open" data-id="${here.id}">${icon('moon')}<span><b>Tonight: ${esc(b)}</b><small>${esc(s)}</small></span></button>`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="sl-open"]');
  if (b) slOpen(b.dataset.id || '');
});
