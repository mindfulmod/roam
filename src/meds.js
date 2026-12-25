'use strict';
// Medicines across borders. A quiet worry with a real edge: a pill that is ordinary at home can be
// banned or need a permit somewhere else (Adderall in Japan, codeine in the UAE, CBD in Hong Kong),
// and the permit can take two weeks. Most medicines travel fine, so the sheet starts calm and only
// speaks up where it matters.
//
// - The sheet (mdOpen): "What do you bring?" as picture tiles (kept on this phone only), then for
//   each pick a stamp per trip country (Fine / Bring a note / Permit first / Leave home) with one
//   short line, the apply-by date and the office's page; how to pack them; and pill times across
//   time zones (8:00 at home is 22:00 in Tokyo).
// - Ready to go: the Medicines row says the one thing to do (a permit and its date, a note, or
//   just the box), and comes up early enough for a permit.
// - Pack list: doctor's note and prescription copies, when a pick needs them.
// - Today: the medicine time in local time, leading in the two hours before it.
//
// Data: data/meds.json default {kind: [level 1-4, words]} for every country, countries {name:
// {kind: [level, words], apply?: {url?, days, name}, src}} for the strict ones, sources. Levels and
// words were checked on each government's own page (MEDS.checked). Home is Canada (entry.js), so
// CBD stays home everywhere: taking cannabis across Canada's border is illegal.

const MD_KINDS = [
  ['rx', 'pill', 'Daily pills', 'The pill, inhalers'],
  ['adhd', 'eye', 'ADHD', 'Adderall, Vyvanse, Ritalin'],
  ['pain', 'health', 'Strong pain', 'Tylenol 3, codeine'],
  ['sleep', 'moon', 'Sleep or calm', 'Sleeping pills, Ativan'],
  ['cold', 'lungs', 'Cold and sinus', 'Sudafed'],
  ['needle', 'needle', 'Injections', 'Insulin, EpiPen'],
  ['cbd', 'leaf', 'CBD or cannabis', 'Oils, gummies'],
];
const MD_LEVEL = ['Fine', 'Bring a note', 'Permit first', 'Leave home'],
  MD_LEVEL_ICO = ['check', 'receipt', 'calendar', 'ban'];
const mdKind = (k) => MD_KINDS.find((x) => x[0] === k);

function mdPicked() {
  try {
    const v = JSON.parse(localStorage.getItem('tr-meds') || '[]');
    return Array.isArray(v) ? v.filter((k) => mdKind(k)) : [];
  } catch {
    return [];
  }
}
function mdSetPicked(list) {
  lvSet('tr-meds', JSON.stringify(list));
}
// Medicine time at home, "08:00", or ''.
function mdPill() {
  try {
    return /^\d\d:\d\d$/.test(localStorage.getItem('tr-pill') || '')
      ? localStorage.getItem('tr-pill')
      : '';
  } catch {
    return '';
  }
}

// This trip's countries abroad, by name, in trip order.
function mdCountries() {
  if (typeof rdCountries !== 'function') return [];
  const home = typeof enHome === 'function' ? enHome() : 'Canada';
  return [...rdCountries().keys()].filter((n) => n !== home);
}
// [level, words, the country's entry] for one kind in one country.
function mdRule(country, kind) {
  const c = MEDS.countries[country] || {},
    r = c[kind] || MEDS.default[kind];
  return { lvl: r[0], words: r[1], c, country, kind };
}
// The day to apply by: the office's days before the first day, never before today.
function mdApplyBy(days) {
  if (!S.startDate || !days) return '';
  const by = bwDay(S.startDate, -days),
    today = tlToday();
  return by < today ? '' : by;
}
const mdApplyLine = (r) => {
  const a = r.c.apply;
  // CBD and cold pills can't be fixed with a paper here: no permit link under them.
  if (!a || r.lvl < 3 || r.kind === 'cbd' || r.kind === 'cold') return '';
  const by = mdApplyBy(a.days);
  return `<small class="md-apply">${icon('calendar')}<span>${by ? `Apply by ${esc(bwFmt(by))}` : S.startDate && a.days ? `Takes ${a.days}+ days: ask your doctor about one allowed there` : `Apply ${a.days}+ days ahead`}${a.url ? ` · ${external(a.url, `${esc(a.name)} ↗`)}` : ` · ${esc(a.name)}`}</span></small>`;
};

