// Smoking and vapes: a small habit that brings big surprises. A vape is a fine or a night in a
// cell in Thailand or Singapore, is taken at the border in India or Mexico, and Japan's cities
// only allow a cigarette at marked spots. Smokers rarely look it up until it's too late.
//
// - Practical tab (Out and about): "Smoking and vapes" only where there is something to know.
//   Three tiles: the vape (banned / can't bring one / prescription), cigarettes (where you can
//   smoke) and flying (hand bag only); the city line where known.
// - Ready to go: "Leave the vape at home" when a trip country bans owning or bringing one.
//
// Data: data/smoke.json countries{name:{vape?: no|sale|rx, smoke?}}, cities{id: line}, built in
// as const SMOKE (small, late only).

const SM = typeof SMOKE !== 'undefined' ? SMOKE : { countries: {}, cities: {} };
const smInfo = (c) => (c ? SM.countries[c.country] || null : null);
const smHas = (c) => !!(smInfo(c) || SM.cities?.[c?.id]);

const smSvg = (body) =>
  `<svg class="sm-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const SM_PICS = {
  // A vape pen with a puff.
  vape: smSvg(
    '<rect x="4" y="26" width="32" height="10" rx="5"/><path d="M36 31h7"/><path d="M13 26v10" class="sm-acc"/><path d="M42 22c-3-3 2-6-1-10M35 22c-3-3 2-5-1-9" class="sm-acc"/>',
  ),
  // A cigarette in a marked box on the ground.
  cig: smSvg(
    '<rect x="6" y="10" width="36" height="28" rx="3" stroke-dasharray="5 4" class="sm-acc"/><path d="M12 28h20v4H12z"/><path d="M32 28h4v4h-4z" class="sm-acc"/><path d="M36 24c-2-2 1-4-1-6"/>',
  ),
  // A plane over a small bag.
  plane: smSvg(
    '<path d="M6 18l14 2 8-12h4l-4 13 10 1 3-4h3l-2 7 2 7h-3l-3-4-10 1 4 13h-4l-8-12-14 2"/>',
  ),
};
// [tile word, fact, warn]
const SM_VAPE = {
  no: ['Against the law', 'Vapes are against the law', true],
  sale: ['Taken at the border', 'Vapes are banned', true],
  rx: ['Nicotine ones restricted', 'Nicotine vapes are restricted', false],
};

function smTile(pic, title, note, warn) {
  return `<li class="sm-tile${warn ? ' sm-tw' : ''}">${SM_PICS[pic]}<b>${esc(title)}</b><small>${esc(note)}</small></li>`;
}

function smokeHtml(c) {
  if (!smHas(c)) return '';
  const x = smInfo(c) || {};
  const v = SM_VAPE[x.vape];
  const city = SM.cities?.[c.id];
  const tiles = [
    smTile('vape', 'Vapes', v ? v[0] : 'Allowed', v?.[2]),
    smTile('cig', 'Smoking', city || x.smoke ? 'Marked spots' : 'Not indoors', !!(city || x.smoke)),
    smTile('plane', 'Flying', 'Vape in hand bag only'),
  ].join('');
  const lines = [city, x.smoke]
    .filter(Boolean)
    .map((t) => `<p class="sm-line">${icon('pin')}<span>${esc(t)}</span></p>`)
    .join('');
  const warn =
    x.vape === 'no'
      ? `<p class="sm-line sm-warn">${icon('shield')}<span>Leave the vape at home: fines, even jail. Pods and heated tobacco count too.</span></p>`
      : '';
  const src = c.entry?.src;
  return `<section class="smcard" id="qg-smoke" aria-labelledby="sm-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('smoke')}</span><div><h3 id="sm-h-${c.id}">Smoking and vapes</h3><p>Before you light up in ${esc(c.country)}</p></div></header><ul class="sm-tiles">${tiles}</ul>${warn}${lines}<p class="mv-fine">${[`Checked ${esc(SM.checked || 'Dec 2026')}`, src && external(src + '#laws', 'Laws and culture, travel.gc.ca ↗')].filter(Boolean).join(' · ')}</p></section>`;
}

function smFact(c) {
  if (!smHas(c)) return '';
  const x = smInfo(c) || {};
  const v = SM_VAPE[x.vape];
  return prLines(
    v ? v[1] : 'Vapes allowed',
    x.smoke || SM.cities?.[c.id] ? 'Smoke at marked spots' : '',
  );
}

// --------------------------------------------------------------------------- Ready to go
// Trip countries where owning or bringing in a vape is against the law or banned, each once.
function smReadyRow() {
  const seen = new Map();
  for (const id of S.trip) {
    const c = C[id],
      x = smInfo(c);
    if (x && (x.vape === 'no' || x.vape === 'sale') && !seen.has(c.country)) seen.set(c.country, c);
  }
  const all = [...seen.values()];
  if (!all.length) return null;
  const names = `${listNames(all.slice(0, 2).map((c) => c.country))}${all.length > 2 ? ` +${all.length - 2}` : ''}`;
  // What happens is said once, with each country it is true for.
  const more = `<ul class="ez-rows sm-ready">${['no', 'sale']
    .map((k) => [SM_VAPE[k][0], all.filter((c) => smInfo(c).vape === k)])
    .filter(([, list]) => list.length)
    .map(
      ([say, list]) =>
        `<li><span class="sl-rc"><b>${esc(say)}</b><small class="sm-where">${list.map((c) => `<button class="inline-link" data-action="qg-jump" data-id="${c.id}" data-key="smoke" aria-label="Smoking and vapes in ${esc(c.country)}">${esc(c.country)}</button>`).join('')}</small></span></li>`,
    )
    .join('')}</ul>`;
  return {
    id: 'smoke',
    ico: 'smoke',
    title: 'Leave the vape at home',
    short: `Vapes are banned in ${names}`,
    more,
  };
}
