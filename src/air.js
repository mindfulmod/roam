// Hazy air: smoke, smog and dust. A worry people often find out about too late: Chiang Mai in
// March, Delhi in November, Kathmandu in spring, wildfire smoke over the Rockies in August. The
// views go grey, eyes sting, and people with asthma can have a hard time. Most of it is known
// ahead by season, and on the day a forecast says how bad it will be.
//
// - Practical tab (Out and about): the "Hazy air" card (id qg-air) in cities with a known season.
//   Drawn tiles for each season (fire smoke, winter smog, desert dust) with its months, twelve
//   month bars, and four steps for a hazy day (check the number, N95 mask, indoor plans, windows
//   shut), with indoor places here as pictures.
// - Ready to go: "Hazy air" when the trip's dates meet a season (masks when it is often unhealthy).
// - Pack for this trip: N95 or KN95 masks.
// - Today: a live chip when the air forecast (Open-Meteo, CAMS) passes US AQI 100 today or
//   tomorrow, in any city; it opens the same steps as a sheet. In a hazy month with no alert, a
//   quiet line waits in More.
//
// Data: data/air.json areas[{id, kind smoke|smog|dust, title, note, m months, peak?, lvl 1|2,
// some?, cities, src?}], built in as const AIR (small, so the trip's rows work before city
// details load).

const AQ = typeof AIR !== 'undefined' ? AIR : { areas: [], sources: [] };
const AQ_CHECKED = AQ.checked || 'Dec 2026';
const AQ_BY = {};
for (const a of AQ.areas) for (const id of a.cities) (AQ_BY[id] ||= []).push(a);
const aqAreas = (c) => (c ? AQ_BY[c.id] || [] : []);

