// QA pictures of every main page at small phone, phone and desktop sizes, light + dark, with a
// layout check (sideways overflow, elements past the screen edge, page and console errors).
// Not a test. `npm run build`, then `node tests/shots-qa.mjs <folder> [scene...] [--sizes=s,p,d]`.
// Tablets: --sizes=m,mw,t,tw,b,bw,h,hb (SIZES below).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, serveDist, openApp } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

const args = process.argv.slice(2);
const out = args[0] || 'qa';
const only = args.slice(1).filter((a) => !a.startsWith('-'));
const sizeArg = (args.find((a) => a.startsWith('--sizes=')) || '--sizes=s,p,d').slice(8).split(',');
const themes = args.includes('--light')
  ? [false]
  : args.includes('--dark')
    ? [true]
    : [false, true];
// --text=200: the phone's large-text setting (every font twice the size); --zoom=2: the page
// zoomed in, as Safari's page zoom does (the screen is half as wide in page pixels).
const textScale = Number((args.find((a) => a.startsWith('--text=')) || '').slice(7)) || 0;
const zoom = Number((args.find((a) => a.startsWith('--zoom=')) || '').slice(7)) || 1;
mkdirSync(out, { recursive: true });
const SIZES = {
  x: { width: 320, height: 568 },
  s: { width: 360, height: 740 },
  p: { width: 390, height: 844 },
  d: { width: 1280, height: 860 },
  l: { width: 1440, height: 900 },
  w: { width: 1920, height: 1080 },
  // Tablets, by touch: iPad mini, iPad and the big iPad, upright and sideways (…w), and the half
  // of the screen left beside another app (h on an iPad, hb on the big one).
  m: { width: 744, height: 1133, touch: true },
  mw: { width: 1133, height: 744, touch: true },
  t: { width: 820, height: 1180, touch: true },
  tw: { width: 1180, height: 820, touch: true },
  b: { width: 1024, height: 1366, touch: true },
  bw: { width: 1366, height: 1024, touch: true },
  h: { width: 590, height: 820, touch: true },
  hb: { width: 678, height: 1024, touch: true },
};
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
function group() {
  const fake = fakeBackend({ at: () => Date.parse('2027-02-01T10:00:00') });
  const alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    noor = fake.member('Noor');
  fake.befriend(alex, sam);
  fake.befriend(alex, noor);
  const trip = fake.trip('Japan, the three of us', '2027-07-10', '2027-07-20', [alex, sam, noor]);
  return { fake, alex, sam, noor, trip };
}
// A planned Japan + Paris trip, for Ready to go (before it) and Today (during it).
const TRIP = {
  trip: ['tokyo', 'kyoto', 'osaka', 'paris'],
  days: { tokyo: 3, kyoto: 2, osaka: 2, paris: 2 },
  startDate: '2027-07-10',
  saved: [
    'tokyo-sensoji',
    'tokyo-meiji',
    'tokyo-shibuya',
    'tokyo-gyoen',
    'kyoto-fushimi',
    'kyoto-kiyomizu',
  ],
  stays: {
    tokyo: {
      label: 'Hotel Gracery Shinjuku',
      address: '1-19-1 Kabukicho, Shinjuku-ku, Tokyo 160-8466',
      lat: 35.69,
      lon: 139.7,
    },
  },
};
// Japan in late August, Okinawa at the end: heat, typhoon peak.
const JPAUG = {
  trip: ['tokyo', 'kyoto', 'okinawa'],
  days: { tokyo: 3, kyoto: 3, okinawa: 3 },
  startDate: '2027-08-20',
  saved: ['tokyo-sensoji', 'tokyo-meiji', 'kyoto-fushimi', 'kyoto-kiyomizu'],
};
// Saved, grown big (#294): two trip cities, three others, a shopping spot.
const SAVEDMANY = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  saved: [
    ...['sensoji', 'meiji', 'shibuya', 'gyoen', 'teamlab', 'skytree', 'tsukiji'].map(
      (x) => 'tokyo-' + x,
    ),
    ...['fushimi', 'kiyomizu', 'nishiki'].map((x) => 'kyoto-' + x),
    ...['eiffel-tower', 'louvre-museum', 'le-potager-du-marais'].map((x) => 'paris-' + x),
    'rome-pantheon',
    'rome-rifugio-romano',
    'lisbon-pasteis-de-belem',
  ],
  shops: ['tokyo-shop-takeshita-street'],
};
// Saved at its edges: one place; 120+ from 30 cities (5 trip stops), drawn from the city files.
const SAVEDHUGE = (() => {
  const ids = readdirSync('data/cities')
    .sort()
    .filter((_, i) => i % 18 === 0)
    .slice(0, 30);
  const saved = ids.flatMap((f) =>
    JSON.parse(readFileSync('data/cities/' + f, 'utf8'))
      .items.slice(0, 4)
      .map((x) => x.id),
  );
  const trip = ['tokyo', 'kyoto', ...ids.slice(0, 3).map((f) => f.replace('.json', ''))];
  for (const c of ['tokyo', 'kyoto'])
    saved.push(...JSON.parse(readFileSync(`data/cities/${c}.json`, 'utf8')).items.map((x) => x.id));
  return { trip, days: Object.fromEntries(trip.map((c) => [c, 2])), saved };
})();
// At the border (#280): homes and trips for the card and Ready to go rows.
const TORONTO = { budget: { origin: 'toronto' } };
const EN_EU = {
  ...TORONTO,
  trip: ['paris', 'rome', 'florence', 'barcelona', 'reykjavik', 'london'],
  days: { paris: 21, rome: 21, florence: 21, barcelona: 21, reykjavik: 10, london: 5 },
  startDate: '2027-08-31',
};
const EN_ASIA = {
  ...TORONTO,
  trip: ['bangkok', 'siem-reap', 'hanoi', 'bali', 'delhi'],
  days: { bangkok: 3, 'siem-reap': 2, hanoi: 3, bali: 4, delhi: 3 },
  startDate: '2027-02-10',
};
const EN_READY = {
  clock: '2027-01-05T10:00:00',
  open: [
    '.rd-ready',
    '[data-keep="rd-passport"]',
    '[data-keep="rd-permit"]',
    '[data-keep="rd-forms"]',
  ],
};
// Crowds (#265): 12 July 2027 is a Monday in Ueno, when Tokyo National Museum is shut.
const CROWD = {
  trip: ['tokyo'],
  days: { tokyo: 3 },
  startDate: '2027-07-11',
  saved: ['tokyo-sensoji', 'tokyo-museum', 'tokyo-akihabara', 'tokyo-ueno-park'],
};
// Spending noted on the trip (Money, PR #219) and the trip kept for no signal (PR #222).
const SPEND = [
  { t: 1, d: '2027-07-10', a: 4200, cur: 'JPY', k: 'food' },
  { t: 2, d: '2027-07-10', a: 1800, cur: 'JPY', k: 'move' },
  { t: 3, d: '2027-07-11', a: 2500, cur: 'JPY', k: 'see' },
  { t: 4, d: '2027-07-11', a: 12800, cur: 'JPY', k: 'shop' },
  { t: 5, d: '2027-07-11', a: 35, cur: 'CAD', k: 'other' },
];
const KEEP = `localStorage.setItem('tr-spend-v1', ${JSON.stringify(JSON.stringify(SPEND))});
  localStorage.setItem(OFF_KEY, JSON.stringify({ key: offKeyOf(offTripIds()), files: [], photos: [] }));`;
