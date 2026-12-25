// What the rest of the app asks about a weekend away (src/weekend.js is the page itself, in the tap
// script): where home is, how a trip close to home is booked, and "weekend" in the search box.
let gwFrom = '',
  gwLen = 3,
  gwHome = false; // only places in the home country
// The longest way there that still leaves a trip, in minutes: on the ground, in the air.
const GW_REACH = { 2: [200, 90], 3: [345, 150], 4: [420, 210] };
const gwOrigin = () => ORIGIN[gwFrom] || budgetOrigin() || ORIGIN[guessOrigin()] || null;
// The home city's own page, so it is not a trip from itself. Lagos here is the one in Portugal.
const gwSelf = (o) =>
  o.id === 'washington' ? 'washington-dc' : C[o.id]?.country === o.country ? o.id : '';
// Places in reach for `n` days: by train, ferry or car first, then the best known short flights.
function gwPlaces(o, n = gwLen) {
  const [land, air] = GW_REACH[n],
    near = WEEKEND[o.id]?.near || {},
    self = gwSelf(o),
    ok = (c) =>
      c &&
      c.id !== self &&
      !ADVISED[c.country] &&
      !CN_ASK_FIRST.includes(c.id) &&
      (!gwHome || c.country === o.country),
    ground = Object.entries(near)
      .map(([id, [drive, sea, ride, boat]]) => {
        const d = drive && drive <= land ? drive : 0,
          r = ride && ride <= land ? ride : 0;
        return { c: C[id], drive: d, sea, ride: r, boat, min: Math.min(d || 1e4, r || 1e4) };
      })
      .filter((x) => ok(x.c) && x.min < 1e4)
      .sort((a, b) => a.min - b.min),
    has = new Set(ground.map((x) => x.c.id)),
    fly = CITIES.filter((c) => ok(c) && !has.has(c.id))
      .map((c) => ({ c, air: gwAir(o, c) }))
      .filter((x) => x.air && x.air <= air)
      .sort(
        (a, b) =>
          (a.c.popularity?.tourism?.rank ?? 1e4) - (b.c.popularity?.tourism?.rank ?? 1e4) ||
          cityReaders(b.c) - cityReaders(a.c),
      );
  return { ground, fly };
}
// Minutes in the air, to the half hour: cruising speed and half an hour to climb and land. 0 where
// it is close enough for the ground or needs a second flight.
function gwAir(o, c) {
  const km = hav(o, c);
  return km < COSTS.groundKm ||
    (COSTS.cities[c.id]?.hop && lastStretch(c, km) === COSTS.cities[c.id].hop)
    ? 0
    : Math.round((km / 800) * 2 + 1) * 30;
}
const GW_ROW = {
  '': ['train', 'Train or bus', 'A few weeks before'],
  train: ['train', 'Train', 'A few weeks before'],
  ferry: ['ship', 'Ferry', 'A few weeks before'],
  car: ['car', 'Car, train or bus', 'A few weeks before'],
};
// Its first booking row: [icon, name, when].
function gwRow() {
  const by = gwLand();
  return by === null ? ['plane', 'Flights', '2–3 months before'] : GW_ROW[by];
}
// Where to look the way up: a map with the trains and buses, or the road.
function gwWayUrl(by) {
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(budgetOrigin().name)}&destination=${encodeURIComponent(`${C[S.trip[0]].name}, ${C[S.trip[0]].country}`)}&travelmode=${by === 'car' ? 'driving' : 'transit'}`;
}
// The search box: "weekend", "long weekend from london", "short trip near me". The row that opens the
// page, or null for anything else.
const GW_SAID =
  /^(?:an? |the )?(?:(?:long |short |quick |next |this )*(?:weekends?|weekender|getaways?|(?:short|quick|weekend) (?:trips?|breaks?|getaways?))(?: (?:away|trips?|getaways?|breaks?|ideas?))?|(?:trips? |places? )?(?:near|close to|around) (?:me|home))(?: (?:from|near|around|close to) (.+))?$/;
function gwAsk(q) {
  const m = GW_SAID.exec(q);
  if (!m) return null;
  const said = m[1] && !/^(me|home)$/.test(m[1]) ? m[1] : '',
    o = said ? ORIGINS.find((x) => plain(x.name).startsWith(said)) : gwOrigin();
  if (said && !o) return null;
  const first = o && gwPlaces(o);
  return {
    kind: 'weekend',
    id: said ? '?from=' + o.id : '',
    pic: (first?.ground[0] || first?.fly[0])?.c.id || 'niagara-falls',
    label: 'A weekend away',
    sub: o ? `Places close to ${o.name}` : 'Places close to home',
  };
}
