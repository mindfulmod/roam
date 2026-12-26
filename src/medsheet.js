// The medicines sheet (md-open): what to carry, and pill times. The rules and its row are in
// src/meds.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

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
  return `<div class="fl-sheet md-sheet"><h2>Medicines</h2><p class="fl-calm">${icon('friends')}Most medicines travel fine. A few need a paper first.</p><h3 class="dl-h">${icon('pill')}What do you bring?</h3>${tiles}<p class="md-fine">Kept on this phone only.</p>${results}<h3 class="dl-h">${icon('bag')}Pack them like this</h3>${carry}${mdTimesHtml()}<p class="pk-foot">${`Rules change: check before you go · checked ${esc(dateGB(new Date(MEDS.checked + 'T12:00:00Z'), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }))}. Not medical advice`}</p><details class="soft-fold"><summary>Sources</summary><p class="pk-foot">${srcs.join(' · ')}</p></details></div>`;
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
