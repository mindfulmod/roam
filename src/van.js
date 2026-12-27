// A camper van in New Zealand: the van is the hotel, so where it may stand at night, the long bendy
// roads and the boat between the islands are the trip. The plan used to give a van trip seven hotels, a
// "train or bus" over the sea and the one road rental vans may not take.
//
//   - S.van: { on, bed, last }. `bed`: the first night in a bed after the flight, the van the morning
//     after; `last`: the van goes back a day early and the last night is in a bed too. It goes with the
//     group's route (plWaysOfPhone in src/plan.js).
//   - Facts: data/van.json. COSTS.van has the roads between every two of its cities (`legs`, worked out
//     by the build), what a van costs and the rental firms' rules; each city's word on a night there
//     comes with its details (c.van). What a council's page would not say is `unsure`, and the app says so.
//   - Only New Zealand has been checked: elsewhere the search says so and the plan stays as it was.
//   - The ferry is in data/moves.json as any boat with published times (src/boats.js).
//
// The cards are in src/vancard.js, the sheet in src/vansheet.js, the price in src/budget.js.
const VN_BACK = 16 * 60 + 30, // depots shut
  VN_OPEN = 8 * 60,
  VN_FAR = 480, // more minutes of driving than fit in a day
  VN_LONG = 300; // a day that is mostly road

const vnKnows = (id) => Boolean(COSTS.van?.ids.includes(id));
const vnIn = (id) => S.van.on && vnKnows(id);
// The trip's stops with the van, the last night back in the first city too.
const vnStops = () => [...S.trip, ...(backOf(S) ? [S.back] : [])].filter(vnIn);
// The road between two of its cities, or null.
const vnRoad = (a, b) => COSTS.van?.legs[[a?.id, b?.id].sort().join('|')] || null;
const vnBoth = (a, b) => Boolean(S.van.on && vnRoad(a, b));
// What leg() says of it: by van always, else only where nothing better is stored.
function vnLeg(a, b, known) {
  const r = vnRoad(a, b);
  if (!r || (known && !S.van.on)) return null;
  return {
    mode: r.sea ? 'Ferry and drive' : S.van.on ? 'Drive' : 'Car or bus',
    minutes: r.min,
    note: r.sea
      ? 'The ferry takes about three and a half hours of it.'
      : 'The roads bend: it takes longer than the map says.',
    known: true,
    distance: hav(a, b),
  };
}
// The van's days in the trip, counted from 0: { from, to, days, a, b, start, end }, or null.
function vnSpan() {
  const all = [...S.trip, ...(backOf(S) ? [S.back] : [])],
    at = all.findIndex(vnIn);
  if (at < 0) return null;
  let n = 0,
    first = 0,
    last = 0,
    end = at;
  for (let i = 0; i < all.length; i++) {
    const days = i < S.trip.length ? S.days[all[i]] || C[all[i]].days : 1;
    // You come in on the travel day, the evening before a city's own first day.
    if (i === at) first = Math.max(0, n - 1);
    n += days;
    if (i >= at && i - end <= 1 && vnIn(all[i])) ((end = i), (last = n - 1));
    n += 1;
  }
  const from = first + (S.van.bed ? 1 : 0),
    to = Math.max(from, last - (S.van.last ? 1 : 0)),
    day = (k) => (S.startDate ? tpShift(S.startDate, k) : '');
  return { from, to, days: to - from + 1, a: all[at], b: all[end], start: day(from), end: day(to) };
}
// The nights of one stop spent in the van.
function vnNights(id, nights) {
  if (!vnIn(id)) return 0;
  const all = vnStops(),
    bed = S.van.bed && id === all[0] && S.trip.indexOf(id) >= 0 ? 1 : 0,
    last = S.van.last && id === all.at(-1) ? 1 : 0;
  // A last night back in the first city is priced as a stop of its own.
  if (backOf(S) && id === all[0]) return Math.max(0, nights - (nights === 1 ? last : bed));
  return Math.max(0, nights - bed - last);
}
// Whether tonight, on a date, is in the van.
function vnTonight(date) {
  const x = vnSpan();
  return Boolean(x?.start && date >= x.start && date < x.end);
}
const vnVans = (people = S.people) => Math.ceil(people / 6);

