// Hay fever: one in four or five adults has it, and a trip can land right in a season they
// don't have at home (Japan's cedar pollen from February to April, olive trees in the
// Mediterranean in May, ragweed in late summer). A week of sneezing spoils the views.
//
// - Ready to go: "Hay fever" when the trip's dates meet a season, naming what is in the air.
// - Pack for this trip: your usual hay fever tablets.
// - Today: in Europe, a live chip when the pollen forecast (Open-Meteo, CAMS: the same call as
//   the air check in src/air.js) is high today or tomorrow; elsewhere, in season, a quiet line
//   in More.
//
// Data: data/pollen.json countries{name:[[kind, months]]}, cities overrides, notes; built in as
// const POLLEN (small).

const PO = typeof POLLEN !== 'undefined' ? POLLEN : { countries: {}, cities: {}, notes: {} };
const PO_KIND = {
  cedar: 'Cedar pollen',
  tree: 'Tree pollen',
  birch: 'Birch pollen',
  grass: 'Grass pollen',
  olive: 'Olive pollen',
  ragweed: 'Ragweed',
};
// Grains per m³ counted as high, by kind (European Aeroallergen Network bands, rounded).
const PO_HIGH = { alder: 100, birch: 100, grass: 50, mugwort: 50, olive: 200, ragweed: 20 };
const PO_LIVE = {
  alder: 'Alder',
  birch: 'Birch',
  grass: 'Grass',
  mugwort: 'Mugwort',
  olive: 'Olive',
  ragweed: 'Ragweed',
};

const poSeasons = (c) => (!c ? [] : (PO.cities?.[c.id] ?? PO.countries[c.country] ?? []));
const poNote = (c) => PO.notes?.[c?.id] || PO.notes?.[c?.country] || '';
// Kinds in the air for a city over some months (1-12).
const poIn = (c, months) =>
  poSeasons(c)
    .filter(([, m]) => m.some((x) => months.has(x)))
    .map(([k]) => k);

const poSvg =
  '<svg class="po-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 44V22"/><path d="M24 30c-6 0-10-4-10-10 6 0 10 4 10 10zM24 26c6 0 10-4 10-10-6 0-10 4-10 10z"/><g class="po-acc"><circle cx="12" cy="8" r="2"/><circle cx="22" cy="6" r="2"/><circle cx="36" cy="8" r="2"/><circle cx="40" cy="20" r="2"/><circle cx="8" cy="20" r="2"/></g></svg>';

// --------------------------------------------------------------------------- Ready to go
function poTrip() {
  const stops = typeof pkStops === 'function' ? pkStops() : [];
  return stops.map((s) => ({ c: s.c, kinds: poIn(s.c, s.months) })).filter((x) => x.kinds.length);
}
function poReadyRow() {
  const all = poTrip();
  if (!all.length) return null;
  const kinds = [...new Set(all.flatMap((x) => x.kinds))];
  const where = [...new Set(all.map((x) => x.c.country))];
  const short = `${PO_KIND[kinds[0]]}${kinds.length > 1 ? ` +${kinds.length - 1}` : ''} in ${listNames(where.slice(0, 2))}${where.length > 2 ? ` +${where.length - 2}` : ''}`;
  const notes = [...new Set(all.map((x) => poNote(x.c)).filter(Boolean))];
  // Cities with the same pollen share a line; one kind in every city is on the row already.
  const by = new Map();
  for (const x of all) {
    const say = x.kinds.map((k) => PO_KIND[k]).join(' · ');
    by.set(say, [...(by.get(say) || []), x.c.name]);
  }
  const more = `${
    by.size > 1 || kinds.length > 1 || all.length < pkStops().length
      ? `<ul class="ez-rows po-ready">${[...by]
          .map(
            ([say, names]) =>
              `<li><span class="sl-rc"><b>${esc(listNames(names))}</b><small>${esc(say)}</small></span></li>`,
          )
          .join('')}</ul>`
      : ''
  }${notes.map((n) => `<p class="rm-tip">${icon('info')}<span>${esc(n)}</span></p>`).join('')}<p class="rm-tip">${icon('pill')}<span>Start your usual tablets a few days before</span></p>`;
  return { id: 'pollen', ico: 'leaf', title: 'Hay fever', short, more };
}
function poPackRows() {
  const all = poTrip();
  if (!all.length) return [];
  const n = typeof pkStops === 'function' ? pkStops().length : 0;
  return [
    {
      id: 'hayfever',
      ico: 'pill',
      title: 'Hay fever tablets, if you get it',
      why: all.length >= n ? [] : all.map((x) => x.c.name),
    },
  ];
}

