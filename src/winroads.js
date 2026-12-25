// Winter roads: the tires the law asks for, the official live map, and what to do when a road
// closes. Canada by province, Finland, Sweden, Norway and Iceland.
//
// - Practical tab: under Driving here, or a card of its own in the traveller's own country, where
//   the licence and the side of the road are no news.
// - Ready to go: "Winter tires" when the trip drives in winter, early enough to ask the rental desk.
// - Today, and the evening before: the road map first on a day out of town or a drive to the next
//   city, with "If one closes" one tap away (src/roadshut.js).
//
// Data: data/winter-roads.json, joined by city in build.mjs as c.winter. Every rule names the
// official page it came from. The app never says that a road is open or safe.

const wrMonth = (c, m) => Boolean(c?.winter?.m.includes(m));
const wnRoads = (c, date) => wrMonth(c, Number(date.slice(5, 7)));
// There and back by car from home, up the road (src/weekend.js).
const wrFromHome = (date) => {
  const dates = rdDates();
  return Boolean(dates && (date === dates.first || date === dates.last) && gwLand() === 'car');
};

// ---------------------------------------------------------------- drawings
// The mark on a real winter tire: a snowflake inside a mountain with three peaks, on the tire's side.
function wrMark() {
  return `<svg class="wr-mark" viewBox="0 0 96 96" aria-hidden="true" focusable="false"><circle class="wr-tire" cx="48" cy="48" r="45"/><circle class="wr-tread" cx="48" cy="48" r="41"/><path class="wr-peak" d="M20 68 32 40l5 7 11-22 11 22 5-7 12 28Z"/><path class="wr-flake" d="M48 41v22M38.5 46.5l19 11M57.5 46.5l-19 11M45 43.5l3 2.5 3-2.5M45 60.5l3-2.5 3 2.5"/></svg>`;
}
// ---------------------------------------------------------------- the card
const wrLinks = (w, more = '') =>
  `<p class="wn-links wr-links">${external(w.map[1], `${esc(w.map[0])} ↗`)}${external(w.warn[1], 'Weather alerts ↗')}${more}</p>`;
const wrShutBtn = (c, words) =>
  `<button type="button" class="inline-link" data-action="wr-shut" data-id="${c.id}">${words}</button>`;
const wrTireHtml = ({ tire: t }) =>
  `<div class="wr-tires">${wrMark()}<p><b>Winter tires</b><span>${esc(t.say)}</span>${t.note ? `<small>${esc(t.note)}</small>` : ''}</p></div>`;
function winroadsHtml(c) {
  const w = c.winter;
  if (!w) return '';
  return `<section class="drivecard wr-card" id="qg-winroads" aria-labelledby="wr-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('snow')}</span><div><h3 id="wr-h-${c.id}">Winter roads</h3><p>${esc(wrSpan(w.m))}</p></div></header>${wrTireHtml(w)}${w.tip ? `<p class="dv-need">${icon('info')}<span>${esc(w.tip)}</span></p>` : ''}${wrLinks(w, wrShutBtn(c, 'If a road closes'))}<p class="mv-fine">Checked ${esc(w.checked)} · ${[
    w.tire.src,
    w.tire.none,
  ]
    .filter(Boolean)
    .map(([t, u]) => external(u, `${esc(t)} ↗`))
    .join(' · ')}</p></section>`;
}
// "October to April", for months that run over the new year.
const wrSpan = (m) => {
  const name = (n) =>
    dateGB(new Date(Date.UTC(2026, n - 1, 1)), { month: 'long', timeZone: 'UTC' });
  return `${name(m[0])} to ${name(m.at(-1))}`;
};
const wrFact = (c) =>
  c.winter ? prLines(c.winter.tire.law ? 'Winter tires by law' : 'Ask for winter tires') : '';
// The Practical tile matters when you are there in winter with a car.
const wrMatters = (c, months) =>
  Boolean(c.winter) && months.some((m) => wrMonth(c, m)) && mvWheels(c);

// ---------------------------------------------------------------- Ready to go
// One line for each set of rules on the trip's winter drives.
function wrReadyRow() {
  if (!S.startDate) return null;
  const dates = rdDates(),
    rules = new Map();
  rdDayList().forEach((d, i) => {
    const date = tpShift(dates.first, i);
    for (const c of [d.city, d.to])
      if (c && wnRoads(c, date) && (mvWheels(c) || gwLand() === 'car'))
        rules.set(c.winter.tire.say, c);
  });
  const cities = [...rules.values()];
  if (!cities.length) return null;
  const law = cities.filter((c) => c.winter.tire.law);
  return {
    id: 'winroads',
    ico: 'snow',
    title: 'Winter tires',
    short: law.length
      ? `By law in ${listNames([...new Set(law.map((c) => c.winter.where || c.winter.in))])}`
      : 'Ask for them when you book the car',
    more: `${cities.map((c) => `${wrTireHtml(c.winter)}${wrLinks(c.winter, wrShutBtn(c, 'If a road closes'))}`).join('')}`,
  };
}

// ---------------------------------------------------------------- Today
// The day (or, the evening before, tomorrow) has a winter drive in it: out of town and back, on to
// the next city, or the road from home.
function wnRoadHtml(c, d, date, eve = false) {
  if (!d || d.night) return '';
  const on = d.to ? tvDrive(d.city, d.to) : wnAway(c, d) || wrFromHome(date);
  if (!on) return '';
  const ends = (d.to ? [d.city, d.to] : [c]).filter((x) => wnRoads(x, date));
  if (!ends.length) return '';
  const maps = [...new Map(ends.map((x) => [x.winter.map[1], x.winter.map[0]]))],
    swap = !eve && !d.to && wnAway(c, d) && wnSwapDay(c, date);
  return `<div class="rd-line wn-road">${icon('car')}<span><b>${eve ? 'Tomorrow: check the roads' : 'Check the roads first'}</b><small>They can close with little warning</small><span class="wn-links">${maps.map(([u, t]) => external(u, `${esc(t)} ↗`)).join('')}${external(ends[0].winter.warn[1], 'Alerts ↗')}${wrShutBtn(ends[0], 'If one closes')}${swap ? `<button type="button" class="inline-link" data-action="wn-swap" data-id="${c.id}" data-n="${swap[0]}" data-key="${swap[1]}">Swap with ${esc(lnDay(swap[2]).replace(/^T(?=o)/, 't'))}</button>` : ''}</span></span></div>`;
}
