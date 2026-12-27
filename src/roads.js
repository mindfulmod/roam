// Roads and parks: what a road trip needs that a rail trip does not.
//   - the airport of a town that has none: hours away by road, so the last day leaves in time and a
//     flight home is picked knowing it (lvRides in src/leave.js, Ready to go)
//   - a drive that is the sight (Banff to Jasper): a day of its own, with stops, toilets, fuel and
//     no signal, kept on the phone with the rest of the trip
//   - a break every couple of hours on any long drive with kids
//   - what the parks on the trip charge at the gate, and when they are free (parkPass, src/budget.js)
//
// Data: data/roads.json {airports{city:[[code, name, min, max, by?]]}, drives{"a|b":{name, min, covers,
// stops[[minutes in, name, lat, lon, stay, note]], signal, fuel, src}}, passes{country:{...}}},
// attached by build.mjs as c.airports, c.scenic (by the other city's id), c.onWay and COSTS.passes.

const RO_FAR = 150; // minutes to the airport from which a flight home has to be chosen around it
const RO_KIDS_EVERY = 120; // little legs: a break at least this often

// Airports by road for a town with no Getting in card, in the shape lvRides gives.
function roRides(c) {
  return (c.airports || []).map(([code, name, lo, hi, by]) => ({
    hub: { code, name, kind: 'air' },
    way: { by: by || 'car', line: by === 'ferry' ? 'By road and ferry' : 'By road' },
    min: [lo, hi],
  }));
}
// On a road trip the car goes back where it came from: the airport of the first city, if this town
// is driven to it too. Towns with a Getting in card come through here as well (lvRides).
function roReturn(rides) {
  const first = C[S.trip[0]];
  if (rides.length < 2 || !first || !mvWheels(first)) return rides;
  const codes = [
      ...(first.arrive?.hubs || []).map((h) => h.code),
      ...(first.airports || []).map((a) => a[0]),
    ].filter(Boolean),
    home = rides.find((r) => codes.includes(r.hub.code));
  return home ? [home, ...rides.filter((r) => r !== home)] : rides;
}
// On the last day, before the flight's time is known: how far the airport is.
function roFarWords(c) {
  const r = lvRide(c);
  return r && r.min[1] >= RO_FAR ? `${r.hub.name} is ${arTime(r.min)} away by road.` : '';
}
// Ready to go, under Flights: the hours by road before the flight home.
function roFlyHomeHtml() {
  const c = tripEnd(),
    r = c && gwLand() === null ? lvRide(c) : null;
  if (!r || r.min[1] < RO_FAR) return '';
  // Bags in two hours before (three abroad), the road, and nobody up before seven.
  const at = Math.ceil((420 + r.min[1] + lvBeThere(c)) / 30) * 30;
  return `<p><b>${esc(arTime(r.min))}</b> by road from ${esc(shortName(c))} to ${esc(r.hub.name)}. Fly home after ${esc(lvClock(at))}, or sleep near the airport the night before.</p>`;
}