// ---------------------------------------------------------------- what it costs, in USD
const vnUsd = (r) => r.map((n) => toUSD(n, 'NZD'));
// The nights on a campsite.
function vnSite(id, nights, people) {
  const n = vnNights(id, nights),
    { site, extra } = COSTS.van || {};
  return n
    ? {
        n,
        van: true,
        daily: [0, 0],
        stay: vnUsd(site.map((x) => (x + Math.max(0, people - 2) * extra) * n)),
      }
    : null;
}
// The van over the whole route: its days by season, fuel and the road charge by the kilometre, the fee
// for giving it back in another city, and the ferry. `month` is a stop's, by its place in the route.
function vnCost(stops, people, month) {
  if (!S.van.on || !COSTS.van || !stops.every(([id]) => S.trip.includes(id))) return null;
  const v = COSTS.van,
    on = stops
      .map(([id, days], i) => ({ id, days: days + (i ? 1 : 0), i }))
      .filter((x) => vnIn(x.id));
  if (!on.length) return null;
  const off = (S.van.bed ? 1 : 0) + (S.van.last ? 1 : 0),
    vans = vnVans(people),
    rate = (m) =>
      m
        ? v.day[v.months[m - 1]]
        : [0, 1].map((i) => v.months.reduce((t, k) => t + v.day[k][i], 0) / 12),
    days = Math.max(1, on.reduce((n, x) => n + x.days, 0) - off),
    share = days / Math.max(1, days + off),
    big = people > 2 ? v.big : 1,
    hire = [0, 1].map((i) =>
      on.reduce((t, x) => t + rate(month(x.i))[i] * big * x.days * share * vans, 0),
    );
  let km = 0,
    ferry = [0, 0];
  on.slice(1).forEach((x, i) => {
    const r = x.i === on[i].i + 1 && vnRoad(C[on[i].id], C[x.id]);
    if (!r) return;
    // A quarter more for the days around town.
    km += r.km * 1.25;
    if (r.sea) ferry = ferry.map((n, k) => n + v.ferry[k] * vans);
  });
  const m = month(on[0].i),
    fees = v.oneWay[`${on[0].id}>${on.at(-1).id}`] || [0, 0],
    fee = Array(2)
      .fill(!m ? (fees[0] + fees[1]) / 2 : fees[m > 9 || m < 4 ? 1 : 0])
      .map((n) => n * vans),
    road = Array(2).fill((km / 100) * v.roadCharge * vans),
    fuel = (km / 100) * v.fuel * v.litre * vans,
    part = {
      hire: vnUsd(hire),
      road: vnUsd(road.map((n) => n + fuel)),
      fee: vnUsd(fee),
      ferry: vnUsd(ferry),
    };
  return {
    days,
    vans,
    part,
    total: Object.values(part).reduce((t, r) => [t[0] + r[0], t[1] + r[1]], [0, 0]),
  };
}

// ---------------------------------------------------------------- the day on the road
// When to set off: there an hour before dark with a break every two hours, between seven and ten. On the
// day the van goes back, earlier: the depot shuts long before dark.
function vnLeave(a, b, date) {
  const min = vnRoad(a, b)?.min || 0,
    dark = (date && slMins(b, slSun(date, b.lat, b.lon, 90.833, false))) || 18 * 60,
    ends = Boolean(date && vnSpan()?.end === date),
    by = Math.min(dark - 60, ends ? VN_BACK - 30 : 1440) - min - Math.floor(min / 120) * 30;
  return Math.max(ends ? 360 : 420, Math.min(600, Math.floor(by / 30) * 30));
}

// ---------------------------------------------------------------- what does not fit
// [{ say, fix }]: `fix` is one tap in src/vansheet.js.
function vnWarn() {
  const x = vnSpan();
  if (!x) return [];
  const out = [],
    v = COSTS.van,
    names = listNames(v.depots.map((id) => shortName(C[id]))).replace(' and ', ' or '),
    m = Number(x.start.slice(5, 7)),
    summer = m > 9 || m < 4,
    need = m && v.minHire[`${x.a}>${x.b}`]?.[summer ? 1 : 0],
    fly = S.startDate && lvFlyAt(rdDates()?.last);
  if (!v.depots.includes(x.a)) out.push({ say: `Vans start in ${names}` });
  if (!v.depots.includes(x.b)) out.push({ say: `Vans go back in ${names}` });
  if (need > x.days)
    out.push({
      say: `${x.days} days. Britz and maui ask for ${need} on this route in ${summer ? 'summer' : 'winter'}`,
      fix: 'longer',
    });
  if ([x.start, x.end].some((d) => d.endsWith('-12-25')))
    out.push({ say: 'Depots shut on 25 December' });
  if (!S.van.last && x.end && x.end === rdDates()?.last && fly && nuMins(fly) < VN_OPEN + 240)
    out.push({ say: 'Your flight is too early to give the van back first', fix: 'last' });
  const legs = S.trip.slice(1).map((id, i) => [C[S.trip[i]], C[id]]);
  if (tripBack()) legs.push([C[S.trip.at(-1)], tripBack()]);
  for (const [a, b] of legs) {
    const r = vnBoth(a, b) && vnRoad(a, b);
    if (r && r.min > VN_FAR)
      out.push({
        say: `${shortName(a)} to ${shortName(b)} takes ${durationLabel(r.min)}. Sleep halfway${r.over.length || r.via.length ? `, at ${vnHalf(r)}` : ''}`,
      });
  }
  return out;
}
const VN_POINT = { picton: 'Picton' };
const vnHalf = (r) => {
  const id = r.over[Math.floor(r.over.length / 2)];
  return id ? VN_POINT[id] || shortName(C[id]) : r.via[Math.floor(r.via.length / 2)][0];
};

