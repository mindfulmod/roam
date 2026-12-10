// Toilets and water: a worry few say out loud. Where do I find one, do I need coins, will it be a
// squat toilet, does the paper go in the bin, what are all these buttons, and where do I fill my
// bottle? Rick Steves and most guides answer it the same way: carry small coins in much of
// Europe, cafés and stations are the usual places, carry tissues where paper is not given, and in
// Greece, Türkiye, much of Latin America and Southeast Asia the paper goes in the bin.
//
// One card on the Practical tab (Day to day), mostly pictures:
// - Three drawn tiles: paying (free, sometimes, often paid + the usual fee), the toilet (seated,
//   mostly seated, squat common) and the paper (in the toilet, in the bin; carry tissues).
// - Japan and Korea: the seat's buttons drawn with their local words (Stop first). Spray hose and
//   bidet countries: one line on what it is for.
// - Where to find one, where to fill a bottle (from the quick guide's tap water level unless the
//   country or city says more), and "Toilet?" in big local words (phrases.json key "toilet").
// Today keeps a small chip in "More for today" that opens the card.
//
// Data: data/loo.json countries{name:{pay 0-2, coin?, seat 1-3, bin?, tissue?, wash?, find,
// refill?}}, cities{id:{find?, refill?}}; build.mjs merges them into c.loo.

const LO_CHECKED = 'Dec 2026';
// Wikivoyage's page name where it differs from ours (the source link).
const LO_WV = {
  'Hong Kong SAR': 'Hong Kong',
  'Macau (China)': 'Macau',
  'Israel and Palestine': 'Israel',
  Türkiye: 'Turkey',
};
const LO_PAY = ['Free', 'Sometimes a fee', 'Often paid'];
const LO_SEAT = ['', 'Seated', 'Mostly seated', 'Squat is common'];
const LO_SEAT_NOTE = ['', '', 'Some squat ones', 'Seated in hotels'];
const LO_REFILL = [
  '',
  'Refill your bottle at taps and fountains',
  'Fill up from filtered water at your stay',
  'Big bottles from any shop; many stays refill',
];
// The seat's buttons, Stop first: the one people look for in a hurry.
const LO_KEYS = {
  Japan: [
    ['止', 'Stop', 'stop'],
    ['おしり', 'Rear wash'],
    ['ビデ', 'Front wash'],
    ['流す', 'Flush'],
  ],
  'South Korea': [
    ['정지', 'Stop', 'stop'],
    ['세정', 'Rear wash'],
    ['비데', 'Front wash'],
    ['건조', 'Dry'],
  ],
};
const LO_WASH = {
  hose: 'The spray hose by the toilet is for washing',
  bidet: 'The low basin beside it is a bidet, for washing',
};

