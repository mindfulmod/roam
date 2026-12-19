// A drink here: can I have a beer with dinner, a glass of wine in the park, a bottle from duty
// free? The rules swing from "anywhere, from 16" to "a crime", and the surprises are the costly
// kind: a fine for a can on a Barcelona street, a bottle taken at Malé airport, ID asked at 20 in
// the US, home-made spirits laced with methanol in a few countries.
//
// - Practical tab (Food and people): "A drink here" in every city. Four tiles: the age (big
//   number), where you can drink (bars and shops / licensed places only / resorts only), the
//   street, and buying it (state shops, set hours, dry days). Then a country line, the city's line
//   where known, a methanol line where cheap spirits have poisoned travellers, and a Ramadan
//   line in Muslim-majority countries. Where alcohol is against the law, one clear block instead.
// - Ready to go: "No alcohol in your bag" when a trip country bans it or takes it at the airport
//   (Saudi Arabia, Iran, Iraq, the Maldives), so duty free isn't bought for nothing.
//
// Data: data/drink.json countries{name:{age, ageNote?, law, street?, shop?, note?, fake?, ram?}},
// cities{id: one line}, ramSkip [ids], built in as const DRINK (small, late only).

const DK = typeof DRINK !== 'undefined' ? DRINK : { countries: {}, cities: {} };
const dkInfo = (c) => (c ? DK.countries[c.country] : null);

const dkSvg = (body) =>
  `<svg class="dk-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const DK_PICS = {
  // Two glasses tipped together.
  bar: dkSvg(
    '<path d="M9 10h11l-1 9a5 5 0 0 1-9 0z"/><path d="M14.5 24v12M10 37h9"/><path d="M28 10h11l-1 9a5 5 0 0 1-9 0z" class="dk-acc"/><path d="M33.5 24v12M29 37h9" class="dk-acc"/><path d="M22 7l2-3 2 3"/>',
  ),
  // A bottle on the pavement under a street lamp.
  street: dkSvg(
    '<path d="M6 40h36"/><path d="M12 40V12c0-3 2-5 5-5h3M20 7v4"/><path d="M30 18h4v4l2 3v15h-8V25l2-3z" class="dk-acc"/>',
  ),
  // A shop front with an awning and a bottle in the window.
  shop: dkSvg(
    '<path d="M8 18l3-9h26l3 9c0 3-4 3-5 0 0 3-5 3-6 0 0 3-5 3-6 0 0 3-5 3-6 0 0 3-5 3-5 0"/><path d="M10 22v18h28V22"/><path d="M22 40v-9h-6v9"/><path d="M29 28h3v2l1 2v6h-5v-6l1-2z" class="dk-acc"/>',
  ),
  // A bottle crossed out.
  none: dkSvg(
    '<path d="M21 6h6v6l3 5v23a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V17l3-5z"/><path d="M8 40 40 8" class="dk-acc"/>',
  ),
  // A crescent moon.
  moon: dkSvg('<path d="M30 8a16 16 0 1 0 10 26A13 13 0 0 1 30 8z" class="dk-acc"/>'),
};
// [tile word, fact line]
const DK_LAW = {
  open: ['Bars, cafés, shops', 'Bars and shops'],
  licensed: ['Licensed places only', 'Licensed bars and hotels only'],
  resort: ['Resorts and boats only', 'At resorts only'],
};
const DK_STREET = {
  ok: ['Fine', ''],
  some: ['Banned in some areas', 'street bans in places'],
  no: ['Not allowed', 'no drinking in the street'],
};

function dkTile(pic, title, note, warn, big) {
  const top = big ? `<span class="dk-age" aria-hidden="true">${esc(big)}</span>` : DK_PICS[pic];
  return `<li class="dk-tile${warn ? ' dk-tw' : ''}">${top}<b>${esc(title)}</b><small>${esc(note)}</small></li>`;
}
const dkLine = (pic, text, warn) =>
  `<p class="dk-line${warn ? ' dk-warn' : ''}">${pic}<span>${esc(text)}</span></p>`;

function drinkHtml(c) {
  const x = dkInfo(c);
  if (!x) return '';
  const city = DK.cities?.[c.id];
  let body;
  if (x.law === 'none') {
    body = `<p class="dk-none">${DK_PICS.none}<span><b>Alcohol is against the law</b><small>Don’t bring any, not even from duty free.</small></span></p>${[x.note && dkLine(icon('info'), x.note), city && dkLine(icon('pin'), city)].filter(Boolean).join('')}`;
  } else {
    const tiles = [
      dkTile('', 'Age', x.ageNote || 'And over', false, String(x.age)),
      dkTile('bar', 'Where', DK_LAW[x.law][0], x.law !== 'open'),
      dkTile('street', 'In the street', DK_STREET[x.street][0], x.street === 'no'),
      dkTile('shop', 'Buying it', x.shop || 'Easy to find', !!x.shop),
    ].join('');
    const lines = [
      x.note && dkLine(icon('info'), x.note),
      city && dkLine(icon('pin'), city),
      x.fake &&
        dkLine(
          icon('shield'),
          'Skip home-made or very cheap spirits: some have had methanol in them.',
          true,
        ),
      x.ram &&
        !DK.ramSkip?.includes(c.id) &&
        dkLine(DK_PICS.moon, 'In Ramadan, don’t drink where people can see in the day.'),
    ]
      .filter(Boolean)
      .join('');
    body = `<ul class="dk-tiles">${tiles}</ul>${lines}`;
  }
  const src = c.entry?.src;
  return `<section class="dkcard" id="qg-drink" aria-labelledby="dk-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('glass')}</span><div><h3 id="dk-h-${c.id}">A drink here</h3><p>Alcohol rules in ${esc(c.country)}</p></div></header>${body}<p class="mv-fine">${[`Checked ${esc(DK.checked || 'Dec 2026')}`, src && external(src + '#laws', 'Laws and culture, travel.gc.ca ↗')].filter(Boolean).join(' · ')}</p></section>`;
}

function dkFact(c) {
  const x = dkInfo(c);
  if (!x) return '';
  if (x.law === 'none') return prLines('Against the law', 'Don’t bring any');
  return prLines(
    `${x.age} and over`,
    [DK_LAW[x.law][1], DK_STREET[x.street][1]].filter(Boolean).join(', '),
  );
}

// --------------------------------------------------------------------------- Ready to go
// Trip countries that ban alcohol or take it at the airport, each once.
function dkReadyRow() {
  const seen = new Map();
  for (const id of S.trip) {
    const c = C[id],
      x = dkInfo(c);
    if (x && (x.law === 'none' || x.law === 'resort') && !seen.has(c.country))
      seen.set(c.country, c);
  }
  const all = [...seen.values()];
  if (!all.length) return null;
  const more = `<ul class="ez-rows dk-ready">${all
    .map((c) => {
      const x = dkInfo(c);
      const why = x.law === 'none' ? 'Against the law' : 'Taken at the airport';
      return `<li><span class="sl-rc"><b>${esc(c.country)}</b><small>${why}</small></span><button class="inline-link" data-action="qg-jump" data-id="${c.id}" data-key="drink">A drink here</button></li>`;
    })
    .join('')}</ul>`;
  return {
    id: 'drink',
    ico: 'glass',
    title: 'No alcohol in your bag',
    short: `Not even duty free, for ${listNames(all.map((c) => c.country))}`,
    more,
  };
}
