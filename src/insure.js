// Travel insurance, made plain. People put it off because it is confusing: do I need it, what
// should it cover, doesn't my province or my credit card already pay? So the Travel insurance row
// in Ready to go answers for this trip only:
//   - what the traveller's home plan pays abroad (Canadian provinces, from each province's page)
//   - what care costs for a visitor in each country on the trip (our rough guide, three steps)
//   - what the policy must cover: hospital, the flight home, the risky things in this trip's
//     days (diving, skiing, high treks, paragliding, rafting, scooters), every day of the trip
//   - a warning where Canada advises against travel, since many policies stop paying there
//   - what to ask a credit card plan, and the insurer's number kept on the phone (src/help.js)
// No insurers are named or linked: we sell nothing. Facts checked Dec 2026 against
// travel.gc.ca/travelling/documents/travel-insurance and the provinces' pages below.

const IS_CHECKED = 'Dec 2026';
const IS_GC = 'https://travel.gc.ca/travelling/documents/travel-insurance';

// What each province's plan pays for emergency care outside Canada, by home city (budget origin).
// day: most a day in hospital, in CAD; out: most a day for an outpatient visit (0 = nothing).
// Manitoba pays its own daily rate and does not publish it.
const IS_PROV = {
  on: {
    name: 'Ontario',
    day: 400,
    out: 50,
    url: 'https://www.ontario.ca/page/ohip-coverage-while-outside-canada',
  },
  qc: {
    name: 'Quebec',
    day: 100,
    out: 50,
    url: 'https://www.ramq.gouv.qc.ca/en/healthcare-received-outside-canada-covered',
  },
  bc: {
    name: 'B.C.',
    day: 75,
    url: 'https://www2.gov.bc.ca/gov/content/health/health-drug-coverage/msp/bc-residents/managing-your-msp-account/leaving-bc-temporarily',
  },
  ab: {
    name: 'Alberta',
    day: 100,
    out: 50,
    url: 'https://www.alberta.ca/ahcip-coverage-outside-canada',
  },
  mb: { name: 'Manitoba', url: 'https://gov.mb.ca/health/mhsip/out-of-province-coverage.html' },
  ns: {
    name: 'Nova Scotia',
    day: 525,
    out: 0,
    url: 'https://www.novascotia.ca/healthcare-coverage-outside-canada-health-card',
  },
};
const IS_HOME_PROV = {
  toronto: 'on',
  ottawa: 'on',
  montreal: 'qc',
  vancouver: 'bc',
  calgary: 'ab',
  edmonton: 'ab',
  winnipeg: 'mb',
  halifax: 'ns',
};
const IS_MEDICARE = 'https://www.medicare.gov/coverage/travel-outside-the-u-s';

// What care costs a visitor, our rough guide: 3 very costly, 2 costly, 1 lower (still far more
// than nothing, and a flight home costs the same anywhere). Countries not listed are 2.
const IS_COST = {
  3: [
    'United States',
    'Puerto Rico',
    'Canada',
    'Switzerland',
    'Bahamas',
    'Hong Kong SAR',
    'Singapore',
    'United Arab Emirates',
    'Qatar',
    'Maldives',
  ],
  1: [
    'Albania',
    'Argentina',
    'Armenia',
    'Azerbaijan',
    'Belize',
    'Bhutan',
    'Bolivia',
    'Bosnia and Herzegovina',
    'Bulgaria',
    'Cambodia',
    'Colombia',
    'Cook Islands',
    'Cuba',
    'Ecuador',
    'Egypt',
    'Ethiopia',
    'Fiji',
    'Georgia',
    'Ghana',
    'Guatemala',
    'Honduras',
    'India',
    'Indonesia',
    'Iran',
    'Iraq',
    'Jordan',
    'Kazakhstan',
    'Laos',
    'Madagascar',
    'Malaysia',
    'Mexico',
    'Montenegro',
    'Morocco',
    'Nepal',
    'Nicaragua',
    'North Macedonia',
    'Paraguay',
    'Peru',
    'Philippines',
    'Romania',
    'Rwanda',
    'Samoa',
    'Senegal',
    'Serbia',
    'Sri Lanka',
    'Taiwan',
    'Tanzania',
    'Thailand',
    'Tunisia',
    'Türkiye',
    'Uganda',
    'Uzbekistan',
    'Vanuatu',
    'Vietnam',
    'Zimbabwe',
  ],
};
const isCost = (country) =>
  IS_COST[3].includes(country) ? 3 : IS_COST[1].includes(country) ? 1 : 2;
