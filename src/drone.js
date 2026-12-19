// Flying a drone: the gadget people regret packing. Morocco, Egypt, India or Nicaragua take it
// at customs, most of the world wants a permit weeks ahead, and even easy places (the EU, the
// UK, Japan) want an online sign-up first and keep national parks off-limits. Drone owners find
// out at the airport.
//
// - Practical tab (Out and about): "Flying a drone" for every country. Three drawn tiles: the
//   bag (fine / declare it / taken at customs), flying (sign up / permit first / not for
//   visitors / small ones only) and the batteries (hand bag only), then the country's line and
//   parks line, and one plain "check before you pack it" note.
// - Ready to go: "Leave the drone at home" when a trip country takes drones at customs or
//   won't let visitors fly them.
//
// Data: data/drone.json countries{name:{d: no|permit|small|rules, w?, eu?, note?, park?, src?}},
// eu (the EASA page), built in as const DRONE (late only).

const DR = typeof DRONE !== 'undefined' ? DRONE : { countries: {} };
const drInfo = (c) => (c ? DR.countries[c.country] || null : null);

const drSvg = (body) =>
  `<svg class="dr-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const DR_PICS = {
  // A suitcase with a drone tag.
  bag: drSvg(
    '<rect x="6" y="14" width="36" height="26" rx="4"/><path d="M17 14v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4"/><path d="M18 27h12M21 24l-3 3 3 3M27 24l3 3-3 3" class="dr-acc"/>',
  ),
  // A drone from above: body, four arms, four spinning rotors.
  fly: drSvg(
    '<rect x="19" y="19" width="10" height="10" rx="3"/><path d="M19 19l-5-5M29 19l5-5M19 29l-5 5M29 29l5 5"/><circle cx="12" cy="12" r="6" class="dr-acc"/><circle cx="36" cy="12" r="6" class="dr-acc"/><circle cx="12" cy="36" r="6" class="dr-acc"/><circle cx="36" cy="36" r="6" class="dr-acc"/>',
  ),
  // A battery going into a small hand bag.
  batt: drSvg(
    '<rect x="8" y="20" width="32" height="20" rx="4"/><path d="M18 20v-3a6 6 0 0 1 12 0v3"/><rect x="17" y="26" width="14" height="8" rx="1.5" class="dr-acc"/><path d="M31 29v2" class="dr-acc"/>',
  ),
};

// [bag tile, flying tile, flying note, board fact, warn]
function drWords(x) {
  if (x.d === 'no')
    return ['Taken at customs', 'Not for visitors', '', 'Leave the drone at home', true];
  if (x.d === 'small')
    return ['Fine to bring', 'Under 250 g only', '', 'Drones: under 250 g only', true];
  if (x.d === 'permit')
    return ['Declare it', 'Permit first', 'Often weeks', 'Drones: permit first', true];
  const signUp = x.w !== undefined;
  const fact = signUp ? 'Drones: sign up online first' : 'Drones: fly by the rules';
  const note = x.w === 0 ? 'Any with a camera' : x.w ? `${x.w} g and over` : '';
  return ['Fine to bring', signUp ? 'Sign up online' : 'By the rules', note, fact, false];
}

function drTile(pic, title, note, warn) {
  return `<li class="dr-tile${warn ? ' dr-tw' : ''}">${DR_PICS[pic]}<b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</li>`;
}

function droneHtml(c) {
  const x = drInfo(c);
  if (!x) return '';
  const [bag, fly, flyNote, , warn] = drWords(x);
  const tiles = [
    drTile('bag', 'In your bag', bag, x.d === 'no'),
    flyNote ? drTile('fly', fly, flyNote, warn) : drTile('fly', 'Flying', fly, warn),
    drTile('batt', 'Batteries', 'Hand bag only'),
  ];
  const line = (ico, t, cls = '') =>
    `<p class="dr-line${cls}">${icon(ico)}<span>${esc(t)}</span></p>`;
  const lines = [
    x.d === 'no' &&
      line('shield', 'Leave it at home: there is no easy way to fly one here.', ' dr-warn'),
    x.note && line('pin', x.note),
    x.park && line('leaf', x.park),
    x.eu &&
      line('check', 'One EU sign-up covers every EU country, Norway, Iceland and Switzerland.'),
    x.d !== 'no' && line('ban', 'Never over crowds or airports; stay under 120 m.'),
  ]
    .filter(Boolean)
    .join('');
  const src = x.src || (x.eu && DR.eu) || '';
  const gc = c.entry?.src;
  const fine = [
    `Checked ${esc(DR.checked || 'Dec 2026')}`,
    src && external(src, 'Official rules ↗'),
    !src && gc && external(gc + '#laws', 'Laws and culture, travel.gc.ca ↗'),
  ]
    .filter(Boolean)
    .join(' · ');
  return `<section class="drcard" id="qg-drone" aria-labelledby="dr-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('drone')}</span><div><h3 id="dr-h-${c.id}">Flying a drone</h3><p>Before you pack it for ${esc(c.country)}</p></div></header><ul class="dr-tiles">${tiles.join('')}</ul>${lines}<p class="mv-fine">${fine}</p></section>`;
}

const drFact = (c) => {
  const x = drInfo(c);
  return x ? prLines(drWords(x)[3]) : '';
};

// --------------------------------------------------------------------------- Ready to go
// Trip countries that take drones at customs or won't let visitors fly them, each once.
function drReadyRow() {
  const seen = new Map();
  for (const id of S.trip) {
    const c = C[id];
    if (drInfo(c)?.d === 'no' && !seen.has(c.country)) seen.set(c.country, c);
  }
  const all = [...seen.values()];
  if (!all.length) return null;
  const names = `${listNames(all.slice(0, 2).map((c) => c.country))}${all.length > 2 ? ` +${all.length - 2}` : ''}`;
  const more = `<ul class="ez-rows dr-ready">${all
    .map(
      (c) =>
        `<li><span class="sl-rc"><b>${esc(c.country)}</b><small>${esc(drInfo(c).note || 'Not for visitors')}</small></span><button class="inline-link" data-action="qg-jump" data-id="${c.id}" data-key="drone">Flying a drone</button></li>`,
    )
    .join('')}</ul>`;
  return {
    id: 'drone',
    ico: 'drone',
    title: 'Leave the drone at home',
    short: `Visitors can’t fly one in ${names}`,
    more,
  };
}