// A finished trip logged on this phone, with photos, for After the trip (#245).
const WRAP = `(async () => {
  while (!moreDone) await new Promise((ok) => setTimeout(ok, 100));
  const stops = [['tokyo-sensoji', '2027-07-10'], ['tokyo-meiji', '2027-07-11'], ['kyoto-kiyomizu', '2027-07-13'], ['osaka-dotonbori', '2027-07-16']].map(([place, date], i) => ({ uid: 's' + i, date, in: '10:00', out: '12:00', place, photos: [{ id: 'uqa0000' + (2 * i + 1) }, { id: 'uqa0000' + (2 * i + 2) }] }));
  for (let n = 1; n <= 8; n++) {
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600;
    const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 800, 600);
    gr.addColorStop(0, 'hsl(' + n * 40 + ' 60% 60%)'); gr.addColorStop(1, 'hsl(' + (n * 40 + 120) + ' 40% 35%)');
    g.fillStyle = gr; g.fillRect(0, 0, 800, 600);
    await tlpPut('uqa0000' + n, { blob: await new Promise((ok) => cv.toBlob(ok, 'image/jpeg')) });
  }
  localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops }));
})()`;
// Story finish (#272): a logged trip of any shape. stops = [[place, date], …], photos per stop,
// wrap = what is already picked (roam-wrapup for the story id), extra = more js inside the seed.
const wuSeed = (stops, per = 2, wrap = null) => `(async () => {
  while (!moreDone) await new Promise((ok) => setTimeout(ok, 100));
  const list = ${JSON.stringify(stops)};
  let n = 0;
  const stops = [];
  for (const [i, [place, date]] of list.entries()) {
    const photos = [];
    for (let k = 0; k < ${per}; k++) {
      n++;
      const id = 'uqa' + String(n).padStart(5, '0');
      const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600;
      const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 800, 600);
      gr.addColorStop(0, 'hsl(' + n * 40 + ' 60% 60%)'); gr.addColorStop(1, 'hsl(' + (n * 40 + 120) + ' 40% 35%)');
      g.fillStyle = gr; g.fillRect(0, 0, 800, 600);
      await tlpPut(id, { blob: await new Promise((ok) => cv.toBlob(ok, 'image/jpeg')) });
      photos.push({ id });
    }
    stops.push({ uid: 's' + i, date, in: '10:00', out: '12:00', place, photos });
  }
  localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops }));
  ${wrap ? `localStorage.setItem('roam-wrapup', JSON.stringify({ ['my-trip-' + list[0][1]]: ${JSON.stringify(wrap)} }));` : ''}
})()`;
const WU4 = [
  ['tokyo-sensoji', '2027-07-10'],
  ['tokyo-meiji', '2027-07-11'],
  ['kyoto-kiyomizu', '2027-07-13'],
  ['osaka-dotonbori', '2027-07-16'],
];
const WU_LONG = Array.from({ length: 14 }, (_, i) => [
  ['fuji-five-lakes-chureito-pagoda', 'tokyo-sensoji', 'kyoto-kiyomizu'][i % 3],
  '2027-07-' + String(10 + i).padStart(2, '0'),
]);
const WU9 = WU_LONG.slice(0, 9);
const FOODJS = `localStorage.setItem('tr-food', JSON.stringify({ dont: ['meat','fish','shell','stock','egg','milk'], allergic: ['peanut','sesame'] }))`;
// How the trip feels (#281): before the trip, Route tab.
const TF_CLOCK = '2027-06-01T10:00:00';
const ITALY = {
  trip: ['rome', 'florence', 'venice', 'milan', 'naples', 'pisa'],
  days: { rome: 1, florence: 1, venice: 1, milan: 1, naples: 1, pisa: 1 },
  startDate: '2027-07-10',
};
const EURO = {
  trip: [
    'london',
    'rome',
    'paris',
    'berlin',
    'madrid',
    'amsterdam',
    'vienna',
    'prague',
    'lisbon',
    'barcelona',
    'athens',
  ],
  days: {},
  startDate: '2027-07-10',
};
const plain = (hash, extra) => ({ hash, ...extra });
// A running Out alone "back by" in Tokyo (src/solo.js), set at `at`.
const OUT = (by, at) =>
  `localStorage.setItem('tr-out', JSON.stringify({ cid: 'tokyo', by: '${by}', at: ${Date.parse(at)} }))`;