const IS_COST_WORD = { 1: 'Less costly', 2: 'Costly', 3: 'Very costly' };
// Far from big hospitals: the quick guide's health line says care is basic or limited, or asks
// for evacuation cover. There the flight out matters most.
const isFar = (g) =>
  /evacuation|basic|very limited|care is limited|limited outside/i.test(g?.health || '');

// Things in a trip's days that many policies leave out or charge extra for, by place id.
// Checked by hand from each place's own words; a gentle walk or a cable car is not on the list.
const IS_ACTS = [
  {
    key: 'dive',
    ico: 'mask',
    name: 'Scuba diving',
    word: 'diving',
    ask: 'How deep?',
    ids: [
      'cairns-cns-reef',
      'el-nido-el-nido-coron',
      'fernando-de-noronha-fdn-dive',
      'hermanus-her-shark',
      'hurghada-hrg-diving',
      'jeddah-jeddah-obhur-diving',
      'koh-tao-koh-tao-diving',
      'labuan-bajo-lab-manta',
      'playa-del-carmen-pdc-cozumel',
      'roatan-roa-dive',
      'san-andres-sad-diving',
      'san-pedro-belize-spb-bluehole',
      'tulum-dos-ojos-cenotes',
      'tulum-cozumel',
    ],
  },
  {
    key: 'snow',
    ico: 'snow',
    name: 'Skiing',
    word: 'skiing',
    ask: 'Off the marked runs?',
    ids: [
      'almaty-ala-shymbulak',
      'bariloche-brc-catedral',
      'glacier-gla-whitefishmtn',
      'lake-tahoe-tah-ski',
      'wanaka-wan-cardrona',
      'whistler-wh-skiing',
      'mont-tremblant-skiing',
      'banff-skiing',
      'zermatt-skiing',
      'chamonix-skiing',
      'niseko-skiing',
      'hakuba-skiing',
      'nozawa-onsen-skiing',
    ],
  },
  {
    key: 'high',
    ico: 'peak',
    name: 'High treks and climbs',
    word: 'high treks',
    ask: 'Up to what height?',
    ids: [
      'antigua-guatemala-ant-acatenango',
      'cusco-rainbow-mountain-vinicunca',
      'el-calafate-fte-minitrek',
      'franz-josef-fj-heli',
      'fuji-five-lakes-climbing-mount-fuji',
      'huaraz-hua-laguna69',
      'huaraz-hua-pastoruri',
      'kota-kinabalu-kk-kinabalu',
      'lake-district-lak-helvellyn',
      'lijiang-lij-tlg',
      'lombok-lop-rinjani',
      'moshi-mos-kili',
      'pokhara-pkr-poonhill',
      'pucon-puc-volcano',
      'puerto-natales-pnt-w',
      'santa-marta-smr-lostcity',
    ],
  },
  {
    key: 'fly',
    ico: 'chute',
    name: 'Paragliding, bungee',
    word: 'bungee or paragliding',
    ask: 'With an instructor?',
    ids: [
      'annecy-ann-forclaz',
      'chamonix-cha-paraglide',
      'fethiye-fethiye-babadag-paragliding',
      'interlaken-int-paragliding',
      'knysna-kny-bungee',
      'pokhara-pkr-paragliding',
      'queenstown-kawarau-bridge-bungy',
    ],
  },
  {
    key: 'river',
    ico: 'wave',
    name: 'Rafting, canyoning',
    word: 'rafting',
    ask: 'Which grade?',
    ids: [
      'banos-ban-rafting',
      'berat-ber-osumi',
      'da-lat-dl-canyoning',
      'denali-den-rafting',
      'kampala-kla-jinja',
      'pucon-puc-raft',
      'rishikesh-rishikesh-rafting',
    ],
  },
  {
    key: 'ride',
    ico: 'scooter',
    name: 'Scooter, quad bike',
    word: 'scooters',
    ask: 'Licence and helmet?',
    ids: [
      'hue-hue-haivan',
      'sapa-sapa-oquyho',
      'kampot-kam-bokor',
      'lombok-lop-kuta',
      'hualien-hua-coast',
      'hurghada-hrg-desert',
      'sharm-el-sheikh-sharm-desert',
      'paracas-prc-huacachina',
      'swakopmund-swa-dunes',
    ],
  },
];
const IS_ACT_OF = new Map(IS_ACTS.flatMap((a) => a.ids.map((id) => [id, a])));