// One kind on this trip: the strictest stamp leads, one line a country (or one for all).
function mdKindHtml(kind, countries) {
  const [, ico, name, eg] = mdKind(kind),
    rules = countries.map((n) => mdRule(n, kind)).sort((a, b) => b.lvl - a.lvl),
    worst = rules.length ? rules[0].lvl : MEDS.default[kind][0],
    same = rules.every((r) => r.lvl === rules[0].lvl && r.words === rules[0].words);
  const stamp = (l) =>
    `<span class="md-stamp md-l${l}">${icon(MD_LEVEL_ICO[l - 1])}${esc(MD_LEVEL[l - 1])}</span>`;
  const lines = !rules.length
    ? `<li>${stamp(worst)}<small>${esc(MEDS.default[kind][1])}</small></li>`
    : same
      ? `<li>${stamp(rules[0].lvl)}<span>${rules.length > 1 ? `<b>${esc(rdJoin(countries))}</b>` : `<b>${esc(rules[0].country)}</b>`}<small>${esc(rules[0].words)}</small>${mdApplyLine(rules[0])}</span></li>`
      : rules
          .map(
            (r) =>
              `<li>${stamp(r.lvl)}<span><b>${esc(r.country)}</b><small>${esc(r.words)}</small>${mdApplyLine(r)}</span></li>`,
          )
          .join('');
  const swap =
    worst === 4 && kind !== 'cbd' && kind !== 'cold'
      ? `<p class="md-swap">${icon('chat')}<span>Ask your doctor about one allowed there</span></p>`
      : '';
  return `<li class="md-kind md-l${worst}"><div class="md-kind-h">${icon(ico)}<span><b>${esc(name)}</b><small>${esc(eg)}</small></span></div><ul class="md-lines">${lines}</ul>${swap}</li>`;
}

const mdList = (rows) =>
  `<ul class="lv-list">${rows
    .map(
      ([i, a, b]) =>
        `<li>${icon(i)}<span><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ''}</span></li>`,
    )
    .join('')}</ul>`;

