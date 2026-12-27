// Every kind of trip (#/kinds): a cruise, a ski week, a wedding, a trip with a baby... as drawings on
// one page, for someone who doesn't know the app can plan them. A tap opens the kind's own page
// (#/kinds/ski): its drawing, three things the app takes care of, and places to start from. One
// more tap and that trip is planned. Part of the last script; the drawings are in src/kindart.js.
//
// TO ADD A KIND: a line in KINDS, its id in one of KIND_ROWS, a drawing in KIND_ART. Then, if they
// help: its words for the search box in KN_SAID (src/wishes.js) and its picture path in KIND_OF_FEEL.
// tests/kinds.test.mjs opens every kind and starts it from every place.
//
// has: three [icon, words]; only what the app really does, four words at most
// go: where to start. 'barcelona 8' = that city for 8 days; 'vienna 3 venice 3' = both; '#/...' = a
//   page of its own; '@place' = a place's sheet; 'van south' = a camper van plan (VN_TRIPS, src/van.js)
// with: what lmGo (src/soon.js) also needs to make it this kind, a query string or what returns one
// sub: words under each city in place of its days
// pic: the feel whose own photo of the city is shown (Whistler in snow, not in July)
// add: for a trip already planned: [does it fit, the setting on the Trip page] (knAdd)
// more: a page with more places, or [words] to ask Help me choose
const KINDS = {
  wedding: {
    label: 'A wedding',
    has: [
      ['clock', 'When to leave'],
      ['gift', 'What to bring'],
      ['moon', 'The ride back'],
    ],
    go: ['siena 5', 'lake-como 5', 'amalfi 5', 'santorini 5'],
    with: 'g=1',
    add: [() => !S.wed.on, 'wg-open'],
  },
  honeymoon: {
    label: 'Honeymoon',
    has: [
      ['heart', 'Places for two'],
      ['sun', 'The best months'],
      ['wallet', 'Save up for it'],
    ],
    go: ['santorini 6', 'maldives 7', 'kyoto 6', 'ubud 7', 'bora-bora 6', 'venice 4'],
    with: 'p=2',
    more: ['honeymoon'],
  },
  surprise: {
    label: 'A surprise',
    has: [
      ['eyeoff', 'Kept out of sight'],
      ['chat', 'A note, no spoilers'],
      ['gift', 'An envelope to open'],
    ],
    go: ['paris 4', 'lisbon 5', 'reykjavik 5', 'venice 4'],
    with: 'p=2&q=1',
    add: [() => true, 'qt-open'],
  },
  work: {
    label: 'Work trip',
    has: [
      ['work', 'Work hours kept free'],
      ['moon', 'Evenings planned'],
      ['sign', 'Business visit rules'],
    ],
    go: ['london 5', 'singapore 5', 'new-york 4', 'tokyo 5', 'berlin 4'],
    with: 'w=1',
    add: [() => !S.work.on, 'bz-open'],
  },
  weekend: { label: 'A weekend', at: '#/weekend' },
  soon: {
    label: 'Leaving soon',
    has: [
      ['clock', 'What to book first'],
      ['passport', 'Permits in time'],
      ['bag', 'What can wait'],
    ],
    go: ['lisbon 5', 'mexico-city 5', 'new-york 4', 'montreal 3', 'london 5'],
    with: () => 'on=' + knSoon(),
    sub: () => psDay(knSoon()),
    more: ['last minute'],
  },
  kids: {
    label: 'With kids',
    has: [
      ['kids', 'Sights they like'],
      ['clock', 'Lighter days'],
      ['passport', 'Kids’ papers'],
    ],
    go: ['copenhagen 4', 'orlando 6', 'san-diego 5', 'singapore 5', 'lisbon 5', 'osaka 4'],
    with: 'k=small',
    more: ['with kids'],
  },
  teens: {
    label: 'With teenagers',
    has: [
      ['clock', 'Later starts'],
      ['fork', 'Split up, meet again'],
      ['star', 'Fewer museums'],
    ],
    go: ['london 7', 'tokyo 7', 'new-york 5', 'barcelona 5', 'orlando 6', 'reykjavik 5'],
    with: 'k=teen&p=4',
    more: ['with teenagers'],
  },
  baby: {
    label: 'With a baby',
    has: [
      ['clock', 'Nap after lunch'],
      ['pram', 'Pram and taxis'],
      ['cot', 'Early evenings'],
    ],
    go: ['copenhagen 5', 'lisbon 5', 'vancouver 5', 'london 5'],
    with: 'k=baby',
    more: ['with a baby'],
  },
  parents: {
    label: 'With parents',
    has: [
      ['walk', 'Two things a day'],
      ['bench', 'Rest after lunch'],
      ['bus', 'Rides, not hills'],
    ],
    go: ['vienna 4', 'kyoto 5', 'lucerne 4', 'victoria 4', 'seville 4', 'funchal 6'],
    with: 'n=1',
    more: ['with parents'],
  },
  solo: {
    label: 'On my own',
    has: [
      ['food', 'Eating alone'],
      ['moon', 'After dark'],
      ['friends', 'Meeting people'],
    ],
    go: ['lisbon 5', 'taipei 5', 'chiang-mai 6', 'copenhagen 4', 'edinburgh 4', 'melbourne 6'],
    with: 'p=1',
    more: ['solo'],
  },
  group: {
    label: 'Big group',
    has: [
      ['calendar', 'Everyone’s own days'],
      ['wallet', 'Costs split fairly'],
      ['kids', 'Children to grandparents'],
    ],
    go: ['puerto-vallarta 7', 'punta-cana 7', 'lagos 7', 'palma 7', 'orlando 7'],
    with: 'p=8',
    more: '#/whereto',
    moreWords: 'Pick a place together',
  },
  chair: {
    label: 'With a wheelchair',
    has: [
      ['wheel', 'Step-free ways in'],
      ['lift', 'Stations with lifts'],
      ['plane', 'Flying with a chair'],
    ],
    go: ['barcelona 5', 'singapore 5', 'vienna 4', 'london 5', 'vancouver 5', 'tokyo 5'],
    with: 'h=1',
    more: ['wheelchair'],
  },
  cruise: {
    label: 'Cruise',
    has: [
      ['ship', 'Each port planned'],
      ['clock', 'Back before it sails'],
      ['info', 'If you miss it'],
    ],
    go: ['barcelona 8', 'athens 8', 'vancouver 8', 'miami 8', 'rome 8', 'san-juan 8'],
    with: 'z=1',
    sub: () => '7 nights at sea',
    add: [() => !S.cruise.on && S.trip.some((id) => czPortOf(id)), 'cz-open'],
  },
  sleeper: {
    label: 'Sleeper trains',
    has: [
      ['calendar', 'Nights it runs'],
      ['clock', 'When to board'],
      ['bag', 'Where bags go'],
    ],
    go: [
      'vienna 3 venice 3',
      'bangkok 3 chiang-mai 4',
      'london 4 edinburgh 3',
      'hanoi 3 sapa 3',
      'helsinki 2 rovaniemi 3',
      'delhi 2 udaipur 3',
    ],
    with: 'y=1',
  },
  road: {
    label: 'Road trip',
    has: [
      ['car', 'Drives with stops'],
      ['ticket', 'Park passes'],
      ['snow', 'Winter roads'],
    ],
    go: [
      '#/country/canadian-rockies?d=7',
      '#/country/iceland?d=7',
      '#/country/american-southwest?d=10',
      '#/country/scotland?d=7',
      '#/country/new-zealand?d=14',
    ],
    more: ['road trip'],
  },
  van: {
    label: 'Camper van',
    has: [
      ['moon', 'Where to sleep'],
      ['ship', 'The ferry'],
      ['key', 'Picking it up'],
    ],
    go: ['van both', 'van south', 'van north'],
    add: [() => !S.van.on && S.trip.some(vnKnows), 'vn-open'],
  },
  islands: {
    label: 'Island hopping',
    has: [
      ['ship', 'Boats between them'],
      ['wave', 'Rough sea warnings'],
      ['clock', 'Time to spare'],
    ],
    go: [
      '#/country/greek-islands?d=10',
      '#/country/hawaii?d=10',
      '#/country/philippines?d=10',
      '#/country/french-polynesia?d=7',
    ],
    more: '#/feel/islands',
  },
  months: {
    label: 'Months away',
    has: [
      ['route', 'Country by country'],
      ['calendar', 'Fix the first weeks'],
      ['fork', 'Decide the rest later'],
    ],
    go: [
      '#/country/south-america?d=30',
      '#/country/south-america?d=60',
      '#/country/south-america?d=90',
    ],
  },
  ski: {
    label: 'Ski week',
    has: [
      ['ski', 'Lessons and passes'],
      ['friends', 'Where to meet up'],
      ['snow', 'Days off the snow'],
    ],
    go: ['whistler 7', 'hakuba 7', 'zermatt 7', 'banff 7', 'chamonix 7', 'niseko 7'],
    with: 's=1',
    pic: 'snow',
    more: '#/feel/snow',
  },
  safari: {
    label: 'Safari',
    has: [
      ['sun', 'Dawn drives'],
      ['plane', 'Small planes, light bags'],
      ['ticket', 'Park fees'],
    ],
    go: [
      '#/country/east-africa?d=14',
      '#/country/kenya?d=7',
      '#/country/tanzania?d=10',
      '#/country/southern-africa?d=14',
      '#/country/namibia?d=10',
    ],
    more: '#/feel/safari',
  },
  lights: {
    label: 'Northern lights',
    has: [
      ['moon', 'Tonight’s sky'],
      ['clock', 'Short days'],
      ['snow', 'Winter roads'],
    ],
    go: ['tromso 5', 'reykjavik 5', 'rovaniemi 4', 'lofoten 5'],
    sub: () => 'September to March',
    pic: 'northern-lights',
    more: '#/feel/northern-lights',
  },
  huts: {
    label: 'Hut to hut',
    has: [
      ['home', 'A bed each night'],
      ['fork', 'Ways out'],
      ['calendar', 'When huts open'],
    ],
    go: ['#/journey/tmb', '#/journey/av1'],
    more: '#/feel/hiking',
  },
  parks: {
    label: 'Theme parks',
    has: [
      ['clock', 'Hour by hour'],
      ['ticket', 'When tickets open'],
      ['train', 'The last train'],
    ],
    go: [
      '@tokyo-disneysea',
      '@tokyo-disneyland',
      '@osaka-usj',
      '@orlando-orlando-universal',
      '@hong-kong-hong-kong-disneyland',
    ],
    more: '#/feel/theme-parks',
  },
  faith: {
    label: 'Pilgrimage',
    has: [
      ['route', 'Each step in order'],
      ['calendar', 'Dates to book by'],
      ['bag', 'What to bring'],
    ],
    go: ['hajj', 'umrah', 'camino', 'buddha', 'kumano', 'shikoku'].map((id) => '#/journey/' + id),
    more: '#/feel/pilgrimage',
  },
};
const KIND_ROWS = [
  ['What for?', 'wedding honeymoon surprise work weekend soon'],
  ['Who’s coming?', 'kids teens baby parents solo group chair'],
  ['On the move', 'cruise sleeper road islands months van'],
  ['Out there', 'ski safari lights huts parks faith'],
];
// The feels (src/ideas.js) that have a kind of trip to them: a door on the feel's own page.
const KIND_OF_FEEL = {
  snow: 'ski',
  safari: 'safari',
  'northern-lights': 'lights',
  hiking: 'huts',
  'theme-parks': 'parks',
  islands: 'islands',
};