// The trip's countries other than home, with their quick guide.
function isTripCountries(home) {
  return [...rdCountries()].filter(([n]) => n !== home);
}
// The risky things in the trip's days: [{act, places}].
function isTripActs() {
  const by = new Map();
  for (const d of rdDayList())
    for (const p of [...(d.items || []), ...(d.day?.extras || [])]) {
      const a = IS_ACT_OF.get(p.id);
      if (!a) continue;
      if (!by.has(a)) by.set(a, []);
      if (!by.get(a).some((x) => x.id === p.id)) by.get(a).push(p);
    }
  return IS_ACTS.filter((a) => by.has(a)).map((a) => ({ act: a, places: by.get(a) }));
}

// What being fetched off the mountain costs a visitor, where the health authority says.
function isRescue() {
  const r = S.trip.map((id) => C[id]).find((c) => swHere(c) && c.ski?.rescue)?.ski.rescue;
  const walk = cmnLive().find((st) => st.d.rescue);
  if (!r && walk)
    return `<p class="en-warn">${icon('ambulance')}<span>${esc(walk.d.rescue.say)} ${external(walk.d.src[walk.d.rescue.src][1], 'Source ↗')}</span></p>`;
  return r
    ? `<p class="en-warn">${icon('ambulance')}<span>${esc(r.say)} ${external(r.url, 'Source ↗')}</span></p>`
    : '';
}

// "$400"
const isCad = (n) => '$' + n.toLocaleString('en-CA');

// What the home plan pays, as one short line and a tile.
function isHomeLine(home, prov, abroad) {
  if (home === 'Canada') {
    if (!abroad)
      return 'Your health card works in other provinces for hospital care. An ambulance, some doctors and a flight home may not be paid.';
    if (prov?.day)
      return `${prov.name} pays at most ${isCad(prov.day)} a day in hospital abroad${prov.out === 0 ? ' and nothing for a clinic visit' : ''}. It never pays up front.`;
    if (prov) return `${prov.name} pays only part of a hospital bill abroad, and never up front.`;
    return 'Your province pays little or nothing abroad, and never up front.';
  }
  if (home === 'United States')
    return 'Medicare usually doesn’t pay abroad, and many plans pay little. Check yours.';
  return 'Check what your health plan pays abroad.';
}