// --------------------------------------------------------------------------- Today
// Live pollen from the kept air forecast (src/air.js keeps p: [[day, {kind: max}]]).
function poAlert(c, date) {
  const f = typeof aqFcAll === 'function' ? aqFcAll()[c?.id] : null;
  if (!f?.p) return null;
  const next = aqIso(new Date(new Date(`${date}T12:00:00`).getTime() + 864e5));
  for (const [day, by] of f.p) {
    if (day !== date && day !== next) continue;
    const high = Object.keys(PO_HIGH).filter((k) => (by[k] ?? 0) >= PO_HIGH[k]);
    if (high.length) return { day, today: day === date, kinds: high };
  }
  return null;
}
function poChip(c, date) {
  const a = poAlert(c, date);
  if (!a) return `<span class="po-fc" data-city="${c.id}" data-date="${date}" hidden></span>`;
  return `<button type="button" class="po-today po-fc on" data-action="po-open" data-id="${c.id}" data-city="${c.id}" data-date="${date}">${poSvg}<span><b>High pollen ${a.today ? 'today' : 'tomorrow'}</b><small>${esc(a.kinds.map((k) => PO_LIVE[k]).join(', '))} · tablets before you go out</small></span>${icon('arrow')}</button>`;
}
function poTodayHtml(c, date) {
  return c ? poChip(c, date) : '';
}
// In season with no live alert: a quiet line in More.
function poSeasonToday(c, date) {
  if (!c || poAlert(c, date)) return '';
  const kinds = poIn(c, new Set([Number(date.slice(5, 7))]));
  if (!kinds.length) return '';
  return `<button type="button" class="po-today" data-action="po-open" data-id="${c.id}">${poSvg}<span><b>${esc(PO_KIND[kinds[0]])} season</b><small>Hay fever? Tablets before you go out</small></span>${icon('arrow')}</button>`;
}
function poSwap(c) {
  document.querySelectorAll(`.po-fc[data-city="${c.id}"]`).forEach((el) => {
    el.outerHTML = poChip(c, el.dataset.date);
  });
}

const PO_STEPS = [
  ['pill', 'Tablets in the morning', 'Before you head out, not after'],
  ['clock', 'Indoors at midday', 'Pollen peaks around noon and on windy days'],
  ['eye', 'Sunglasses on', 'Keeps it out of your eyes'],
  ['shirt', 'Shower and change at night', 'Leaves the pollen out of bed'],
];
function poOpen(id) {
  const c = C[id];
  if (!c) return;
  const a = poAlert(c, aqIso(new Date())),
    note = poNote(c),
    seasons = poSeasons(c);
  const head = a
    ? `<p class="po-now"><b>High ${esc(a.kinds.map((k) => PO_LIVE[k].toLowerCase()).join(', '))} pollen ${a.today ? 'today' : 'tomorrow'}</b></p>`
    : '';
  const when = seasons.length
    ? `<ul class="po-when">${seasons.map(([k, m]) => `<li><b>${esc(PO_KIND[k])}</b><small>${esc(aqSpan(m))}</small></li>`).join('')}</ul>`
    : '';
  const html = `<div class="po-sheet"><h2>Hay fever in ${esc(c.name)}</h2>${head}${when}${note ? `<p class="po-note">${icon('info')}<span>${esc(note)}</span></p>` : ''}<ol class="uv-steps">${PO_STEPS.map(([ico, t, s]) => `<li>${icon(ico)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`).join('')}</ol><p class="pk-foot">${a ? `Forecast by ${external('https://open-meteo.com/', 'Open-Meteo ↗')} (CAMS, CC BY 4.0) · ` : ''}Usual seasons, not a forecast</p></div>`;
  showModal(html, `Hay fever in ${c.name}`);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action="po-open"]');
  if (b) poOpen(b.dataset.id);
});