const aqSvg = (body) =>
  `<svg class="aq-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const AQ_PICS = {
  // A small fire with smoke curling up from it.
  smoke: aqSvg(
    '<path d="M24 42c-6 0-9-4-9-8 0-5 5-7 5-12 4 2 5 5 5 8 2-1 3-3 3-5 3 3 5 6 5 9 0 5-4 8-9 8z" class="aq-acc"/><path d="M18 14c-3-3 0-6 3-6M27 12c-2-3 1-6 4-5M34 18c-1-3 2-5 5-4"/>',
  ),
  // City blocks under bands of haze.
  smog: aqSvg(
    '<path d="M8 40V24h8v16M16 40V16h9v24M25 40V28h7v12M32 40V20h8v20M5 40h38"/><path d="M6 12h14M24 12h18M10 20h4M42 26h2" class="aq-acc"/>',
  ),
  // A pale sun behind blowing sand.
  dust: aqSvg(
    '<circle cx="30" cy="16" r="7"/><path d="M6 26h22c4 0 6-3 4-5M6 33h30c4 0 6 3 3 6M10 40h12" class="aq-acc"/><path d="M38 30h4M34 24h6"/>',
  ),
  // A dial: the morning's number.
  gauge: aqSvg(
    '<path d="M8 32a16 16 0 0 1 32 0"/><path d="M24 32l8-10" class="aq-acc"/><circle cx="24" cy="32" r="2.5"/><path d="M8 38h32"/>',
  ),
  // A fitted mask with its two straps.
  mask: aqSvg(
    '<path d="M12 20c4-4 20-4 24 0l-2 12c-3 5-17 5-20 0z" class="aq-acc"/><path d="M12 21 5 18M36 21l7-3M13 30l-7 3M35 30l7 3M18 24h12"/>',
  ),
  // A door, and a home to wait it out in.
  home: aqSvg(
    '<path d="M8 22 24 9l16 13M12 19v21h24V19"/><path d="M21 40V29h6v11" class="aq-acc"/>',
  ),
  // A shut window with the haze kept outside.
  window: aqSvg(
    '<rect x="12" y="10" width="24" height="28" rx="2"/><path d="M24 10v28M12 24h24"/><path d="M4 16h5M3 24h6M4 32h5M39 16h5M39 24h6M39 32h5" class="aq-acc"/>',
  ),
};
const AQ_LVL = ['Clear', 'Hazy some days', 'Often unhealthy'];
const AQ_MON = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

// "Feb to Apr", in the order the data gives (seasons can run over the new year).
function aqSpan(ms) {
  if (ms.length === 1) return MONTHS[ms[0] - 1];
  return `${MONTHS[ms[0] - 1]} to ${MONTHS[ms[ms.length - 1] - 1]}`;
}
// Each month 0 clear, 1 hazy some days, 2 often unhealthy: the worst season that month.
function aqMonths(c) {
  const out = Array(12).fill(0);
  for (const a of aqAreas(c)) for (const m of a.m) out[m - 1] = Math.max(out[m - 1], a.lvl);
  return out;
}
const aqNowMonth = () => budgetMonth() || new Date().getMonth() + 1;

function aqStrip(c) {
  const ms = aqMonths(c),
    now = aqNowMonth() - 1;
  return `<div class="aq-months" role="img" aria-label="Air by month: ${ms.map((v, i) => `${MONTHS[i]} ${AQ_LVL[v].toLowerCase()}`).join(', ')}">${ms
    .map(
      (v, i) =>
        `<span class="aq-m aq-m${v}${i === now ? ' aq-now' : ''}"><i></i><small>${AQ_MON[i]}</small></span>`,
    )
    .join('')}</div>`;
}

function aqSeasonTile(a) {
  const now = a.m.includes(aqNowMonth());
  return `<li class="aq-tile aq-l${a.lvl}">${AQ_PICS[a.kind]}<b>${esc(a.title)}</b><small>${esc(aqSpan(a.m))}${a.peak ? `, worst ${esc(MONTHS[a.peak - 1])}` : ''}</small>${now ? `<span class="aq-chip">Now</span>` : ''}</li>`;
}

// The four steps for a hazy day. lvl decides whether the mask is a must or a maybe.
function aqSteps(lvl) {
  const s = [
    ['gauge', 'Check the air each morning', 'Over 150: keep outside time short'],
    [
      'mask',
      lvl >= 2 ? 'Bring N95 or KN95 masks' : 'N95 mask on bad days',
      'Cloth and surgical masks don’t stop smoke',
    ],
    ['home', 'Swap in indoor plans', 'Museums, food halls, a slow lunch'],
    ['window', 'Windows shut, air con on', 'Ask your stay for an air purifier'],
  ];
  return `<ol class="aq-steps">${s
    .map(
      ([pic, t, n]) =>
        `<li class="aq-step">${AQ_PICS[pic]}<span><b>${esc(t)}</b><small>${esc(n)}</small></span></li>`,
    )
    .join('')}</ol>`;
}

// The US AQI scale as one drawn bar, so the morning's number means something.
const AQ_BANDS = [
  [50, 'Good', 'aq-b1'],
  [100, 'Fine for most', 'aq-b2'],
  [150, 'Sensitive: take it easy', 'aq-b3'],
  [200, 'Unhealthy: short outside', 'aq-b4'],
  [300, 'Very unhealthy: stay in', 'aq-b5'],
  [999, 'Hazardous: stay in', 'aq-b6'],
];
const aqBand = (n) => AQ_BANDS.find(([top]) => n <= top);
function aqScale(n) {
  const at = Number.isFinite(n) ? Math.min(n, 300) / 3 : -1;
  return `<div class="aq-scale" role="img" aria-label="US air quality index: 0 to 50 good, 51 to 100 fine for most, 101 to 150 take it easy if sensitive, 151 to 200 unhealthy, over 200 stay in${at >= 0 ? `. Now ${n}` : ''}">${AQ_BANDS.slice(
    0,
    5,
  )
    .map(([, , cls], i) => `<span class="${cls}" style="flex:${i < 4 ? 50 : 100}"></span>`)
    .join(
      '',
    )}${at >= 0 ? `<b class="aq-pin" style="left:${at.toFixed(1)}%">${n}</b>` : ''}</div><div class="aq-scale-k" aria-hidden="true">${[50, 100, 150, 200, 300].map((v) => `<span style="left:${(v / 3).toFixed(1)}%">${v}</span>`).join('')}</div>`;
}

function aqIndoor(c) {
  return typeof wxCoolHtml === 'function' && c ? wxCoolHtml(c, [], 'Good indoors here') : '';
}

const aqLink = () => external('https://aqicn.org/map/world/', 'Air now, aqicn.org ↗');

function airHtml(c) {
  const all = aqAreas(c);
  if (!all.length) return '';
  const lvl = Math.max(...all.map((a) => a.lvl)),
    worst = all.find((a) => a.lvl === lvl);
  const some = all.every((a) => a.some)
    ? `<p class="aq-line">${icon('info')}<span>Only some years: most of the time the air here is fine.</span></p>`
    : '';
  const notes = all
    .map((a) => `<p class="aq-line">${AQ_PICS[a.kind]}<span>${esc(a.note)}</span></p>`)
    .join('');
  const care =
    lvl >= 2
      ? `<p class="aq-line aq-warn">${icon('lungs')}<span><b>Asthma, heart or lungs?</b> Bring your inhaler and talk to your doctor before ${esc(aqSpan(worst.m))}.</span></p>`
      : '';
  const src = [...new Map(all.filter((a) => a.src).map((a) => [a.src[1], a.src])).values()];
  return `<section class="aqcard" id="qg-air" aria-labelledby="aq-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('cloud')}</span><div><h3 id="aq-h-${c.id}">Hazy air</h3><p>When smoke, smog or dust come</p></div></header><ul class="aq-tiles">${all.map(aqSeasonTile).join('')}</ul><h4 class="mv-sub">Hazy months</h4>${aqStrip(c)}${some}${notes}${care}<h4 class="mv-sub">On a hazy day</h4>${aqSteps(lvl)}${aqScale()}<div class="fd-actions"><button type="button" class="btn small light" data-action="aq-open" data-id="${c.id}">${icon('home')} Indoor ideas</button></div><p class="mv-fine">${[`Checked ${esc(AQ_CHECKED)}`, ...src.map(([t, u]) => external(u, esc(t) + ' ↗')), ...(AQ.sources || []).map(([t, u]) => external(u, esc(t) + ' ↗')), aqLink()].join(' · ')}</p></section>`;
}