// Small drawings, in the line weight of the app's icons.
const loSvg = (body) =>
  `<svg class="lo-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const LO_PICS = {
  coin: loSvg(
    '<circle cx="20" cy="26" r="11"/><circle cx="20" cy="26" r="6.5" class="lo-acc"/><path d="M31 15.5a11 11 0 0 1 0 21" class="lo-acc"/>',
  ),
  free: loSvg(
    '<path d="M14 8h20v32H14z"/><path d="M24 8v32"/><path d="m28 27 3-3-3-3" class="lo-acc"/>',
  ),
  // Side view: tank, seat and bowl.
  seat: loSvg(
    '<path d="M11 8h9v15h-9z"/><path d="M11 23h26a10 10 0 0 1-10 10h-5l2 7H18l2-7" class="lo-acc"/>',
  ),
  // From above: the pan and two footplates.
  squat: loSvg(
    '<ellipse cx="24" cy="26" rx="7" ry="11"/><rect x="8" y="22" width="6" height="12" rx="3" class="lo-acc"/><rect x="34" y="22" width="6" height="12" rx="3" class="lo-acc"/>',
  ),
  flush: loSvg(
    '<circle cx="15" cy="15" r="7"/><circle cx="15" cy="15" r="2.2"/><path d="M27 20c6 4 9 9 9 14" class="lo-acc"/><path d="M12 34h22a8 8 0 0 1-8 8h-6a8 8 0 0 1-8-8z"/>',
  ),
  bin: loSvg(
    '<circle cx="15" cy="13" r="7"/><circle cx="15" cy="13" r="2.2"/><path d="M27 15c5 2 8 6 9 11" class="lo-acc"/><path d="M27 28h16M29 28l2 14h8l2-14"/>',
  ),
};

function loTile(pic, title, note) {
  return `<li class="lo-tile">${LO_PICS[pic]}<b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</li>`;
}

// "Toilet?" in the city's first language that has it.
function loWord(c) {
  const l = (c.say || []).find((x) => x.p?.toilet);
  return l ? { l, local: l.p.toilet[0], sound: l.p.toilet[1] } : null;
}

function loRefill(c) {
  return c.loo.refill || LO_REFILL[c.countryGuide?.water?.[0]] || '';
}

function looHtml(c) {
  const o = c.loo;
  if (!o) return '';
  const tiles = [
    loTile(
      o.pay ? 'coin' : 'free',
      LO_PAY[o.pay],
      o.pay ? o.coin || 'Carry small change' : 'Cafés and stations',
    ),
    loTile(o.seat === 3 ? 'squat' : 'seat', LO_SEAT[o.seat], LO_SEAT_NOTE[o.seat]),
    loTile(
      o.bin ? 'bin' : 'flush',
      o.bin ? 'Paper in the bin' : 'Paper in the toilet',
      o.tissue ? 'Carry tissues' : '',
    ),
  ].join('');
  const keys = LO_KEYS[c.country];
  const wash = keys
    ? `<h4 class="mv-sub">The seat’s buttons</h4><ul class="lo-keys">${keys
        .map(
          ([local, en, cls]) =>
            `<li class="lo-key${cls ? ` lo-${cls}` : ''}"><b lang="${c.country === 'Japan' ? 'ja' : 'ko'}">${esc(local)}</b><small>${esc(en)}</small></li>`,
        )
        .join('')}</ul>`
    : LO_WASH[o.wash]
      ? `<p class="lo-line">${icon('drop')}<span>${esc(LO_WASH[o.wash])}</span></p>`
      : '';
  const w = loWord(c);
  const word = w
    ? `<button type="button" class="so-one lo-ask" data-action="say-show" data-id="${c.id}" data-key="${esc(w.l.code)}:toilet" aria-label="Where is the toilet, in ${esc(w.l.name)}: show it big"><small>${icon('chat')}Ask the way</small><b lang="${esc(w.l.voice)}" dir="auto">${esc(w.local)}</b>${w.sound ? `<span>${esc(w.sound)}</span>` : ''}${icon('expand')}</button>`
    : '';
  const refill = loRefill(c);
  return `<section class="loocard" id="qg-loo" aria-labelledby="lo-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('drop')}</span><div><h3 id="lo-h-${c.id}">Toilets and water</h3><p>Finding one, and a bottle refill</p></div></header><ul class="lo-tiles">${tiles}</ul>${wash}<p class="lo-line">${icon('pin')}<span>${esc(o.find)}</span></p>${refill ? `<p class="lo-line">${icon('cup')}<span>${esc(refill)}</span></p>` : ''}${word}<p class="mv-fine">Checked ${esc(LO_CHECKED)} · ${external(`https://en.wikivoyage.org/wiki/${encodeURIComponent((LO_WV[c.country] || c.country).replace(/ /g, '_'))}`, 'Wikivoyage ↗')} · ${external('https://www.ricksteves.com/travel-tips/health/toilet-tricks', 'Rick Steves ↗')}</p></section>`;
}

// Today: one quiet chip, the toilet's shape and whether to have coins ready; opens the card.
function looTodayHtml(c) {
  const o = c?.loo;
  if (!o) return '';
  const bits = [
    o.pay ? o.coin : LO_PAY[0],
    o.bin ? 'Paper in the bin' : '',
    o.tissue ? 'Tissues' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<button type="button" class="lo-today" data-action="qg-jump" data-id="${c.id}" data-key="loo" aria-label="Toilets in ${esc(c.name)}: ${esc(bits)}">${LO_PICS[o.seat === 3 ? 'squat' : 'seat']}<span><b>Toilets</b><small>${esc(bits)}</small></span>${icon('arrow')}</button>`;
}
