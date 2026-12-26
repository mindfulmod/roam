// The Sleep well sheet (sl-open): the trip's cities, check-in asks, first nights and the bag. Its
// sums, card and rows are in src/sleep.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

const SL_FIRST = [
  ['friends', 'Lighter sleep the first night is normal', 'It settles by night two'],
  ['heart', 'Bring a bit of home', 'Your pillowcase, the same bedtime'],
  ['thermo', 'Room cool, about 18°', ''],
  ['sun', 'Outside early', 'Nap under 30 min'],
  ['phone', 'Steady sound covers noise', 'A fan, or rain on your phone'],
];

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