// The Practical tile's lines: when it gets hazy, and the one thing to know.
function aqFact(c) {
  const all = aqAreas(c);
  if (!all.length) return '';
  const lvl = Math.max(...all.map((a) => a.lvl)),
    a = all.find((x) => x.lvl === lvl);
  return prLines(
    `${lvl >= 2 ? 'Smoky' : 'Hazy'} ${aqSpan(a.m)}`,
    lvl >= 2 ? 'N95 masks help' : a.some ? 'Some years only' : 'Check the air that day',
  );
}

// --------------------------------------------------------------------------- The trip
// Trip cities whose days meet a season (or, before there are dates, an often-unhealthy one).
function aqTrip() {
  const stops = typeof pkStops === 'function' ? pkStops() : [];
  const dated = stops.some((s) => s.months.size);
  return stops
    .map((s) => {
      const hit = aqAreas(s.c).filter((a) =>
        dated ? a.m.some((m) => s.months.has(m)) : a.lvl >= 2,
      );
      return hit.length ? { c: s.c, hit, lvl: Math.max(...hit.map((a) => a.lvl)) } : null;
    })
    .filter(Boolean);
}

function aqReadyRow() {
  const all = aqTrip();
  if (!all.length) return null;
  const bad = all.filter((x) => x.lvl >= 2),
    names = (xs) =>
      `${listNames(xs.slice(0, 2).map((x) => x.c.name))}${xs.length > 2 ? ` +${xs.length - 2}` : ''}`;
  const short = bad.length
    ? `N95 masks for smoky ${names(bad)}`
    : `Hazy days can happen in ${names(all)}`;
  const more = `<ul class="ez-rows aq-ready">${all
    .map(
      ({ c, hit }) =>
        `<li><span class="sl-rc"><b>${esc(c.name)}</b><small>${esc(hit.map((a) => `${a.title}, ${aqSpan(a.m)}`).join(' · '))}</small></span><button class="inline-link" data-action="qg-jump" data-id="${c.id}" data-key="air">Hazy air</button></li>`,
    )
    .join('')}</ul>`;
  return { id: 'air', ico: 'cloud', title: 'Hazy air', short, more };
}

function aqPackRows() {
  const bad = aqTrip().filter((x) => x.lvl >= 2);
  if (!bad.length) return [];
  const all = typeof pkStops === 'function' ? pkStops().length : 0;
  return [
    {
      id: 'mask95',
      ico: 'mask',
      title: 'N95 or KN95 masks',
      why: bad.length >= all ? [] : bad.map((x) => x.c.name),
    },
  ];
}