const knHref = (id) => KINDS[id].at || '#/kinds/' + id;
// The first Friday that leaves two days to get ready.
function knSoon() {
  const today = tlToday(),
    n = (5 - new Date(today + 'T12:00:00Z').getUTCDay() + 7) % 7;
  return tpShift(today, n < 2 ? n + 7 : n);
}
const knWith = (k) => (typeof k.with === 'function' ? k.with() : k.with || '');

// One place to start from, as { pic, title, sub, and href, place or plan (what lmGo reads) }.
// Nothing at home, and nowhere there is official advice not to go.
function knStart(k, go) {
  if (go[0] === '@') {
    const p = P[go.slice(1)];
    return p && { pic: p.id, title: p.name, sub: C[p.cityId].name, place: p.id };
  }
  if (go.startsWith('#/journey/')) {
    const id = go.split('/')[2],
      [, title, sub] = JN_DOORS[id];
    return { pic: KN_PIC[id], title, sub, href: go };
  }
  if (go[0] === '#') {
    const [, slug, d] = go.match(/country\/([\w-]+)\?d=(\d+)/),
      name = countryOf(slug),
      cities = name ? cnRoute(name, Number(d), 0).stops.map(([id]) => id) : [];
    return (
      cities.length &&
      !cities.some((id) => C[id].warned) && {
        pic: cities.find((id) => !knShown.has(id)) || cities[0],
        title: name.replace(/^The /, 'the '),
        sub: CN_LONG.find(([n]) => n === Number(d))?.[1] || cnDaysWord(Number(d)),
        href: go,
      }
    );
  }
  if (go.startsWith('van ')) {
    const at = go.slice(4),
      p = vnPlan(at, 0);
    return {
      pic: p.ids[p.ids.length >> 1],
      title: { both: 'New Zealand', south: 'South Island', north: 'North Island' }[at],
      sub: cnDaysWord(p.total),
      plan: vnRow(p, {}).id,
    };
  }
  const [a, d, b, bd] = go.split(' '),
    q = new URLSearchParams({ c: a, d, ...(b && { t: b, td: bd }) });
  if (!C[a] || C[a].warned || plain(C[a].name) === plain(budgetOrigin()?.name || '')) return null;
  new URLSearchParams(knWith(k)).forEach((v, x) => q.set(x, v));
  const n = Number(d) + (b ? Number(bd) + 1 : 0),
    of = Number(q.get('p'));
  return {
    pic: k.pic && C[a].feel?.includes(k.pic) ? feelPic(C[a], k.pic) : a,
    title: b ? `${shortName(C[a])} to ${shortName(C[b])}` : shortName(C[a]),
    sub: k.sub ? k.sub() : `${cnDaysWord(n)}${of > 2 ? ` for ${of}` : ''}`,
    plan: String(q),
  };
}
// The journeys' own pictures: the city each is walked to or from.
const KN_PIC = { ...CMN_CITIES, hajj: 'mecca', umrah: 'medina', buddha: 'bodh-gaya' };
let knShown = new Set();
function knCard(x) {
  const inside = `${x.place ? visualTag(x.pic, '', true, true) : photoTag(x.pic, '', true, true)}<span><b>${esc(x.title)}</b><small>${esc(x.sub)}</small></span>`;
  return x.href
    ? `<a class="kn-card" href="${x.href}">${inside}</a>`
    : `<button type="button" class="kn-card" data-action="${x.place ? 'place' : 'kn-go'}" data-id="${esc(x.place || x.plan)}">${inside}</button>`;
}