// ---------------------------------------------------------------- asking for it
// "campervan new zealand", "motorhome south island 10 days for 2", "van life": a plan ready to open.
const VN_WORD =
    / (?:(?:a|the|by|in|with|our|my|rent|renting|hire|hiring) )*(?:camper ?vans?|motor ?homes?|campers?|rvs?|van ?life|van (?:trip|life|holiday|road trip))(?: (?:hire|rental|trip|holiday|road trip))?(?= )/,
  VN_WHERE =
    / (?:(?:in|around|through) )?(?:the )?(new zealand|nz|aotearoa|south island|north island)(?= )/g,
  // By island: the stops in order, and which grow first when there are more days.
  VN_TRIPS = {
    both: [
      'auckland rotorua wellington kaikoura christchurch wanaka queenstown',
      [0, 6, 1, 5, 4, 3],
      15,
    ],
    south: ['christchurch franz-josef wanaka queenstown', [0, 3, 2, 1], 10],
    north: ['auckland rotorua', [0, 1], 8],
  };
function vnPlan(where, want) {
  const pick = where || (want && want < 13 ? 'south' : 'both'),
    [stops, grow, usual] = VN_TRIPS[pick];
  let ids = stops.split(' ');
  // A short one leaves out the glacier; a long one over both islands has room for it.
  if (pick === 'south' && want && want < 9) ids = ids.filter((id) => id !== 'franz-josef');
  if (pick === 'both' && want > 18) ids.splice(5, 0, 'franz-josef');
  // Back to where it began: no fee for another city, and no shortest-hire rule.
  const back = pick !== 'both',
    move = ids.length - 1 + (back ? 2 : 0),
    days = ids.map(() => 1);
  for (let k = 0; days.length + k + move < (want || usual) && k < 40; k++)
    days[grow[k % grow.length] % days.length] += 1;
  return { pick, ids, days, back, total: days.reduce((a, b) => a + b, move) };
}
function vnAsk(q) {
  let t = ` ${q} `;
  if (!VN_WORD.test(t)) return null;
  t = t.replace(VN_WORD, ' ');
  const isle = t.match(/ (south|north) island /)?.[1] || '',
    here = VN_WHERE.test(t);
  VN_WHERE.lastIndex = 0;
  t = t.replace(VN_WHERE, ' ').replace(/ +/g, ' ');
  const rest = t.trim(),
    // Days, a date, how many: read as for a city.
    x = rest ? new URLSearchParams(lmAsk(`auckland ${rest}`)?.id) : new URLSearchParams(),
    said = Boolean(x.get('c')),
    people = Number(x.get('p')) || Number(` ${rest} `.match(/ for (\d) /)?.[1]) || 0,
    left = rest && !said && !/^(for \d|trip|holiday|road trip)$/.test(rest),
    n = / (?:day|night|week)s? | \d+ (?:day|night|week)/.test(t) ? Number(x.get('d')) : 0;
  // Somewhere else: we have not read that country's rules.
  if (left && !here && !isle)
    return searchAsk(rest)?.country || C[lmAskCity(rest)]
      ? [
          {
            ...vnRow(vnPlan('', 0), {}),
            label: 'Camper vans: only New Zealand so far',
            sub: 'We checked where a van may sleep there',
          },
        ]
      : null;
  const row = (p) => vnRow(p, { on: x.get('on'), people });
  if (isle) return [row(vnPlan(isle, n))];
  return n ? [row(vnPlan('', n))] : ['both', 'south', 'north'].map((k) => row(vnPlan(k, 0)));
}
const lmAskCity = (q) => CITIES.find((c) => plain(shortName(c)) === q || plain(c.name) === q)?.id;
const vnRow = (p, { on, people }) => ({
  kind: 'soon',
  id: String(
    new URLSearchParams({
      c: p.ids[0],
      v: p.ids.map((id, i) => `${id}.${p.days[i]}`).join(' '),
      ...(p.back && { vb: 1 }),
      ...(on && { on }),
      ...(people && { p: people }),
    }),
  ),
  pic: p.ids.at(-1),
  label: `Camper van in New Zealand${on ? ` from ${psDay(on)}` : ''}: ${p.total} days${{ south: ', South Island', north: ', North Island' }[p.pick] || ''}`,
  sub: listNames(
    p.ids.length > 4
      ? [`${p.ids.length} stops on both islands`, 'the ferry']
      : p.ids.map((id) => shortName(C[id])),
  ),
});
function vnGo(x) {
  const list = x
      .get('v')
      .split(' ')
      .map((s) => s.split('.'))
      .filter(([id]) => validCity(id)),
    trip = list.map(([id]) => id),
    on = x.get('on') || '';
  if (!trip.length) return;
  asStart(
    {
      trip,
      days: Object.fromEntries(list.map(([id, n]) => [id, Number(n) || 1])),
      startDate: on,
      checklist: ['pl-days'],
      ...(x.get('vb') && { back: trip[0] }),
      ...(x.get('p') && { people: Number(x.get('p')) }),
      van: cleanVan({ on: true }),
    },
    `Camper van in New Zealand${on ? `, from ${psDay(on)}` : ''}.`,
  );
}
