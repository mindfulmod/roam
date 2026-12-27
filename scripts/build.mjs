// Builds Tandem Roads from source.
//   node scripts/build.mjs           -> dist/index.html + dist/images/ (for hosting)
//   node scripts/build.mjs --single  -> dist/tandem-roads.html (one self-contained file, images inlined)
import { readFile, writeFile, mkdir, cp, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { transform } from 'esbuild';
import { FEATURE_FILES, APP_FILES, LATE_FILES, SCRIPT_FILES } from './app-files.mjs';
import { placeCode } from './code-place.mjs';
import { feelPics } from './feel-pics.mjs';
import { dishSlug } from './dish-slug.mjs';
import { drawAll } from './patterns/index.mjs';
import { HOME, LINKS, linkPage, previewTags } from './pictures/links.mjs';
import { openTags } from './pictures/open.mjs';
import { lostPage } from './pictures/lost.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const single = process.argv.includes('--single');
const read = (p) => readFile(path.join(root, p), 'utf8');
// The hosted files travel without their comments, spacing and long inner names: a quarter less to
// download. Top-level names stay as written, because the scripts (and the tests) share them.
const squeezeJs = async (code) =>
  single ? code : (await transform(code, { minify: true, charset: 'utf8', target: 'es2022' })).code;
const squeezeCss = async (code) =>
  single
    ? code
    : (await transform(code, { loader: 'css', minifyWhitespace: true, charset: 'utf8' })).code;
const readJson = async (p) => JSON.parse(await read(p));

const meta = await readJson('data/meta.json');
const cities = await Promise.all(meta.cityOrder.map((id) => readJson(`data/cities/${id}.json`)));
// Shopping guide lives in its own file so city data edits don't collide; attach it per city.
const shopping = await readJson('data/shopping.json');
for (const c of cities)
  if (shopping.cities[c.id]) c.shopping = { ...shopping.cities[c.id], checked: shopping.checked };
// Each city's drawn skyline recipe (src/skyline.js draws it); it travels with the city's details.
const skylines = await readJson('data/skylines.json');
const landmarks = await readJson('data/landmarks.json');
// Sights teenagers tend to like where data/kids.json has no list of its own (src/teens.js): things to
// do, high views, nothing about drinking or gambling. Five at most, the liveliest first.
const NOT_TEEN =
  /\b(casinos?|clubs?|bars?|pubs?|wines?|winery|beers?|brewery|distillery|whisk\w+|nightlife|red light|cabaret|tastings?|sake|cocktails?|rum|gin|port|burlesque|massages?|spa|hammam|opera|slavery|genocide|killing|memorial|concentration|cemetery|cellars?)\b/i;
function teenSights(c) {
  const score = (p) => {
    const t = (x) => (p.experienceTypes || []).includes(x);
    return (
      (t('Adventure') + t('Entertainment')) * 3 +
      t('Technology') * 2 +
      t('Viewpoint') +
      (3 - p.priority) * 0.8 -
      t('Spiritual') * 3 -
      t('History') * 0.7
    );
  };
  return c.items
    .filter((p) => p.kind === 'see' && score(p) >= 2.6 && !NOT_TEEN.test(`${p.name} ${p.summary}`))
    .sort((a, b) => score(b) - score(a))
    .slice(0, 5)
    .map((p) => p.id);
}

for (const c of cities) {
  if (!skylines[c.id]) continue;
  c.skyline = skylines[c.id];
  // Landmarks drawn for this city go along with its recipe.
  const own = (c.skyline.m || []).filter(([k]) => landmarks[k]);
  if (own.length)
    c.skyline = { ...c.skyline, d: Object.fromEntries(own.map(([k]) => [k, landmarks[k]])) };
}
// The traveller's quick guide (src/guide.js): the city's own notes and its country's, which travel
// with the city's details.
const guide = await readJson('data/guide.json'),
  phrases = await readJson('data/phrases.json'),
  money = await readJson('data/money.json'),
  arrival = await readJson('data/arrival.json'),
  around = await readJson('data/around.json'),
  food = await readJson('data/food.json'),
  menu = await readJson('data/menu.json'),
  dishPhotos = await readJson('data/dish-photos.json'),
  safe = await readJson('data/safe.json'),
  fair = await readJson('data/fair.json'),
  manners = await readJson('data/manners.json'),
  legs = await readJson('data/legs.json'),
  // Missing until scripts/fetch-access.mjs has run once.
  access = await readJson('data/access.json').catch(() => ({ places: {} })),
  height = await readJson('data/height.json'),
  ride = await readJson('data/ride.json'),
  meds = await readJson('data/meds.json'),
  sleep = await readJson('data/sleep.json'),
  room = await readJson('data/room.json'),
  wash = await readJson('data/wash.json'),
  bugs = await readJson('data/bugs.json'),
  air = await readJson('data/air.json'),
  lgbtq = await readJson('data/lgbtq.json'),
  drink = await readJson('data/drink.json'),
  smoke = await readJson('data/smoke.json'),
  drone = await readJson('data/drone.json'),
  bag = await readJson('data/bag.json'),
  wild = await readJson('data/wild.json'),
  taste = await readJson('data/taste.json'),
  strike = await readJson('data/strike.json'),
  hours = await readJson('data/hours.json'),
  care = await readJson('data/care.json'),
  pollen = await readJson('data/pollen.json'),
  quake = await readJson('data/quake.json'),
  beach = await readJson('data/beach.json'),
  traps = await readJson('data/traps.json'),
  senior = await readJson('data/senior.json'),
  teen = await readJson('data/teen.json'),
  chair = await readJson('data/chair.json'),
  spots = await readJson('data/spots.json'),
  reach = await readJson('data/reach.json'),
  solo = await readJson('data/solo.json'),
  loo = await readJson('data/loo.json'),
  kids = await readJson('data/kids.json'),
  baby = await readJson('data/baby.json'),
  entry = await readJson('data/entry.json'),
  leave = await readJson('data/leave.json'),
  moves = await readJson('data/moves.json'),
  roads = await readJson('data/roads.json'),
  safari = await readJson('data/safari.json'),
  ski = await readJson('data/ski.json'),
  van = await readJson('data/van.json'),
  cruise = await readJson('data/ports.json'),
  themeParks = await readJson('data/parks.json'),
  connect = await readJson('data/connect.json'),
  drive = await readJson('data/drive.json'),
  holidays = await readJson('data/holidays.json');
// Travel days between two cities (data/moves.json, src/moveday.js): each city keeps the moves
// that start or end there, by the other city's id, and its country's kit (check-out, bags).
for (const [key, m] of Object.entries(moves.legs)) {
  const [a, b] = key.split('|');
  for (const [x, y] of [
    [a, b],
    [b, a],
  ]) {
    const c = cities.find((k) => k.id === x);
    if (c) (c.moves ??= {})[y] = m;
  }
}
// The same by night, from the city it leaves in the evening. Trip costs and the name of the ride
// are main data (COSTS.nights); the rest comes with the city.
const nights = {};
for (const [key, m] of Object.entries(moves.nights)) {
  const [a, b] = key.split('|');
  for (const [from, [dep, min]] of Object.entries(m.go)) {
    const to = from === a ? b : a,
      { go, days, off, ...rest } = m;
    (cities.find((c) => c.id === from).nights ??= {})[to] = { ...rest, dep, min: [min, min] };
    nights[`${from}>${to}`] = {
      line: m.line,
      min,
      // The evenings it goes (0 = Sunday), and stretches with no train at all.
      ...(days?.[from] && { days: days[from] }),
      ...(off && { off }),
      ...(m.cost && { cost: m.cost, cur: m.cur || cities.find((c) => c.id === a).currency }),
    };
  }
}
// Roads and parks (data/roads.json, src/roads.js): the airport a town without a Getting in card is
// driven to, and the moves by car that are a sight in themselves. `onWay` (the places such a drive
// takes in) is main data: the day plan leaves them out of the days in town.
// What a port's own card says (data/ports.json).
function portFacts({ go, town, see, q, url, fee }) {
  return { go, ...(town && { town }), ...(see && { see }), q, url, ...(fee && { fee }) };
}
for (const c of cities) if (roads.airports[c.id]) c.airports = roads.airports[c.id];
for (const [key, d] of Object.entries(roads.drives)) {
  const [a, b] = key.split('|').map((id) => cities.find((c) => c.id === id));
  (a.scenic ??= {})[b.id] = d;
  // The other way round, the same stops count from the far end.
  (b.scenic ??= {})[a.id] = {
    ...d,
    stops: d.stops.map(([m, ...x]) => [d.min[1] - m, ...x]).reverse(),
  };
  for (const [x, y] of [
    [a, b],
    [b, a],
  ])
    (x.onWay ??= {})[y.id] = d.covers;
}
for (const c of cities) {
  if (moves.kits[c.country]) c.moveKit = { ...moves.kits[c.country], checked: moves.checked };
  if (moves.cities[c.id]) c.moveDrop = moves.cities[c.id];
}
for (const c of cities) {
  if (guide.cities[c.id]) c.guide = guide.cities[c.id];
  // Canada advises against going (level 3 or 4): never offered as an idea (src/fresh.js).
  if (guide.countries[c.country]?.advisory?.[0] >= 3) c.warned = 1;
  // Money at a glance (data/money.json, src/money.js): tipping, one money tip, sources.
  if (money.countries[c.country]) c.money = money.countries[c.country];
  // Getting in from the airport or station (data/arrival.json, src/arrive.js).
  if (arrival.cities[c.id]) c.arrive = arrival.cities[c.id];
  // Getting around day to day (data/around.json, src/around.js): paying, apps, last rides.
  if (around.cities[c.id]) c.around = around.cities[c.id];
  // How eating works in the country (data/food.json, src/food.js): ordering, paying, diets.
  if (food.countries[c.country]) c.food = food.countries[c.country];
  // After dark (data/safe.json, src/safe.js): the country's night and ride, the city's own notes
  // over them, the city's tricks first (three at most).
  const sk = safe.countries[c.country],
    sc = safe.cities[c.id] || {};
  if (sk) {
    const tricks = [...(sc.tricks || []), ...(sk.tricks || [])].filter(
      (t, i, a) => a.findIndex((x) => x[1] === t[1]) === i,
    );
    c.safe = { night: sc.night || sk.night, ride: sc.ride || sk.ride };
    if (sc.dark) c.safe.dark = sc.dark;
    if (tricks.length) c.safe.tricks = tricks.slice(0, 3);
  }
  // Fair prices (data/fair.json, src/fair.js): haggling, the taxi, normal charges; city over country.
  const fk = fair.countries[c.country];
  if (fk) c.fair = { ...fk, ...(fair.cities[c.id] || {}) };
  // Local manners (data/manners.json, src/manners.js): the city's own tiles go first.
  const mk = manners.countries[c.country];
  if (mk) {
    const mc = manners.cities[c.id] || {};
    c.manners = {
      ...mk,
      do: [...(mc.do || []), ...mk.do].slice(0, 4),
      dont: [...(mc.dont || []), ...mk.dont].slice(0, 4),
    };
  }
  // Easy on the legs (data/legs.json, src/legs.js): hills, underfoot, lifts, easier ways.
  if (legs.cities[c.id]) c.legs = legs.cities[c.id];
  // On your own (data/solo.json, src/solo.js): eating alone in the country, the city's own
  // notes over it, and the city's places that are easy alone.
  const so = solo.countries[c.country];
  if (so) c.solo = { ...so, ...(solo.cities[c.id] || {}), places: solo.places[c.id] || [] };
  // Toilets and water (data/loo.json, src/loo.js): the country's toilets, the city's notes over it.
  const lo = loo.countries[c.country];
  if (lo) c.loo = { ...lo, ...(loo.cities[c.id] || {}) };
  // Driving here (data/drive.json, src/drive.js): the country's roads, the city's own word on a car.
  const dv = drive.countries[c.country];
  if (dv) c.drive = { ...dv, ...(drive.cities[c.id] || {}) };
  // With kids (data/kids.json, src/kids.js): the country's lines and the city's sights for kids.
  const kd = kids.countries[c.country];
  if (kd)
    c.kids = { ...kd, places: kids.places[c.id] || [], teens: kids.teens[c.id] || teenSights(c) };
  // With a baby (data/baby.json, src/baby.js): the city's lines over the country's.
  const by = { ...baby.countries[c.country], ...baby.cities[c.id] };
  delete by.sources;
  if (kd && Object.keys(by).length) c.kids.baby = by;
  // Holidays and days off (data/holidays.json, src/holidays.js): the country's days with the
  // city's region's own, the big weeks and the weekly rhythm.
  const hd = holidays.countries[c.country];
  if (hd) {
    const own = holidays.cities[c.id] || [];
    c.hol = {
      ...hd,
      d: own.length ? [...hd.d, ...own].sort((x, y) => x[0].localeCompare(y[0])) : hd.d,
    };
  }
  if (guide.countries[c.country]) c.countryGuide = guide.countries[c.country];
  // At the border (data/entry.json, src/entry.js): visa, passport date, arrival forms.
  if (entry.countries[c.country]) c.entry = entry.countries[c.country];
  // Going home (data/leave.json, src/leave.js): tax back and bag notes for the country.
  if (leave.countries[c.country]) c.leave = leave.countries[c.country];
  // Phone and power (data/connect.json, src/connect.js): wifi, apps, blocks, SIM notes.
  if (connect.countries[c.country]) c.connect = connect.countries[c.country];
  // Words to say there (data/phrases.json, src/say.js): the city's languages, else its country's.
  const tongues = phrases.cities[c.id] || phrases.countries[c.country];
  if (tongues) c.say = tongues.map((code) => ({ code, ...phrases.langs[code] }));
  // Something to enjoy at home before the trip (data/taste.json, src/taste.js): the country's list,
  // with those for one city only on that city.
  const ts = taste.countries[c.country]
    ?.map((x, n) => ({ ...x, n }))
    .filter((x) => !x.at || x.at.includes(c.id));
  if (ts?.length) c.taste = ts;
  // Read the menu (data/menu.json, src/menu.js): words to spot in each of the city's languages
  // that has them, and the country's everyday dishes.
  const spot = (c.say || [])
    .filter((l) => menu.langs[l.code])
    .map((l) => ({ code: l.code, name: l.name, voice: l.voice, w: menu.langs[l.code] }));
  if (spot.length && c.food) {
    const mc = menu.countries[c.country] || {};
    c.menu = { spot, ...mc, checked: menu.checked };
    // Each dish's own photo (scripts/dish-photos.mjs) as a fifth field: [src, w, h, credit].
    // The single-file build leaves them out rather than inline them in every city.
    const pic = (d) => {
      const ph = !single && dishPhotos[dishSlug(c.country, d[1] || d[0])];
      return ph
        ? [
            ph.data,
            ph.w,
            ph.h,
            { t: ph.title, a: ph.author, u: ph.url, l: ph.license, lu: ph.licenseUrl },
          ]
        : 0;
    };
    if (mc.dishes && !single) c.menu.dishes = mc.dishes.map((d) => (pic(d) ? [...d, pic(d)] : d));
    // Safe picks per diet: [local, latin, meaning, tags, photo or 0, diets].
    if (mc.safe)
      c.menu.safe = {
        ...mc.safe,
        dishes: mc.safe.dishes.map(([l, la, me, tags, diets]) => [
          l,
          la,
          me,
          tags,
          pic([l, la]),
          diets,
        ]),
      };
  }
}
// Where to stay (data/stay.json, src/wherestay.js): a few areas per city, with the date checked.
const stayAreas = await readJson('data/stay.json');
for (const c of cities)
  if (stayAreas.cities[c.id])
    c.stayAreas = { ...stayAreas.cities[c.id], checked: stayAreas.checked };
// Under a roof or in the open, and the parts of the day a place is at its best (data/roof.json,
// src/nownear.js): checked by hand, so rainy-day and time hints need not guess from words.
const roofs = (await readJson('data/roof.json')).places;
for (const c of cities)
  for (const it of c.items)
    if (roofs[it.id]) [it.roof, it.when] = [roofs[it.id][0], roofs[it.id][1].split(' ')];
// Evenings, not days, and shorter winter hours (data/winter.json, src/winter.js).
const winter = await readJson('data/winter.json');
for (const c of cities)
  for (const it of c.items) {
    if (winter.night[it.id]) it.night = winter.night[it.id];
    const h = winter.hours[it.id];
    if (h) it.hoursIn = { m: h.m, open: h.open, shut: h.shut };
  }
// Crowds and queues at busy sights (data/crowd.json, src/crowd.js): how busy, calmest time, days
// shut, a calmer place nearby.
const crowds = (await readJson('data/crowd.json')).places;
for (const c of cities) for (const it of c.items) if (crowds[it.id]) it.crowd = crowds[it.id];
// Closed for works, with dates (data/works.json, src/app/13-works.js): in the main data, since the
// starting plan and the cards leave out or mark what is shut.
const works = (await readJson('data/works.json')).places;
for (const c of cities) for (const it of c.items) if (works[it.id]) it.works = works[it.id];
// What this one sight asks of a visitor: dress, shoes, photos (data/manners.json, src/manners.js).
for (const c of cities)
  for (const it of c.items) if (manners.places[it.id]) it.et = manners.places[it.id];
// How much climbing a sight takes, and the easier way (data/legs.json, src/legs.js).
for (const c of cities)
  for (const it of c.items) if (legs.places[it.id]) it.legs = legs.places[it.id];
// Step-free way in, from OpenStreetMap / Wikidata (data/access.json, src/stepfree.js). A hand
// fix wins; a fix of null drops a wrong match.
for (const c of cities)
  for (const it of c.items) {
    const v = it.id in (access.fix || {}) ? access.fix[it.id] : access.places[it.id];
    if (v) it.step = v;
  }
// The way in from the sight's own page, and the city's rides (data/chair.json, src/chair.js).
for (const c of cities) {
  if (chair.cities[c.id]) c.chair = chair.cities[c.id];
  for (const it of c.items) if (chair.places[it.id]) it.chair = chair.places[it.id];
}
// How high a city and its high sights are (data/height.json, src/high.js): a hand fix wins over
// the terrain lookup. Kept in the main data, since Ready to go draws the whole trip by height.
for (const c of cities) {
  const m = height.fix?.cities?.[c.id] ?? height.cities[c.id];
  if (Number.isFinite(m)) c.height = m;
  for (const it of c.items) {
    const h = height.fix?.places?.[it.id] ?? height.places[it.id];
    if (Number.isFinite(h)) it.height = h;
  }
}
// Boats that rock and bendy roads (data/ride.json, src/ride.js): kept in the main data, since the
// place sheet says how a ride feels before the trip pages load.
for (const c of cities) {
  if (ride.towns[c.id]) c.rideIn = ride.towns[c.id];
  for (const it of c.items) if (ride.places[it.id]) it.ride = ride.places[it.id];
}
// Tricks at the sight (data/traps.json, src/traps.js): in the main data, since the place sheet
// says them before the trip pages load.
for (const c of cities)
  for (const it of c.items) if (traps.places[it.id]) it.trap = traps.places[it.id];
// Over-65 prices (data/senior.json, src/senior.js): said on the place sheet too.
for (const c of cities)
  for (const it of c.items) if (senior.places[it.id]) it.senior = senior.places[it.id];
// What 11 to 17 year olds pay (data/teen.json, src/teens.js).
for (const c of cities)
  for (const it of c.items) if (teen.places[it.id]) it.teen = teen.places[it.id];
// Small things to spot (data/spots.json, src/spots.js): with the city's details.
for (const c of cities) if (spots.cities[c.id]) c.spots = spots.cities[c.id];
// Published travel times to places out of town (data/reach.json, src/around.js).
for (const c of cities)
  for (const it of c.items) if (reach.places[it.id]) it.road = reach.places[it.id];
// What the weather can't say about a city's seasons, for its skyline (data/seasons.json,
// src/seasons.js): the mountain behind it, what blooms there and when.
const seasons = await readJson('data/seasons.json');
for (const c of cities) {
  const se = {};
  for (const [k, from] of [
    ['peak', seasons.peaks],
    ['bloom', seasons.bloom],
    ['autumn', seasons.autumn],
  ])
    if (from[c.id]) se[k] = from[c.id];
  // Home says so up front (src/fresh.js), before a city's drawing is here.
  if (seasons.bloom[c.id]) c.bl = seasons.bloom[c.id];
  if (seasons.noTrees.includes(c.id)) se.bare = 1;
  if (seasons.noSnow.includes(c.id)) se.mild = 1;
  if (seasons.noHeat.includes(c.id)) se.cool = 1;
  if (seasons.sea.includes(c.id)) se.sea = 1;
  if (c.skyline && Object.keys(se).length) c.skyline.se = se;
}
// Usual weather month by month (data/climate.json, scripts/fetch-climate.mjs) for the packing list
// (src/pack.js): highs, lows, rainy days, humidity.
// Each city's editor-set moods (0-3 for food, nature, history, beach, big city, quiet) and its three
// feel tags (data/moods.json): the Choose ranking, mood pictures and the compare page read them.
const moodData = await readJson('data/moods.json');
for (const c of cities) {
  const m = moodData.cities[c.id];
  if (m) ((c.mood = m.mood), (c.feel = m.feel));
  // A feel's own season in this city (whales off Maui Dec-Apr, off Hermanus Jun-Nov): months per
  // tag, beside the tag's own months and the city's best months (src/ideas.js feelSeason).
  if (m?.season) c.sn = m.season;
}
// Safari parks (data/safari.json, src/safari.js): a guide drives; some sights have a season, and a
// balloon is never put in a plan by itself.
for (const c of cities) {
  if (safari.cities[c.id]) c.safari = 1;
  for (const it of c.items) {
    if (safari.months[it.id]) it.months = safari.months[it.id];
    if (safari.treats.includes(it.id)) it.treat = 1;
    // Lifts, summer lakes and huts (data/ski.json, src/ski.js); `ask` skiing waits to be asked for.
    if (ski.months[it.id]) it.months = ski.months[it.id];
    if (ski.asked.includes(it.id)) {
      it.months = ski.cities[c.id].months;
      it.ask = 1;
    }
  }
  if (ski.cities[c.id]) c.ski = ski.cities[c.id];
  // Where a camper van may stand for the night (data/van.json, src/van.js).
  if (van.stops[c.id]) c.van = van.stops[c.id];
  // The cruise ports people reach it from: how to get to town (data/ports.json, src/cruise.js).
  const ports = Object.entries(cruise.ports).filter(([, p]) => p.go[c.id] || p.like === c.id);
  if (ports.length) c.ports = Object.fromEntries(ports.map(([id, p]) => [id, portFacts(p)]));
}
// Theme parks (data/parks.json, src/parks.js): the facts of a day there; `auto: false` ones wait to be asked for.
for (const c of cities)
  for (const it of c.items) {
    const { city, auto, ...fw } = themeParks.places[it.id] || {};
    if (city) it.fw = fw;
    if (auto === false) it.ask = 1;
  }
// Daily fees counted in a city's day cost (data/day-costs.json), named beside it: "+ park fee".
const dayFees = (await readJson('data/day-costs.json')).fees;
for (const c of cities) if (dayFees[c.id]?.short) c.dayFee = dayFees[c.id].short;
const climate = (await readJson('data/climate.json')).cities;
for (const c of cities) if (climate[c.id]) c.climate = climate[c.id];
// Storm and rainy seasons by month (data/wx.json, src/wx.js): the country's, with the city's own
// over them (null takes one away). Heat comes from the climate above.
const wx = await readJson('data/wx.json');
for (const c of cities) {
  const w = { ...(wx.countries[c.country] || {}), ...(wx.cities[c.id] || {}) };
  for (const k of Object.keys(w)) if (w[k] == null) delete w[k];
  if (Object.keys(w).length) c.wx = w;
}
// Roads by camper van in New Zealand (data/van.json, src/van.js): between every two of its cities the
// quickest way over the roads there, with the towns it goes through and the ferry between the islands.
// "a|b" in name order: { min, km, via: [[name, note]], over: [point ids], sea }.
function vanFacts() {
  const { _note, stops, roads: list, sources, ...facts } = van,
    ids = Object.keys(stops),
    legs = {};
  for (const from of ids) {
    const best = { [from]: { min: 0, km: 0, path: [] } },
      left = new Set(list.flatMap((r) => [r[0], r[1]]));
    while (left.size) {
      const at = [...left].filter((x) => best[x]).sort((x, y) => best[x].min - best[y].min)[0];
      if (!at) break;
      left.delete(at);
      for (const r of list) {
        const to = r[0] === at ? r[1] : r[1] === at ? r[0] : '',
          min = to && best[at].min + r[3];
        if (to && !(best[to]?.min <= min))
          best[to] = { min, km: best[at].km + r[2], path: [...best[at].path, [at, to, r]] };
      }
    }
    for (const to of ids)
      if (from < to && best[to]) {
        const { min, km, path } = best[to],
          sea = path.some(([, , r]) => r[4] === 'bluebridge');
        legs[`${from}|${to}`] = {
          min,
          km,
          via: path.flatMap(([at, , r]) => (at === r[0] ? r[5] : [...r[5]].reverse())),
          over: path.slice(1).map(([at]) => at),
          src: [...new Set(path.map(([, , r]) => r[4]))].map((k) => sources[k]),
          ...(sea && { sea: true }),
        };
      }
  }
  return { ...facts, ids, legs };
}

// Winter roads (data/winter-roads.json, src/winroads.js): the region's rules, the mountain parks'
// over them, then the city's own words.
const winterRoads = await readJson('data/winter-roads.json');
for (const c of cities) {
  const { park, ...own } = winterRoads.cities[c.id] || {};
  if (own.in)
    c.winter = {
      checked: winterRoads.checked,
      ...winterRoads.regions[own.in],
      ...(park && winterRoads.parks),
      ...own,
    };
}
// Each city's time zone (data/tz.json, scripts/city-tz.mjs) for the body clock helper
// (src/jetlag.js); home cities get theirs in costs below.
const zones = await readJson('data/tz.json');
for (const c of cities) if (zones.cities[c.id]) c.tz = zones.cities[c.id];
// Hajj and Umrah (data/journeys.json, src/journey.js) travel in Mecca's own file, so a planned trip
// keeps them for no signal like the rest of the city.
const journeys = await readJson('data/journeys.json');
for (const c of cities) if (c.id === journeys.city) c.journeys = journeys;
// The pilgrim walks (src/walks.js) and the Buddhist circuit (src/circuit.js), each in its own
// city's file the same way.
const circuit = await readJson('data/buddha.json');
for (const c of cities) if (c.id === circuit.city) c.circuit = circuit;
for (const id of ['camino', 'kumano', 'shikoku', 'tmb', 'av1']) {
  const walk = await readJson(`data/${id}.json`);
  for (const c of cities) if (c.id === walk.city) c.walk = walk;
}
// Each country's own fine-line pattern (scripts/patterns), printed on its covers (landHtml in
// src/app/12-city.js). Small files of their own, fetched only by a page that shows one; the folder
// is named by what is in it, so a redrawn set is never mixed up with a kept one.
const lands = drawAll(),
  landDir = `patterns/${createHash('sha256').update(JSON.stringify(lands)).digest('hex').slice(0, 8)}/`,
  LAND = single
    ? Object.fromEntries(
        Object.values(lands).map((p) => [
          p.slug,
          'data:image/svg+xml,' + encodeURIComponent(p.svg).replaceAll("'", '%27'),
        ]),
      )
    : landDir;
const photos = await readJson('data/photos.json');
// Each photo's own soft colour, shown while it loads (scripts/photo-tones.mjs).
for (const [id, tone] of Object.entries(await readJson('data/photo-tones.json')))
  if (photos[id]) photos[id].tone = tone;
// One picture per feel tag, picked here while every place's summary is at hand (the home page's
// feel paths draw before summaries arrive), as its index in c.items (-1: none). See
// scripts/feel-pics.mjs; src/ideas.js feelPic reads it. c.fs marks the photos that surely show it.
for (const c of cities) if (c.feel) Object.assign(c, feelPics(c, c.feel, photos, moodData));
// A feel's own picture ("sapporo~snow", picked by eye with scripts/hand-photos.mjs) beats any place
// photo, and surely shows the thing.
for (const c of cities)
  c.feel?.forEach((tag, i) => {
    if (photos[`${c.id}~${tag}`]) ((c.fp[i] = `${c.id}~${tag}`), (c.fs |= 1 << i));
  });
// Commons thumbnails are stored as their hash folder and file name ("65/Torre.jpg"); the app
// builds the full address at whatever width a spot needs (see commonsThumb in 01-core.js).
// The long addresses with tracking tags were a fifth of the main data file.
for (const p of Object.values(photos)) {
  if (!/^https:/.test(p.data || '')) continue;
  const u = p.data.replace(/\?utm_[^#]*$/, '');
  const m = u.match(
    /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/thumb\/([0-9a-f])\/(\1[0-9a-f])\/([^/]+)\/960px-\3$/,
  );
  if (m) {
    p.cm = m[2] + '/' + m[3];
    delete p.data;
  } else p.data = u;
}
for (const p of Object.values(photos)) if (p.context === false) delete p.context;
// Each photo's focus point (scripts/photo-look.mjs), so a crop keeps the subject. Only where it
// is away from the app's default aim (50% 38%, set in styles.css).
const photoLook = existsSync(path.join(root, 'data/photo-look.json'))
  ? await readJson('data/photo-look.json')
  : { photos: {}, gallery: {} };
const offAim = (v) => v && (Math.abs(v[1] - 50) > 8 || Math.abs(v[2] - 38) > 8);
for (const [id, p] of Object.entries(photos))
  if (offAim(photoLook.photos[id])) p.f = photoLook.photos[id].slice(1, 3);
// The sample stories show each photo whole, in its own shape (stShape in src/story.js).
for (const st of Object.values(await readJson('data/stories.json')))
  for (const id of [
    st.cover,
    ...st.days.flatMap((d) => d.stops.flatMap((s) => (s.photos || []).map((x) => x.id))),
  ])
    if (photos[id] && photoLook.photos[id]) photos[id].r = photoLook.photos[id][0];
// Hosted build: the app's own photos that have a 480 px copy (scripts/small-photos.mjs, made by
// the deploy) say so with their full width (s), so cards on phones can ask for the small one.
const SMALL_DIR = path.join(root, '.cache/photos-480');
const smallMade = single
  ? {}
  : await readFile(path.join(SMALL_DIR, 'made-from.json'), 'utf8')
      .then(JSON.parse)
      .catch(() => ({}));
const smallFiles = [],
  tinyFiles = [];
for (const p of Object.values(photos)) {
  const f = /^images\/photos\/([^/]+\.webp)$/.exec(p.data || '')?.[1];
  // 120 px copies for the round photo pins on city maps (t: 1).
  if (f && !single && existsSync(path.join(SMALL_DIR, 't', f))) {
    p.t = 1;
    tinyFiles.push(f);
  }
  if (!f || !(smallMade[f]?.[1] > 560) || !existsSync(path.join(SMALL_DIR, f))) continue;
  p.s = smallMade[f][1];
  smallFiles.push(f);
}
// Alt text that only says "Place, City" is rebuilt by the app from the place itself.
for (const c of cities)
  for (const it of c.items)
    if (photos[it.id]?.alt === `${it.name}, ${c.name}`) delete photos[it.id].alt;
const art = await readJson('data/art.json');
// Extra Wikimedia Commons photos per place; hotlinked, so never inlined (see scripts/gallery/).
const gallery = await readJson('data/gallery.json');
// A gallery photo's focus point rides along as a seventh field, for its thumbnail's crop.
for (const list of Object.values(gallery))
  for (const g of list)
    if (offAim(photoLook.gallery[g[0]])) g[6] = photoLook.gallery[g[0]].slice(1, 3);

const mime = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
};
async function inline(file) {
  const buf = await readFile(path.join(root, file));
  return `data:${mime[path.extname(file).slice(1)]};base64,${buf.toString('base64')}`;
}
if (single) {
  // Newer place photos are hotlinked from Wikimedia Commons and stay as links.
  for (const set of [photos, art])
    for (const v of Object.values(set))
      if (v.data && !/^https?:/.test(v.data)) v.data = await inline(v.data);
}

// Hosted build: each city's long text (practical notes, per-place reasons, sources, extra photos)
// goes in its own small file that the app fetches when that city or one of its places opens.
// Everything lists, search, maps, ranking and budgets need stays in the main data file.
// The single-file build keeps everything inline so it still works offline.
// Which cities name this one as an easy hop, so its page need not read all the others
// (alsoFromHere in src/app/14-explore.js).
for (const c of cities) c.from = [];
for (const o of cities)
  for (const x of o.connections || [])
    cities.find((c) => c.id === x.to)?.from.push({ ...x, to: o.id });
const CITY_DETAIL = [
  'from',
  'seasonNote',
  'arrival',
  'cashTip',
  'gettingAround',
  'foodTip',
  'buyTip',
  'baseArea',
  'sources',
  'reviewSource',
  'budgetNote',
  'skyline',
  'spots',
  'guide',
  'countryGuide',
  'say',
  'taste',
  'money',
  'arrive',
  'around',
  'chair',
  'food',
  'menu',
  'safe',
  'fair',
  'manners',
  'legs',
  'solo',
  'loo',
  'drive',
  'hol',
  'kids',
  'entry',
  'leave',
  'moves',
  'nights',
  'moveKit',
  'moveDrop',
  'airports',
  'scenic',
  'connect',
  'stayAreas',
  'climate',
  'wx',
  'winter',
  'tz',
  'journeys',
  'walk',
  'circuit',
  'ski',
  'van',
  'ports',
  // Kept for the data tools only: the app never reads these.
  'wiki',
  'coverWiki',
  'enriched',
];
const ITEM_DETAIL = [
  'sourceUrls',
  'sourceNote',
  'priceNote',
  'whyVisit',
  'review',
  'tradeoffs',
  'visitFlow',
  'bestFor',
  'tip',
  'expect',
  'reservation',
  'photoCaption',
  'photoContext',
  'photoQuery',
  'imageSubject',
  'reviewHighlightsSource',
  // Kept for the data tools only: the app never reads these.
  'wiki',
  'pinApproximate',
  'optional',
  'noReadership',
  'ownsCityArticle',
];
// A photo's credit (who took it, where it came from, its licence) shows only on that city's own
// pages, so it travels with the city's details. Lists need only the file, its colour and alt text;
// a representative photo keeps its title, which its "not the exact place" note quotes.
const PHOTO_DETAIL = [
  'id',
  'title',
  'url',
  'author',
  'license',
  'licenseUrl',
  'caption',
  'provider',
  'changes',
  'commonsTitle',
  'contextNote',
];
const hash = (t) => createHash('sha256').update(t).digest('hex').slice(0, 10);
const detailFiles = [],
  detailOf = new Map();
let detail,
  galleryN,
  pinned = '';
if (!single) {
  detail = {};
  galleryN = {};
  // Gallery photos that the sample stories and feed show stay in the main file.
  pinned = await read('data/stories.json').then(async (t) => t + (await read('data/social.json')));
  const take = (o, keys) => {
    const out = {};
    for (const k of keys) if (k in o) ((out[k] = o[k]), delete o[k]);
    return out;
  };
  for (const c of cities) {
    const d = { c: take(c, CITY_DETAIL), i: {}, g: {} };
    for (const it of c.items) {
      const x = take(it, ITEM_DETAIL);
      // Ranking needs only the numbers; their links and dates come with the detail.
      if (it.signals) {
        x.signals = it.signals;
        it.signals = Object.fromEntries(
          Object.entries(it.signals).map(([k, v]) => [k, { views: v.views, count: v.count }]),
        );
      }
      if (Object.keys(x).length) d.i[it.id] = x;
    }
    const ids = [c.id, ...c.items.map((x) => x.id), ...(c.shopping?.spots || []).map((x) => x.id)];
    for (const id of ids)
      if (gallery[id] && !pinned.includes('"' + id + '"')) {
        d.g[id] = gallery[id];
        galleryN[id] = gallery[id].length;
        delete gallery[id];
      }
    // The home page's cover photo and the sample stories' photos keep their credits up front.
    d.p = {};
    for (const id of ids)
      if (photos[id] && id !== 'kyoto' && !pinned.includes('"' + id + '"')) {
        const keep = photos[id].context ? ['title', 'contextNote'] : [];
        d.p[id] = take(
          photos[id],
          PHOTO_DETAIL.filter((k) => !keep.includes(k)),
        );
      }
    detailOf.set(c.id, { d, ids });
  }
}

// Weekly exchange rates (data/fx.json, scripts/refresh-fx.mjs) laid over the fixed ones in costs.json.
// fxAsOf dates the fresh rates; fxFrom says where each came from, so the app can tell a currency
// still on its fixed November rate apart.
// Home cities' time zones (data/tz.json) as o.zone, for the body clock helper (src/jetlag.js).
// Kept apart from o.tz, which only guesses the home city from the browser's own zone.
// Home plugs and volts (o.plug, from the quick guide) for the Phone and power card (src/connect.js).
function withZones(costs) {
  return {
    ...costs,
    origins: costs.origins.map((o) => ({
      ...o,
      zone: zones.origins[o.id],
      plug: guide.countries[o.country]?.plugs || connect.home[o.country],
      // Home's side of the road and drink-drive band, for the Driving here card (src/drive.js).
      drive: drive.countries[o.country]?.side || drive.home[o.country]?.side,
      bac: drive.countries[o.country]?.bac ?? drive.home[o.country]?.bac,
    })),
  };
}
function withFx(costs, fx) {
  if (!fx?.asOf || !fx.rates) return costs;
  return { ...costs, fx: { ...costs.fx, ...fx.rates }, fxAsOf: fx.asOf, fxFrom: fx.from || {} };
}
// The real fares between two cities (data/moves.json) for the trip total (hopUSD, src/budget.js).
function withRides(costs) {
  const rides = {};
  for (const [key, l] of Object.entries(moves.legs))
    if (l.cost)
      rides[key.split('|').sort().join('|')] = {
        cost: l.cost,
        cur: l.cur || cities.find((c) => c.id === key.split('|')[0]).currency,
      };
  // A safari park's vehicle a day, and how far each month's fee is from the average in the day cost.
  const parks = {};
  for (const [id, s] of Object.entries(safari.cities))
    parks[id] = { jeep: s.jeep, ...(s.fee && { fee: s.fee.map((n) => n - dayFees[id].usd) }) };
  // Ski towns: their skiing, its months, and what a day on the lifts, the skis and the lessons cost.
  const slopes = {};
  for (const [id, s] of Object.entries(ski.cities))
    slopes[id] = {
      p: s.place,
      m: s.months,
      checked: ski.checked,
      ...(s.pass && { pass: s.pass.cost }),
      ...(s.rent && { rent: s.rent.cost }),
      ...(s.lesson?.cost && { lesson: [s.lesson.days, ...s.lesson.cost] }),
    };
  // Theme parks: a day ticket, [low, high] by date.
  const gates = {};
  for (const [id, x] of Object.entries(themeParks.places)) (gates[x.city] ??= {})[id] = x.cost;
  return {
    ...costs,
    parks: gates,
    rides,
    nights,
    passes: roads.passes,
    safari: parks,
    ski: slopes,
    van: vanFacts(),
    // Every cruise port by name, how ships stop there, and the cities people go to from it.
    ports: Object.fromEntries(
      Object.entries(cruise.ports).map(([id, p]) => [
        id,
        {
          n: p.name,
          how: p.how,
          c: Object.keys(p.go),
          ...(p.like && { like: p.like }),
          ...(p.alias && { a: p.alias }),
          // Which real week can start here: the first is a loop you may join anywhere.
          // Whose papers and whose suitcase.
          ...(['United States', 'Puerto Rico'].includes(p.country) && { us: 1 }),
          ...(p.like === 'anchorage' && { cold: 1 }),
          // A country with no city here: its facts come with the port.
          ...(p.advice && { f: { ...portFacts(p), advice: p.advice, country: p.country } }),
        },
      ]),
    ),
    portFees: cruise.fees,
    cruise: { weeks: cruise.weeks, views: cruise.views },
  };
}

// Weekend trips from each home city (src/weekend.js): minutes by road (data/weekend.json, routed) and
// by train or ferry (data/weekend-rides.json and the travel days in data/moves.json), and the long
// weekends there.
const weekend = await readJson('data/weekend.json'),
  { rides } = await readJson('data/weekend-rides.json');
function weekendOf(o) {
  // Lagos is a city in Portugal here; the home city is the one in Nigeria.
  const near = {},
    named = cities.find((c) => c.id === o.id),
    other = named && named.country !== o.country,
    at = (id) => (near[id] ??= [0, 0, 0, 0]);
  // No private cars across Hong Kong's borders.
  for (const [id, [min, , sea]] of Object.entries(weekend.drives?.[o.id] || {}))
    if (o.id !== 'hong-kong') at(id).splice(0, 2, min, sea || 0);
  // A weekend goes by car, train, bus or boat; a small plane is no ride of that kind.
  const legs = Object.entries(moves.legs)
      .filter(([, m]) => m.by !== 'flight')
      .map(([k, m]) => [k, Math.max(...m.min), 0]),
    more = Object.entries(rides).map(([k, r]) => [k, r.min, r.by === 'ferry' ? 1 : 0]);
  for (const [k, min, sea] of [...legs, ...more]) {
    const ids = k.split('|'),
      far = !other && ids.includes(o.id) && ids.find((x) => x !== o.id),
      to = far === 'washington' ? 'washington-dc' : far;
    if (to && cities.some((c) => c.id === to)) at(to).splice(2, 2, min, sea);
  }
  return {
    near,
    long: weekend.long[o.id].map(([a, b, name, moon]) => [
      a,
      Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1,
      name,
      ...(moon ? [1] : []),
    ]),
  };
}
// The ways to places near each home city, for nearHome (src/budget.js), which the first screen needs
// before the weekend page's own table: a letter (c car, C car with a crossing, t train, f ferry) and
// the kilometres to drive, with + where that drive has a crossing. The train where it is about as quick as the car.
function withWays(costs) {
  const ways = {},
    at = (o, c) => {
      const r = Math.PI / 180,
        x =
          Math.sin(((c.lat - o.lat) * r) / 2) ** 2 +
          Math.cos(o.lat * r) * Math.cos(c.lat * r) * Math.sin(((c.lon - o.lon) * r) / 2) ** 2;
      return 12742 * Math.asin(Math.sqrt(x));
    };
  for (const o of costs.origins)
    for (const [id, [drive, sea, ride, boat]] of Object.entries(weekendOf(o).near)) {
      const mins = [drive, ride].filter(Boolean),
        far =
          at(
            o,
            cities.find((c) => c.id === id),
          ) >= costs.groundKm;
      if (far && Math.min(...mins) > 345) continue;
      const rail = ride && (!drive || ride <= drive + 45);
      (ways[o.id] ??= {})[id] =
        (rail ? (boat ? 'f' : 't') : sea ? 'C' : 'c') +
        (drive ? weekend.drives[o.id][id][1] + (rail && sea ? '+' : '') : '');
    }
  return { ...costs, ways };
}

// Only the math sheet shows how you get there and what is extra (WAY_WORDS, late.js), and notes for
// whoever edits the file stay here, so the first visit carries just the numbers.
const wayWords = {};
function withoutWords({ hopAbout, drive, cities: list, ...costs }) {
  const { about, from, ...car } = drive,
    slim = {};
  for (const [id, { via = '', note = '', ...k }] of Object.entries(list)) {
    if (via || note) wayWords[id] = note ? [via, note] : [via];
    slim[id] = k;
  }
  return { ...costs, drive: car, cities: slim };
}

const parts = {
  cities,
  photos,
  art,
  gallery,
  popularity: await readJson('data/popularity.json'),
  countryArrivals: await readJson('data/country-arrivals.json'),
  feel: moodData.tags,
  costs: withoutWords(
    withWays(
      withRides(
        withZones(withFx(await readJson('data/costs.json'), await readJson('data/fx.json'))),
      ),
    ),
  ),
  world: await readJson('data/world.geojson'),
  stories: await readJson('data/stories.json'),
  social: await readJson('data/social.json'),
  // The accounts project's public address and key, or {} while accounts are off.
  backend: await readJson('data/backend.json'),
  retrieved: meta.retrieved,
  version: meta.version,
};
const DATA = Object.fromEntries(meta.keyOrder.map((k) => [k, parts[k]]));
if (detail) Object.assign(DATA, { detail, galleryN });
// Hosted build: the world outline is only for maps, so it is its own file, fetched after the app opens.
let worldFile = null;
if (!single) {
  const text = JSON.stringify(DATA.world);
  worldFile = [`world.${hash(text)}.json`, text];
  delete DATA.world;
  DATA.worldFile = worldFile[0];
}
// Hosted build: words the home page never shows (place and city summaries, dishes, diet notes,
// areas, local names, links between cities, photo descriptions, gallery counts) go in a second
// file. The app fetches it as soon as it starts, so the first screen waits on less; every other
// page waits for it (src/app/01-core.js loadMore, src/app/10-router.js).
const MORE_CITY = ['summary', 'connections', 'dayClusters', 'events', 'local', 'wikidata'];
const MORE_ITEM = [
  'summary',
  'mustOrder',
  'dietary',
  'area',
  'local',
  'wikidata',
  'bestTime',
  'seasonal',
  'roof',
  'when',
  'crowd',
  'hoursIn',
  'legs',
  'step',
  'chair',
  'reach',
  'road',
  'fw',
];
// Keep in step with MOOD_WORDS in src/choose.js.
const MOOD_WORDS = {
  beach: /beach|island|snorkel|lagoon|reef|surf/g,
  quiet: /quiet|calm|slow|village|unhurried|peaceful/g,
};
let moreFile = null,
  placesFile = null;
if (!single) {
  const more = { c: {}, i: {}, p: {}, s: {}, g: DATA.galleryN };
  const take = (o, keys) => {
    const out = {};
    for (const k of keys) if (k in o) ((out[k] = o[k]), delete o[k]);
    return out;
  };
  const cityIds = new Set(cities.map((c) => c.id));
  for (const c of cities) {
    // The home page's mood pictures rank cities partly by words in their summaries, so those
    // counts stay up front (same patterns as moodScores in src/choose.js).
    const text = [c.tagline, c.summary, ...c.items.map((p) => p.name + ' ' + p.summary)]
      .join(' ')
      .toLowerCase();
    c.mw = [MOOD_WORDS.beach, MOOD_WORDS.quiet].map((re) => (text.match(re) || []).length);
    more.c[c.id] = take(c, MORE_CITY);
    // Shopping (60 cities, ~26 kB gzipped) shows only on city pages and Saved: up front each
    // spot keeps its id and name (saved shops, the save button), the rest arrives with this file.
    if (c.shopping) {
      const { spots = [], ...rest } = c.shopping;
      more.s[c.id] = { ...rest, spots: spots.map(({ id, name, ...x }) => x) };
      c.shopping = { spots: spots.map(({ id, name }) => ({ id, name })) };
    }
    for (const it of c.items) {
      // A place in the sample stories or feed keeps its area and local name up front, so a story
      // link opens without the rest.
      const x = take(
        it,
        pinned.includes('"' + it.id + '"')
          ? MORE_ITEM.filter((k) => k !== 'area' && k !== 'local')
          : MORE_ITEM,
      );
      if (Object.keys(x).length) more.i[it.id] = x;
    }
  }
  // City covers keep their alt text and title up front (city cards are on the home page). A place
  // photo reads "Place, City" until its own alt text arrives (src/app/01-core.js).
  for (const [id, p] of Object.entries(photos)) {
    if (cityIds.has(id)) continue;
    const x = take(
      p,
      pinned.includes('"' + id + '"') ? ['alt', 'contextNote'] : ['alt', 'title', 'contextNote'],
    );
    if (Object.keys(x).length) more.p[id] = x;
  }
  // The places themselves, with their photos, are most of the data, and a first visit draws home or
  // one city without the others'. They go in a script of their own (loadPlaces in 01-core.js);
  // each city's details carry its own share (b). Up front stay the cities, the photos of the feel
  // paths (src/ideas.js), and the counts and dishes behind the mood pictures (src/choose.js).
  const typesOf = (p) =>
      p.experienceTypes?.length
        ? p.experienceTypes
        : [p.kind === 'eat' ? 'Food' : p.kind === 'shop' ? 'Shopping' : 'History'],
    placeOf = Object.fromEntries(
      cities.flatMap((c) => c.items.map((p) => [p.id, `${p.name}, ${c.name}`])),
    ),
    places = { i: {}, p: {}, f: '', g: DATA.gallery },
    front = {};
  DATA.gallery = {};
  for (const c of cities) {
    const see = c.items.filter((p) => p.kind === 'see'),
      eat = c.items.filter((p) => p.kind === 'eat'),
      are = (types) => see.filter((p) => typesOf(p).some((t) => types.includes(t))).length;
    c.mc = [
      eat.length + 2 * eat.filter((p) => p.michelin).length,
      see.length,
      are(['Nature', 'Adventure']),
      are(['History', 'Architecture', 'Spiritual', 'Art']),
      are(['Nature']),
    ];
    if (c.mood?.[0] === 3) c.dish = eat.find((p) => photos[p.id] && !photos[p.id].context)?.id;
    if (c.fp) c.fp = c.fp.map((k) => (k >= 0 && c.items[k] ? c.items[k].id : k));
    for (const id of [c.id, c.dish, ...(c.fp || [])]) if (photos[id]) front[id] = photos[id];
    places.i[c.id] = c.items;
    delete c.items;
  }
  // Home's way in to the sample stories shows the first one's cover.
  const cover = Object.values(DATA.stories)[0].cover;
  front[cover] = photos[cover];
  for (const [id, p] of Object.entries(photos)) {
    // The feels' own pictures ("sapporo~snow") belong to no place: they stay up front too.
    if (id.includes('~')) front[id] = p;
    if (!front[id]) places.p[id] = p;
  }
  DATA.photos = Object.fromEntries(
    Object.entries(front).map(([id, p]) => [
      id,
      placeOf[id] && !p.alt ? { ...p, alt: placeOf[id] } : p,
    ]),
  );
  // Each city's own share of those words goes in its details file too, so a link straight to a
  // city opens without waiting for every other city's (loadCity in src/app/01-core.js).
  const some = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
  for (const [id, { d, ids }] of detailOf) {
    const w = { c: some(more.c, [id]), s: some(more.s, [id]) },
      b = { i: places.i[id], p: some(photos, ids), g: some(places.g, ids) };
    for (const k of ['i', 'p', 'g']) w[k] = some(more[k], ids);
    const text = JSON.stringify({ ...d, b, w });
    detail[id] = `city/${id}.${hash(text)}.json`;
    detailFiles.push([detail[id], text]);
  }
  delete DATA.galleryN;
  const text = JSON.stringify(more);
  moreFile = [`more.${hash(text)}.json`, text];
  DATA.moreFile = moreFile[0];
  places.f = packFocus(places.p);
  const placesText = 'DATA.places=' + asScript(places) + ';';
  placesFile = [`places.${hash(placesText)}.js`, placesText];
  DATA.placesFile = placesFile[0];
}
// The few words and the cover a link to a city shows first (src/first-look.js). Named by the city
// alone: the page asks for it before it knows any file's version.
const lookFiles = single
  ? []
  : cities.map((c) => {
      const w = JSON.parse(moreFile[1]).c[c.id] || {},
        p = photos[c.id];
      return [
        c.id,
        JSON.stringify({
          name: c.name,
          at: `${c.country} · ${c.region}`,
          local: w.local,
          text: w.summary,
          photo: p?.cm
            ? `https://upload.wikimedia.org/wikipedia/commons/thumb/${p.cm[0]}/${p.cm}/960px-${p.cm.slice(p.cm.indexOf('/') + 1)}`
            : p?.data,
          focus: p?.f,
        }),
      ];
    });
// Focus points travel as one string, four base-36 digits per photo ("...." where none) in the
// order of DATA.photos: about 10 kB gzipped less than an "f" field on each photo. 01-core.js
// puts them back as p.f before anything draws.
function packFocus(set) {
  let out = '';
  for (const p of Object.values(set)) {
    out += p.f ? p.f.map((n) => Math.round(n).toString(36).padStart(2, '0')).join('') : '....';
    delete p.f;
  }
  return out;
}
DATA.photoF = packFocus(DATA.photos);
// Escape "</" so data can never close the surrounding <script> tag.
function asScript(o) {
  return JSON.stringify(o).replaceAll('</', '<\\/');
}
const dataJs = 'const DATA=' + asScript(DATA) + ';';

// The styles, in cascade order. The hosted build sends the ones with a script's name (the map library
// and the feature files, grouped as in scripts/app-files.mjs) inside that script instead of the page,
// into empty <style> tags kept at the same spots, so the order and so every rule's weight stay the
// same. A core feature's styles go with 'town' when only a city, a trip or home shows them.
const CSS_FILES = [
  ['vendor/leaflet/leaflet.css', 'late'],
  ['src/edges.css', false],
  ['src/styles.css', false],
  ['src/find.css', false],
  ['src/kit.css', 'late'],
  ['src/scenes.css', 'late'],
  ['src/story.css', 'own'],
  ['src/social.css', 'late'],
  ['src/passport.css', 'own'],
  ['src/feed.css', 'own'],
  ['src/log.css', 'late'],
  ['src/edit.css', 'own'],
  ['src/trips.css', false],
  ['src/plan.css', 'late'],
  ['src/groupease.css', 'late'],
  ['src/split.css', 'town'],
  ['src/comego.css', 'late'],
  ['src/meetup.css', 'late'],
  ['src/meetupsheet.css', 'tap'],
  ['src/tells.css', 'late'],
  ['src/motion.css', false],
  ['src/look.css', false],
  ['src/seasons.css', 'late'],
  ['src/night.css', 'late'],
  ['src/posters.css', 'late'],
  ['src/year.css', 'town'],
  ['src/pics.css', false],
  ['src/why.css', 'town'],
  ['src/ideas.css', false],
  ['src/ready.css', 'town'],
  ['src/snap.css', 'late'],
  ['src/planstart.css', 'late'],
  ['src/country.css', 'town'],
  ['src/weekend.css', 'tap'],
  ['src/kinds.css', 'tap'],
  ['src/whereto.css', 'tap'],
  ['src/bookwhen.css', 'town'],
  ['src/tripfit.css', 'town'],
  ['src/wrapup.css', 'late'],
  ['src/homenow.css', 'town'],
  ['src/again.css', 'town'],
  ['src/money.css', 'town'],
  ['src/saveup.css', 'town'],
  ['src/taste.css', 'town'],
  ['src/arrive.css', 'town'],
  ['src/around.css', 'town'],
  ['src/help.css', 'town'],
  ['src/insure.css', 'town'],
  ['src/athome.css', 'town'],
  ['src/food.css', 'town'],
  ['src/menu.css', 'tap'],
  ['src/safe.css', 'town'],
  ['src/fair.css', 'town'],
  ['src/manners.css', 'town'],
  ['src/legs.css', 'town'],
  ['src/stepfree.css', 'town'],
  ['src/chair.css', 'town'],
  ['src/high.css', 'town'],
  ['src/ride.css', 'town'],
  ['src/meds.css', 'town'],
  ['src/sleep.css', 'town'],
  ['src/room.css', 'town'],
  ['src/traps.css', 'town'],
  ['src/spots.css', 'late'],
  ['src/solo.css', 'town'],
  ['src/loo.css', 'town'],
  ['src/wash.css', 'town'],
  ['src/bugs.css', 'town'],
  ['src/air.css', 'town'],
  ['src/lgbtq.css', 'town'],
  ['src/away.css', 'town'],
  ['src/planb.css', 'town'],
  ['src/paper.css', 'late'],
  ['src/tickets.css', 'town'],
  ['src/bigview.css', 'tap'],
  ['src/keep.css', 'town'],
  ['src/advice.css', 'town'],
  ['src/journeydoors.css', 'town'],
  ['src/journey.css', 'tap'],
  ['src/dayplan.css', 'town'],
  ['src/sun.css', 'town'],
  ['src/pollen.css', 'town'],
  ['src/tummy.css', 'town'],
  ['src/drink.css', 'town'],
  ['src/smoke.css', 'town'],
  ['src/drone.css', 'town'],
  ['src/bag.css', 'town'],
  ['src/wild.css', 'town'],
  ['src/dusk.css', 'town'],
  ['src/winter.css', 'town'],
  ['src/strike.css', 'town'],
  ['src/hours.css', 'town'],
  ['src/care.css', 'town'],
  ['src/quake.css', 'town'],
  ['src/beach.css', 'town'],
  ['src/drive.css', 'town'],
  ['src/holidays.css', 'town'],
  ['src/kids.css', 'town'],
  ['src/baby.css', 'tap'],
  ['src/gentle.css', 'town'],
  ['src/entry.css', 'town'],
  ['src/busy.css', 'town'],
  ['src/connect.css', 'town'],
  ['src/wherestay.css', 'town'],
  ['src/nownear.css', 'town'],
  ['src/pack.css', 'town'],
  ['src/wx.css', 'town'],
  ['src/winroads.css', 'town'],
  ['src/jetlag.css', 'town'],
  ['src/crowd.css', 'town'],
  ['src/works.css', false],
  ['src/leave.css', 'town'],
  ['src/moveday.css', 'town'],
  ['src/boats.css', 'town'],
  ['src/fly.css', 'town'],
  ['src/delay.css', 'town'],
  ['src/saved.css', 'own'],
  ['src/torn.css', 'town'],
  ['src/compare.css', 'tap'],
  ['src/duel.css', 'tap'],
  ['src/practical.css', 'town'],
  ['src/calendar.css', 'late'],
  ['src/pasttrips.css', 'late'],
  ['src/keepsake.css', 'own'],
  ['src/faces.css', 'late'],
  ['src/moves.css', 'late'],
  ['src/postcard.css', 'own'],
  ['src/reach.css', false],
  ['src/clear.css', false],
  ['src/picked.css', false],
  ['src/desk.css', false],
  ['src/cover.css', false],
  ['src/craft.css', false],
  ['src/land.css', false],
  ['src/bigtext.css', false],
  ['src/tripcalm.css', 'town'],
  ['src/changed.css', 'town'],
  ['src/changesheet.css', 'tap'],
  ['src/safari.css', 'town'],
  ['src/ski.css', 'town'],
  ['src/skisheet.css', 'tap'],
  ['src/van.css', 'town'],
  ['src/vansheet.css', 'tap'],
  ['src/bigday.css', 'town'],
  ['src/bigsheet.css', 'tap'],
  ['src/cruise.css', 'town'],
  ['src/cruisesheet.css', 'tap'],
  ['src/workdays.css', 'tap'],
  ['src/medsheet.css', 'tap'],
  ['src/papersheet.css', 'tap'],
  ['src/parks.css', 'town'],
  ['src/parksheet.css', 'tap'],
  ['src/hush.css', 'tap'],
  ['src/mapmade.css', 'late'],
  ['src/print-edge.css', 'own'],
  ['src/road.css', 'own'],
  ['src/finish.css', 'town'],
  ['src/film.css', 'tap'],
  ['src/pick.css', 'tap'],
  ['src/tablet.css', 'late'],
  ['src/theme.css', false],
];
const cssParts = await Promise.all(CSS_FILES.map(async ([f, late]) => [await read(f), late]));
// Runs of early or late files: early runs go in the page, late runs leave an empty marked tag.
const cssRuns = [];
for (const [t, late] of cssParts) {
  const run = cssRuns.at(-1);
  if (run && run.late === (!single && late)) run.text += '\n' + t;
  else cssRuns.push({ late: !single && late, text: t });
}
for (const run of cssRuns) run.text = await squeezeCss(run.text);
// The heading font (fonts/, Familjen Grotesk, SIL Open Font License), cut by alphabet so a page
// only fetches what its names need: plain Latin is 12 kB, the accents come when a name has them.
const FONT_CUTS = [
  [
    'vietnamese',
    'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB',
  ],
  [
    'latin-ext',
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  ],
  [
    'latin',
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  ],
];
const fontFiles = FONT_CUTS.map(([cut]) => `fonts/familjen-${cut}.woff2`);
const fontCss = (
  await Promise.all(
    FONT_CUTS.map(async ([, range], i) => {
      const src = single
        ? `data:font/woff2;base64,${(await readFile(path.join(root, fontFiles[i]))).toString('base64')}`
        : fontFiles[i];
      // One weight is drawn, and it answers for all of them, so a browser never fakes a bolder one.
      // Its line is set as tall as the serif's before it, which every heading's spacing was tuned to.
      return `@font-face{font-family:'Familjen Grotesk';font-weight:100 900;font-display:swap;ascent-override:92%;descent-override:22%;line-gap-override:0%;src:url(${src}) format('woff2');unicode-range:${range}}`;
    }),
  )
).join('');
// The arrows and star set among words (scripts/marks-font.py): a kilobyte, so it rides in the page.
const marksCss = `@font-face{font-family:'Tandem Marks';src:url(data:font/woff2;base64,${(await readFile(path.join(root, 'fonts/tandem-marks.woff2'))).toString('base64')}) format('woff2');unicode-range:U+2190-2193,U+2197,U+21C4,U+2605}`;
const cssHtml =
  `<style>${fontCss}${marksCss}</style>` +
  cssRuns
    .map((r, i) => {
      if (r.late) return `<style data-late="${r.late}"></style>`;
      // The photo, the font and the scripts are asked for partway through the styles. Asked for
      // first, they shared the line with the page itself and held back the first picture; asked
      // for last, the line stood idle while the requests travelled.
      const first = i === cssRuns.findIndex((x) => !x.late);
      return `<style>${r.text}</style>${first ? '<!-- build:preload -->' : ''}`;
    })
    .join('');
// The app's own files are joined, in the order scripts/app-files.mjs gives, into one script.
// The skyline, the year under it and the trip posters are drawn only on some pages, so the hosted build serves it as its own
// file (named in SKY_FILE) that the first city page fetches; the single file keeps it inline.
const SKY_SRC = [
  'src/seasons.js',
  'src/skyline.js',
  'src/year.js',
  'src/poster.js',
  'src/sights.js',
];
const skyJs = await squeezeJs((await Promise.all(SKY_SRC.map(read))).join('\n'));
// The landmark each city is known by, for the map (src/mapmade.js): fetched the first time someone
// zooms in on part of the world.
const markOf = {};
for (const [id, sky] of Object.entries(skylines)) {
  const lead = (sky.m || []).find(([k]) => landmarks[k]);
  if (lead) markOf[id] = landmarks[lead[0]];
}
const marksJson = JSON.stringify(markOf),
  marksFile = single ? '' : `marks.${hash(marksJson)}.json`;
const skyFile = single ? '' : `sky.${hash(skyJs)}.js`;
// The picture and the book of a finished trip, the postcard from today and the reader of a pasted
// booking, in one file fetched when one is asked for (keepsakeLoad in src/wrapup.js).
const KEEP_SRC = ['src/keepsake.js', 'src/postcard.js', 'src/bookread.js'];
const keepJs = await squeezeJs((await Promise.all(KEEP_SRC.map(read))).join('\n'));
const keepFile = single ? '' : `keepsake.${hash(keepJs)}.js`;
// Leaflet, the map library, is only for map pages: the hosted build serves it as its own file
// (LEAFLET_FILE) that the app fetches just after the home page draws.
const leafletJs = await read('vendor/leaflet/leaflet.js');
const leafletFile = single ? '' : `leaflet.${hash(leafletJs)}.js`;
// Tables only the late feature files read. The hosted build puts them at the top of their script,
// so the first visit does not download them; the single file keeps them in the one script.
const lateConsts = {
  late: [
    // What each country's pattern is drawn from, for its own page (src/country.js) and its page in
    // the passport (src/passport.js), whose stamps take the pattern's inks.
    `const LAND_FROM = ${JSON.stringify(Object.fromEntries(Object.entries(lands).map(([n, p]) => [n, p.from])))};`,
    `const LAND_INK = ${JSON.stringify(Object.fromEntries(Object.entries(lands).map(([n, p]) => [n, p.inks])))};`,
    `const WEEKEND = ${JSON.stringify(Object.fromEntries(DATA.costs.origins.map((o) => [o.id, weekendOf(o)])))};`,
    // Sleep well (src/sleep.js): air con, the dawn call, late streets, city sounds, sources.
    `const SLEEP = ${JSON.stringify({ ...sleep, about: undefined })};`,
    // Checking in (src/room.js): usual hours, city taxes, what is normal in rooms, finding the door.
    `const ROOM = ${JSON.stringify({ ...room, about: undefined })};`,
  ],
  town: [
    `const WAY_WORDS = ${JSON.stringify(wayWords)};`,
    // Rail cards and station help for older travellers (src/senior.js).
    `const SENIOR = ${JSON.stringify({ checked: senior.checked, fares: senior.fares, help: senior.help, parks: senior.parks })};`,
    // Who pays the child price on the way around, with teenagers (src/teens.js).
    `const TEEN = ${JSON.stringify({ checked: teen.checked, rides: teen.rides, trains: teen.trains })};`,
    // Trains and flying with a wheelchair (src/chair.js).
    `const CHAIR = ${JSON.stringify({ checked: chair.checked, trains: chair.trains, air: chair.air })};`,
    // Usual daytime highs, a letter a month (code minus 65 is °C), for "Somewhere warm"
    // (src/choose.js): a city's full climate arrives only with the city.
    `const WARM_HI = ${JSON.stringify(
      Object.fromEntries(
        Object.entries(climate).map(([id, w]) => [
          id,
          String.fromCharCode(...w.hi.map((t) => 65 + Math.max(-20, Math.round(t)))),
        ]),
      ),
    )};`,
    // Countries Canada advises against (level 3 or 4), so no plan is offered (src/country.js).
    `const ADVISED = ${JSON.stringify(
      Object.fromEntries(
        Object.entries(guide.countries)
          .filter(([, k]) => k.advisory?.[0] >= 3)
          .map(([n, k]) => [n, k.advisory[0]]),
      ),
    )};`,
    // Countries a Canadian passport enters without a visa, for "no visa" (src/wishes.js).
    `const EASY_ENTRY = ${JSON.stringify(
      Object.entries(entry.countries)
        .filter(([, k]) => k.need === 'free')
        .map(([n]) => n),
    )};`,
    // Which cities have a Where to stay card, known before their details load (the trip's list).
    `const STAY_CITIES = new Set(${JSON.stringify(Object.keys(stayAreas.cities))});`,
    // Up high (src/high.js): a lower place to sleep first, and the advice pages behind the card.
    `const HEIGHT_LOWER = ${JSON.stringify(height.lower || {})};`,
    `const HEIGHT_SRC = ${JSON.stringify(height.sources || [])};`,
    // Ride easy (src/ride.js): the advice pages behind the sheet.
    `const RIDE_SRC = ${JSON.stringify(ride.sources || [])};`,
    // Medicines across borders (src/meds.js): each level per kind, the strict countries, sources.
    `const MEDS = ${JSON.stringify(meds)};`,
    // Clean clothes (src/wash.js): how washing works per country, for the card and the wash days.
    `const WASH = ${JSON.stringify({ ...wash, about: undefined })};`,
    // Bites and bugs (src/bugs.js): mosquitoes, malaria, ticks, rabies per country.
    `const BUGS = ${JSON.stringify({ ...bugs, about: undefined })};`,
    // Hazy air (src/air.js): smoke, smog and dust seasons by city.
    `const AIR = ${JSON.stringify({ ...air, about: undefined })};`,
    // LGBTQ+ travellers (src/lgbtq.js): how open each country is, city scenes, sources.
    `const LGBTQ = ${JSON.stringify({ ...lgbtq, about: undefined })};`,
    // A drink here (src/drink.js): alcohol age, where, the street, buying it, per country.
    `const DRINK = ${JSON.stringify({ ...drink, about: undefined })};`,
    // Smoking and vapes (src/smoke.js): vape bans and smoking spots, where there is something to know.
    `const SMOKE = ${JSON.stringify({ ...smoke, about: undefined })};`,
    // Flying a drone (src/drone.js): customs, permits and sign-ups, per country.
    `const DRONE = ${JSON.stringify({ ...drone, about: undefined })};`,
    // Food in your bag (src/bag.js): meat, cheese, fruit and declaring at strict borders.
    `const BAG = ${JSON.stringify({ ...bag, about: undefined })};`,
    // Animals around (src/wild.js): animals you'll meet per city, the distance to keep.
    `const WILD = ${JSON.stringify({ ...wild, about: undefined })};`,
    // If there's a strike (src/strike.js): how often, what still runs, where it's listed.
    `const STRIKE = ${JSON.stringify({ ...strike, about: undefined })};`,
    // When things open (src/hours.js): meal and shop hours per country.
    `const HOURS = ${JSON.stringify({ ...hours, about: undefined })};`,
    // Pharmacy and doctor (src/care.js): the sign, the pharmacist, late, a doctor, per country.
    `const CARE = ${JSON.stringify({ ...care, about: undefined })};`,
    // Hay fever (src/pollen.js): pollen seasons by country and city.
    `const POLLEN = ${JSON.stringify({ ...pollen, about: undefined })};`,
    // If the ground shakes (src/quake.js): quake countries, coast, volcanoes, phone alerts.
    `const QUAKE = ${JSON.stringify({ ...quake, about: undefined })};`,
    // At the beach (src/beach.js): flags, lifeguards, notes and sunscreen rules.
    `const BEACH = ${JSON.stringify({ ...beach, about: undefined })};`,
  ],
  own: [],
  tap: [],
};
// Hosted build: the feature files the home page does not use are scripts of their own, loaded with
// the rest of the data (scripts/app-files.mjs says which files, scripts/code-place.mjs which piece of
// a file goes in which script). Until one runs, each of its functions that another script uses is a
// stand-in that does nothing, and once it has run, the stand-in passes calls on to the real one (a
// function kept from earlier, such as an event handler, still reaches it). Each page waits for the
// scripts it draws with, so the stand-ins only ever meet calls like "leave this page".
const { code: lateCode = {}, standIns = [] } = single
  ? {}
  : placeCode(
      await Promise.all(SCRIPT_FILES.map(async (f) => ({ f, text: await read(f) }))),
      lateConsts,
    );
const lateScript = async (group) => {
  if (single) return ['', ''];
  const css = cssRuns.filter((r) => r.late === group).map((r) => r.text),
    js = await squeezeJs(
      'void 0;\n' +
        // Its styles first, so nothing this file draws is ever seen without them.
        `document.querySelectorAll('style[data-late="${group}"]').forEach((s, i) => (s.textContent = ${JSON.stringify(css)}[i]));\n` +
        lateCode[group],
    );
  return [`${group}.${hash(js)}.js`, js];
};
const lateScripts = await Promise.all([
  lateScript('late'),
  lateScript('town'),
  lateScript('city'),
  lateScript('trip'),
  lateScript('own'),
  lateScript('tap'),
  lateScript('act'),
]);
const [lateFile, townFile, cityFile, tripFile, ownFile, tapFile, actFile] = lateScripts.map(
  ([name]) => name,
);
const lateStubs = single
  ? ''
  : 'function lateStub(name) {\n  const stub = function (...a) {\n    const f = window[name];\n    if (f !== stub) return f.apply(this, a);\n  };\n  return stub;\n}\n' +
    `for (const n of ${JSON.stringify(standIns.join(' '))}.split(' ')) window[n] = lateStub(n);`;
const js = [
  leafletJs,
  dataJs,
  `const SKY_FILE = ${JSON.stringify(skyFile)};`,
  `const MARKS_FILE = ${single ? marksJson : JSON.stringify(marksFile)};`,
  `const KEEP_FILE = ${JSON.stringify(keepFile)};`,
  `const LEAFLET_FILE = ${JSON.stringify(leafletFile)};`,
  `const LATE_FILE = ${JSON.stringify(lateFile)};`,
  `const TOWN_FILE = ${JSON.stringify(townFile)};`,
  `const CITY_FILE = ${JSON.stringify(cityFile)};`,
  `const TRIP_FILE = ${JSON.stringify(tripFile)};`,
  `const ACT_FILE = ${JSON.stringify(actFile)};`,
  `const OWN_FILE = ${JSON.stringify(ownFile)};`,
  `const TAP_FILE = ${JSON.stringify(tapFile)};`,
  `const LAND = ${JSON.stringify(LAND)};`,
  // Single file: the late files' tables live with the rest (hosted: at the top of their script).
  ...(single ? Object.values(lateConsts).flat() : []),
  lateStubs,
  ...(await Promise.all(
    FEATURE_FILES.filter(
      (f) => single || (!SKY_SRC.includes(f) && !KEEP_SRC.includes(f) && !LATE_FILES.includes(f)),
    ).map(read),
  )),
  // The numbered parts are joined end to end, so they read exactly as one file.
  (await Promise.all(APP_FILES.map(read))).join(''),
];
let html = await read('src/index.html');
// What a link shows before the app arrives (src/first-look.js), run in the page's head.
const firstLook = (await squeezeJs(await read('src/first-look.js')))
  .trim()
  .replace('__COVER__', () => photos.kyoto.data)
  .replace('__PLACES__', () => placesFile?.[0] || '');
html = html.replace('<!-- build:css -->', () => cssHtml);
// The tab bar's icons are drawn into the page, so they show before the script does (it draws them
// again, with everything else's, in iconFill).
const { ICONS, scene } = new Function(
  (await read('src/app/00-icons.js')) + ';return { ICONS, scene };',
)();
html = html.replace(/(<svg class="icon" data-icon="(\w+)"[^>]*>)\s*<\/svg/g, (_, open, k) => {
  const v = ICONS[k],
    lane = (cls, d) => (d ? `<path class="${cls}" pathLength="1" d="${d}"/>` : ''),
    cut = `<mask id="nav-${k}" maskUnits="userSpaceOnUse" x="-2" y="-2" width="28" height="28"><rect x="-2" y="-2" width="28" height="28" fill="#fff"/><path d="${(v.d || '') + (v.a || '')}" fill="none" stroke="#000" stroke-width="1.1" stroke-linejoin="round"/></mask>`;
  return `${open}${cut}<g mask="url(#nav-${k})">${lane('ln', v.d)}${lane('la', v.a)}</g>${lane('ln', v.n)}${v.m ? `<path class="lm" d="${v.m}"/>` : ''}${v.f ? `<path class="lf" d="${v.f}"/>` : ''}</svg`;
});
// The hosted build links the PNG icons and the web app manifest; the single file keeps only the inline SVG favicon.
html = html.replace(
  '<!-- build:icons -->',
  single
    ? ''
    : '<link rel="apple-touch-icon" href="images/brand/apple-touch-icon.png" /><link rel="manifest" href="manifest.webmanifest" />' +
        previewTags(HOME) +
        openTags(),
);
// Hosted build: a small HTML shell that paints at once, with the data and the app code in
// their own cacheable files. The single-file build keeps everything inline.
const files = single
  ? []
  : [
      [`data.${hash(dataJs)}.js`, dataJs],
      [`app.${hash(js.filter((x) => x !== dataJs).join('\n'))}.js`, null],
    ];
if (single) {
  html = html.replace('<!-- build:js -->', () => js.map((s) => `<script>${s}</script>`).join(''));
  html = html.replace('<!-- build:boot -->', '').replace('<!-- build:preload -->', '');
} else {
  files[1][1] = await squeezeJs(js.slice(2).join('\n;\n'));
  files[1][0] = `app.${hash(files[1][1])}.js`;
  // Between the cities and the app: the places, where they are due first (src/first-look.js).
  const defer = (name) => `<script defer src="${name}"></script>`;
  html = html.replace(
    '<!-- build:js -->',
    () =>
      defer(files[0][0]) +
      `<script>placesFirst&&document.write('${defer(placesFile[0]).replace('</', '<\\/')}')</script>` +
      defer(files[1][0]),
  );
  html = html.replace(
    '<!-- build:preload -->',
    () =>
      `<script>${firstLook}</script>` +
      `<link rel="preload" as="font" type="font/woff2" crossorigin href="${fontFiles.at(-1)}" />` +
      files.map(([name]) => `<link rel="preload" as="script" href="${name}" />`).join(''),
  );
  // What a first-time visitor sees while the data arrives: the real home headline and photo.
  html = html.replace(
    '<!-- build:boot -->',
    () =>
      `<div class="wrap home" id="boot"><div class="home-cover"><section class="home-hero"><img class="photo" data-src="${photos.kyoto.data}" alt="" /><div class="home-hero-copy"><h1>Where to next?</h1></div></section><section class="doors"><div class="door skeleton"></div></section></div></div><script>firstLook();</script>`,
  );
}

// The hosted page's security policy: scripts only from this site plus the page's own two short
// inline scripts (by hash), so text that slips into the page can never run as code. Photos and
// map tiles come from other https sites; styles stay inline-friendly for the map library.
const backendOrigin = (() => {
  try {
    const o = parts.backend.url ? new URL(parts.backend.url).origin : '';
    return /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o) ? o : '';
  } catch {
    return '';
  }
})();
if (!single) {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
  );
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${inline.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    // The accounts project is named too, so a local one on plain http works in tests.
    `connect-src 'self' https:${backendOrigin ? ' ' + backendOrigin : ''}`,
    "font-src 'self' data:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  html = html.replace(
    '<meta charset="UTF-8" />',
    () =>
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
  );
}