// #/kinds and #/kinds/<id>
function renderKinds(id) {
  headerActive('explore');
  if (KINDS[id]?.at) return (location.hash = KINDS[id].at);
  $('#app').innerHTML = KINDS[id]?.go ? knPage(id) : knAll();
}
// "Add to Rome and Florence", or "Keep Rome and Florence a surprise".
function knMineHtml(id) {
  const trip = esc(ltName(S.trip) || rdListWords(S.trip.slice(0, 3).map((c) => shortName(C[c]))));
  return id === 'surprise'
    ? `${icon('eyeoff')} Keep ${trip} a surprise`
    : `${icon('plus')} Add to ${trip}`;
}
const knAll = () =>
  `<div class="wrap kindspage"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><h1>Every kind of trip</h1>${KIND_ROWS.map(
    ([title, ids], i) =>
      `<section aria-labelledby="kn-h${i}"><h2 id="kn-h${i}">${title}</h2><div class="kn-tiles">${ids
        .split(' ')
        .map(
          (id) =>
            `<a class="kn-tile" href="${knHref(id)}">${kindArt(id)}<span>${KINDS[id].label}</span></a>`,
        )
        .join('')}</div></section>`,
  ).join('')}${footer()}</div>`;
function knPage(id) {
  const k = KINDS[id],
    starts = [];
  knShown = new Set();
  for (const go of k.go) {
    const x = knStart(k, go);
    if (!x) continue;
    knShown.add(x.pic);
    starts.push(x);
  }
  const mine = k.add && S.trip.length && !S.hush.on && !S.hold && k.add[0](),
    more =
      typeof k.more === 'string'
        ? `<a class="inline-link kn-more" href="${k.more}">${k.moreWords || 'More places'} ${icon('arrow')}</a>`
        : k.more
          ? `<button type="button" class="inline-link kn-more" data-action="sg" data-kind="ask" data-asked="${k.more[0]}">More places ${icon('arrow')}</button>`
          : '';
  return `<div class="wrap kindspage kn-one"><div class="backline"><a href="#/kinds">${icon('left')} Every kind of trip</a></div><header class="kn-head">${kindArt(id)}<div><h1>${k.label}</h1><ul class="kn-has">${k.has.map(([i, t]) => `<li>${icon(i)}${t}</li>`).join('')}</ul>${
    mine
      ? `<button type="button" class="btn light kn-mine" data-action="kn-add" data-id="${id}">${knMineHtml(id)}</button>`
      : ''
  }</div></header><section aria-labelledby="kn-start"><div class="rowhead"><h2 id="kn-start">${mine ? 'Or start a new one' : 'Start here'}</h2>${more}</div><div class="kn-cards">${starts.map(knCard).join('')}</div></section>${footer()}</div>`;
}
// On a feel's page (src/feelpage.js): the kind of trip it goes with.
function kindDoor(tag) {
  const id = KIND_OF_FEEL[tag];
  return id
    ? `<a class="kn-door" href="${knHref(id)}">${kindArt(id)}<span><small>Plan it as</small><b>${KINDS[id].label}</b></span>${icon('arrow')}</a>`
    : '';
}

// Once the Trip page is drawn: open what the kind is set up in.
function knOnTrip(open, tries = 40) {
  if (location.hash.split('?')[0] !== '#/trip' && tries < 40) return;
  if ($('.trippage .tripcover')) return open();
  if (tries) setTimeout(() => knOnTrip(open, tries - 1), 120);
}
const knSurprise = () => qtOpen('start');
function knAdd(id) {
  const set = KINDS[id].add[1];
  tripTab = 'plan';
  location.hash = '#/trip';
  knOnTrip(() =>
    set === 'qt-open' ? knSurprise() : $(`.trip-settings [data-action="${set}"]`)?.click(),
  );
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="kn-go"], [data-action="kn-add"]');
  if (!b || !tapDone) return;
  const { action, id } = b.dataset;
  if (action === 'kn-add') return knAdd(id);
  lmGo(id);
  if (new URLSearchParams(id).get('q')) knOnTrip(knSurprise);
});
