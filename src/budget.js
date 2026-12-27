'use strict';
// Budget finder: "where can my budget take me?" from a home city, a total budget and a trip
// length. Everything here is a rough planning estimate baked into data/costs.json, never a
// live quote. Loaded before the files in src/app/, so top-level code may only touch DATA; everything else
// runs later, once src/app/ has defined S, C, CITIES and the helpers.
const COSTS = DATA.costs || { fx: { USD: 1 }, origins: [], cities: {} },
  ORIGINS = COSTS.origins,
  ORIGIN = Object.fromEntries(ORIGINS.map((o) => [o.id, o])),
  BUDGET_DAYS = [3, 5, 7, 10, 14],
  BUDGET_CURRENCIES = [...new Set(['USD', ...ORIGINS.map((o) => o.currency)])];

function defaultBudget() {
  return {
    amount: 0,
    currency: '',
    origin: '',
    days: 7,
    people: 1,
    style: 'thrifty',
    month: 0,
    warm: false,
    cool: false,
    area: '',
    ideas: [],
  };
}
function cleanBudget(b) {
  const d = defaultBudget();
  if (!b || typeof b !== 'object') return d;
  const amount = Number(b.amount);
  d.amount = Number.isFinite(amount) ? Math.min(1e10, Math.max(0, Math.round(amount))) : 0;
  d.currency = BUDGET_CURRENCIES.includes(b.currency) ? b.currency : '';
  d.origin = Object.hasOwn(ORIGIN, b.origin) ? b.origin : '';
  d.days = Math.min(30, Math.max(1, Math.round(Number(b.days) || 7)));
  d.people = Math.min(12, Math.max(1, Math.round(Number(b.people) || 1)));
  // 'hostel' is thrifty with a bed in a shared room, for one person.
  d.style = ['comfort', 'hostel'].includes(b.style) ? b.style : 'thrifty';
  const m = Math.round(Number(b.month));
  d.month = m >= 1 && m <= 12 ? m : 0;
  d.warm = b.warm === true;
  d.cool = b.cool === true && !d.warm;
  // Names the late files know (src/wishes.js); anything else is dropped where they are read.
  d.area = typeof b.area === 'string' ? b.area.slice(0, 40) : '';
  d.ideas = Array.isArray(b.ideas)
    ? b.ideas.filter((x) => typeof x === 'string' && /^[a-z-]{2,20}$/.test(x)).slice(0, 2)
    : [];
  return d;
}
// What you put aside for the trip (src/saveup.js): how much, in which money, how often, the last
// time, a total of your own, whether it is for everyone, and the last day of the trip it is for.
function defaultSaveup() {
  return { have: 0, cur: '', by: 'month', last: '', goal: 0, all: false, end: '' };
}
function cleanSaveup(p) {
  const d = defaultSaveup();
  if (!p || typeof p !== 'object') return d;
  const amount = (x) => Math.min(1e10, Math.max(0, Math.round(Number(x)) || 0));
  d.have = amount(p.have);
  d.goal = amount(p.goal);
  d.cur = BUDGET_CURRENCIES.includes(p.cur) ? p.cur : '';
  d.by = ['week', 'two', 'month'].includes(p.by) ? p.by : 'month';
  d.last = validDate(p.last) ? p.last : '';
  d.all = p.all === true;
  d.end = validDate(p.end) ? p.end : '';
  return d;
}
// A first guess at the home city from the browser's time zone, so most people never touch it.
function guessOrigin() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return ORIGINS.find((o) => o.tz?.includes(tz))?.id || '';
  } catch (e) {
    return '';
  }
}
const B = () => S.budget;
function budgetOrigin() {
  return ORIGIN[B().origin] || null;
}
function budgetCurrency() {
  return B().currency || budgetOrigin()?.currency || 'USD';
}
function toUSD(n, cur) {
  return n * (COSTS.fx[cur] ?? 0);
}
function fromUSD(usd, cur = budgetCurrency()) {
  return usd / (COSTS.fx[cur] || 1);
}
// How fresh the rate between two currencies is, for a line of small print. Rates refresh weekly
// (COSTS.fxAsOf, from data/fx.json); a currency no source covers keeps its fixed rate from
// costs.json (COSTS.retrieved), and then the older month is the honest date.
function fxAsOf(...curs) {
  const old = curs.filter((c) => c !== 'USD' && !COSTS.fxFrom?.[c]),
    fresh = COSTS.fxAsOf && !old.length,
    // A rate set by hand (COSTS.fxHand) has a date of its own.
    set = old.map((c) => COSTS.fxHand?.[c]?.asOf || COSTS.retrieved).sort()[0];
  const d = new Date(String(fresh ? COSTS.fxAsOf : set || COSTS.retrieved) + 'T12:00:00Z');
  if (isNaN(d)) return 'Rates are rough';
  return fresh
    ? `Rates as of ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
    : `Rate from ${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function niceRound(x) {
  const a = Math.abs(x);
  const step = a < 100 ? 5 : a < 1000 ? 10 : a < 10000 ? 50 : 10 ** (Math.floor(Math.log10(a)) - 2);
  return Math.round(x / step) * step;
}
function cash(usd, cur = budgetCurrency()) {
  const v = niceRound(fromUSD(usd, cur));
  try {
    return intlFmt('NumberFormat', 'en-US', {
      style: 'currency',
      currency: cur,
      maximumFractionDigits: 0,
    }).format(v);
  } catch (e) {
    return `${cur} ${num(v)}`;
  }
}

// ---------- Seasons ----------
// Month 1-12, or 0 for "any time" (the year-round average). Hotels swing with each city's own
// season; fares swing with the traveller's home hemisphere and, a little, the destination's.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  MONTHS_LONG = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
const budgetMonth = () => B().month || 0;
function seasonOf(c, m) {
  return m ? COSTS.seasons?.[c.id]?.[m - 1] || 'S' : '';
}
const SEASON_LABEL = { L: 'Low season', S: 'Shoulder season', H: 'High season', P: 'Peak season' };
function hotelFactor(c, m) {
  const code = COSTS.seasons?.[c.id];
  if (!m || !code) return 1;
  const f = (k) => COSTS.seasonHotel[k] ?? 1,
    mean = [...code].reduce((t, k) => t + f(k), 0) / 12;
  return f(code[m - 1]) / mean;
}
function fareFactor(o, c, m) {
  if (!m || !o) return 1;
  const curve = COSTS.fareMonths?.[o.lat < 0 ? 'south' : 'north'];
  return (curve?.[m - 1] ?? 1) * (COSTS.seasonFare?.[seasonOf(c, m)] ?? 1);
}
// The month a trip starting on this date is mostly in.
function monthOfDate(d) {
  return d ? d.getMonth() + 1 : 0;
}

// Typical round-trip economy fare per person, from a distance curve. Very short hops are
// treated as a train or bus; smaller airports add a connecting leg.
// Close enough to home to go by road or rail (COSTS.ways, made at build from the weekend data): then
// nobody books a flight. `road` is the kilometres to drive there, `sea` a car ferry or tunnel on it.
function nearHome(o, c) {
  if (!o || !c) return null;
  const km = hav(o, c),
    way = COSTS.ways?.[o.id]?.[c.id];
  // Nothing but a small plane goes there, however close it is.
  if (COSTS.cities[c.id]?.air || (km >= COSTS.groundKm && !way)) return null;
  const by = { c: 'car', C: 'car', t: 'train', f: 'ferry' }[way?.[0]] || '';
  return { km, by, road: parseInt(way?.slice(1), 10) || 0, sea: /^C|\+$/.test(way || '') };
}
// Your own car, one way, for `people` in as many cars as they need: fuel at home's pump price, and at
// the high end tolls and parking too. The same for one as for five.
const carsFor = (people) => Math.ceil(people / 5);
function driveUSD(o, road, people, sea) {
  const d = COSTS.drive,
    fuel = d.fuel[o.country] ?? 1.3;
  return d.litresPerKm.map(
    (l, i) => ((l * fuel + d.tollsPerKm[i]) * road + (sea ? d.sea[i] : 0)) * carsFor(people),
  );
}
// The round-trip fare a distance usually comes to, before seasons.
function curveUSD(km) {
  const curve = COSTS.fareCurve;
  for (let i = 0; i < curve.length; i++) {
    const [x1, y1] = curve[i];
    if (km > x1) continue;
    const [x0, y0] = curve[i - 1] || [0, curve[0][1]];
    return y0 + ((y1 - y0) * (km - x0)) / (x1 - x0 || 1);
  }
  return curve.at(-1)[1];
}
// One way by train or bus for one person, [low, high]: a few dollars to get on, then by distance.
const groundUSD = (km) => COSTS.ground.start.map((n, i) => n + COSTS.ground.km[i] * km);
// What a place far from a big airport adds on the way there and back (COSTS.hopAbout): the small
// plane past the hub, or the bus, train or boat from the nearest airport.
function lastStretch(c, km) {
  const k = COSTS.cities[c.id] || {};
  return (k.hop && (k.air || km > COSTS.hopKm) && k.hop) || k.land || null;
}
// One way between two cities of a trip, for one person. The real fare where the travel day card
// shows one (COSTS.rides, from data/moves.json), so both say the same; else by distance.
function hopUSD(a, b) {
  const night = nightRide(a, b)?.pick,
    ride = night ? night.cost && night : COSTS.rides?.[[a.id, b.id].sort().join('|')];
  if (ride) return ride.cost.map((n) => toUSD(n, ride.cur));
  const km = hav(a, b),
    ends = [a, b].map((c) => COSTS.cities[c.id] || {}),
    air = ends.some((k) => k.air);
  let r;
  if (km < COSTS.groundKm && !air) {
    r = groundUSD(km);
    // A rough road or a boat costs what it costs, however short the line on the map.
    for (const k of ends) if (k.rough) r = r.map((n, i) => Math.max(n, k.land[i] / 2));
    return r;
  }
  const lo = Math.max(COSTS.leg[0], COSTS.legShare * curveUSD(km));
  r = [lo, Math.max(COSTS.leg[1], lo * COSTS.fareHigh)];
  for (const c of [a, b]) {
    const more = lastStretch(c, km);
    // Inside one country the flight is the small plane itself, so its fare is the least it costs.
    // From abroad it comes on top, and so does a bus or boat from the airport.
    if (more)
      r = r.map((n, i) =>
        a.country === b.country && more === COSTS.cities[c.id].hop
          ? Math.max(n, more[i] / 2)
          : n + more[i] / 2,
      );
  }
  return r;
}
// You go home on the last day, so the last city takes a night fewer than its days. In the others
// you leave the morning after. `last` is false for a city with another one after it.
// A bed in a shared room instead of a room of your own.
const dormBed = (people = S.people) => B().style === 'hostel' && people === 1;
const styleWord = () =>
  B().style === 'comfort' ? 'comfortable' : dormBed() ? 'hostel beds' : 'thrifty';
const stayNights = (days, last = true) => (last ? Math.max(1, days - 1) : days);
// The way there and back, [lo, hi] a person: `ground` where nobody flies. `drive(people)` prices the
// same trip in your own car, for the whole party.
function fareUSD(o, c, m = budgetMonth()) {
  const km = hav(o, c),
    k = COSTS.cities[c.id] || {};
  const near = nearHome(o, c);
  if (near) {
    const [lo, hi] = groundUSD(km);
    return {
      lo: lo * 2,
      hi: hi * 2,
      km,
      ground: true,
      by: near.by,
      road: near.road,
      sea: near.sea,
    };
  }
  let lo = curveUSD(km);
  lo *= (k.fare || 1) * fareFactor(o, c, m);
  if (o.region === c.region && km < 4000) lo *= COSTS.sameRegionShortHaul;
  let hi = lo * COSTS.fareHigh;
  const more = lastStretch(c, km);
  if (more) {
    lo += more[0];
    hi += more[1];
  }
  return { lo, hi, km, more, hop: Boolean(more && more === k.hop) };
}
// A baby on a lap pays about a tenth of the fare on a flight abroad, nothing at home (Air Canada,
// Oct 2026), and rides free on trains: the share of a seat to add for one.
const KD_LAP = 0.1;
const kdLap = (o, c, f) =>
  S.kids === 'baby' && o && !f.by && o.country !== c.country ? KD_LAP : 0;
// That fare for the party: a car is paid once, a seat by everyone.
const wayUSD = (o, f, people) =>
  f.by === 'car'
    ? driveUSD(o, f.road, people, f.sea).map((n) => n * 2)
    : [f.lo * people, f.hi * people];
function dailyUSD(c) {
  return c.dailyBudget.map((n) => toUSD(n, c.currency));
}
// Cost of one city for the whole party, as [low, high] in USD per part. No home city, no fare.
function cityCost(
  c,
  days = B().days,
  people = S.people,
  o = budgetOrigin(),
  m = budgetMonth(),
  last = true,
  // Whoever drives there from home has a car already.
  own = o && nearHome(o, c)?.by === 'car',
  // The night before spent on a train or a boat, not in a hotel.
  aboard = false,
) {
  const base = COSTS.cities[c.id] || { hotel: [80, 160] },
    hf = hotelFactor(c, m),
    k = { ...base, hotel: base.hotel.map((n) => n * hf) },
    f = o ? fareUSD(o, c, m) : { lo: 0, hi: 0, km: 0 },
    nights = Math.max(0, stayNights(days, last) - (aboard ? 1 : 0)),
    dorm = dormBed(people) ? k.hotel[0] * COSTS.dorm.share : 0,
    rent = (k.car || S.wheels.includes(c.id)) && !own && !vnIn(c.id),
    // Rooms in Canada and the US have two big beds: a family of four shares one.
    family =
      Boolean(S.kids) &&
      S.kids !== 'baby' &&
      people > 2 &&
      /^(Canada|United States)$/.test(c.country),
    rooms = Math.ceil(people / (family ? 4 : 2)),
    cars = carsFor(people),
    d = dailyUSD(c),
    // Nights in mountain huts have their own price, dinner and breakfast in (src/walks.js).
    // On a campsite in the van (src/van.js); food is still yours to buy.
    huts =
      cmnHutCost(c, days, people, nights) ||
      czCost(c, days, people, nights) ||
      vnSite(c.id, nights, people),
    beds = nights - (huts?.n || 0),
    fed = (!huts?.van && huts?.n) || 0;
  // A safari park: the fee of that month, not the year's average, and the vehicle with its guide,
  // shared by up to six (data/safari.json).
  const park = COSTS.safari?.[c.id],
    fee = (m && park?.fee?.[m - 1]) || 0,
    drives = park ? Math.max(1, days - 1) * Math.ceil(people / 6) : 0;
  const parts = {
    travel: o ? wayUSD(o, f, people + kdLap(o, c, f)) : [0, 0],
    stay: [(dorm || k.hotel[0]) * rooms * beds, k.hotel[1] * rooms * beds].map(
      (n, i) => n + (huts?.stay[i] || 0),
    ),
    daily: d.map(
      (n, i) => (n + fee) * people * (days - fed) + (huts?.daily[i] || 0) * people * fed,
    ),
    ski: swCost(c, days, people),
    parks: fwCost(c, people),
    safari: park ? park.jeep.map((n) => n * drives) : [0, 0],
    car: rent ? [COSTS.car[0] * cars * days, COSTS.car[1] * cars * days] : [0, 0],
    pass: passUSD(parkPasses([[c.id, days]], { people, o })),
  };
  return {
    c,
    f,
    k,
    m,
    season: seasonOf(c, m),
    days,
    nights,
    people,
    rooms,
    dorm,
    huts,
    family,
    fee,
    parts,
    total: sumParts(parts),
  };
}
// Passes and skis for everyone who skis, each ski day, and the lessons of the ones who never have
// (data/ski.json). Only what a resort or a shop published counts; the ski sheet says what is missing.
function swCost(c, days, people) {
  const k = swOf(c),
    // A stop's days can count the one you arrive on, which is no ski day.
    n = k ? swNums(c, Math.min(days, S.days[c.id] || c.days)).length : 0;
  if (!n) return [0, 0];
  const { first, none } = swWho(people),
    on = people - none;
  return [0, 1].map((i) =>
    toUSD(
      ((k.pass?.[i] || 0) + (k.rent?.[i] || 0)) * on * n +
        (k.lesson ? (k.lesson[1 + i] / k.lesson[0]) * Math.min(k.lesson[0], n) * first : 0),
      c.currency,
    ),
  );
}
// Tickets for the theme parks on the days of this stop, everyone at the adult price (src/parks.js).
function fwCost(c, people) {
  return fwOn(c).reduce(
    ([a, b], p) => {
      const [lo, hi] = COSTS.parks[c.id][p.id];
      return [a + toUSD(lo * people, c.currency), b + toUSD(hi * people, c.currency)];
    },
    [0, 0],
  );
}
const fwCostWords = (c, people) =>
  `${esc(listNames(fwOn(c).map((p) => p.name)))} for ${people}, by date`;
// "4 ski days for 3 · passes, skis, lessons for 2"
function swCostWords(c, days, people) {
  const k = swOf(c),
    n = swNums(c, Math.min(days, S.days[c.id] || c.days)).length,
    { first, none } = swWho(people),
    on = people - none;
  return `${n} day${n === 1 ? '' : 's'} for ${on} · ${listNames(
    [k.pass && 'passes', k.rent && 'skis', k.lesson && first > 0 && `lessons for ${first}`].filter(
      Boolean,
    ),
  )}`;
}
// What a day costs one person that month, in the city's own money.
const dayMoney = (x) =>
  x.fee
    ? x.c.dailyBudget.map((n) => Math.round((n + fromUSD(x.fee, x.c.currency)) / 100) * 100)
    : x.c.dailyBudget;
// A stay without the way there: hotel, food and days out for the party, in USD.
function cityCostThere(
  c,
  days = B().days,
  people = S.people,
  m = budgetMonth(),
  o = budgetOrigin(),
) {
  const { parts } = cityCost(c, days, people, o, m);
  return ['stay', 'daily', 'ski', 'parks', 'safari', 'car', 'pass'].reduce(
    (n, p) => n + pick(parts[p]),
    0,
  );
}
function sumParts(parts) {
  return Object.values(parts).reduce((t, [a, b]) => [t[0] + a, t[1] + b], [0, 0]);
}
const pick = (r) => (B().style === 'comfort' ? r[1] : r[0]);
// The whole year for one city, so people can see when their money goes furthest.
function cityYear(c, days = S.days[c.id] || c.days) {
  return MONTHS.map((_, i) => ({
    m: i + 1,
    est: pick(cityCost(c, days, S.people, budgetOrigin(), i + 1).total),
  }));
}
// Every stop of the route is a drive from home, first and last in your own car: it goes the whole way.
const ownCar = (stops, o) =>
  Boolean(o) &&
  [stops[0], stops.at(-1)].every(([id]) => nearHome(o, C[id])?.by === 'car') &&
  stops.every(([id], i) => !i || canDrive(C[stops[i - 1][0]], C[id]));
const canDrive = (a, b) =>
  hav(a, b) < COSTS.groundKm * 2 && !COSTS.cities[a.id]?.air && !COSTS.cities[b.id]?.air;
// A whole route, [[city id, days], ...]: into the first city, a ride between each two, home from
// the last. Every page that prices more than one city asks here, so they all say the same.
// `month` gives the month to price each stop for.
function routeCost(
  stops,
  { people = S.people, o = budgetOrigin(), month = () => budgetMonth() } = {},
) {
  const parts = {
      travel: [0, 0],
      hops: [0, 0],
      stay: [0, 0],
      daily: [0, 0],
      ski: [0, 0],
      parks: [0, 0],
      safari: [0, 0],
      car: [0, 0],
      pass: [0, 0],
      van: [0, 0],
    },
    plus = (p, r, n = 1) => (parts[p] = [parts[p][0] + r[0] * n, parts[p][1] + r[1] * n]),
    own = ownCar(stops, o),
    // The day between two cities belongs to the one you arrive in.
    cities = stops.map(([id, days], i) =>
      cityCost(
        C[id],
        days + (i ? 1 : 0),
        people,
        o,
        month(i),
        i === stops.length - 1,
        own,
        Boolean(i && !own && nightRide(C[stops[i - 1][0]], C[id])),
      ),
    );
  if (o)
    for (const [id] of [stops[0], stops.at(-1)]) {
      const f = fareUSD(o, C[id], month(0));
      // Out by road and home by air: that car is not coming back, so it was a bus.
      plus('travel', wayUSD(o, own ? f : { ...f, by: '' }, people + kdLap(o, C[id], f)), 0.5);
    }
  stops.slice(1).forEach(([id], i) => {
    const a = C[stops[i][0]],
      b = C[id];
    // The ship is the way there; its coaches are in the cruise's own days (czCost).
    if (czHop(a, b)) return;
    if (vnBoth(a, b)) return;
    if (own) plus('hops', driveUSD(o, hav(a, b) * COSTS.drive.roadPerKm, people));
    // A rental at both ends is one car, driven between them: its days, fuel in, are already counted.
    else if (canDrive(a, b) && [a, b].every((c) => COSTS.cities[c.id]?.car)) return;
    else plus('hops', hopUSD(a, b), people);
  });
  // Back for a last night before the flight: no second ski week.
  cities.forEach((x, i) => {
    if (x.parts.ski[1] && stops.findIndex(([id]) => id === x.c.id) < i) x.parts.ski = [0, 0];
    if (x.parts.parks[1] && stops.findIndex(([id]) => id === x.c.id) < i) x.parts.parks = [0, 0];
  });
  for (const x of cities)
    for (const p of ['stay', 'daily', 'ski', 'parks', 'safari', 'car']) plus(p, x.parts[p]);
  const passes = parkPasses(stops, { people, o });
  plus('pass', passUSD(passes));
  const van = vnCost(stops, people, month);
  if (van) plus('van', van.total);
  return { van, cities, parts, own, passes, total: sumParts(parts) };
}
const passUSD = (passes) => Array(2).fill(passes.reduce((n, x) => n + toUSD(x.local, x.p.cur), 0));
// What the parks on a route charge at the gate (data/roads.json passes), a row per country, the cheaper
// of paying as you go and the year's pass: { p, parks, local, year, free, daily, yearly, away, group }.
// With kids along, two of the party are adults; the rest go in free. A baby is not counted at all.
function parkPasses(stops, { people = S.people, o = budgetOrigin(), from = S.startDate } = {}) {
  const out = [];
  for (const [country, p] of Object.entries(COSTS.passes || {})) {
    const inside = stops.filter(([id]) => p.parks[id]);
    if (!inside.length) continue;
    const parks = inside.map(([id]) => p.parks[id]),
      away = Boolean(o) && o.country !== country,
      adults = S.kids && S.kids !== 'baby' ? Math.min(people, 2) : people;
    let daily,
      yearly,
      free = false,
      group = false;
    if (p.by === 'day') {
      // Each day in a park needs one, the day you arrive too.
      const days = stops.reduce((n, [id, d], i) => n + (p.parks[id] ? d + (i ? 1 : 0) : 0), 0),
        cars = Math.ceil(people / p.seats);
      group = adults > 1;
      daily = days * Math.min(adults * p.adult, cars * p.car);
      yearly = group ? cars * p.year[1] : p.year[0]; // one pass for the car, not one each
      if (from && !away && o) {
        const trip = stops.reduce((n, [, d]) => n + d, stops.length - 1),
          end = new Date(Date.parse(from + 'T12:00:00Z') + (trip - 1) * 864e5)
            .toISOString()
            .slice(0, 10);
        free = from >= p.free.from && end <= p.free.to;
      }
    } else {
      const gates = new Map(parks.map((x) => [x[0], x])),
        cars = carsFor(people);
      daily = gates.size * p.car * cars + (away ? gates.size * p.abroad * adults : 0);
      yearly = p.year[away ? 1 : 0] * cars;
    }
    const year = yearly < daily;
    out.push({
      p,
      country,
      parks,
      daily,
      yearly,
      year,
      free,
      group,
      away: away && Boolean(p.abroad),
      local: free ? 0 : Math.min(daily, yearly),
    });
  }
  return out;
}
// A ready-made trip.
function templateCost(t, people = S.people, o = budgetOrigin()) {
  const days = t.days.reduce((a, b) => a + b, t.cities.length - 1);
  return {
    t,
    days,
    ...routeCost(
      t.cities.map((id, i) => [id, t.days[i]]),
      { people, o },
    ),
  };
}
function budgetUSD() {
  return toUSD(B().amount, budgetCurrency());
}
function fitState(est, budget = budgetUSD()) {
  if (!budget) return '';
  return est <= budget ? 'fit' : est <= budget * 1.2 ? 'stretch' : 'over';
}
function budgetReady() {
  return Boolean(budgetOrigin());
}

// ---------- Page ----------
function budStyles() {
  const b = B();
  return `<div class="chips bud-styles" role="group" aria-label="Travel style">${[
    ['thrifty', 'Thrifty'],
    ...(S.people === 1 ? [['hostel', 'Hostel bed']] : []),
    ['comfort', 'Comfortable'],
  ]
    .map(
      ([k, t]) =>
        `<button class="chip ${(b.style === 'hostel' && S.people > 1 ? 'thrifty' : b.style) === k ? 'active' : ''}" data-action="bud-style" data-id="${k}">${t}</button>`,
    )
    .join('')}</div>`;
}
function budgetForm() {
  const b = B(),
    cur = budgetCurrency();
  const byCountry = ORIGINS.reduce((m, o) => ((m[o.country] ??= []).push(o), m), {});
  return `<section class="budget-form" aria-label="Your budget"><div class="field budget-amount"><label for="bud-amount">Total budget</label><div class="money-input"><select id="bud-cur" aria-label="Currency">${BUDGET_CURRENCIES.map((c) => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}</select><input id="bud-amount" type="number" inputmode="numeric" min="0" step="100" placeholder="e.g. 2000" value="${b.amount || ''}"></div></div><div class="field"><label for="bud-origin">Leaving from</label><select id="bud-origin"><option value="">Choose the nearest city</option>${Object.entries(
    byCountry,
  )
    .map(
      ([country, list]) =>
        `<optgroup label="${esc(country)}">${list.map((o) => `<option value="${o.id}" ${o.id === b.origin ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</optgroup>`,
    )
    .join(
      '',
    )}</select></div><div class="field"><label for="bud-month">When</label><select id="bud-month"><option value="0">Any time (yearly average)</option>${MONTHS_LONG.map((m, i) => `<option value="${i + 1}" ${b.month === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></div><div class="budget-line"><div class="budget-group days-group"><span class="budget-label">Trip length</span><div class="chips" role="group" aria-label="Trip length">${BUDGET_DAYS.map((d) => `<button class="chip ${b.days === d ? 'active' : ''}" data-action="bud-days" data-id="${d}">${d} days</button>`).join('')}</div></div><div class="budget-group"><span class="budget-label">Travellers</span><div class="stepper"><button data-action="bud-people" data-dir="-1" aria-label="Fewer travellers">${icon('minus')}</button><strong id="bud-people">${S.people}</strong><button data-action="bud-people" data-dir="1" aria-label="More travellers">${icon('plus')}</button></div></div><div class="budget-group"><span class="budget-label">Style</span>${budStyles()}</div></div></section>`;
}
function budgetCard(x) {
  const c = x.c,
    est = pick(x.total),
    budget = budgetUSD(),
    st = fitState(est, budget),
    note = !budget
      ? ''
      : st === 'fit'
        ? `${cash(budget - est)} to spare`
        : `${cash(est - budget)} over`;
  const bar = ['travel', 'stay', 'daily', 'ski', 'parks', 'safari', 'car', 'pass']
    .map((p) => [p, pick(x.parts[p])])
    .filter(([, v]) => v > 0)
    .map(([p, v]) => `<i class="seg-${p}" style="flex:${v.toFixed(0)}"></i>`)
    .join('');
  return `<article class="citycard budgetcard" data-action="city" data-id="${c.id}"><div class="cityimage">${photoTag(c.id)}${cityAdd(c.id, true)}<span class="city-rankpill budget-pill ${st}">≈ ${cash(est)}</span></div><div class="citybody"><h3><button type="button" class="cardlink" aria-label="Explore ${esc(c.name)}, about ${cash(est)}">${esc(c.name)}</button></h3><span class="citycountry">${esc(c.country)}</span><div class="costbar" aria-hidden="true">${bar}</div><ul class="costlist">${costRows(x)}</ul>${note ? `<small class="fitnote ${st}">${note}</small>` : ''}<button class="inline-link mathlink" data-action="bud-math" data-id="${c.id}">See the math</button></div></article>`;
}
// How you get to a place near home, in a word or three. '' for a flight.
const groundWord = (by, ground = true) =>
  !ground ? '' : by === 'car' ? 'Drive' : by === 'ferry' ? 'Ferry' : 'Train or bus';
// The breakdown under each card, each line colour-matched to its slice of the bar.
function costRows(x) {
  const labels = {
    travel: groundWord(x.f.by, Boolean(x.f.ground)) || 'Flights',
    stay: 'Hotel',
    daily: 'Food & fun',
    ski: 'Skiing',
    parks: 'Park tickets',
    safari: 'Safari car & guide',
    car: 'Rental car',
    pass: 'Park pass',
  };
  return Object.keys(labels)
    .map((p) => [p, pick(x.parts[p])])
    .filter(([, v]) => v > 0)
    .map(([p, v]) => `<li><i class="seg-${p}"></i>${labels[p]}<b>${cash(v)}</b></li>`)
    .join('');
}
function budgetCosts() {
  return CITIES.map((c) => cityCost(c)).sort((a, b) => pick(a.total) - pick(b.total));
}
// The row on the home page once a budget is set.
function budgetHomeRow() {
  if (!budgetReady() || !B().amount) return '';
  const fits = budgetCosts()
    .filter((x) => fitState(pick(x.total)) === 'fit')
    .sort((a, b) => (cityRanking(a.c)?.rank ?? 1e4) - (cityRanking(b.c)?.rank ?? 1e4));
  return `<section class="cityrow"><div class="rowhead"><h2>Fits your ${cash(budgetUSD())} budget</h2><a href="#/budget" class="inline-link">${fits.length ? `See all ${fits.length}` : 'Adjust'} ${icon('arrow')}</a></div>${fits.length ? `<div class="hrow">${fits.slice(0, 10).map(budgetCard).join('')}</div>` : `<p class="muted">Nothing fits yet. <a href="#/budget">Adjust your budget</a>.</p>`}</section>`;
}
// On the city page, once a home city is known: the trip estimate with its parts in plain view.
function budgetPanel(c) {
  if (!B().origin) B().origin = guessOrigin();
  if (!budgetReady())
    return `<section class="citycost" data-id="${c.id}"><button class="inline-link" data-action="bud-edit">${icon('wallet')} What would a trip here cost?</button></section>`;
  // The month its skyline and the drawn year show, so the page has one price, not two.
  const m = cityMonth(c),
    x = cityCost(c, S.days[c.id] || c.days, S.people, budgetOrigin(), m),
    est = pick(x.total),
    budget = budgetUSD(),
    st = fitState(est, budget),
    bar = ['travel', 'stay', 'daily', 'ski', 'parks', 'safari', 'car', 'pass']
      .map((p) => [p, pick(x.parts[p])])
      .filter(([, v]) => v > 0)
      .map(([p, v]) => `<i class="seg-${p}" style="flex:${v.toFixed(0)}"></i>`)
      .join('');
  return `<section class="citycost" data-id="${c.id}" aria-label="Trip cost estimate"><div class="citycost-head"><div><h3>Trip from ${esc(budgetOrigin().name)}${m ? ` in ${MONTHS_LONG[m - 1]}` : ''}</h3><p><span class="stepper mini"><button data-action="bud-citydays" data-id="${c.id}" data-dir="-1" aria-label="Fewer days">${icon('minus')}</button><strong>${x.days} days</strong><button data-action="bud-citydays" data-id="${c.id}" data-dir="1" aria-label="More days">${icon('plus')}</button></span> <span class="cc-who">${S.people} traveller${S.people > 1 ? 's' : ''} · ${styleWord()} <button class="inline-link" data-action="bud-edit">Change</button></span></p></div><div class="citycost-total"><b>≈ ${cash(est)}</b>${budget ? `<small class="fitnote ${st}">${st === 'fit' ? `${cash(budget - est)} to spare` : `${cash(est - budget)} over budget`}</small>` : ''}</div></div><div class="costbar" aria-hidden="true">${bar}</div><ul class="costlist">${costRows(x)}</ul>${suCityHtml(est / S.people) || ''}<button class="inline-link mathlink" data-action="bud-math" data-id="${c.id}">See the full math ${icon('arrow')}</button>${cityPriceLinks(c, x.days)}</section>`;
}
// Rough door-to-door flying time from the home city, from the distance.
function flightHours(c, o = budgetOrigin()) {
  if (!o) return null;
  const f = fareUSD(o, c);
  if (f.ground) return { ground: true, by: f.by, label: groundWord(f.by) };
  const h = Math.round(f.km / 850 + 0.75 + (f.hop ? 3 : 0));
  return { h, label: `About ${h} h`, hop: f.hop };
}

// ---------- Real prices ----------
// Our numbers are estimates, so every estimate offers a one-tap hand-off to live search with the
// cities, dates and travellers already filled in. No API, just prefilled search links.
const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
// A start date for a price search: the trip's own date, else the 10th of the next picked month.
function searchStart(id) {
  if (S.startDate && S.trip.includes(id)) return cityArrivalDate(id);
  const m = budgetMonth();
  if (!m) return null;
  const now = new Date(),
    d = new Date(now.getFullYear(), m - 1, 10);
  // This month's 10th has gone, but not the month: two weeks from now, not next year.
  if (d < addDays(now, 14)) {
    const soon = addDays(now, 14);
    if (soon.getMonth() === m - 1) return soon;
    d.setFullYear(d.getFullYear() + 1);
  }
  return d;
}
function flightsUrl(from, to, out, back) {
  const q = `Flights from ${from} to ${to}${out ? ` on ${isoDate(out)}` : ''}${back ? ` through ${isoDate(back)}` : out ? ' one way' : ''}`;
  return 'https://www.google.com/travel/flights?q=' + encodeURIComponent(q);
}
function hotelsUrl(c, inD, outD, people = S.people) {
  const u = new URL('https://www.booking.com/searchresults.html');
  u.searchParams.set('ss', `${c.name}, ${c.country}`);
  if (inD) {
    u.searchParams.set('checkin', isoDate(inD));
    u.searchParams.set('checkout', isoDate(outD));
  }
  u.searchParams.set('group_adults', people);
  u.searchParams.set('no_rooms', Math.ceil(people / 2));
  if (dormBed(people)) u.searchParams.set('nflt', 'ht_id=203'); // hostels
  return u.href;
}
function homesUrl(c, inD, outD, people = S.people) {
  const u = new URL(
    `https://www.airbnb.com/s/${encodeURIComponent(`${c.name}, ${c.country}`.replaceAll(', ', '--').replaceAll(' ', '-'))}/homes`,
  );
  if (inD) {
    u.searchParams.set('checkin', isoDate(inD));
    u.searchParams.set('checkout', isoDate(outD));
  }
  u.searchParams.set('adults', people);
  return u.href;
}
const priceBtn = (url, label) =>
  `<a class="pricebtn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label} ${icon('external')}</a>`;
// The nights in one stop of the open trip, [check in, check out], from its first day. You arrive on
// the travel day, the evening before the city's own first day (cityArrivalDate).
function stopNights(i, start) {
  const days = S.trip.map((id) => S.days[id] || C[id].days),
    // After a night on the train you check in the morning after.
    aboard = i && nightRide(C[S.trip[i - 1]], C[S.trip[i]]) ? 1 : 0,
    before = days.slice(0, i).reduce((t, d) => t + d + 1, 0) - (i ? 1 : 0),
    inD = addDays(start, before + aboard),
    // From the day it sails, the ship is the hotel (src/cruise.js).
    sails = czOn()?.city === S.trip[i] ? czFrom() : 0;
  if (sails > 0) return [inD, addDays(inD, sails + (i ? 1 : 0) - aboard)];
  return [
    inD,
    addDays(
      inD,
      Math.max(1, stayNights(days[i] + (i ? 1 : 0), i === days.length - 1 && !tripBack()) - aboard),
    ),
  ];
}
function cityPriceLinks(c, days) {
  const o = budgetOrigin(),
    van = vnIn(c.id),
    at = S.startDate ? S.trip.indexOf(c.id) : -1,
    from = searchStart(c.id),
    // Home on the last day of the trip, which is the day the room is given back.
    [d, back] =
      at >= 0
        ? stopNights(at, searchStart(S.trip[0]))
        : from
          ? [from, addDays(from, stayNights(days))]
          : [];
  return `<div class="pricelinks"><span>Check real prices${d ? ` · ${d.getMonth() === back.getMonth() ? d.getDate() : dateGB(d, { day: 'numeric', month: 'short' })}–${dateGB(back, { day: 'numeric', month: 'short' })}` : ''}</span><div>${o && !nearHome(o, c) ? priceBtn(flightsUrl(o.name, c.name, d, back), 'Flights') : ''}${van ? priceBtn(vnParksUrl(c), 'Campsites') : priceBtn(hotelsUrl(c, d, back), dormBed() ? 'Hostels' : 'Hotels') + priceBtn(homesUrl(c, d, back), 'Homes')}</div></div>`;
}
function tripPriceLinks() {
  const o = budgetOrigin(),
    ids = S.trip;
  if (!ids.length) return '';
  const first = C[ids[0]],
    last = tripEnd(),
    start = searchStart(ids[0]),
    end = start && addDays(start, stayNights(totalDays() + transferDays())),
    // Where every flight lands the next day, the search is for the day before (src/edges.js).
    fly = start && typeof feFlyDay === 'function' && feFlyDay() ? addDays(start, -1) : start,
    flights =
      !o || (nearHome(o, first) && nearHome(o, last))
        ? ''
        : first.id === last.id
          ? priceBtn(flightsUrl(o.name, first.name, fly, end), 'Flights')
          : priceBtn(flightsUrl(o.name, first.name, fly), `Flight to ${esc(first.name)}`) +
            priceBtn(flightsUrl(last.name, o.name, end), 'Flight home');
  // The part of a long trip that is still open has no nights to look up yet.
  const stays = ids
    .slice(0, ltFirm() + 1)
    .map((id, i) => {
      const c = C[id],
        [inD, outD] = start ? stopNights(i, start) : [];
      if (vnIn(id) && !(S.van.bed && !i))
        return priceBtn(vnParksUrl(c), `Campsites in ${esc(c.name)}`);
      return priceBtn(
        hotelsUrl(c, inD, inD && vnIn(id) ? addDays(inD, 1) : outD),
        `${dormBed() ? 'Hostels' : 'Hotels'} in ${esc(c.name)}${vnIn(id) ? ', first night' : ''}`,
      );
    })
    .join('');
  return `<div class="pricelinks trip"><span>Check real prices${start ? (lmClose() && gwLand() === null ? '<small>Flights this close can cost far more than our estimate</small>' : '') : '<small>Set a start date to fill in your dates</small>'}</span><div>${flights}${ltFirm() >= LT_STOPS ? '' : stays}</div>${ltFirm() >= LT_STOPS ? `<details class="soft-fold"><summary>${dormBed() ? 'Hostels' : 'Hotels'}, city by city</summary><div class="lt-beds">${stays}</div></details>` : ''}</div>`;
}
const carWord = (people) => (carsFor(people) > 1 ? `${carsFor(people)} cars` : 'one car');
// The Trip page as a checkout: every cost of the planned trip in one currency, with one total.
// Flights go out to the first city and home from the last; transfer days sleep in the next city.
function tripCost() {
  const o = budgetOrigin(),
    n = S.people,
    style = B().style,
    ids = S.trip,
    // Back in the first city for the flight home (tripBack): one more stop, for one night.
    back = tripBack(),
    stops = [...ids, ...(back ? [back.id] : [])],
    lines = [],
    // `part` names what the money is for, for what is paid when (src/saveup.js).
    add = (part, label, sub, r, cls = '') => {
      // Work pays your share (src/busy.js): a partner along still buys a seat, but not a room.
      if (S.work.on && S.work.pays.includes(part)) {
        const left = part === 'travel' ? (n - 1) / n : 0;
        r = r.map((x) => x * left);
        sub = left ? `${sub} · work pays yours` : 'work pays';
      }
      lines.push({ part, label, sub, r, cls });
      return r;
    };
  let total = [0, 0];
  const plus = (r) => (total = [total[0] + r[0], total[1] + r[1]]);
  const route = routeCost(
    stops.map((id, i) => [id, i < ids.length ? S.days[id] || C[id].days : 1]),
    { people: n, o, month: (i) => tripMonth(ids[Math.min(i, ids.length - 1)]) },
  );
  if (o)
    plus(
      add(
        'travel',
        nearHome(o, C[ids[0]]) && nearHome(o, tripEnd()) ? 'Getting there' : 'Flights',
        ids[0] !== stops.at(-1)
          ? `${esc(o.name)} → ${esc(C[ids[0]].name)}, home from ${esc(C[ids.at(-1)].name)}`
          : `${esc(o.name)} ⇄ ${esc(C[ids[0]].name)}, ${route.own ? `${carWord(n)}, fuel and tolls` : 'round trip'}${kdLap(o, C[ids[0]], fareUSD(o, C[ids[0]])) ? ', the baby on a lap' : ''}`,
        route.parts.travel,
        'big',
      ),
    );
  const hops = stops.length - (czTo() ? 2 : 1);
  if (route.van)
    plus(
      add(
        'van',
        route.van.vans > 1 ? `${route.van.vans} camper vans` : 'Camper van',
        `${route.van.days} days, fuel and road charge${route.van.part.ferry[1] ? ', the ferry' : ''} · our estimate`,
        route.van.total,
        'big',
      ),
    );
  if (route.parts.hops[1])
    plus(
      add(
        'hops',
        'Between cities',
        `${hops} hop${hops > 1 ? 's' : ''} by ${route.own ? 'car, fuel and tolls' : 'train, bus, boat or flight'}`,
        route.parts.hops,
        'big',
      ),
    );
  if (czOn() && S.cruise.fare)
    plus(
      add(
        'cruise',
        S.cruise.ship || 'Your cruise',
        'what you paid',
        Array(2).fill(toUSD(S.cruise.fare, budgetCurrency())),
        'big',
      ),
    );
  stops.forEach((id, i) => {
    const c = C[id],
      x = route.cities[i],
      { nights } = x,
      own = Number(S.lodging[id]) || 0,
      last = i === ids.length,
      extra = last ? 0 : Number(S.extra[id]) || 0;
    lines.push({
      id,
      head: `${esc(c.name)}${last ? ' again' : ''} · ${nights} night${nights > 1 ? 's' : ''}${x.m ? ` · ${MONTHS[x.m - 1]}, ${SEASON_LABEL[x.season].toLowerCase()}` : ''}`,
    });
    const stay = own
      ? Array(2).fill(toUSD(own, c.currency) * n * (nights - (x.huts?.cz ? x.huts.n : 0)))
      : x.parts.stay;
    plus(
      add(
        'stay',
        x.huts?.van
          ? nights > x.huts.n
            ? 'Campsite and hotel'
            : 'Campsite'
          : x.huts?.cz
            ? 'Hotel and tips on board'
            : x.huts && !own
              ? 'Huts and hotel'
              : x.dorm && !own
                ? 'Hostel'
                : 'Hotel',
        own
          ? x.huts?.van
            ? 'your own amount'
            : 'your own hotel amount'
          : x.huts?.van
            ? `${x.huts.n} night${x.huts.n === 1 ? '' : 's'} with power, about ${range(COSTS.van.site, 'NZD')} for two${nights > x.huts.n ? ` · ${nights - x.huts.n} in a room` : ''}`
            : x.huts?.cz
              ? `${nights - x.huts.n} night${nights - x.huts.n === 1 ? '' : 's'} in a hotel · on board, about ${czUs() ? `US$${CZ_TIPS_US} each a night (Holland America)` : `€${CZ_TIPS} each a night (MSC)`}`
              : x.huts
                ? `${x.huts.n} nights in huts, dinner and breakfast in · ${nights - x.huts.n} in town`
                : x.dorm
                  ? `a hostel bed · about ${cash(x.dorm)} a night`
                  : `${x.rooms} ${x.family ? 'family ' : ''}room${x.rooms > 1 ? 's' : ''} · ${cash(x.k.hotel[0])}–${cash(x.k.hotel[1])} a night`,
        stay,
      ),
    );
    plus(
      add(
        'daily',
        'Food, rides & sights',
        x.huts?.cz
          ? `half a day’s spending in each port, our guess${czCoach() ? ` · the coach ${[czCoach().on && `to the ship, US$${czCoach().on} each`, czCoach().off && `from it, US$${czCoach().off} each`].filter(Boolean).join(', and ')}` : ''} · meals on board are in the fare`
          : `${range(dayMoney(x), c.currency)} a person a day${c.dayFee ? `, with ${esc(c.dayFee)}` : ''}`,
        x.parts.daily,
      ),
    );
    if (x.parts.ski[1]) plus(add('ski', 'Skiing', swCostWords(c, x.days, n), x.parts.ski));
    if (x.parts.parks[1]) plus(add('parks', 'Park tickets', fwCostWords(c, n), x.parts.parks));
    if (x.parts.safari[1])
      plus(
        add(
          'safari',
          'Safari car and guide',
          'yours for the days there · some camps include it, ask',
          x.parts.safari,
        ),
      );
    if (x.parts.car[1])
      plus(
        add(
          'car',
          'Rental car',
          `${carsFor(n) > 1 ? `${carsFor(n)} cars, ` : ''}with fuel${i ? ' and the drive here' : ''}`,
          x.parts.car,
        ),
      );
    if (extra)
      plus(
        add(
          'extra',
          'Your extras',
          'tours and other allowances you added',
          Array(2).fill(toUSD(extra, c.currency) * n),
        ),
      );
  });
  if (route.passes.length)
    plus(
      add(
        'pass',
        'Park pass',
        route.passes
          .map((x) =>
            x.free
              ? 'free on your dates'
              : `${esc(listNames(x.parks.map((k) => k[0])))}${x.year ? ', a year’s pass' : ''}`,
          )
          .join(' · '),
        route.parts.pass,
        'big',
      ),
    );
  const est = style === 'comfort' ? total[1] : total[0],
    budget = budgetUSD();
  return {
    passes: route.passes,
    o,
    n,
    style,
    lines,
    total,
    est,
    budget,
    st: fitState(est, budget),
  };
}
// The whole trip as one bar against the budget; the receipt sits beneath it.
function tripCostBar() {
  const { est, budget, st, o } = tripCost();
  // Without a home city the total has no flights in it; say so where the total is, so it is
  // not read as the whole trip.
  if (!budget)
    return `<div class="tripcost nobudget"><div class="tcb-top"><span>Estimated total</span><b>≈ ${cash(est)}</b></div><div class="tcb-foot"><p>${o ? '' : 'Flights not in yet.'}</p><button class="btn light small" data-action="bud-edit">Set a budget</button></div></div>`;
  const max = Math.max(est, budget) * 1.08,
    w = Math.round((est / max) * 100),
    mark = Math.round((budget / max) * 100);
  return `<div class="tripcost ${st}"><div class="tcb-top"><span>Estimated total</span><b>≈ ${cash(est)}</b></div><div class="tcb-track" role="img" aria-label="Estimated ${cash(est)} against a budget of ${cash(budget)}"><i style="width:${w}%"></i><em style="left:${mark}%"></em></div><div class="tcb-legend"><span class="fitnote ${st}">${st === 'fit' ? `${cash(budget - est)} under budget` : `${cash(est - budget)} over budget`}</span><span>Budget ${cash(budget)} <button class="inline-link" data-action="bud-edit">Change</button></span></div></div>`;
}
// The booked days out on the plan, by name: they are not in the total, and the dearest part of some
// trips.
function bigTours() {
  const tours = S.trip.flatMap((id) =>
    cityReady(id)
      ? citySchedule(C[id])
          .bins.flatMap((b) => b.items)
          .filter(
            (p) =>
              p.kind === 'see' &&
              p.price?.[0] > C[id].dailyBudget[0] &&
              (p.night || (p.experienceTypes || []).includes('Adventure')) &&
              !(p.excursion && S.wheels.includes(id)),
          )
      : [],
  );
  if (!tours.length) return '';
  const sum = (i) => tours.reduce((n, p) => n + toUSD(p.price[i], C[p.cityId].currency), 0);
  return ` (${esc(listNames(tours.map((p) => p.name)))}: about ${cash(sum(0))}–${cash(sum(1))} each)`;
}
function tripReceipt() {
  const { o, n, style, lines, total, est, budget, st, passes } = tripCost();
  const row = (l) =>
    l.head
      ? `<div class="rc-city">${l.head}</div>`
      : `<div class="rc-line ${l.cls}"><span>${l.label}<small>${l.sub}</small></span><b>${cash(style === 'comfort' ? l.r[1] : l.r[0])}</b></div>`;
  return `<div class="sidepanel receipt"><div class="rc-top"><h3>Trip cost</h3><button class="inline-link" data-action="bud-edit">Change</button></div><p class="rc-who">${o ? `From ${esc(o.name)} · ` : ''}${n} traveller${n > 1 ? 's' : ''} · ${styleWord()} · ${S.startDate ? 'for your dates' : budgetMonth() ? `for ${MONTHS_LONG[budgetMonth() - 1]}` : 'year-round average'}</p>${o ? '' : `<button class="btn light small" data-action="bud-edit">${icon('plane')} Add flights from your city</button>`}${ltReceipt(lines, row, (l) => l.r[style === 'comfort' ? 1 : 0])}<div class="rc-total"><span>Estimated total</span><b>≈ ${cash(est)}</b></div><p class="rc-sub">${n > 1 ? `About ${cash(est / n)} a person · ` : ''}${
    // The other end of the range, named: "range $1,550–$3,350" beside "≈ $1,550" read as if
    // the estimate could triple. It is the same trip with comfortable stays (or thrifty ones).
    style === 'comfort'
      ? `Thrifty: about ${cash(total[0])}`
      : `Comfortable: about ${cash(total[1])}`
  }</p>${budget ? `<p class="rc-fit fitnote ${st}">${st === 'fit' ? `${cash(budget - est)} under your ${cash(budget)} budget` : `${cash(est - budget)} over your ${cash(budget)} budget`}</p>` : ''}<p class="rc-note">Rough averages, not live prices. Not included: ${o ? '' : 'flights there and back, '}shopping, big tours${bigTours()}, ${S.trip.some((id) => C[id]?.dayFee) ? 'other park fees' : passes.length ? 'park shuttles' : 'park fees'}, insurance. <button class="inline-link" data-action="bud-method">How we estimate</button></p>${tripPriceLinks()}</div>`;
}
// Which month a city in the planned trip is priced for: its arrival month once the trip has a
// start date, otherwise the month picked in the budget settings (or the yearly average).
function tripMonth(id) {
  return S.startDate ? monthOfDate(cityArrivalDate(id)) : budgetMonth();
}

// One "when" for the whole app: the Explore month picker, budget settings and every estimate.
function setMonth(m) {
  B().month = m >= 1 && m <= 12 ? m : 0;
  // Only a month picked on the city's page moves it, not a day more or another budget.
  const c = C[$('.yr[data-id]')?.dataset.id];
  if (c) skyMonthTapped(c);
  budgetChanged();
  if (!location.hash.startsWith('#/budget') && typeof renderBrowse === 'function') renderBrowse();
  if (typeof syncMonthChips === 'function') syncMonthChips();
}
function budgetChanged() {
  persist();
  renderBudgetResults();
  budgetPeek();
  if (location.hash.startsWith('#/trip')) renderTrip();
  else if (location.hash.startsWith('#/t/') && sharedTrip && $('.shared-page aside'))
    $('.shared-page aside').innerHTML = sharedCost(sharedTrip);
  const panel = $('.citycost[data-id]');
  if (panel) panel.outerHTML = budgetPanel(C[panel.dataset.id]);
  const pair = $('.city-prompts[data-id]');
  if (pair && budgetReady()) pair.outerHTML = cityPrompts(C[pair.dataset.id]);
  cityMonthChanged();
}
// The drawn year on the city page (src/year.js) and what names the month follow the pick in place.
function cityMonthChanged() {
  const c = C[$('.yr[data-id]')?.dataset.id];
  if (!c) return;
  yrChanged(c);
  const ev = $('#city-events');
  if (ev) ev.outerHTML = cityEvents(c);
  // The Practical board picks its tiles by month too: a festival, beach weather, hazy air.
  if ($('.pr-board')) prRedraw(c);
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const a = t.dataset.action;
  if (a === 'bud-more') budMore();
  else if (a === 'bud-month-pick') {
    e.stopPropagation();
    setMonth(Number(t.dataset.id));
  } else if (a === 'bud-math') {
    e.stopPropagation();
    // How you get there comes with the town's code.
    withTap(() => loadCode().then(() => showBudgetMath(t.dataset.id)));
  } else if (a === 'bud-method') withTap(showBudgetMethod);
  else if (a === 'bud-citydays') {
    const id = t.dataset.id;
    S.days[id] = Math.max(
      1,
      Math.min(DAYS_MAX, (S.days[id] || C[id].days) + Number(t.dataset.dir)),
    );
    budgetChanged();
  } else if (a === 'trip-toggle' && t.closest('.budgetcard') && !inTrip(t.dataset.id))
    // Adding from a budget card keeps the trip length the estimate was shown for.
    S.days[t.dataset.id] = B().days;
  else if (a === 'bud-edit')
    showModal(
      `<div class="modalcontent budget-edit ${location.hash.startsWith('#/budget') ? '' : 'no-days'}"><h2>Your trip</h2><p class="muted">Change these and the estimate updates. They apply to every city.</p>${budgetForm()}<button class="btn" data-action="close-modal">Done</button></div>`,
      'Your trip',
    );
  else if (a === 'bud-try') {
    if (t.dataset.days) B().days = Number(t.dataset.days);
    if (t.dataset.style) B().style = t.dataset.style;
    persist();
    renderBudget();
  } else if (a === 'bud-days' || a === 'bud-style') {
    if (a === 'bud-days') B().days = Number(t.dataset.id);
    else B().style = t.dataset.id;
    t.parentElement.querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x === t));
    budgetChanged();
  } else if (a === 'bud-people') {
    const one = S.people === 1;
    S.people = Math.min(20, Math.max(1, S.people + Number(t.dataset.dir)));
    $('#bud-people').textContent = S.people;
    // A hostel bed is offered to one person, so the styles change with it.
    if (one !== (S.people === 1)) $('.bud-styles').outerHTML = budStyles();
    budgetChanged();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'bud-amount') {
    B().amount = Math.max(0, Math.round(Number(e.target.value) || 0));
    budgetChanged();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'bud-cur') {
    B().currency = t.value === budgetOrigin()?.currency ? '' : t.value;
    budgetChanged();
  } else if (t.id === 'bud-month') {
    setMonth(Number(t.value));
  } else if (t.id === 'bud-origin') {
    B().origin = t.value;
    // The currency follows the home city unless the person picked one themselves.
    const sel = $('#bud-cur');
    if (sel) sel.value = budgetCurrency();
    budgetChanged();
  }
});