const NZRIDE = {
  trip: ['christchurch', 'kaikoura'],
  days: { christchurch: 2, kaikoura: 2 },
  startDate: '2027-02-10',
};
const SNAP = `localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops: [{ uid: 'a1', date: '2027-07-12', in: '09:00', out: '10:30', place: 'tokyo-sensoji' }] }))`;
const signed = (hash) => () => {
  const { fake, alex, trip } = group();
  return {
    hash: hash.replace('TRIP', trip),
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: LATER },
  };
};
const TPTRIP = {
  trip: ['rome', 'paris'],
  days: { rome: 3, paris: 3 },
  startDate: '2027-05-03',
  saved: [
    'rome-colosseum-and-roman-forum',
    'rome-trevi-fountain',
    'rome-vatican-museums',
    'rome-spanish-steps',
    'paris-eiffel-tower',
    'paris-louvre-museum',
  ],
};
const PERU = { trip: ['lima', 'cusco'], days: { lima: 2, cusco: 4 }, startDate: '2027-07-10' };
const scenes = {
  home: plain('#/'),
  // Home on a return visit, by trip phase: dreaming (saved only), planning, on the trip, back home.
  homedream: plain('#/', { state: { saved: ['kyoto-fushimi', 'lisbon-pasteis-de-belem'] } }),
  homeplan: plain('#/', { state: TRIP, clock: '2027-06-01T10:00:00' }),
  homesoon: plain('#/', { state: TRIP, clock: '2027-07-07T10:00:00' }),
  homeon: plain('#/', { state: TRIP, clock: '2027-07-12T10:00:00' }),
  homeback: plain('#/', { clock: '2027-07-20T10:00:00', js: wuSeed(WU4) }),
  homedates: plain('#/', { state: { trip: ['lisbon', 'porto'], days: { lisbon: 3, porto: 2 } } }),
  // Back after a few days, into a new month: saved cities whose best months came, new ideas.
  homenews: plain('#/', {
    state: { saved: ['kyoto-fushimi', 'lisbon-pasteis-de-belem', 'rome-pantheon'] },
    clock: '2027-03-02T10:00:00',
    js: `localStorage.setItem('tr-home-visit', JSON.stringify({ at: '2027-02-26T09:00:00.000Z', month: 1, lastMonth: 2, seen: [] }))`,
  }),
  // A shared trip, back on home days later: Sam and Noor added to the plan meanwhile (#338).
  homeshared: () => {
    const { fake, alex, sam, noor, trip } = group();
    for (const [i, [who, kind, title]] of [
      [sam, 'idea', 'Tea at Ippodo'],
      [noor, 'note', 'Ryokan has an onsen'],
      [sam, 'todo', 'Book the Shinkansen'],
    ].entries())
      fake.items.set(`9b2c5a1e-0000-4000-8000-00000000000${i}`, {
        id: `9b2c5a1e-0000-4000-8000-00000000000${i}`,
        trip_id: trip,
        kind,
        title,
        added_by: who,
        body: null,
        place_id: null,
        city_id: null,
        due_on: null,
        starts_on: null,
        ends_on: null,
        booking_type: null,
        owner_id: null,
        done: false,
        done_by: null,
        amount: null,
        currency: null,
        per_person: true,
        everyone: false,
        secret: false,
        closes_at: null,
        decided: null,
        created_at: '2027-02-01T09:00:00.000Z',
      });
    return {
      hash: '#/',
      backend: fake,
      session: { ...fake.sessionFor(alex), expires_at: LATER },
      state: { ...TRIP, with: trip },
      clock: '2027-02-01T10:00:00',
      js: `localStorage.setItem('tr-home-visit', JSON.stringify({ at: '2027-01-29T09:00:00.000Z', month: 1, lastMonth: 1, seen: [] })); localStorage.setItem('tr-plan-seen', JSON.stringify({ '${trip}': '2027-01-29T09:00:00.000Z' }))`,
    };
  },
  // Side by side (#/compare): three cities, two with a home city set, and the pick bar on home.
  compare3: plain('#/compare/kyoto,lisbon,bangkok', { state: { budget: { origin: 'toronto' } } }),
  compare2: plain('#/compare/tokyo,seoul'),
  // This or that (#/duel): the first pair, and the end after seven picks.
  duel: plain('#/duel', { state: { budget: { origin: 'toronto', month: 7 } } }),
  duelend: plain('#/duel', {
    state: { budget: { origin: 'toronto', month: 7 } },
    click: Array(7).fill('.du-pick[data-side="0"]'),
  }),
  // Pick together (#/whereto): the start, a turn's three steps, the hand-over and what came out.
  wtstart: plain('#/whereto'),
  wtmoods: plain('#/whereto', { click: ['[data-action="wt-go"]', '[data-id="food"]'] }),
  wtdeck: plain('#/whereto', {
    click: ['[data-action="wt-go"]', '[data-action="wt-next"]', '.wt-deck .moodtile'],
  }),
  wtlimits: plain('#/whereto', {
    state: { budget: { origin: 'toronto', month: 5 } },
    click: ['[data-action="wt-go"]', ...Array(2).fill('[data-action="wt-next"]')],
  }),
  wtpass: plain('#/whereto', {
    click: ['[data-action="wt-go"]', ...Array(3).fill('[data-action="wt-next"]')],
  }),
  wtdone: plain('#/whereto', {
    state: { budget: { origin: 'toronto', month: 5, days: 10 } },
    click: [
      '[data-action="wt-go"]',
      '[data-id="food"]',
      ...Array(3).fill('[data-action="wt-next"]'),
      '[data-action="wt-on"]',
      '[data-id="nature"]',
      ...Array(3).fill('[data-action="wt-next"]'),
      '[data-action="wt-on"]',
    ],
  }),
  comparebar: plain('#/', { click: ['.citycard [data-action="cmp"]'] }),
  cmplong: plain('#/compare/sequoia,gatlinburg,san-miguel-de-allende', {
    state: { budget: { origin: 'toronto' } },
  }),
  cmpmonth: plain('#/compare/kyoto,lisbon,bangkok', {
    click: '[data-action="cp-month"][data-id="1"]',
  }),
  cmpthin: plain('#/compare/naoshima,siena,ayutthaya'),
  cmptorn: plain('#/city/kyoto', { js: 'document.querySelector(".cp-torn")?.scrollIntoView()' }),
  // Ideas by feel (#/feel): a path in a month with picks, one with none, and the city's feels.
  feel: plain('#/feel/temples?m=4'),
  feelbeach: plain('#/feel/beaches?m=1'),
  feelsmall: plain('#/feel/northern-lights?m=7'),
  feellike: plain('#/city/kyoto', { js: 'document.querySelector(".likerow")?.scrollIntoView()' }),
  // Feel seasons per city (whales off Maui in Feb, Hermanus later), Surprise me, Choose feel row.
  feelwhales: plain('#/feel/whales?m=2'),
  feelfest: plain('#/feel/festivals?m=8'),
  feelsurprise: plain('#/feel/snow?m=1', { click: '[data-action="feel-surprise"]' }),
  choosefeel: plain('#/choose', {
    js: 'document.querySelector(".choosefeels")?.scrollIntoView()',
  }),
  feelsnow: plain('#/feel/snow?m=1'),
  feellights: plain('#/feel/northern-lights?m=11'),
  feelhome: plain('#/', { js: 'document.querySelector(".feelrow")?.scrollIntoView()' }),
  map: plain('#/map'),
  country: plain('#/country/japan'),
  weekend: plain('#/weekend', { state: { budget: { origin: 'toronto' } } }),
  search: plain('#/', { type: ['#browse-search', 'japan'] }),
  calendar: plain('#/calendar/2027-07', { state: TRIP }),
  year: plain('#/calendar/2027', { state: TRIP }),
  passport: plain('#/passport', { state: { visited: ['kyoto-fushimi', 'rome-pantheon'] } }),
  bigview: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    run: "location.hash = '#/now'",
  }),
  film: plain('#/story/japan-sample', { click: '[data-action="story-film"]' }),
  tripcal: plain('#/trip', { state: TRIP, click: 'input[type="date"]' }),
  city: plain('#/city/kyoto'),
  cityparis: plain('#/city/paris'),
  food: plain('#/city/kyoto?tab=food'),
  shop: plain('#/city/kyoto?tab=shop'),
  practical: plain('#/city/kyoto?tab=arrival'),
  saved: plain('#/saved'),
  savedfull: plain('#/saved', { state: TRIP }),
  savedmany: plain('#/saved', { state: SAVEDMANY }),
  savedeat: plain('#/saved', { state: SAVEDMANY, click: '[data-action="sv-kind"][data-id="eat"]' }),
  savedopen: plain('#/saved', { state: SAVEDMANY, click: '[data-action="sv-open"]' }),
  savedwide: plain('#/saved', { state: SAVEDMANY, click: '[data-action="sv-wide"]' }),
  savedmove: () => ({
    ...signed('#/saved')(),
    state: SAVEDMANY,
    click: '[data-action="sv-move"][data-id="paris"]',
  }),
  savedone: plain('#/saved', { state: { saved: ['kyoto-fushimi'] } }),
  savedhuge: plain('#/saved', { state: SAVEDHUGE }),
  savedhugenear: plain('#/saved', {
    state: SAVEDHUGE,
    geo: true,
    click: '[data-action="sv-near"]',
  }),
  savedhugefind: plain('#/saved', { state: SAVEDHUGE, type: ['#sv-search', 'temple'] }),
  savedneardeny: plain('#/saved', { state: SAVEDMANY, click: '[data-action="sv-near"]' }),
  savednear: plain('#/saved', { state: SAVEDMANY, geo: true, click: '[data-action="sv-near"]' }),
  savedin: () => ({ ...signed('#/saved')(), state: SAVEDMANY }),
  savedemptyin: () => ({ ...signed('#/saved')(), state: { saved: [] } }),
  savedmovemine: () => ({
    ...signed('#/saved')(),
    state: SAVEDMANY,
    click: '[data-action="sv-move"][data-id="rome"]',
  }),
  tripsaved: plain('#/trip', { state: SAVEDMANY }),
  tripsavedqp: plain('#/trip', { state: SAVEDMANY, click: '.rc-saved' }),
  feed: plain('#/feed'),
  me: plain('#/me'),
  people: plain('#/people/sam'),
  account: plain('#/account'),
  budget: plain('#/budget'),
  choose: plain('#/choose'),
  guide: plain('#/guide'),
  trip: plain('#/trip'),
  story: plain('#/story/japan-sample'),
  storylog: plain('#/story/japan-sample/log'),
  storyedit: plain('#/story/japan-sample/edit'),
  // A friend's story as a viewer sees it (#296): full-width photos, the tap-through, the end picks.
  friendstory: plain('#/story/istanbul-sample'),
  friendtap: plain('#/story/istanbul-sample/tap', { js: "''" }),
  friendend: plain('#/story/istanbul-sample', { click: '#st-end .st-pick-btn' }),
  signin: plain('#/signin'),
  log: plain('#/log'),
  place: plain('#/city/kyoto', { click: '.placecard' }),
  quick: plain('#/trip', { click: '[data-action="trip-pick"]' }),
  'acct-in': signed('#/account'),
  'trips-in': signed('#/trip'),
  plan: signed('#/plan/TRIP'),
  join: () => {
    const { fake, alex } = group();
    return { hash: `#/join/${fake.invite(alex)}?from=Alex`, backend: fake };
  },
  welcome: signed('#/welcome'),
  'log-in': signed('#/log'),
  drawn: plain('#/city/havana', { click: '[data-id="havana-hav-music"]' }),
  drawnfood: plain('#/city/geneva?tab=food'),
  sources: plain('#/city/kyoto?tab=sources'),
  ranks: plain('#/city/kyoto', { click: '[data-action="ranking-method"]' }),
  tf: plain('#/trip', { state: TRIP, clock: TF_CLOCK }),
  tfbig: plain('#/trip', { state: TRIP, clock: TF_CLOCK, click: '.tf-tile[data-id="big"]' }),
  tfrush: plain('#/trip', { state: ITALY, clock: TF_CLOCK }),
  tfway: plain('#/trip', { state: ITALY, clock: TF_CLOCK, click: '.tf-tile[data-id="way"]' }),
  tfitbig: plain('#/trip', { state: ITALY, clock: TF_CLOCK, click: '.tf-tile[data-id="big"]' }),
  tfmany: plain('#/trip', { state: EURO, clock: TF_CLOCK }),
  tfone: plain('#/trip', {
    state: { trip: ['tokyo'], days: { tokyo: 1 }, startDate: '2027-07-10' },
    clock: TF_CLOCK,
  }),
  tfgood: plain('#/trip', {
    state: { trip: ['tokyo', 'kyoto'], days: { tokyo: 5, kyoto: 4 }, startDate: '' },
  }),
  tfnodate: plain('#/trip', { state: { ...ITALY, startDate: '' } }),
  ready: plain('#/trip', { state: TRIP, clock: '2027-06-25T10:00:00', click: '.rd-ready summary' }),
  today: plain('#/trip', { state: TRIP, clock: '2027-07-11T10:00:00' }),
  // Hot or stormy days (src/wx.js): the city's year, its sheet, the trip row, Today's chip.
  wxcity: plain('#/city/tokyo?tab=arrival', {
    js: 'document.querySelector("#qg-wx")?.scrollIntoView()',
  }),
  wxcitysheet: plain('#/city/tokyo?tab=arrival', { click: '#qg-wx [data-action="wx-open"]' }),
  wxcancun: plain('#/city/cancun?tab=arrival', { click: '#qg-wx [data-action="wx-open"]' }),
  wxnairobi: plain('#/city/nairobi?tab=arrival', { click: '#qg-wx [data-action="wx-open"]' }),
  wxseoul: plain('#/city/seoul?tab=arrival', {
    js: 'document.querySelector("#qg-wx")?.scrollIntoView()',
  }),
  wxmoab: plain('#/city/moab?tab=arrival', { click: '#qg-wx [data-action="wx-open"]' }),
  wxcalm: plain('#/city/paris?tab=arrival', {
    js: 'document.querySelector("#qg-wx")?.scrollIntoView()',
  }),
  wxready: plain('#/trip', {
    state: JPAUG,
    clock: '2027-07-25T10:00:00',
    click: ['.rd-ready summary', '[data-keep="rd-weather"] summary'],
  }),
  wxsheet: plain('#/trip', {
    state: JPAUG,
    clock: '2027-07-25T10:00:00',
    click: ['.rd-ready summary', '[data-keep="rd-weather"] summary', '[data-action="wx-open"]'],
  }),
  wxtoday: plain('#/trip', { state: JPAUG, clock: '2027-08-21T10:00:00' }),
  wxtodaysheet: plain('#/trip', {
    state: JPAUG,
    clock: '2027-08-21T10:00:00',
    click: '.rd-today .wx-today',
  }),
  // Freezing months and a forecast heatwave or cold snap (src/wx.js).
  wxmontreal: plain('#/city/montreal?tab=arrival', {
    js: 'document.querySelector("#qg-wx")?.scrollIntoView()',
  }),
  wxcoldsheet: plain('#/city/montreal?tab=arrival', { click: '#qg-wx [data-action="wx-open"]' }),
  wxtromso: plain('#/city/tromso?tab=arrival', { click: '#qg-wx [data-action="wx-open"]' }),
  wxsapporo: plain('#/trip', {
    state: { trip: ['sapporo'], days: { sapporo: 4 }, startDate: '2027-01-10' },
    clock: '2027-01-11T09:00:00',
  }),
  ...Object.fromEntries(
    [
      ['wxheatwave', '2027-06-20', '2027-06-21', [27, 16], [37, 22]],
      ['wxcoldsnap', '2027-01-20', '2027-01-21', [1, -6], [-4, -13]],
    ].flatMap(([name, start, today, a, b]) => {
      const state = { trip: ['paris'], days: { paris: 4 }, startDate: start },
        d2 = today.slice(0, 8) + String(Number(today.slice(8)) + 1).padStart(2, '0'),
        js = `localStorage.setItem('tr-wx-fc', JSON.stringify({ paris: { at: '${today}', d: [['${today}', ${a}], ['${d2}', ${b}]] } }))`;
      return [
        [name, plain('#/trip', { state, clock: `${today}T09:00:00`, js })],
        [
          `${name}sheet`,
          plain('#/trip', { state, clock: `${today}T09:00:00`, js, click: '.rd-today .wx-fc.on' }),
        ],
      ];
    }),
  ),
  travelday: plain('#/trip', { state: TRIP, clock: '2027-07-13T10:00:00' }),
  // Travel days (src/moveday.js): the train time set, a flight move, seats in Ready to go, the plan.
  tvtime: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-13T08:00:00',
    js: "localStorage.setItem('tr-train:2027-07-13:tokyo>kyoto', '10:30')",
  }),
  tvflight: plain('#/trip', { state: TRIP, clock: '2027-07-19T08:00:00' }),
  tveu: plain('#/trip', {
    state: { trip: ['paris', 'london'], days: { paris: 3, london: 3 }, startDate: '2027-07-10' },
    clock: '2027-07-13T07:00:00',
    js: "localStorage.setItem('tr-train:2027-07-13:paris>london', '10:00')",
  }),
  tvktx: plain('#/trip', {
    state: { trip: ['seoul', 'busan'], days: { seoul: 3, busan: 3 }, startDate: '2027-07-10' },
    clock: '2027-04-01T10:00:00',
    click: ['.rd-ready summary', '[data-keep="rd-seats"] summary'],
  }),
  tvswiss: plain('#/trip', {
    state: {
      trip: ['zurich', 'lucerne'],
      days: { zurich: 3, lucerne: 2 },
      startDate: '2027-07-10',
    },
    clock: '2027-07-13T07:00:00',
  }),
  tveve: plain('#/trip', { state: TRIP, clock: '2027-07-12T18:00:00' }),
  tvitaly: plain('#/trip', {
    state: {
      trip: ['rome', 'florence', 'venice'],
      days: { rome: 3, florence: 2, venice: 2 },
      startDate: '2027-07-10',
    },
    clock: '2027-07-13T07:00:00',
  }),
  tvspain: plain('#/trip', {
    state: {
      trip: ['madrid', 'seville'],
      days: { madrid: 3, seville: 2 },
      startDate: '2027-07-10',
    },
    clock: '2027-07-13T07:00:00',
    js: "localStorage.setItem('tr-train:2027-07-13:madrid>seville', '09:00')",
  }),
  tvuk: plain('#/trip', {
    state: {
      trip: ['london', 'edinburgh'],
      days: { london: 3, edinburgh: 2 },
      startDate: '2027-07-10',
    },
    clock: '2027-05-01T10:00:00',
    click: ['.rd-ready summary', '[data-keep="rd-seats"] summary'],
  }),
  tvhakone: plain('#/trip', {
    state: {
      trip: ['tokyo', 'hakone', 'kyoto'],
      days: { tokyo: 3, hakone: 1, kyoto: 2 },
      startDate: '2027-07-10',
    },
    clock: '2027-07-13T07:00:00',
  }),
  tvseats: plain('#/trip', {
    state: TRIP,
    clock: '2027-03-01T10:00:00',
    click: ['.rd-ready summary', '[data-keep="rd-seats"] summary'],
  }),
  tvplan: plain('#/trip', {
    state: TRIP,
    clock: '2027-03-01T10:00:00',
    click: '.transferday .tv-fold > summary',
  }),
  flout: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-08T10:00:00',
    click: ['.rd-ready summary', '[data-keep="rd-airport"] summary', '[data-action="fl-open"]'],
  }),
  flouttime: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-08T10:00:00',
    js: "localStorage.setItem('tr-flyout:2027-07-10:tokyo', '13:45')",
    click: ['.rd-ready summary', '[data-keep="rd-airport"] summary', '[data-action="fl-open"]'],
  }),
  flin: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-10T10:00:00',
    click: '.rd-today [data-action="fl-open"]',
  }),
  flparis: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-19T10:00:00',
    click: ['.rd-today [data-action="fl-open"]', '[data-action="fl-side"][data-id="in"]'],
  }),
  flmidnight: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-08T10:00:00',
    js: "localStorage.setItem('tr-flyout:2027-07-10:tokyo', '00:40')",
    click: ['.rd-ready summary', '[data-keep="rd-airport"] summary', '[data-action="fl-open"]'],
  }),
  flparisout: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-19T10:00:00',
    js: "localStorage.setItem('tr-flyout:2027-07-19:paris', '1:05')",
    click: '.rd-today [data-action="fl-open"]',
  }),
  flnoair: plain('#/trip', {
    state: {
      trip: ['siena', 'florence'],
      days: { siena: 2, florence: 2 },
      startDate: '2027-07-10',
    },
    clock: '2027-07-10T10:00:00',
    click: ['.rd-today [data-action="fl-open"]', '[data-action="fl-side"][data-id="in"]'],
  }),
  nneat: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T12:30:00',
    click: '.nn-mood[data-key=eat]',
  }),
  // Eat in Paris, where only some places are easy alone, so those get the quiet mark.
  nneatparis: plain('#/trip', {
    state: { trip: ['paris'], days: { paris: 3 }, startDate: '2027-07-10' },
    clock: '2027-07-11T12:30:00',
    click: '.nn-mood[data-key=eat]',
  }),
  nnrest: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T15:00:00',
    click: '.nn-mood[data-key=rest]',
  }),
  nnrain: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-12T10:00:00',
    js: `localStorage.setItem('tr-near-rain', JSON.stringify({ day: new Date().toDateString() }))`,
    click: '.nn-mood[data-key=see]',
  }),
  nnsee: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    click: '.nn-mood[data-key=see]',
  }),
  money: plain('#/city/paris?tab=arrival'),
  // Day costs from one model (#301): a park fee named, eight-digit rials, CFP francs, a mix on a trip.
  moneyfee: plain('#/city/maasai-mara?tab=arrival'),
  moneyirr: plain('#/city/mashhad?tab=arrival'),
  moneyxpf: plain('#/city/tahiti?tab=arrival'),
  cmpfee: plain('#/compare/maasai-mara,serengeti,kyoto', {
    state: { budget: { origin: 'toronto' } },
  }),
  costmix: plain('#/trip', {
    state: {
      trip: ['kyoto', 'bangkok', 'mashhad', 'tahiti'],
      days: { kyoto: 3, bangkok: 3, mashhad: 2, tahiti: 3 },
      budget: { origin: 'toronto' },
    },
    click: '.triptabs [data-id="cost"]',
  }),
  budgetto: plain('#/budget', { state: { budget: { origin: 'toronto' } } }),
  spendtoday: plain('#/trip', { state: TRIP, clock: '2027-07-11T10:00:00', js: KEEP }),
  spendcost: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    js: KEEP,
    click: '.triptabs [data-id="cost"]',
  }),
  spendadd: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    js: KEEP,
    click: '.mn-today [data-action="mn-add"]',
  }),
  readykept: plain('#/trip', {
    state: TRIP,
    clock: '2027-06-25T10:00:00',
    js: KEEP,
    click: '.rd-ready summary',
  }),
  tokyoin: plain('#/city/tokyo?tab=arrival'),
  londonin: plain('#/city/london?tab=arrival'),
  // Practical tab board (src/practical.js): tiles, one open, all open, the trip's part first.
  prmoney: plain('#/city/tokyo?tab=arrival&card=money'),
  // Up high (src/high.js): a high city, a low town with a day up, Ready to go and Today.
  hicusco: plain('#/city/cusco?tab=arrival&card=high', { shot: '#hi-card' }),
  hiinter: plain('#/city/interlaken?tab=arrival&card=high', { shot: '#hi-card' }),
  hiready: plain('#/trip', {
    state: PERU,
    clock: '2027-05-01T09:00:00',
    open: ['.rd-ready', '.rd-ready [data-keep="rd-later"]', '[data-keep="rd-high"]'],
    shot: '[data-keep="rd-high"]',
  }),
  hitoday: plain('#/trip', { state: PERU, clock: '2027-07-13T09:00:00', shot: '.rd-today' }),
  // Ride easy (src/ride.js): place lines, both sheet tabs, Ready to go, pack, Today.
  rsplace: plain('#/city/kaikoura', { run: "openPlace('kaikoura-kai-whales')" }),
  rscalm: plain('#/city/hakone', { run: "openPlace('hakone-hakone-ashi')" }),
  rsroad: plain('#/city/maui', { run: "openPlace('maui-mau-hana')" }),
  rsready: plain('#/trip', {
    state: NZRIDE,
    clock: '2027-01-20T09:00:00',
    open: ['.rd-ready', '.rd-ready details', '[data-keep="rd-ride"]'],
    shot: '[data-keep="rd-ride"]',
  }),
  rssheet: plain('#/trip', { state: NZRIDE, clock: '2027-01-20T09:00:00', run: "rsOpen('sea')" }),
  rsplane: plain('#/trip', { state: NZRIDE, clock: '2027-01-20T09:00:00', run: "rsOpen('plane')" }),
  rstoday: plain('#/trip', { state: NZRIDE, clock: '2027-02-14T08:00:00', shot: '.rd-today' }),
  rspai: plain('#/trip', {
    state: {
      trip: ['chiang-mai', 'pai'],
      days: { 'chiang-mai': 2, pai: 2 },
      startDate: '2027-02-10',
    },
    clock: '2027-01-20T09:00:00',
    run: "rsOpen('sea')",
  }),
  // Tricks at the sight (src/traps.js): place sheet stamp, Book step real sites, Today, After dark.
  tpplace: plain('#/city/rome', {
    run: "openPlace('rome-colosseum-and-roman-forum')",
  }),
  tprule: plain('#/city/kyoto', { run: "openPlace('kyoto-gion')" }),
  tplong: plain('#/city/marrakech', {
    run: "openPlace('marrakech-jemaa-el-fnaa-evening-food')",
  }),
  tpbook: plain('#/trip', {
    state: { ...TPTRIP, checklist: ['pl-days'] },
    clock: '2027-03-01T10:00:00',
    shot: '.ps-card',
  }),
  tptoday: plain('#/trip', { state: TPTRIP, clock: '2027-05-04T08:30:00', shot: '.rd-today' }),
  tpdark: plain('#/city/rome?tab=arrival', { click: '#qg-safe' }),
  tpdarkparis: plain('#/city/paris?tab=arrival', { click: '#qg-safe' }),
  hilapaz: plain('#/city/la-paz?tab=arrival&card=high', { shot: '#hi-card' }),
  himaui: plain('#/city/maui?tab=arrival&card=high', { shot: '#hi-card' }),
  hiplace: plain('#/city/interlaken?tab=arrival&card=high', { click: '#hi-card .ez-row' }),
  prall: plain('#/city/tokyo?tab=arrival&card=all'),
  prguide: plain('#/city/kyoto?tab=arrival', { click: '#pr-guide > summary' }),
  prhere: plain('#/city/tokyo?tab=arrival', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    shot: '.pr-board',
  }),
  prsoon: plain('#/city/kyoto?tab=arrival', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    shot: '.pr-board',
  }),
  prlast: plain('#/city/paris?tab=arrival', {
    state: TRIP,
    clock: '2027-07-21T10:00:00',
    shot: '.pr-board',
  }),
  prsmall: plain('#/city/bukhara?tab=arrival', { shot: '.pr-board' }),
  prboard: plain('#/city/tokyo?tab=arrival', { shot: '.pr-board' }),
  prjump: plain('#/city/tokyo', { click: '.qg-stamp.qg-transit-5' }),
  zurichin: plain('#/city/zurich?tab=arrival'),
  delhiin: plain('#/city/delhi?tab=arrival'),
  hoiin: plain('#/city/hoi-an?tab=arrival'),
  arriveday: plain('#/trip', { state: TRIP, clock: '2027-07-10T10:00:00' }),
  // Today by the hour (#324): morning, evening, arrival, train, last day; More open; Help tiles.
  tdmorn: plain('#/trip', { state: TRIP, clock: '2027-07-11T08:00:00', shot: '.rd-today' }),
  tdeve: plain('#/trip', { state: TRIP, clock: '2027-07-11T19:30:00', shot: '.rd-today' }),
  tdmore: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T13:00:00',
    click: '.rd-more > summary',
    shot: '.rd-today',
  }),
  tdarr: plain('#/trip', { state: TRIP, clock: '2027-07-10T09:00:00', shot: '.rd-today' }),
  tdarreve: plain('#/trip', { state: TRIP, clock: '2027-07-10T18:30:00', shot: '.rd-today' }),
  tdtrain: plain('#/trip', { state: TRIP, clock: '2027-07-13T07:00:00', shot: '.rd-today' }),
  tdtrainpm: plain('#/trip', { state: TRIP, clock: '2027-07-13T15:00:00', shot: '.rd-today' }),
  tdlast: plain('#/trip', { state: TRIP, clock: '2027-07-18T08:00:00', shot: '.rd-today' }),
  tdlasteve: plain('#/trip', { state: TRIP, clock: '2027-07-18T19:00:00', shot: '.rd-today' }),
  tdnoguide: plain('#/trip', {
    state: {
      trip: ['bukhara', 'samarkand'],
      days: { bukhara: 3, samarkand: 3 },
      startDate: '2027-07-10',
    },
    clock: '2027-07-11T10:00:00',
    shot: '.rd-today',
  }),
  prnoguide: plain('#/city/bukhara?tab=arrival&card=all'),
  prdesk: plain('#/city/paris?tab=arrival', { shot: '.pr-board' }),
  mapcity: plain('#/map/kyoto'),
  maptrip: plain('#/map/trip', { state: TRIP }),
  mapcard: plain('#/map/kyoto', { click: '.map-pin:not(.mini)' }),
  maplist: plain('#/map/kyoto', { click: '[data-action="map-list"]' }),
  ranklist: plain('#/city/kyoto', { state: { placeView: 'ranking' } }),
  // Picture-first tiles with the longest names and widest prices (#291 phone check).
  picsdc: plain('#/city/washington-dc'),
  picslapaz: plain('#/city/la-paz'),
  picshalong: plain('#/city/halong-bay'),
  picsarusha: plain('#/city/arusha'),
  mapcarddc: plain('#/map/washington-dc', { click: '.map-pin:not(.mini)' }),
  feedin: signed('#/feed'),
  mein: signed('#/me'),
  // If something goes wrong (#241), Plan in four steps (#243), After the trip (#245).
  helpcity: plain('#/city/kyoto?tab=arrival', {
    click: '.helpcard details summary',
  }),
  helptoday: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    click: '.rd-help [data-action="help"]',
  }),
  psdays: plain('#/trip', {
    state: { ...TRIP, startDate: '' },
    clock: '2027-03-01T10:00:00',
  }),
  psbook: plain('#/trip', {
    state: { ...TRIP, checklist: ['pl-days'] },
    clock: '2027-03-01T10:00:00',
  }),
  // When to book (#345): Book step with real dates, ticket opening days, year turns, US rule.
  bwjp: plain('#/trip', {
    state: {
      trip: ['tokyo', 'kyoto'],
      days: { tokyo: 4, kyoto: 3 },
      startDate: '2027-07-10',
      checklist: ['pl-days'],
    },
    clock: '2027-03-01T10:00:00',
    shot: '.ps-card',
  }),
  bweu: plain('#/trip', {
    state: {
      trip: ['amsterdam', 'paris', 'rome'],
      days: { amsterdam: 3, paris: 3, rome: 3 },
      startDate: '2027-05-03',
      checklist: ['pl-days'],
    },
    clock: '2027-03-01T10:00:00',
    tz: 'America/Toronto',
    shot: '.ps-card',
    open: ['.bw-fold'],
  }),
  bwfar: plain('#/trip', {
    state: {
      trip: ['tokyo', 'rome'],
      days: { tokyo: 4, rome: 3 },
      startDate: '2028-03-29',
      checklist: ['pl-days'],
    },
    clock: '2026-12-10T10:00:00',
    tz: 'America/Toronto',
    shot: '.ps-card',
  }),
  bwjan: plain('#/trip', {
    state: {
      trip: ['tokyo', 'kyoto'],
      days: { tokyo: 4, kyoto: 3 },
      startDate: '2027-01-02',
      checklist: ['pl-days'],
    },
    clock: '2026-12-10T10:00:00',
    tz: 'America/Toronto',
    shot: '.ps-card',
  }),
  bwus: plain('#/trip', {
    state: {
      trip: ['new-york', 'cusco'],
      days: { 'new-york': 3, cusco: 3 },
      startDate: '2027-06-20',
      checklist: ['pl-days'],
    },
    clock: '2027-06-01T10:00:00',
    shot: '.ps-card',
    open: ['.bw-fold'],
  }),
  bwnodate: plain('#/trip', {
    state: {
      trip: ['paris', 'rome'],
      days: { paris: 3, rome: 3 },
      startDate: '',
      checklist: ['pl-days'],
    },
    clock: '2027-03-01T10:00:00',
    click: '[data-action="ps-step"][data-id="book"]',
    shot: '.ps-card',
  }),
  bwready: plain('#/trip', {
    state: {
      trip: ['amsterdam', 'paris', 'rome'],
      days: { amsterdam: 3, paris: 3, rome: 3 },
      startDate: '2027-05-03',
      checklist: ['pl-days', 'rd-flights', 'rd-stays', 'rd-book'],
    },
    clock: '2027-04-20T10:00:00',
    open: ['.rd-ready', 'details.rd-fold', '[data-keep="rd-book"]'],
  }),
  wrapfav: plain('#/story/my-trip', { clock: '2027-07-20T10:00:00', js: WRAP }),
  wrapshare: plain('#/story/my-trip', {
    clock: '2027-07-20T10:00:00',
    js: WRAP.replace(
      '})()',
      `localStorage.setItem('roam-wrapup', JSON.stringify({ 'my-trip-2027-07-10': { fav: ['uqa00001'], done: ['fav', 'story'] } }));\n})()`,
    ),
  }),
  // Story finish (#272): days, story, home card; 1 day, 9 days, 14 days, no photos.
  wudays: plain('#/story/my-trip-2027-07-10', { clock: '2027-07-20T10:00:00', js: wuSeed(WU4) }),
  wuday2: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-20T10:00:00',
    js: wuSeed(WU4, 2, {
      day: { '2027-07-10': 'uqa00001' },
      feel: { '2027-07-10': 'Wow' },
      best: '2027-07-11',
    }),
  }),
  wustory: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-20T10:00:00',
    js: wuSeed(WU4, 2, {
      day: { '2027-07-10': 'uqa00001', '2027-07-13': 'uqa00005' },
      feel: {
        '2027-07-10': 'Wow',
        '2027-07-11': 'Lovely',
        '2027-07-13': 'Calm',
        '2027-07-16': 'Tasty',
      },
      best: '2027-07-13',
      done: ['days'],
    }),
  }),
  wushare: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-20T10:00:00',
    js: wuSeed(WU4, 2, {
      day: { '2027-07-10': 'uqa00001', '2027-07-13': 'uqa00005' },
      feel: { '2027-07-10': 'Wow', '2027-07-13': 'Calm', '2027-07-16': 'Tasty' },
      best: '2027-07-13',
      done: ['days', 'story'],
    }),
  }),
  wudone: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-20T10:00:00',
    js: wuSeed(WU4, 2, {
      day: { '2027-07-10': 'uqa00001', '2027-07-13': 'uqa00005' },
      feel: {
        '2027-07-10': 'Wow',
        '2027-07-11': 'Lovely',
        '2027-07-13': 'Calm',
        '2027-07-16': 'Tasty',
      },
      best: '2027-07-13',
      done: ['days', 'story', 'share'],
    }),
  }),
  wuone: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-20T10:00:00',
    js: wuSeed(WU4.slice(0, 1), 3),
  }),
  wunine: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-25T10:00:00',
    js: wuSeed(WU9, 4, {
      feel: { '2027-07-10': 'Wow', '2027-07-11': 'Fun' },
      day: { '2027-07-10': 'uqa00001' },
    }),
  }),
  wumany: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-30T10:00:00',
    js: wuSeed(WU_LONG, 6),
  }),
  wunophoto: plain('#/story/my-trip-2027-07-10', {
    clock: '2027-07-20T10:00:00',
    js: wuSeed(WU4, 0),
  }),
  wuhome: plain('#/', { clock: '2027-07-20T10:00:00', js: wuSeed(WU4) }),
  wuhomelong: plain('#/', { clock: '2027-07-30T10:00:00', js: wuSeed(WU_LONG, 1) }),
  // In rain tile + best time (#246-#251): indoors, some cover, outdoors; Raining on each mood;
  // late hours so "Best in the …" hints show.
  rainin: plain('#/city/kyoto', { click: '[data-id="kyoto-sanjusangen-do"]' }),
  rainmix: plain('#/city/kyoto', { click: '[data-id="kyoto-nijo"]' }),
  rainout: plain('#/city/kyoto', { click: '[data-id="kyoto-fushimi"]' }),
  nnraineat: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-12T21:30:00',
    js: `localStorage.setItem('tr-near-rain', JSON.stringify({ day: new Date().toDateString() }))`,
    click: '.nn-mood[data-key=eat]',
  }),
  nnrainrest: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-12T15:00:00',
    js: `localStorage.setItem('tr-near-rain', JSON.stringify({ day: new Date().toDateString() }))`,
    click: '.nn-mood[data-key=rest]',
  }),
  nnlate: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T20:30:00',
    click: '.nn-mood[data-key=see]',
  }),
  // Pack for this trip (PR #257): July Japan + Paris, a winter trip with snow, and no dates yet.
  pack: plain('#/trip', {
    state: TRIP,
    clock: '2027-06-25T10:00:00',
    click: '[data-action="pk-open"]',
  }),
  packwinter: plain('#/trip', {
    state: {
      ...TRIP,
      trip: ['reykjavik', 'helsinki', 'marrakech'],
      days: { reykjavik: 3, helsinki: 2, marrakech: 3 },
      startDate: '2027-01-12',
      saved: [],
      stays: {},
    },
    clock: '2027-01-02T10:00:00',
    click: '[data-action="pk-open"]',
  }),
  packnodate: plain('#/trip', {
    state: { ...TRIP, startDate: '' },
    click: '[data-action="pk-open"]',
  }),
  todaywinter: plain('#/trip', {
    state: {
      ...TRIP,
      trip: ['reykjavik', 'helsinki', 'marrakech'],
      days: { reykjavik: 3, helsinki: 2, marrakech: 3 },
      startDate: '2027-01-12',
      saved: [],
      stays: {},
    },
    clock: '2027-01-13T10:00:00',
  }),
  // Body clock (#262): a Toronto phone going to Tokyo, before the trip and its first days there.
  body: plain('#/trip', {
    state: TRIP,
    tz: 'America/Toronto',
    clock: '2027-06-25T10:00:00',
    click: ['.rd-ready summary', '[data-keep="rd-body"] summary'],
  }),
  bodyland: plain('#/trip', {
    state: TRIP,
    tz: 'America/Toronto',
    clock: '2027-06-25T10:00:00',
    js: `localStorage.setItem('tr-land:2027-07-10:tokyo', '15:30')`,
    click: ['.rd-ready summary', '[data-keep="rd-body"] summary'],
  }),
  bodyday1: plain('#/trip', {
    state: TRIP,
    tz: 'Asia/Tokyo',
    clock: '2027-07-10T10:00:00',
    js: `localStorage.setItem('tr-home-tz', 'America/Toronto')`,
  }),
  bodyday2: plain('#/trip', {
    state: TRIP,
    tz: 'Asia/Tokyo',
    clock: '2027-07-11T10:00:00',
    js: `localStorage.setItem('tr-home-tz', 'America/Toronto')`,
  }),
  // Getting around (#259, #260).
  bangkokin: plain('#/city/bangkok?tab=arrival'),
  marrakechin: plain('#/city/marrakech?tab=arrival'),
  parisin: plain('#/city/paris?tab=arrival'),
  // Crowds and queues (#265-#268).
  crtoday: plain('#/trip', { state: CROWD, clock: '2027-07-12T08:30:00' }),
  crplan: plain('#/trip', {
    state: CROWD,
    clock: '2027-07-12T08:30:00',
    click: '.daycard:nth-of-type(2) summary',
  }),
  crshut: plain('#/trip', {
    state: CROWD,
    clock: '2027-07-12T08:30:00',
    click: '.rd-today .rd-stop[data-id="tokyo-museum"]',
  }),
  cralt: plain('#/trip', {
    state: CROWD,
    clock: '2027-07-12T08:30:00',
    click: '.rd-today .rd-stop[data-id="tokyo-ueno-park"]',
  }),
  // Eating abroad (#271): How eating works on Practical, the pick sheet, and the card per script.
  eattokyo: plain('#/city/tokyo?tab=arrival', { click: '#qg-eat' }),
  eatcairo: plain('#/city/cairo?tab=arrival'),
  eatdelhi: plain('#/city/delhi?tab=arrival', { js: FOODJS }),
  fdpick: plain('#/city/tokyo?tab=arrival', { click: '.eatcard [data-action="food"]' }),
  ...Object.fromEntries(
    [
      'tokyo',
      'cairo',
      'tel-aviv',
      'delhi',
      'bangkok',
      'seoul',
      'athens',
      'beijing',
      'hong-kong',
      'casablanca',
      'chennai',
      'stockholm',
      'hanoi',
    ].map((id) => [
      `fd-${id}`,
      plain(`#/city/${id}?tab=arrival`, {
        js: FOODJS,
        click: `[data-action="food"][data-id="${id}"]`,
      }),
    ]),
  ),
  fdsay: plain('#/city/cairo?tab=arrival', { js: FOODJS, click: ['[data-action="say"]'] }),
  crlong: plain('#/city/kyoto', { click: '[data-id="kyoto-kinkakuji"]' }),
  crmany: plain('#/city/tokyo', { click: '[data-id="tokyo-imperial-palace-east-gardens"]' }),
  // After dark (#274): the Practical card (with and without city notes), Today in the evening.
  sfbangkok: plain('#/city/bangkok?tab=arrival', { click: ['#qg-safe', '.sf-trick > summary'] }),
  sfoslo: plain('#/city/oslo?tab=arrival', { click: '#qg-safe' }),
  sfnaples: plain('#/city/naples?tab=arrival', { click: '#qg-safe' }),
  sfcairo: plain('#/city/cairo?tab=arrival', { click: '#qg-safe' }),
  sfnoguide: plain('#/city/jiufen?tab=arrival', { click: '#qg-safe' }),
  // On your own: eating alone, Just me, places easy alone, meet people (Tokyo, Paris, a lodge
  // country, a small town without places, the big Just me words).
  sotokyo: plain('#/city/tokyo?tab=arrival', { click: '#qg-solo' }),
  soparis: plain('#/city/paris?tab=arrival', { click: '#qg-solo' }),
  lotokyo: plain('#/city/tokyo?tab=arrival', { click: '#qg-loo' }),
  lobangkok: plain('#/city/bangkok?tab=arrival', { click: '#qg-loo' }),
  locard: plain('#/city/tokyo?tab=arrival&card=loo', { shot: '#qg-loo' }),
  locardseoul: plain('#/city/seoul?tab=arrival&card=loo', { shot: '#qg-loo' }),
  locardparis: plain('#/city/paris?tab=arrival&card=loo', { shot: '#qg-loo' }),
  locardsam: plain('#/city/samarkand?tab=arrival&card=loo', { shot: '#qg-loo' }),
  locardmarr: plain('#/city/marrakech?tab=arrival&card=loo', { shot: '#qg-loo' }),
  sowindhoek: plain('#/city/windhoek?tab=arrival', { click: '#qg-solo' }),
  sojiufen: plain('#/city/jiufen?tab=arrival', { click: '#qg-solo' }),
  kdtokyo: plain('#/city/tokyo?tab=arrival&card=kids'),
  kdkathmandu: plain('#/city/kathmandu?tab=arrival&card=kids'),
  soone: plain('#/city/seoul?tab=arrival', { click: '.so-one' }),
  // On your own round 2 (#370): Sleep easy ticket, meeting people chips, Out alone "Back by" on
  // the card and on Today (pick in More, running, close with +1 h, past, past midnight).
  socard: plain('#/city/tokyo?tab=arrival&card=solo', { shot: '#qg-solo' }),
  socardlong: plain('#/city/rio-de-janeiro?tab=arrival&card=solo', { shot: '#qg-solo' }),
  sotdmore: plain('#/trip', {
    tz: 'Asia/Tokyo',
    state: { ...TRIP, people: 1 },
    clock: '2027-07-11T13:00:00',
    click: '.rd-more > summary',
    shot: '.rd-today',
  }),
  sotdfar: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T19:00:00',
    js: OUT('21:00', '2027-07-11T18:00:00'),
    shot: '.rd-today',
  }),
  sotdclose: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T20:40:00',
    js: OUT('21:00', '2027-07-11T18:00:00'),
    shot: '.rd-today',
  }),
  sotdlate: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T21:30:00',
    js: OUT('21:00', '2027-07-11T18:00:00'),
    shot: '.rd-today',
  }),
  sotdmid: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-12T00:30:00',
    js: OUT('01:00', '2027-07-11T22:40:00'),
    shot: '.rd-today',
  }),
  // Fair prices: shop prices, taxi, which money to pick, normal charges, the trap meal, haggling
  // (Rome, Marrakech with the haggle fold open, Bangkok ++, Delhi, home money, no local words).
  frrome: plain('#/city/rome?tab=arrival', { click: '#qg-fair' }),
  frmarrakech: plain('#/city/marrakech?tab=arrival', {
    click: ['#qg-fair', '.fr-haggle > summary'],
  }),
  frbangkok: plain('#/city/bangkok?tab=arrival', { click: '#qg-fair' }),
  frdelhi: plain('#/city/delhi?tab=arrival', { click: '#qg-fair' }),
  frtoronto: plain('#/city/toronto?tab=arrival', { click: '#qg-fair' }),
  frjiufen: plain('#/city/jiufen?tab=arrival', { click: '#qg-fair' }),
  // Easy on the legs: hills, underfoot, lifts, the go-easy switch, sights by effort (Kyoto,
  // Paris with one step-free line, Venice without a lift tag), a climb in a sheet, Today's line.
  ezkyoto: plain('#/city/kyoto?tab=arrival&card=legs', { shot: '#qg-legs' }),
  ezparis: plain('#/city/paris?tab=arrival&card=legs', { shot: '#qg-legs' }),
  ezvenice: plain('#/city/venice?tab=arrival&card=legs', { shot: '#qg-legs' }),
  ezsheet: plain('#/city/kyoto', { click: '[data-id="kyoto-fushimi"]' }),
  // Step-free way in (src/stepfree.js): the sheet line, and day plan marks when going easy.
  wcsheet: plain('#/city/kyoto', {
    click: '[data-id="kyoto-fushimi"]',
    js: 'document.querySelector(".wc-place")?.scrollIntoView({block:"center"})',
  }),
  wcplan: plain('#/trip', {
    state: { trip: ['kyoto'], days: { kyoto: 3 }, startDate: '2027-07-10' },
    clock: '2027-07-11T08:00:00',
    js: "localStorage.setItem('tr-legs-easy', '1')",
    open: ['.daycard'],
    shot: '#day-plans',
  }),
  ezmontreal: plain('#/city/montreal?tab=arrival&card=legs', { shot: '#qg-legs' }),
  ezplan: plain('#/trip', {
    state: { trip: ['kyoto'], days: { kyoto: 3 }, startDate: '2027-07-10' },
    clock: '2027-07-11T08:00:00',
    open: ['.daycard'],
    shot: '#day-plans',
  }),
  eztoday: plain('#/trip', {
    state: { trip: ['kyoto'], days: { kyoto: 3 }, startDate: '2027-07-10' },
    clock: '2027-07-11T08:00:00',
    shot: '.rd-today',
  }),
  // Local manners: do and don't tiles, folds for holy places and baths, How to visit in a sheet
  // (Kyoto with its own tiles and the shrine fold open, Bangkok, Istanbul, Reykjavik, Toronto).
  etkyoto: plain('#/city/kyoto?tab=arrival', { click: '#qg-manners' }),
  etshrine: plain('#/city/kyoto?tab=arrival', {
    click: ['#qg-manners', '#et-shrine-kyoto > summary'],
  }),
  etbangkok: plain('#/city/bangkok?tab=arrival', { click: '#qg-manners' }),
  etistanbul: plain('#/city/istanbul?tab=arrival', { click: '#qg-manners' }),
  etreykjavik: plain('#/city/reykjavik?tab=arrival', { click: '#qg-manners' }),
  ettoronto: plain('#/city/toronto?tab=arrival', { click: '#qg-manners' }),
  etdelhi: plain('#/city/delhi?tab=arrival', { click: '#qg-manners' }),
  etabudhabi: plain('#/city/abu-dhabi?tab=arrival', { click: '#qg-manners' }),
  etathens: plain('#/city/athens?tab=arrival', { click: '#qg-manners' }),
  etcusco: plain('#/city/cusco?tab=arrival', { click: '#qg-manners' }),
  etparis: plain('#/city/paris?tab=arrival', { click: '#qg-manners' }),
  etbarcelona: plain('#/city/barcelona?tab=arrival', { click: '#qg-manners' }),
  etsheet: plain('#/city/kyoto', { click: ['[data-id="kyoto-fushimi"]', '.et-place > summary'] }),
  frtokyo: plain('#/city/tokyo?tab=arrival', { click: '#qg-fair' }),
  frlima: plain('#/city/lima?tab=arrival', { click: '#qg-fair' }),
  fristanbul: plain('#/city/istanbul?tab=arrival', { click: ['#qg-fair', '.fr-haggle > summary'] }),
  frlondon: plain('#/city/london?tab=arrival', { click: '#qg-fair' }),
  sftoday: plain('#/trip', { state: TRIP, clock: '2027-07-11T19:30:00' }),
  sfmorning: plain('#/trip', { state: TRIP, clock: '2027-07-11T09:00:00' }),
  sfhelp: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T19:30:00',
    click: '.rd-help [data-action="help"]',
  }),
  // At the border (#280): the Practical card per kind of entry, and Ready to go's three rows for
  // a Schengen trip, an Asia trip, a passport that runs out, a UK home and a trip into Canada.
  ...Object.fromEntries(
    ['tokyo', 'hanoi', 'delhi', 'bali', 'london', 'nairobi', 'siem-reap', 'paris', 'toronto'].map(
      (id) => [
        `en-${id}`,
        plain(`#/city/${id}?tab=arrival`, { state: TORONTO, click: '#qg-entry' }),
      ],
    ),
  ),
  enuk: plain('#/city/tokyo?tab=arrival', { state: { budget: { origin: 'london' } } }),
  enuktoronto: plain('#/city/toronto?tab=arrival', { state: { budget: { origin: 'london' } } }),
  enschengen: plain('#/trip', { ...EN_READY, state: EN_EU }),
  enasia: plain('#/trip', { ...EN_READY, state: EN_ASIA }),
  enexpired: plain('#/trip', {
    ...EN_READY,
    state: EN_ASIA,
    js: "localStorage.setItem('tr-passport-v1', '2027-05-01')",
  }),
  enokpass: plain('#/trip', {
    ...EN_READY,
    state: EN_ASIA,
    js: "localStorage.setItem('tr-passport-v1', '2030-05-01')",
  }),
  enukhome: plain('#/trip', { ...EN_READY, state: { ...EN_ASIA, budget: { origin: 'london' } } }),
  enukcanada: plain('#/trip', {
    ...EN_READY,
    state: {
      ...EN_EU,
      trip: ['toronto', 'paris'],
      days: { toronto: 3, paris: 3 },
      budget: { origin: 'london' },
    },
  }),
  ennodate: plain('#/trip', { ...EN_READY, state: { ...EN_ASIA, startDate: '' } }),
  // Trip photos in one or two taps (src/snap.js), on 12 July in Tokyo.
  snapfirst: plain('#/trip', { state: TRIP, clock: '2027-07-12T15:00:00' }),
  snaprow: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-12T15:00:00',
    js: SNAP,
    files: ['.sn-row input.sn-pick', ['kyoto-0930.jpg', 'kyoto-0942.jpg']],
  }),
  snapwhere: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-12T15:00:00',
    files: ['.sn-row input.sn-pick', ['kyoto-1410.jpg']],
  }),
  snaplog: plain('#/log', { state: TRIP, clock: '2027-07-12T15:00:00', js: SNAP }),
  stay: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-11T10:00:00',
    click: '[data-action="rd-stay"]',
  }),
  // Flight late, bag lost (src/delay.js): from the Airport sheet, the help card, and by route.
  dlflight: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-08T10:00:00',
    click: [
      '.rd-ready summary',
      '[data-keep="rd-airport"] summary',
      '[data-action="fl-open"]',
      '[data-keep="fl-late"] > summary',
      '[data-keep="fl-late"] [data-action="dl-open"]',
    ],
  }),
  dlbag: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-10T10:00:00',
    click: [
      '.rd-today [data-action="fl-open"]',
      '[data-keep="fl-lost"] > summary',
      '[data-keep="fl-lost"] [data-action="dl-open"]',
    ],
  }),
  dlhelp: plain('#/trip', {
    state: TRIP,
    clock: '2027-07-12T10:00:00',
    click: ['.rd-help [data-action="help"]', '#help-late > summary'],
  }),
  ...Object.fromEntries(
    [
      ['paris', 'toronto'],
      ['london', 'new-york'],
      ['tokyo', 'osaka'],
      ['dublin', 'paphos'],
      ['tokyo', 'honolulu'],
    ].map(([a, b]) => [
      `dl-${a}-${b}`,
      plain('#/trip', { state: TRIP, run: `dlOpen('flight', '${a}', '${b}')` }),
    ]),
  ),
};
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const report = [];
// --shard=2/4: the second quarter of the scenes, to share a long run between machines.
const [part, parts] = (args.find((a) => a.startsWith('--shard=')) || '--shard=1/1')
  .slice(8)
  .split('/')
  .map(Number);
