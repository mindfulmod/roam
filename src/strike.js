// What if there's a strike? In Italy, France, Belgium, Portugal or Greece a transport strike on a
// week's trip is a real chance. They're announced days ahead, something still runs, and tickets
// are moved or refunded, but nobody tells visitors where to look or what to do.
//
// - Practical tab (Out and about): "If there's a strike" in 8 countries. Tiles: how often, the
//   day-before check, what still runs, your ticket; a country line; where strikes are listed.
//
// Data: data/strike.json countries{name:{often 1|2, min, look:[title,url], note?}}, built in as
// const STRIKE (small, late only).

const ST = typeof STRIKE !== 'undefined' ? STRIKE : { countries: {} };
const stInfo = (c) => (c ? ST.countries[c.country] || null : null);

const stSvg = (body) =>
  `<svg class="st-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const ST_PICS = {
  // A calendar page with a mark.
  often: stSvg(
    '<rect x="8" y="10" width="32" height="30" rx="3"/><path d="M8 18h32M16 6v8M32 6v8"/><path d="m18 26 12 8M30 26l-12 8" class="st-acc"/>',
  ),
  // A phone with a bell.
  look: stSvg(
    '<rect x="14" y="6" width="20" height="36" rx="4"/><path d="M20 26a4 4 0 0 1 8 0v4h-8z" class="st-acc"/><path d="M23 33h2M21 37h6"/>',
  ),
  // A train front with a clock.
  min: stSvg(
    '<rect x="10" y="8" width="22" height="28" rx="6"/><path d="M10 22h22M15 36l-3 5M27 36l3 5"/><circle cx="36" cy="14" r="7" class="st-acc"/><path d="M36 10v4l3 2" class="st-acc"/>',
  ),
  // A ticket with a back arrow.
  ticket: stSvg(
    '<path d="M6 16h36v6a4 4 0 0 0 0 8v6H6v-6a4 4 0 0 0 0-8z"/><path d="M30 26H18m4-4-4 4 4 4" class="st-acc"/>',
  ),
};
const ST_OFTEN = ['', 'Now and then', 'Several a year'];

function stTile(pic, title, note, warn) {
  return `<li class="st-tile${warn ? ' st-tw' : ''}">${ST_PICS[pic]}<b>${esc(title)}</b><small>${esc(note)}</small></li>`;
}

function strikeHtml(c) {
  const x = stInfo(c);
  if (!x) return '';
  const tiles = [
    stTile('often', 'How often', ST_OFTEN[x.often], x.often >= 2),
    stTile('look', 'Heads-up', 'Days ahead: look the day before'),
    stTile('min', 'Still runs', x.min),
    stTile('ticket', 'Your ticket', 'Moved or refunded'),
  ].join('');
  const note = x.note ? `<p class="st-line">${icon('info')}<span>${esc(x.note)}</span></p>` : '';
  const calm = `<p class="st-line">${icon('route')}<span>Hit by one? Move that day’s ride, or swap days with a walk-around day.</span></p>`;
  const go = x.look
    ? `<div class="fd-actions"><a class="btn light small" href="${esc(x.look[1])}" target="_blank" rel="noopener noreferrer">${icon('external')} ${esc(x.look[0])}</a></div>`
    : '';
  return `<section class="stcard" id="qg-strike" aria-labelledby="st-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('megaphone')}</span><div><h3 id="st-h-${c.id}">If there’s a strike</h3><p>Trains and planes in ${esc(c.country)}</p></div></header><ul class="st-tiles">${tiles}</ul>${note}${calm}${go}<p class="mv-fine">Checked ${esc(ST.checked || 'Dec 2026')}</p></section>`;
}

function stFact(c) {
  const x = stInfo(c);
  if (!x) return '';
  return prLines(`Strikes: ${ST_OFTEN[x.often].toLowerCase()}`, 'Something still runs');
}