// ---------------------------------------------------------------- a drive that is the sight
const roDrive = (a, b) => (tvDrive(a, b) && a?.scenic?.[b.id]) || null;
const roStay = (d) => d.stops.reduce((n, s) => n + s[4], 0);
// When to set off: in with an hour's daylight to spare, all the stops made, never before eight.
const RO_IN = 17 * 60;
const roLeave = (d) => Math.max(480, Math.floor((RO_IN - d.min[1] - roStay(d)) / 30) * 30);
// Minutes from door to door, stops and all.
const roDay = (d) => d.min[1] + roStay(d);
// The next stop, going by the clock since you set off: [name, clock] or null past the last one.
function roNext(d, out, mins) {
  let at = out,
    road = 0;
  for (const [m, name, , , stay] of d.stops) {
    at += m - road;
    road = m;
    if (mins < at) return [name, at];
    at += stay;
  }
  return null;
}
// What opens under the drive: its stops, or for any other long one with kids, when to break it.
function roDriveHtml(a, b) {
  const d = roDrive(a, b);
  if (!d) {
    const min = leg(a, b).minutes || 0;
    return S.kids && S.kids !== 'teen' && min > RO_KIDS_EVERY
      ? `<ul class="lv-list"><li>${icon('kids')}<span><b>${esc(roBreaks(min))}</b><small>Every two hours at most, somewhere to run</small></span></li></ul>`
      : '';
  }
  const from = S.stays[a.id] || a,
    to = S.stays[b.id] || b,
    row = (ico, x, y) =>
      `<li>${icon(ico)}<span><b>${esc(x)}</b><small>${esc(y)}</small></span></li>`;
  return `<ul class="lv-list ro-stops">${row('ban', d.signal, 'This list works without it')}${row('car', 'Fuel', d.fuel)}${d.stops
    .map(([m, name, , , stay, note]) =>
      row('pin', name, `${durationLabel(m)} in · stop ${stay} min · ${note}`),
    )
    .join(
      '',
    )}</ul><p class="lv-links">${external(mapsDirections([from, ...d.stops.map((s) => ({ lat: s[2], lon: s[3] })), to], 'driving'), 'All stops in Maps ↗')} · ${external(d.src, 'Parks Canada ↗')}</p>`;
}
const roBreaks = (min) => {
  const n = Math.max(1, Math.ceil(min / RO_KIDS_EVERY) - 1);
  return n === 1 ? 'One break on the way' : `${n} breaks on the way`;
};

// ---------------------------------------------------------------- the park pass
const roMoney = (n, cur) => priceFmt(Math.round(n), cur);
function roReadyRow() {
  const list = parkPasses(S.trip.map((id) => [id, S.days[id] || C[id].days]));
  if (!list.length) return null;
  const free = list.every((x) => x.free),
    names = (x) => listNames(x.parks.map((p) => p[0])),
    tile = (ico, small, big, when) =>
      `<li class="en-tag${when === 'Best for you' ? ' en-free' : ''}">${icon(ico)}<small>${esc(small)}</small><b>${esc(big)}</b>${when ? `<span class="en-when">${esc(when)}</span>` : ''}</li>`;
  return {
    id: 'pass',
    ico: 'ticket',
    title: 'Park pass',
    auto: free,
    short: free
      ? 'Free on your dates'
      : `${list.map((x) => `${x.year ? x.p.yearName : 'Pay at the gate'}, ${roMoney(x.local, x.p.cur)}`).join(' · ')}`,
    more: list
      .map(({ p, year, free: open, away, yearly, daily, ...x }) => {
        const best = (on) => (on && !open ? 'Best for you' : '');
        return `<p><b>${esc(names(x))}</b>${open ? ` Free ${esc(tvDay(p.free.from))} to ${esc(tvDay(p.free.to))} for Canadians and permanent residents. No pass to pick up.` : ''}</p>${
          open
            ? ''
            : `<ul class="en-tiles">${tile('calendar', p.by === 'day' ? 'By the day, in all' : 'At each gate, in all', roMoney(daily, p.cur), best(!year))}${tile('ticket', `A year, ${p.yearName}`, roMoney(yearly, p.cur), best(year))}</ul>`
        }<p>${esc([p.by === 'day' && !open && x.group ? `One pass for the car, up to ${p.seats} people` : '', away ? `${roMoney(p.abroad, p.cur)} an adult from abroad at each park is in the gate price` : '', p.kids, p.extra].filter(Boolean).join('. '))}.</p><p>${external(open ? p.free.src : p.src, `${esc(new URL(p.src).hostname.replace(/^www\./, ''))} ↗`)} · ${esc(open ? 'Checked Dec 2026' : p.asOf)}</p>${snParkHtml(x.country)}`;
      })
      .join(''),
  };
}