// --------------------------------------------------------------------------- Today
// The air forecast: once a day per city, the highest US AQI of each of the next three days.
const AQ_FC_KEY = 'tr-air-fc';
const aqAsked = new Set();
function aqFcAll() {
  try {
    return JSON.parse(localStorage.getItem(AQ_FC_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
const aqIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Today's worst still to come, else tomorrow's, when it passes 100.
function aqAlert(c, date) {
  const f = aqFcAll()[c?.id];
  if (!f) return null;
  const next = aqIso(new Date(new Date(`${date}T12:00:00`).getTime() + 864e5));
  for (const [day, n] of f.d) {
    if (day !== date && day !== next) continue;
    if (n > 100) return { n: Math.round(n), day, today: day === date };
  }
  return null;
}
const aqSay = (n) =>
  n > 200 ? 'Very unhealthy air' : n > 150 ? 'Unhealthy air' : 'Hazy air: take it easy';

function aqChip(c, date) {
  const a = aqAlert(c, date);
  if (!a) return `<span class="aq-fc" data-city="${c.id}" data-date="${date}" hidden></span>`;
  const tip = a.n > 150 ? 'mask outside, indoor plans' : 'shorter walks if sensitive';
  return `<button type="button" class="aq-today aq-fc on" data-action="aq-open" data-id="${c.id}" data-city="${c.id}" data-date="${date}">${AQ_PICS.mask}<span><b>${esc(aqSay(a.n))} ${a.today ? 'today' : 'tomorrow'}</b><small><b class="aq-n ${aqBand(a.n)[2]}">AQI ${a.n}</b> · ${esc(tip)}</small></span>${icon('arrow')}</button>`;
}
function aqTodayHtml(c, date) {
  if (!c || !Number.isFinite(c.lat) || !Number.isFinite(c.lon)) return '';
  const f = aqFcAll()[c.id],
    today = aqIso(new Date());
  if ((!f || f.at !== today) && !aqAsked.has(c.id) && navigator.onLine !== false) aqFetch(c, today);
  return aqChip(c, date);
}
// No alert, but a season this month: a quiet line in More.
function aqSeasonToday(c, date) {
  if (aqAlert(c, date)) return '';
  const m = Number(date.slice(5, 7)),
    a = aqAreas(c).find((x) => x.m.includes(m));
  if (!a) return '';
  return `<button type="button" class="aq-today" data-action="aq-open" data-id="${c.id}">${AQ_PICS[a.kind]}<span><b>${esc(a.title)}</b><small>Check the air before a long walk</small></span>${icon('arrow')}</button>`;
}

async function aqFetch(c, today) {
  aqAsked.add(c.id);
  try {
    const q = new URLSearchParams({
        latitude: c.lat.toFixed(2),
        longitude: c.lon.toFixed(2),
        // Pollen comes back only in Europe; null elsewhere (src/pollen.js).
        hourly:
          'us_aqi,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen',
        timezone: 'auto',
        forecast_days: '3',
      }),
      r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}`);
    if (!r.ok) return;
    const j = await r.json(),
      t = j.hourly?.time || [],
      v = j.hourly?.us_aqi || [],
      hourNow = new Date().getHours(),
      by = new Map(),
      pol = new Map(),
      kinds = ['alder', 'birch', 'grass', 'mugwort', 'olive', 'ragweed'];
    t.forEach((s, i) => {
      const day = s.slice(0, 10);
      if (day === today && Number(s.slice(11, 13)) < new Date().getHours()) return;
      for (const k of kinds) {
        const n = j.hourly?.[`${k}_pollen`]?.[i];
        if (!Number.isFinite(n)) continue;
        const o = pol.get(day) || {};
        o[k] = Math.max(o[k] ?? 0, Math.round(n));
        pol.set(day, o);
      }
    });
    t.forEach((s, i) => {
      const n = v[i],
        day = s.slice(0, 10);
      if (!Number.isFinite(n)) return;
      // Today: only the hours still to come.
      if (day === today && Number(s.slice(11, 13)) < hourNow) return;
      by.set(day, Math.max(by.get(day) ?? 0, n));
    });
    if (!by.size && !pol.size) return;
    const all = aqFcAll();
    for (const k of Object.keys(all)) if (all[k].at !== today) delete all[k];
    all[c.id] = { at: today, d: [...by], ...(pol.size ? { p: [...pol] } : {}) };
    localStorage.setItem(AQ_FC_KEY, JSON.stringify(all));
    document.querySelectorAll(`.aq-fc[data-city="${c.id}"]`).forEach((el) => {
      el.outerHTML = aqChip(c, el.dataset.date);
    });
    if (typeof poSwap === 'function') poSwap(c);
  } catch {
    // Offline or blocked: the season line still stands.
  }
}

// The sheet: today's number on the scale, the steps, indoor places here.
function aqOpen(id) {
  const c = C[id];
  if (!c) return;
  const a = aqAlert(c, aqIso(new Date())),
    all = aqAreas(c),
    lvl = Math.max(a && a.n > 150 ? 2 : 1, ...all.map((x) => x.lvl));
  const head = a
    ? `<p class="aq-now-line"><b class="aq-n ${aqBand(a.n)[2]}">AQI ${a.n}</b><span>${esc(aqBand(a.n)[1])} ${a.today ? 'today' : 'tomorrow'}</span></p>`
    : all.length
      ? `<ul class="aq-tiles">${all.map(aqSeasonTile).join('')}</ul>`
      : '';
  const html = `<div class="aq-sheet"><h2>Hazy air in ${esc(c.name)}</h2>${head}${aqScale(a?.n)}${aqSteps(lvl)}${aqIndoor(c)}<p class="pk-foot">${a ? `Forecast by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CAMS, CC BY 4.0) · ` : ''}${aqLink()}</p></div>`;
  showModal(html, `Hazy air in ${c.name}`);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="aq-open"]');
  if (b) aqOpen(b.dataset.id);
});
