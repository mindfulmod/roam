// Flight late, bag lost. Two of the oldest travel fears, and most of the fear is not knowing what
// you are owed or what to do first. One sheet, two tabs:
//   - Flight late or cancelled: four steps in order, then the rules that cover this flight, worked
//     out from where it leaves and lands (and how far it goes), as a few "when / you get" chips.
//   - Bag late, lost or broken: the steps at the belt and after, the deadlines, the limit, and
//     what to do before the next flight.
// Opened from the Airport sheet (src/fly.js), the "If something goes wrong" card (src/help.js).
// The pack list (src/pack.js) carries the before-you-fly half.
//
// Rules, checked Dec 2026 on official pages:
//   Canada, APPR (otc-cta.gc.ca guide): flights to, from and within Canada. Told under 12 h before
//   and 2 h+ late: food, drink, a way to reach people; overnight: hotel and ride, except for causes
//   outside the airline's control (weather). 3 h+ late or cancelled, any cause: rebook or refund.
//   Within the airline's control (not safety) and told 14 days or less before: $400 / $700 / $1,000
//   for 3 / 6 / 9 h late arriving, large airline ($125 / $250 / $500 small). Claim in writing within
//   1 year; the airline has 30 days. Bill C-31 (tabled May 2026) changes the complaint process, not
//   these amounts, and is not in force.
//   EU 261/2004 (europa.eu): flights leaving the EU, Iceland, Norway or Switzerland on any airline,
//   and flights landing there on a European airline. Care at 2 / 3 / 4 h by distance (1,500 /
//   3,500 km); refund at 5 h; 3 h+ late arriving, not extraordinary circumstances: €250 / €400 /
//   €600 by distance (a flight inside the EU over 3,500 km stays at 3 h / €400). Strikes by the
//   airline's own staff still pay (CJEU C-28/20), so the chip says "if the airline caused it". The 2026 reform (Reg. 2026/2202) applies only from 23 Oct 2027.
//   UK261 (caa.co.uk): the same shape for flights leaving the UK, or landing there on a UK or EU
//   airline: £220 / £350 / £520 (£260 when a long flight is 3-4 h late).
//   US (transportation.gov, automatic refund rule): no cash for delays by law. Cancelled, or 3 h
//   late (6 h international) and you don't fly: refund in cash, 7 business days to a card. A
//   checked bag 12 h late (15 or 30 h international) after a report: the bag fee back.
//   Bags, Montreal Convention (nearly every flight abroad): up to 1,519 SDR a person since 28 Dec
//   2024 (CTA: about $2,780 CAD). Write to the airline within 7 days of getting a broken bag, within
//   21 days of getting a late bag; not back in 21 days = lost. Canada: bag fees back when a bag is
//   lost or broken. Flights inside one country follow the airline's own rules.

const DL_EU = new Set([
  'Austria',
  'Belgium',
  'Bulgaria',
  'Croatia',
  'Cyprus',
  'Czechia',
  'Denmark',
  'Estonia',
  'Finland',
  'France',
  'Germany',
  'Greece',
  'Hungary',
  'Iceland',
  'Ireland',
  'Italy',
  'Latvia',
  'Lithuania',
  'Luxembourg',
  'Malta',
  'Netherlands',
  'Norway',
  'Poland',
  'Portugal',
  'Romania',
  'Slovakia',
  'Slovenia',
  'Spain',
  'Sweden',
  'Switzerland',
]);
const DL_US = new Set(['United States', 'Puerto Rico']);
const DL_SRC = {
  ca: ['https://www.otc-cta.gc.ca/eng/publication/flight-delays-and-cancellations-a-guide', 'CTA'],
  eu: ['https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm', 'EU'],
  uk: [
    'https://www.caa.co.uk/passengers/resolving-travel-problems/delays-and-cancellations/delays/',
    'CAA',
  ],
  us: [
    'https://www.transportation.gov/briefing-room/what-airline-passengers-need-know-about-dots-automatic-refund-rule',
    'US DOT',
  ],
  bag: [
    'https://protection-passager-passenger.otc-cta.gc.ca/en/refunds-and-compensation/compensation-for-lost-damaged-and-delayed-baggage',
    'CTA bags',
  ],
};
// 1,519 SDR in US dollars, rounded (CTA gives about $2,780 CAD). Only for an "about" figure.
const DL_SDR_USD = 1.34;

let dlTab = 'flight',
  dlFrom = '',
  dlTo = '',
  dlBack = false;

// A flight end: a trip city by id, or home ('' = the budget's home city).
const dlEnd = (id) =>
  (id && C[id]) || (typeof budgetOrigin === 'function' && budgetOrigin()) || null;
const dlKm = (a, b) => (a && b && typeof hav === 'function' ? hav(a, b) : 0);
const dlNum = (n) => n.toLocaleString('en');