const dist = path.join(root, 'dist');
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
if (single) {
  await writeFile(path.join(dist, 'tandem-roads.html'), html);
} else {
  await writeFile(path.join(dist, 'index.html'), html);
  for (const [name, text] of files) await writeFile(path.join(dist, name), text);
  await writeFile(path.join(dist, skyFile), skyJs);
  await writeFile(path.join(dist, marksFile), marksJson);
  await writeFile(path.join(dist, keepFile), keepJs);
  await writeFile(path.join(dist, worldFile[0]), worldFile[1]);
  await writeFile(path.join(dist, moreFile[0]), moreFile[1]);
  await writeFile(path.join(dist, placesFile[0]), placesFile[1]);
  await writeFile(path.join(dist, leafletFile), leafletJs);
  for (const [name, text] of lateScripts) await writeFile(path.join(dist, name), text);
  await mkdir(path.join(dist, 'city'));
  for (const [name, text] of detailFiles) await writeFile(path.join(dist, name), text);
  await mkdir(path.join(dist, 'look'));
  for (const [id, text] of lookFiles) await writeFile(path.join(dist, `look/${id}.json`), text);
  await mkdir(path.join(dist, landDir), { recursive: true });
  for (const p of Object.values(lands))
    await writeFile(path.join(dist, landDir, p.slug + '.svg'), p.svg);
  await cp(path.join(root, 'images'), path.join(dist, 'images'), { recursive: true });
  await cp(path.join(root, 'fonts'), path.join(dist, 'fonts'), { recursive: true });
  // The small pages links go by, so each shows its own picture in a chat, and the page for an
  // address that is not there.
  for (const l of LINKS) {
    await mkdir(path.join(dist, l.at), { recursive: true });
    await writeFile(path.join(dist, l.at, 'index.html'), linkPage(l));
  }
  await writeFile(path.join(dist, '404.html'), await lostPage(scene, fontFiles.at(-1)));
  if (smallFiles.length) {
    await mkdir(path.join(dist, 'images/photos/s'));
    for (const f of new Set(smallFiles))
      await cp(path.join(SMALL_DIR, f), path.join(dist, 'images/photos/s', f));
  }
  if (tinyFiles.length) {
    await mkdir(path.join(dist, 'images/photos/t'));
    for (const f of new Set(tinyFiles))
      await cp(path.join(SMALL_DIR, 't', f), path.join(dist, 'images/photos/t', f));
  }
  await cp(path.join(root, 'src/manifest.webmanifest'), path.join(dist, 'manifest.webmanifest'));
  // The offline helper: told this version's name and the files the page needs to open at all.
  const core = [
    './',
    'index.html',
    ...files.map(([name]) => name),
    worldFile[0],
    moreFile[0],
    placesFile[0],
    leafletFile,
    lateFile,
    townFile,
    cityFile,
    tripFile,
    actFile,
    ownFile,
    tapFile,
    skyFile,
    keepFile,
    'manifest.webmanifest',
    photos.kyoto.data,
    ...fontFiles,
    ...['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png'].map(
      (f) => 'images/brand/' + f,
    ),
  ];
  await writeFile(
    path.join(dist, 'sw.js'),
    (await read('src/sw.js'))
      .replace("'__VERSION__'", () => JSON.stringify(hash(html)))
      .replace('__CORE__', () => JSON.stringify(core)),
  );
}
console.log(
  `Built ${single ? 'dist/tandem-roads.html' : 'dist/index.html'} (${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB HTML)`,
);