// Distinct time zones on the trip after home, each with its first city.
function mdZones() {
  const home = typeof jlHome === 'function' ? jlHome() : null;
  if (!home) return { home: null, zones: [] };
  const seen = new Map();
  for (const id of S.trip) {
    const c = C[id];
    if (c?.tz && c.tz !== home.zone && !seen.has(c.tz)) seen.set(c.tz, c);
  }
  return { home, zones: [...seen.values()] };
}
// "08:00" at home -> "22:00" in a zone, on the trip's first day (or today).
function mdShift(hhmm, homeZone, zone, iso) {
  const at = Date.parse((iso || S.startDate || tlToday()) + 'T12:00:00Z'),
    diff = jlOffset(zone, at) - jlOffset(homeZone, at),
    [h, m] = hhmm.split(':').map(Number),
    t = (((h * 60 + m + diff) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
function mdTimesHtml() {
  const { home, zones } = mdZones();
  if (!home || !zones.length) return '';
  const t = mdPill();
  const rows = t
    ? `<ul class="md-times">${zones
        .slice(0, 4)
        .map(
          (c) =>
            `<li><span class="md-clock"><small>Home</small><b>${esc(t)}</b></span>${icon('arrow')}<span class="md-clock"><small>${esc(c.name)}</small><b>${esc(mdShift(t, home.zone, c.tz))}</b></span></li>`,
        )
        .join('')}</ul>`
    : '';
  return `<details class="lv-fold md-fold" data-keep="md-times"${t ? ' open' : ''}><summary>${icon('clock')}Pill times there${icon('down')}</summary><label class="md-time-in">${icon('pill')}<span>My time at home</span><input type="time" id="md-pill" value="${esc(t)}"></label>${rows}<p class="md-swap">${icon('chat')}<span>Some need care when the clock moves (the pill, insulin): ask your pharmacist how to shift</span></p></details>`;
}

// A strict rule that still has a way in with a permit (Japan: Vyvanse yes, Adderall no).
const mdLineFor = (r) => (r.lvl === 4 && r.c.apply && !['cbd', 'cold'].includes(r.kind) ? r : null);

// Countries where a pick needs a paper or more: the embassy has the last word.
function mdStrictFor(picked, countries) {
  return countries.filter((n) =>
    picked.some((k) => MEDS.countries[n]?.[k] && mdRule(n, k).lvl >= 2),
  );
}
function mdEmbassy(picked, countries) {
  const strict = mdStrictFor(picked, countries);
  return strict.length
    ? `<p class="md-swap md-embassy">${icon('passport')}<span>${esc(rdJoin(strict))}: confirm with ${strict.length > 1 ? 'each' : 'the'} embassy before you fly</span></p>`
    : '';
}

function mdSheet() {
  const picked = mdPicked(),
    countries = mdCountries();
  const tiles = `<div class="md-picks" role="group" aria-label="What do you bring?">${MD_KINDS.map(
    ([k, ico, name, eg]) =>
      `<button type="button" class="md-pick" data-action="md-pick" data-id="${k}" aria-pressed="${picked.includes(k)}">${icon(ico)}<span><b>${esc(name)}</b><small>${esc(eg)}</small></span><i class="md-tick" aria-hidden="true">${icon('check')}</i></button>`,
  ).join('')}</div>`;
  const order = MD_KINDS.map((x) => x[0]).filter((k) => picked.includes(k));
  const results = order.length
    ? `<h3 class="dl-h">${icon('passport')}${countries.length ? 'On this trip' : 'Anywhere'}</h3><ul class="md-kinds">${order.map((k) => mdKindHtml(k, countries)).join('')}</ul>${mdEmbassy(order, countries)}`
    : '';
  const home = typeof enHome === 'function' ? enHome() : 'Canada';
  const carry = mdList(
    [
      ['bag', 'In your hand bag', 'Never in the checked bag'],
      ['receipt', 'The pharmacy’s labelled box', 'Your name on it'],
      ['book', 'A copy of each prescription', 'With the generic names'],
      ['chat', 'A doctor’s note', 'What each one is for'],
      ['calendar', 'Enough for the trip', 'Plus a few spare days'],
      home === 'Canada' && ['passport', 'Leaving Canada', 'Up to 90 days of a controlled medicine'],
    ].filter(Boolean),
  );
  const srcs = [
    ...new Map(
      [...countries.flatMap((n) => MEDS.countries[n]?.src || []), ...MEDS.sources].map((s) => [
        s.url,
        s,
      ]),
    ).values(),
  ].map((s) => external(s.url, esc(s.title) + ' ↗'));
  return `<div class="fl-sheet md-sheet"><h2>Medicines</h2><p class="fl-calm">${icon('friends')}Most medicines travel fine. A few need a paper first.</p><h3 class="dl-h">${icon('pill')}What do you bring?</h3>${tiles}<p class="md-fine">Kept on this phone only.</p>${results}<h3 class="dl-h">${icon('bag')}Pack them like this</h3>${carry}${mdTimesHtml()}<p class="pk-foot">${[`Rules change: check before you go · checked ${esc(dateGB(new Date(MEDS.checked + 'T12:00:00Z'), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }))}. Not medical advice`, ...srcs].join(' · ')}</p></div>`;
}

function mdOpen() {
  showModal(mdSheet(), 'Medicines');
}
function mdRedraw() {
  const s = $('.md-sheet');
  if (s) s.outerHTML = mdSheet();
  // The Ready to go row behind the sheet says the new thing at once.
  const row = $('.rd-ready [data-keep="rd-medicine"]');
  if (row && typeof rdRow === 'function') {
    const r = mdReadyRow(),
      open = row.open;
    row.outerHTML = rdRow({ ...r, done: S.checklist.includes('rd-medicine') });
    const now = $('.rd-ready [data-keep="rd-medicine"]');
    if (now) now.open = open;
  }
}

// The strictest thing about the picks on this trip: {lvl, kind, country, rule}.
function mdWorst(picked = mdPicked(), countries = mdCountries()) {
  let w = null;
  for (const k of picked)
    for (const n of countries.length ? countries : [null]) {
      const r = n ? mdRule(n, k) : { lvl: MEDS.default[k][0], words: MEDS.default[k][1], c: {} };
      if (!w || r.lvl > w.lvl) w = { ...r, kind: k, country: n };
    }
  return w;
}

// Ready to go: the one thing to do about medicines on this trip.
function mdReadyRow() {
  const picked = mdPicked(),
    countries = mdCountries(),
    btn = `<button class="btn light small" data-action="md-open">${icon('pill')} ${picked.length ? 'My medicines' : 'Check my medicines'}</button>`;
  if (!picked.length) {
    const strict = countries.filter((n) =>
      ['adhd', 'pain', 'sleep', 'cold'].some((k) => mdRule(n, k).lvl >= 3),
    );
    return {
      id: 'medicine',
      ico: 'pill',
      title: 'Medicines',
      short: strict.length
        ? `Some need a permit in ${rdJoin(strict)}`
        : 'In your hand bag, in the box',
      more: `<p class="mv-tip">${icon('info')}<span>${strict.length ? 'Some ADHD, pain, sleep or cold pills need a paper first there' : 'Labelled box, prescription copy, doctor’s note'}</span></p>${btn}`,
    };
  }
  // The longest permit any pick needs on this trip (CBD and cold pills have none).
  const permitDays = Math.max(
    0,
    ...picked.flatMap((k) =>
      countries.map((n) => {
        const r = mdRule(n, k);
        return mdLineFor(r) || (r.lvl === 3 && r.c.apply) ? r.c.apply?.days || 0 : 0;
      }),
    ),
  );
  const w = mdWorst(picked, countries),
    kindName = mdKind(w.kind)[2],
    by = w.lvl >= 3 && w.c.apply ? mdApplyBy(w.c.apply.days) : '';
  const short =
    w.lvl === 4
      ? mdLineFor(w)
        ? `${kindName}: some not allowed in ${w.country}`
        : `${kindName}: leave home${w.country ? ` for ${w.country}` : ''}`
      : w.lvl === 3
        ? `Permit for ${w.country}${by ? ` by ${bwFmt(by)}` : ''}`
        : w.lvl === 2
          ? 'Bring a doctor’s note'
          : 'Box and prescription copy';
  const lines = MD_KINDS.map((x) => x[0])
    .filter((k) => picked.includes(k))
    .map((k) => mdKindHtml(k, countries))
    .join('');
  return {
    id: 'medicine',
    ico: 'pill',
    title: 'Medicines',
    short,
    // A permit takes the office's days, plus time to get the doctor's papers.
    due: permitDays ? permitDays + 21 : undefined,
    more: `<ul class="md-kinds mini">${lines}</ul>${mdEmbassy(picked, countries)}${btn}`,
  };
}

// Pack list: the papers, when a pick needs them.
function mdPackRow() {
  const picked = mdPicked();
  if (!picked.length) return null;
  const w = mdWorst(picked);
  if (!w || w.lvl < 2) return null;
  return { id: 'mednote', ico: 'receipt', title: 'Doctor’s note and prescription copies', why: [] };
}

// The medicine time in a city, in minutes after midnight there; null when no time was given.
function mdLocal(here, date) {
  const t = mdPill(),
    home = jlHome();
  if (!t) return null;
  return nuMins(home && here?.tz ? mdShift(t, home.zone, here.tz, date) : t);
}
// Due while you are out on this one (src/bring.js): in the six hours after setting off, or after 9.
function mdDue(o) {
  const c = o.place ? C[o.place.cityId] : C[geCityToday()],
    at = mdLocal(c, o.day),
    from = Math.max(9 * 60, o.day === tlToday() ? nuMins(tlNow()) : 0);
  return at !== null && at > from && at <= from + 360 ? at : 0;
}

// Today: the medicine time here, when the clock here is not the clock at home.
function mdTodayHtml(here, date) {
  const t = mdPill(),
    local = mdLocal(here, date);
  if (local === null || lvClock(local) === lvClock(nuMins(t))) return '';
  return `<button type="button" class="rd-line md-today" data-action="md-open">${icon('pill')}<span><b>Medicine at ${esc(lvClock(local))} here</b> <small>${esc(lvClock(nuMins(t)))} at home</small></span></button>`;
}
// Leads in the two hours before the time here.
function mdTodayNow(here, date) {
  if (!mdTodayHtml(here, date)) return false;
  const mins = mdLocal(here, date) - nuMins(tlNow());
  return mins >= -15 && mins <= 120;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="md-"]');
  if (!b) return;
  if (b.dataset.action === 'md-open') mdOpen();
  else if (b.dataset.action === 'md-pick') {
    const k = b.dataset.id,
      list = mdPicked();
    mdSetPicked(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
    mdRedraw();
  }
});
document.addEventListener('change', (e) => {
  if (e.target?.id !== 'md-pill') return;
  lvSet('tr-pill', e.target.value);
  mdRedraw();
});