// Which rules cover a flight from a to b. EU and UK rules reach a flight that lands there only
// on a European (or UK) airline, which we do not know, so those say so.
function dlLaws(a, b) {
  const fa = a?.country || '',
    fb = b?.country || '',
    out = [];
  if (fa === 'Canada' || fb === 'Canada') out.push({ k: 'ca' });
  if (DL_EU.has(fa)) out.push({ k: 'eu' });
  else if (DL_EU.has(fb)) out.push({ k: 'eu', only: 'On a European airline' });
  if (fa === 'United Kingdom') out.push({ k: 'uk' });
  else if (fb === 'United Kingdom') out.push({ k: 'uk', only: 'On a UK or EU airline' });
  if (DL_US.has(fa) || DL_US.has(fb)) out.push({ k: 'us' });
  return out;
}

// The chips for one set of rules: [icon, when, what you get].
// Inside Europe (both ends EU/EEA/Swiss) a long flight stays in the middle band: 3 h care, €400.
// usHome: both ends in the US (3 h counts as late; abroad it is 6 h).
function dlChips(k, km, inEU = false, usHome = false) {
  const band = km > 3500 && !inEU ? 2 : km > 1500 ? 1 : 0,
    care = `${[2, 3, 4][band]} h late`;
  if (k === 'ca')
    return {
      name: 'Canada rules',
      chips: [
        ['cup', '2 h late', 'Food, drink, wifi. Not for weather'],
        ['home', 'Overnight', 'Hotel and a ride. Not for weather'],
        ['route', '3 h late', 'Next flight or your money back'],
        ['coin', 'Airline’s fault', 'Up to $1,000 CAD, by hours late'],
      ],
      claim: 'Write to the airline within a year. They answer in 30 days.',
    };
  if (k === 'eu' || k === 'uk') {
    const pay = k === 'eu' ? ['€250', '€400', '€600'] : ['£220', '£350', '£520'];
    return {
      name: k === 'eu' ? 'EU rules' : 'UK rules',
      chips: [
        ['cup', care, 'Food, drink, calls'],
        ['home', 'Overnight', 'Hotel and a ride'],
        ['route', '5 h late', 'Your money back if you don’t fly'],
        [
          'coin',
          '3 h late landing',
          `${pay[band]}${km ? '' : ' or less'}, if the airline caused it`,
        ],
      ],
      claim: 'Ask the airline first. Keep their answer.',
    };
  }
  return {
    name: 'US rules',
    chips: [
      ['route', 'Cancelled', 'Cash back if you don’t fly'],
      ['clock', usHome ? '3 h late' : '6 h late', 'Cash back if you don’t fly'],
      ['coin', 'Late, no cash', 'By law. Ask anyway: meals, hotel'],
    ],
    claim: 'Refunds come in 7 business days to a card.',
  };
}