const picture = (tag) =>
  args.includes('--jpg')
    ? { path: path.join(out, tag + '.jpg'), type: 'jpeg', quality: 60 }
    : { path: path.join(out, tag + '.png') };
for (const sz of sizeArg)
  for (const dark of themes)
    for (const [i, [name, sc]] of Object.entries(scenes).entries()) {
      if (only.length ? !only.includes(name) : i % parts !== part - 1) continue;
      const opts = typeof sc === 'function' ? sc() : sc;
      const vp = {
        width: Math.round(SIZES[sz].width / zoom),
        height: Math.round(SIZES[sz].height / zoom),
      };
      let page;
      try {
        page = await openApp(browser, origin, {
          ...opts,
          viewport: vp,
          textScale,
          touch: SIZES[sz].touch,
        });
        const consoleErr = [];
        page.on('console', (m) => m.type() === 'error' && consoleErr.push(m.text().slice(0, 160)));
        if (dark) await page.emulateMedia({ colorScheme: 'dark' });
        // Near me: a phone in Kyoto that shares its place; without geo the site is refused.
        if (opts.geo) {
          await page.context().grantPermissions(['geolocation']);
          await page.context().setGeolocation({ latitude: 35.0116, longitude: 135.7681 });
        }
        if (opts.clock) await page.clock.install({ time: new Date(opts.clock) });
        if (opts.clock || opts.js) await page.reload();
        if (opts.js) {
          await page.waitForTimeout(600);
          await page.evaluate(opts.js);
          await page.reload();
        }
        await page.waitForTimeout(1400);
        if (opts.open)
          await page.evaluate((l) => {
            for (const s of l) for (const d of document.querySelectorAll(s)) d.open = true;
          }, opts.open);
        for (const sel of [].concat(opts.click || [])) {
          await page.evaluate((s) => document.querySelector(s)?.click(), sel);
          await page.waitForTimeout(800);
        }
        // `run`: script after the clicks (e.g. open a sheet for a given route).
        if (opts.run) {
          await page.evaluate(opts.run);
          await page.waitForTimeout(800);
        }
        if (opts.files) {
          await page.setInputFiles(
            opts.files[0],
            opts.files[1].map((n) => `tests/fixtures/${n}`),
          );
          await page.waitForTimeout(1500);
        }
        if (opts.type) {
          await page.fill(opts.type[0], opts.type[1]);
          await page.waitForTimeout(500);
        }
        const m = await page.evaluate(() => {
          const W = innerWidth;
          const past = [];
          for (const el of document.querySelectorAll('body *')) {
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.position === 'fixed') continue;
            if (r.right > W + 1 || r.left < -1) {
              // ignore if an ancestor clips it
              let p = el.parentElement,
                clipped = false;
              while (p && p !== document.body) {
                const o = getComputedStyle(p);
                if (/(hidden|auto|scroll|clip)/.test(o.overflowX)) {
                  const pr = p.getBoundingClientRect();
                  if (pr.right <= W + 1 && pr.left >= -1) {
                    clipped = true;
                    break;
                  }
                }
                p = p.parentElement;
              }
              if (!clipped)
                past.push(
                  (el.className && typeof el.className === 'string'
                    ? el.tagName.toLowerCase() + '.' + el.className.split(' ')[0]
                    : el.tagName.toLowerCase()) + ` ${Math.round(r.left)}..${Math.round(r.right)}`,
                );
            }
          }
          // Words cut off: a box that hides overflow while its own text is bigger than it.
          const cut = [];
          const own = (el) =>
            [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
          for (const el of document.querySelectorAll('#app *, .sheet *, body > nav *')) {
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.display === 'none') continue;
            const hides = /hidden|clip/.test(cs.overflowX + cs.overflowY);
            // A short peek that ends in … on purpose is fine; words simply chopped off are not.
            if (
              !hides ||
              !own(el) ||
              cs.webkitLineClamp !== 'none' ||
              cs.textOverflow === 'ellipsis'
            )
              continue;
            if (
              el.closest('.sr-only, .visually-hidden, [aria-hidden="true"]') ||
              el.clientWidth <= 2
            )
              continue;
            if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
              cut.push(
                el.tagName.toLowerCase() +
                  (typeof el.className === 'string' && el.className
                    ? '.' + el.className.trim().split(/\s+/)[0]
                    : '') +
                  `“${el.textContent.trim().slice(0, 18)}”`,
              );
          }
          // Bars that stay on screen and eat it.
          const bars = [...document.querySelectorAll('body *')]
            .filter((el) => getComputedStyle(el).position === 'fixed')
            .map((el) => [el, el.getBoundingClientRect()])
            .filter(([, r]) => r.width > innerWidth * 0.6 && r.height > innerHeight * 0.22)
            .filter(([el]) => !el.closest('.sheet, dialog, [role="dialog"], .modal-backdrop'))
            .map(
              ([el, r]) =>
                `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 40) +
                ` ${Math.round(r.height)}px`,
            );
          return {
            cut: [...new Set(cut)].slice(0, 10),
            bars,
            w: document.documentElement.scrollWidth,
            h: document.documentElement.scrollHeight,
            past: [...new Set(past)].slice(0, 8),
            n: document.querySelectorAll('#app *').length,
          };
        });
        const tag = `${name}-${sz}${dark ? '-dark' : ''}`;
        const bad =
          m.w > vp.width + 1 ||
          m.cut.length ||
          m.bars.length ||
          m.past.length ||
          page.errors.length ||
          consoleErr.length;
        report.push(
          `${bad ? '!!' : 'ok'} ${tag}: ${m.w}x${m.h} ${m.n} els` +
            (m.past.length ? ` PAST: ${m.past.join(', ')}` : '') +
            (m.cut.length ? ` CUT: ${m.cut.join(', ')}` : '') +
            (m.bars.length ? ` BARS: ${m.bars.join(', ')}` : '') +
            (page.errors.length ? ` ERR: ${page.errors.join(' | ').slice(0, 300)}` : '') +
            (consoleErr.length ? ` CONSOLE: ${consoleErr.join(' | ').slice(0, 300)}` : ''),
        );
        // `shot` pictures one element (e.g. the Practical board) instead of the page.
        const one = opts.shot && (await page.$(opts.shot));
        if (one) {
          // Bars that stay on screen would sit over the element as it scrolls into the picture.
          await page.evaluate(() => {
            for (const el of document.querySelectorAll('body *'))
              if (/fixed|sticky/.test(getComputedStyle(el).position))
                el.style.visibility = 'hidden';
          });
          await one.screenshot(picture(tag));
        } else
          await page.screenshot({
            ...picture(tag),
            fullPage: !args.includes('--top'),
          });
      } catch (e) {
        report.push(`!! ${name}-${sz}${dark ? '-dark' : ''}: STOPPED ${String(e).slice(0, 300)}`);
      }
      await page?.context().close();
    }
console.log(report.join('\n'));
writeFileSync(path.join(out, 'report.txt'), report.join('\n'));
await browser.close();
server.close();
