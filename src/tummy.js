// A happy tummy: traveller's diarrhoea is the most common illness on trips (CDC: 30-70% of
// travellers in the riskiest places), and the fear of it keeps people from the street food that
// makes a place. A few habits cut the risk a lot, and knowing what to do if it happens takes the
// panic out of it.
//
// - Practical tab (Food and people): "Happy tummy" in countries where the guide says to drink
//   bottled water (water level 3). Drawn tiles for water, ice, fruit and salad, street food,
//   teeth and hands; then "If it happens": fluids with rehydration salts, when to see a doctor,
//   and the Something wrong? card.
// - Pack for this trip: rehydration salts and hand gel when a trip country is one of those.
//
// No data file: it reads the country's water line in data/guide.json (c.countryGuide.water).

const tmLevel = (c) => c?.countryGuide?.water?.[0] || 0;
const tmText = (c) => c?.countryGuide?.water?.[1] || '';

const tmSvg = (body) =>
  `<svg class="tm-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const TM_PICS = {
  // A sealed bottle.
  water: tmSvg(
    '<path d="M20 6h8v5l3 5v24a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2V16l3-5z"/><path d="M17 24h14" class="tm-acc"/><path d="M19 6h10" class="tm-acc"/>',
  ),
  // Two ice cubes in a glass.
  ice: tmSvg(
    '<path d="M12 10h24l-3 30H15z"/><rect x="17" y="20" width="7" height="7" rx="1.5" class="tm-acc"/><rect x="25" y="24" width="7" height="7" rx="1.5" class="tm-acc"/>',
  ),
  // A banana half peeled.
  fruit: tmSvg(
    '<path d="M14 36c10 2 20-6 22-20"/><path d="M14 36c2-10 8-18 18-22"/><path d="M36 16l-6 4M32 14l-2 8" class="tm-acc"/>',
  ),
  // A wok with steam: cooked hot, in front of you.
  stall: tmSvg(
    '<path d="M8 28h32c0 6-6 10-16 10S8 34 8 28z"/><path d="M40 28l5-3"/><path d="M18 22c-2-3 2-5 0-8M25 22c-2-3 2-5 0-8M32 22c-2-3 2-5 0-8" class="tm-acc"/>',
  ),
  // A toothbrush.
  teeth: tmSvg(
    '<path d="M8 36 34 14"/><path d="M30 10l8 8-4 3-7-7z" class="tm-acc"/><path d="M33 9v-3M37 12h3"/>',
  ),
  // Two hands with a drop.
  hands: tmSvg(
    '<path d="M14 40V22c0-2 3-2 3 0v6M17 26V16c0-2 3-2 3 0v10M20 24V14c0-2 3-2 3 0v12M23 26V18c0-2 3-2 3 0v14c0 5-3 8-8 8h-1c-3 0-5-2-6-4l-4-7c-1-2 1-4 3-2l3 3"/><path d="M36 8c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z" class="tm-acc"/>',
  ),
};

function tmIce(c) {
  const t = tmText(c);
  if (/skip ice|avoid ice|no ice/i.test(t)) return 'Skip it';
  if (/ice[^.]*(fine|factory|purified)|purified ice/i.test(t)) return 'Fine in restaurants';
  return 'Busy places only';
}

function tummyHtml(c) {
  if (tmLevel(c) < 3) return '';
  const tiles = [
    ['water', 'Water', 'Sealed bottles or filtered'],
    ['ice', 'Ice', tmIce(c)],
    ['fruit', 'Fruit and salad', 'Peel it, or cooked'],
    ['stall', 'Street food', 'Busy stall, cooked hot'],
    ['teeth', 'Teeth', 'Bottled water'],
    ['hands', 'Hands', 'Gel before you eat'],
  ]
    .map(
      ([pic, t, s]) =>
        `<li class="tm-tile">${TM_PICS[pic]}<b>${esc(t)}</b><small>${esc(s)}</small></li>`,
    )
    .join('');
  return `<section class="tmcard" id="qg-tummy" aria-labelledby="tm-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('tummy')}</span><div><h3 id="tm-h-${c.id}">Happy tummy</h3><p>Eat the good stuff, skip the bad days</p></div></header><ul class="tm-tiles">${tiles}</ul><h4 class="mv-sub">If it happens</h4><p class="tm-line">${icon('drop')}<span>Sip water with rehydration salts, rest, eat plain food.</span></p><p class="tm-line tm-warn">${icon('health')}<span>A doctor if you have a fever, see blood, or it lasts past 3 days.</span></p><div class="fd-actions"><button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="help">${icon('shield')} Feeling unwell?</button></div><p class="mv-fine">${external('https://wwwnc.cdc.gov/travel/page/food-water-safety', 'Food and water, CDC ↗')}</p></section>`;
}

function tmFact(c) {
  if (tmLevel(c) < 3) return '';
  return prLines('Sealed water bottles', `Ice: ${tmIce(c).toLowerCase()}`);
}

// Pack for this trip: rehydration salts and hand gel where the water needs care.
function tmPackRows() {
  const stops = typeof pkStops === 'function' ? pkStops() : [];
  const where = stops.filter((s) => tmLevel(s.c) >= 3).map((s) => s.c.name);
  if (!where.length) return [];
  const why = where.length >= stops.length ? [] : where;
  return [
    { id: 'ors', ico: 'drop', title: 'Rehydration salts', why },
    { id: 'gel', ico: 'hand', title: 'Hand gel', why },
  ];
}