// The Ready to go row: the short line and everything inside it.
function isReadyRow() {
  const origin = typeof budgetOrigin === 'function' ? budgetOrigin() : null,
    home = origin?.country || 'Canada',
    prov = IS_PROV[IS_HOME_PROV[origin?.id]],
    k = isTripCountries(home),
    abroad = k.length > 0,
    acts = isTripActs(),
    dates = rdDates(),
    span = dates?.span || totalDays() + transferDays();
  const short = acts.length
    ? `Check it covers ${listNames(acts.map((a) => a.act.word))}`
    : !abroad
      ? 'Check cover outside your province'
      : prov?.day
        ? `${prov.name} pays ${isCad(prov.day)} a day at most`
        : 'Your plan pays little abroad';

  // Tiles: care costs in each country (cheapest last), and the flight home.
  const tiles = [];
  if (abroad) {
    const byCost = [...k].sort((a, b) => isCost(b[0]) - isCost(a[0]));
    // One tile a cost, with every country it is true for.
    for (const lv of [3, 2, 1]) {
      const n = listNames(byCost.filter(([x]) => isCost(x) === lv).map(([x]) => x));
      if (!n) continue;
      tiles.push(
        `<li class="en-tag is-cost" data-lv="${lv}">${icon('health')}<small>${esc(n)}</small><b>${IS_COST_WORD[lv]}</b><span class="is-meter" role="img" aria-label="${lv} of 3">${'<i></i>'.repeat(3)}</span></li>`,
      );
    }
  }
  // What it must cover, for this trip.
  const far = k.filter(([, g]) => isFar(g)).map(([n]) => n);
  const must = [
    ['health', 'Hospital and doctor', 'Pays them for you, so you don’t pay first'],
    [
      'plane',
      'Flight home if you’re sick',
      far.length
        ? `Most of all in ${listNames(far)}: far from big hospitals`
        : 'Or to a better hospital',
    ],
    ...acts.map(({ act, places }) => [
      act.ico,
      act.name,
      `${places
        .slice(0, 2)
        .map((p) => p.name)
        .join(' · ')}${places.length > 2 ? ` +${places.length - 2}` : ''} · ${act.ask}`,
      'is-act',
    ]),
    span > 15 ? ['calendar', `All ${span} days`, 'Some plans stop after 15'] : null,
    ['receipt', 'Cancelling', 'Worth it if you’ve paid a lot you can’t get back'],
    ['info', 'A health condition?', 'Tell them, and get the yes in writing'],
  ].filter(Boolean);
  const list = `<ul class="is-must">${must
    .map(
      ([ico, t, s, cls]) =>
        `<li${cls ? ` class="${cls}"` : ''}>${icon(ico)}<span><b>${esc(t)}</b><small>${esc(s)}</small></span></li>`,
    )
    .join('')}</ul>`;

  // Canada's advice level 3 or 4: many policies stop paying there.
  const risky = k.filter(([, g]) => (g.advisory?.[0] || 0) >= 3).map(([n]) => n);
  const warn = risky.length
    ? `<p class="en-warn">${icon('info')}<span>Canada says avoid non-essential travel to ${esc(listNames(risky))}. Many policies won’t pay there: ask before you buy.</span></p>`
    : '';

  // A credit card plan: four questions to ask.
  const card = `<details class="is-card" data-keep="is-card"><summary>${icon('card')}<span><b>Have cover from a credit card?</b><small>Ask these</small></span>${icon('down')}</summary><ul class="is-asks"><li>${icon('calendar')}<span>Does it cover all ${span ? `${span} days` : 'the days'}? <small>Cards often stop at 15 to 25</small></span></li><li>${icon('friends')}<span>Any age limit? <small>Often less from 65</small></span></li>${acts.length ? `<li>${icon(acts[0].act.ico)}<span>Does it cover ${esc(listNames(acts.map((a) => a.act.word)))}?</span></li>` : ''}<li>${icon('phone')}<span>Do you pay the hospital for me?</span></li></ul><p class="en-calm">${icon('phone')}Call the number on the back of the card.</p></details>`;

  const fine = `<p class="mv-fine">Checked ${IS_CHECKED} · ${external(IS_GC, 'travel.gc.ca ↗')}${prov ? ` · ${external(prov.url, prov.name + ' ↗')}` : home === 'United States' ? ` · ${external(IS_MEDICARE, 'Medicare ↗')}` : ''}${abroad ? ' · Care costs are our rough guide' : ''}</p>`;

  const more = `<div class="is-wrap"><p class="is-say">${icon('shield')}<span>${esc(isHomeLine(home, prov, abroad))}</span></p>${tiles.length ? `<h5 class="is-h">Care for a visitor</h5><ul class="en-tiles is-tiles">${tiles.join('')}</ul>` : ''}<h5 class="is-h">Make sure it covers</h5>${list}${isRescue()}${warn}${card}${typeof hpInsRow === 'function' ? hpInsRow() : ''}${fine}</div>`;
  return {
    id: 'insurance',
    ico: 'shield',
    title: 'Travel insurance',
    short,
    more,
  };
}

// One line for the Feeling unwell fold of a city: what care costs a visitor here.
function isCareChip(c) {
  const home = (typeof budgetOrigin === 'function' && budgetOrigin()?.country) || 'Canada';
  if (!c?.country || c.country === home || !c.countryGuide) return '';
  const lv = isCost(c.country);
  return `<p class="is-chip" data-lv="${lv}">${icon('health')}<span>Care for visitors: <b>${IS_COST_WORD[lv]}</b>${isFar(c.countryGuide) ? ' · far from big hospitals' : ''}</span><span class="is-meter" aria-hidden="true">${'<i></i>'.repeat(3)}</span></p>`;
}