function dlLawHtml(l, km, inEU, usHome) {
  const r = dlChips(l.k, km, inEU, usHome),
    [url, src] = DL_SRC[l.k];
  return `<section class="dl-law" aria-label="${esc(r.name)}"><header><span class="dl-stamp">${esc(r.name)}</span>${l.only ? `<small>${esc(l.only)}</small>` : ''}</header><ul class="dl-chips">${r.chips
    .map(([i, a, b]) => `<li>${icon(i)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`)
    .join(
      '',
    )}</ul><p class="dl-claim">${icon('pencil')}<span>${esc(r.claim)} ${external(url, `${esc(src)} ↗`)}</span></p></section>`;
}

const dlList = (rows) =>
  `<ul class="lv-list">${rows
    .map(([i, a, b]) => `<li>${icon(i)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`)
    .join('')}</ul>`;
// Steps in order ride the same road as the Airport sheet (src/fly.js, .lv-road).
const dlRoad = (rows) => (typeof flRoad === 'function' ? flRoad(rows) : dlList(rows));

function dlFlightHtml(a, b) {
  const km = dlKm(a, b),
    laws = dlLaws(a, b),
    inEU = DL_EU.has(a?.country) && DL_EU.has(b?.country),
    usHome = DL_US.has(a?.country) && DL_US.has(b?.country);
  const steps = dlRoad([
    ['phone', 'Rebook in the app', 'While you queue. Often quicker'],
    ['chat', 'Ask why', 'Weather or the airline? It decides the money'],
    ['receipt', 'Keep it all', 'Receipts, boarding pass, a photo of the board'],
    ['home', 'Stuck overnight?', 'Ask for a hotel and a ride'],
  ]);
  const rules = laws.length
    ? `${laws.map((l) => dlLawHtml(l, km, inEU, usHome)).join('')}${laws.filter((l) => !l.only && l.k !== 'us').length > 1 ? `<p class="dl-note">${icon('info')}Claim the money under one of these, not both.</p>` : ''}`
    : `<section class="dl-law dl-none"><header><span class="dl-stamp">No set rules here</span></header><ul class="dl-chips"><li>${icon('chat')}<span><b>Ask the desk</b><small>Next flight, food, a bed</small></span></li><li>${icon('shield')}<span><b>Your insurer</b><small>May pay the rest. Keep receipts</small></span></li></ul></section>`;
  return `${steps}<h3 class="dl-h">${icon('shield')}What you’re owed</h3>${rules}`;
}

function dlBagHtml(a, b) {
  const same = a && b && a.country === b.country,
    cur = typeof budgetCurrency === 'function' ? budgetCurrency() : 'USD',
    lim =
      cur === 'CAD'
        ? '$2,780 CAD'
        : typeof fromUSD === 'function' && typeof priceFmt === 'function' && COSTS.fx[cur]
          ? priceFmt(Math.round(fromUSD(1519 * DL_SDR_USD, cur) / 100) * 100, cur)
          : `US$${dlNum(Math.round((1519 * DL_SDR_USD) / 100) * 100)}`,
    ca = a?.country === 'Canada' || b?.country === 'Canada',
    us = DL_US.has(a?.country) || DL_US.has(b?.country);
  const steps = dlRoad([
    ['sign', 'Before you leave the hall', 'Baggage desk. Get a file number'],
    ['home', 'They bring it to you', 'Give your stay’s address and phone'],
    ['receipt', 'Buy what you need', 'A toothbrush, a shirt. Keep receipts'],
    ['pencil', 'Write to the airline', 'Late bag: within 21 days. Broken: 7 days'],
    ['clock', 'Not back in 21 days?', 'It counts as lost. Claim it all'],
  ]);
  const chips = [
    same
      ? ['plane', 'Inside one country', 'The airline’s own limit']
      : ['coin', `Up to about ${lim}`, 'A person, for a flight abroad'],
    ['camera', 'Broken?', 'Photos before you leave the airport'],
    ca && ['card', 'Canada', 'Bag fees back if lost or broken'],
    us && ['card', 'US', 'Bag fee back if 12 h late (15–30 h abroad)'],
  ].filter(Boolean);
  const [url, src] = DL_SRC.bag;
  const next = `<details class="lv-fold" data-keep="dl-next"><summary>${icon('bag')}Before the next flight${icon('down')}</summary>${dlList(
    [
      ['camera', 'Photo your bag', 'Outside and what’s in it'],
      ['receipt', 'Name and phone inside', 'Tags fall off'],
      ['pin', 'A tracker tag', 'Shows where it is'],
      ['health', 'In your hand bag', 'Medicines, one change, chargers'],
    ],
  )}</details>`;
  return `${steps}<h3 class="dl-h">${icon('shield')}What you’re owed</h3><section class="dl-law" aria-label="Bag rules"><ul class="dl-chips">${chips
    .map(([i, x, y]) => `<li>${icon(i)}<span><b>${esc(x)}</b><small>${esc(y)}</small></span></li>`)
    .join(
      '',
    )}</ul><p class="dl-claim">${icon('pencil')}<span>Keep the tag sticker from check-in. ${external(url, `${esc(src)} ↗`)}</span></p></section>${next}`;
}

function dlSheet() {
  const a = dlEnd(dlFrom),
    b = dlEnd(dlTo);
  const route =
    a && b && a !== b
      ? `<p class="dl-route">${icon('plane')}${esc(a.name)} → ${esc(b.name)}</p>`
      : '';
  const tabs = `<div class="fl-tabs" role="group" aria-label="Which worry">${[
    ['flight', 'plane', 'Flight late'],
    ['bag', 'bag', 'Bag late or lost'],
  ]
    .map(
      ([k, i, t]) =>
        `<button type="button" data-action="dl-tab" data-id="${k}" aria-pressed="${dlTab === k}"${dlTab === k ? ' class="on"' : ''}>${icon(i)}<span>${esc(t)}</span></button>`,
    )
    .join('')}</div>`;
  const back = dlBack
    ? `<button type="button" class="btn light small dl-back" data-action="dl-back">${icon('left')} Airport steps</button>`
    : '';
  return `<div class="fl-sheet dl-sheet"><h2>Flight late, bag lost</h2>${tabs}${route}<p class="fl-calm">${icon('friends')}It happens a lot. Staff know the steps.</p>${dlTab === 'bag' ? dlBagHtml(a, b) : dlFlightHtml(a, b)}<p class="pk-foot">Checked Dec 2026 · airlines may give more</p>${back}</div>`;
}

// tab 'flight' | 'bag'; from/to: trip city ids, '' = home. back: opened from the Airport sheet.
function dlOpen(tab = 'flight', from = '', to = '', back = false) {
  dlTab = tab === 'bag' ? 'bag' : 'flight';
  dlFrom = from;
  dlTo = to;
  dlBack = back;
  showModal(dlSheet(), 'Flight late, bag lost');
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="dl-"]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'dl-open')
    dlOpen(b.dataset.tab, b.dataset.from || '', b.dataset.to || '', b.dataset.back === '1');
  else if (a === 'dl-tab') {
    dlTab = b.dataset.id;
    $('.dl-sheet').outerHTML = dlSheet();
  } else if (a === 'dl-back' && typeof flRedraw === 'function') {
    // Back to the Airport sheet as it was (src/fly.js keeps its own state).
    showModal(flSheet(), 'Airport, step by step');
  }
});
