// LGBTQ+ travellers: a worry many people carry quietly. Can we hold hands here? Will the hotel
// mind one bed? Are dating apps safe? Is it even legal? The answer changes a lot from country to
// country, and it is easy to find out too late.
//
// - Practical tab (Food and people): the "LGBTQ+ travellers" card (id qg-lgbtq) in every city.
//   A level in four steps (open, mostly relaxed, low-key, illegal), drawn tiles for holding
//   hands, one bed, dating apps and ID, one country line, the city's scene where known, and the
//   travel.gc.ca laws page.
// - Ready to go: a row only when a trip country makes same-sex relations illegal, so it isn't
//   learnt at the border.
//
// Data: data/lgbtq.json countries{name:{lvl 0-3, note?}}, cities{id: one line}, built in as const
// LGBTQ (small). Level 3 follows ILGA World's list of states that criminalise same-sex acts.

const LQ = typeof LGBTQ !== 'undefined' ? LGBTQ : { countries: {}, cities: {} };
const LQ_CHECKED = LQ.checked || 'Dec 2026';
const lqInfo = (c) => (c ? LQ.countries[c.country] : null);

const lqSvg = (body) =>
  `<svg class="lq-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const LQ_PICS = {
  // Two hearts side by side.
  hearts: lqSvg(
    '<path d="M17 36 7 26a6 6 0 0 1 10-8 6 6 0 0 1 10 8z"/><path d="M31 30l-6-6a5 5 0 0 1 6-7 5 5 0 0 1 9 5l-1 2z" class="lq-acc"/>',
  ),
  // Two hands meeting.
  hands: lqSvg(
    '<path d="M6 30c4-2 7-6 10-6l7 3c2 1 1 4-1 4h-6"/><path d="M42 30c-4-2-7-6-10-6l-7 3" class="lq-acc"/><path d="M16 31l5 5c2 2 4 2 6 0l9-8" class="lq-acc"/>',
  ),
  // One bed, two pillows.
  bed: lqSvg(
    '<path d="M6 36V14M6 28h36v8M42 36v-8"/><rect x="10" y="21" width="9" height="6" rx="3"/><rect x="22" y="21" width="9" height="6" rx="3" class="lq-acc"/>',
  ),
  // A phone with a heart on screen.
  apps: lqSvg(
    '<rect x="14" y="6" width="20" height="36" rx="4"/><path d="M24 29l-5-5a3 3 0 0 1 5-4 3 3 0 0 1 5 4z" class="lq-acc"/><path d="M21 37h6"/>',
  ),
  // A passport with a name line.
  id: lqSvg(
    '<rect x="11" y="6" width="26" height="36" rx="3"/><circle cx="24" cy="20" r="5" class="lq-acc"/><path d="M17 31h14M19 36h10"/>',
  ),
};
// [short, line]
const LQ_LVL = [
  ['Open and welcoming', 'Legal, protected, and widely accepted'],
  ['Legal, mostly relaxed', 'Big cities are easiest'],
  ['Legal, keep it low-key', 'Laws or attitudes are unfriendly'],
  ['Illegal here', 'Same-sex relations are against the law'],
];
// Each tile's word by level: holding hands, one bed, dating apps.
const LQ_HANDS = ['Fine', 'Fine in cities', 'Better in private', 'Not in public'];
const LQ_BED = ['Book as usual', 'Book as usual', 'Book as usual', 'Usually fine at hotels'];
const LQ_APPS = ['', '', 'Meet in public first', 'Police may pose as dates'];

function lqTile(pic, title, note, warn) {
  return `<li class="lq-tile${warn ? ' lq-tw' : ''}">${LQ_PICS[pic]}<b>${esc(title)}</b><small>${esc(note)}</small></li>`;
}
function lqDots(lvl) {
  // Four steps; filled up to how open it is (open = all four).
  return `<span class="lq-dots" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<i class="${i <= 3 - lvl ? 'on' : ''}"></i>`).join('')}</span>`;
}

function lgbtqHtml(c) {
  const x = lqInfo(c);
  if (!x) return '';
  const l = x.lvl;
  const tiles = [
    lqTile('hands', 'Holding hands', LQ_HANDS[l], l >= 2),
    lqTile('bed', 'One bed', LQ_BED[l]),
  ];
  if (LQ_APPS[l]) tiles.push(lqTile('apps', 'Dating apps', LQ_APPS[l], l >= 3));
  if (l >= 2) tiles.push(lqTile('id', 'Trans or nonbinary', 'Book in your passport name'));
  const city = LQ.cities?.[c.id];
  const lines = [
    x.note && `<p class="lq-line">${icon('info')}<span>${esc(x.note)}</span></p>`,
    city && `<p class="lq-line">${LQ_PICS.hearts}<span>${esc(city)}</span></p>`,
    l >= 3 &&
      `<p class="lq-line lq-warn">${icon('shield')}<span>In trouble, call your embassy. Don’t sign anything you can’t read.</span></p>`,
  ]
    .filter(Boolean)
    .join('');
  const help =
    l >= 3
      ? `<div class="fd-actions"><button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="help">${icon('phone')} Embassy and help</button></div>`
      : '';
  const src = c.entry?.src;
  return `<section class="lqcard" id="qg-lgbtq" aria-labelledby="lq-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('heart')}</span><div><h3 id="lq-h-${c.id}">LGBTQ+ travellers</h3><p>How open you can be in ${esc(c.country)}</p></div></header><p class="lq-level lq-l${l}">${lqDots(l)}<span><b>${esc(LQ_LVL[l][0])}</b><small>${esc(LQ_LVL[l][1])}</small></span></p><ul class="lq-tiles">${tiles.join('')}</ul>${lines}${help}<p class="mv-fine">${[`Checked ${esc(LQ_CHECKED)}`, ...(LQ.sources || []).map(([t, u]) => external(u, esc(t) + ' ↗')), src && external(src + '#laws', 'Laws and culture, travel.gc.ca ↗')].filter(Boolean).join(' · ')}</p></section>`;
}

function lqFact(c) {
  const x = lqInfo(c);
  if (!x) return '';
  return prLines(LQ_LVL[x.lvl][0], `Holding hands: ${LQ_HANDS[x.lvl].toLowerCase()}`);
}

// --------------------------------------------------------------------------- Ready to go
// Trip countries where same-sex relations are illegal, each once with its first city.
function lqTrip() {
  const seen = new Map();
  for (const id of S.trip) {
    const c = C[id],
      x = lqInfo(c);
    if (x && x.lvl >= 3 && !seen.has(c.country)) seen.set(c.country, c);
  }
  return [...seen.values()];
}

function lqReadyRow() {
  const all = lqTrip();
  if (!all.length) return null;
  const names = `${listNames(all.slice(0, 2).map((c) => c.country))}${all.length > 2 ? ` +${all.length - 2}` : ''}`;
  const more = `<ul class="ez-rows lq-ready">${all
    .map((c) => {
      const x = lqInfo(c);
      return `<li><span class="sl-rc"><b>${esc(c.country)}</b><small>${esc(x.note || LQ_LVL[3][1])}</small></span><button class="inline-link" data-action="qg-jump" data-id="${c.id}" data-key="lgbtq">LGBTQ+ travellers</button></li>`;
    })
    .join('')}</ul>`;
  return {
    id: 'lgbtq',
    ico: 'heart',
    title: 'LGBTQ+ travellers',
    short: `Same-sex relations are illegal in ${names}`,
    more,
  };
}
