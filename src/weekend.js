// "A weekend away": two to four days from home, without a long flight. #/weekend answers with the
// free weekends coming up (public holidays at home included) and the places close enough for them,
// each with its way there. One tap plans it; a bigger trip already planned waits (src/aside.js).
//
// WEEKEND (scripts/build.mjs) holds, per home city: `near`, city -> [drive, by ferry, ride, by ferry]
// in minutes (0 = none known), and `long`, the long weekends: [first day, days, name, moon].
//   - Drives are routed on OpenStreetMap roads with no stops or traffic, at the router's careful
//     speeds, which leave room for a short stop.
//   - Rides are usual times from the rail companies and booking sites (data/weekend-rides.json,
//     data/moves.json). A place with no source for its train shows only the drive.
//   - Flights have no source: time in the air worked out from the distance, and called that.
const GW_LEN = [
    [2, 'Weekend'],
    [3, '3 days'],
    [4, '4 days'],
  ],
  // The longest way there that still leaves a trip, in minutes: on the ground, in the air.
  GW_REACH = { 2: [200, 90], 3: [345, 150], 4: [420, 210] },
  GW_SHOWN = 8;
let gwFrom = '',
  gwLen = 3,
  gwDate = '',
  gwHome = false, // only places in the home country
  gwAll = '';

const gwOrigin = () => ORIGIN[gwFrom] || budgetOrigin() || ORIGIN[guessOrigin()] || null;
// The home city's own page, so it is not a trip from itself. Lagos here is the one in Portugal.
const gwSelf = (o) =>
  o.id === 'washington' ? 'washington-dc' : C[o.id]?.country === o.country ? o.id : '';
const gwMins = (m) => durationLabel(Math.max(15, Math.round(m / 15) * 15));

// The weekends to pick from: the next two plain ones and every long one in the next nine months.
// Each is `n` days around its Saturday, on the days off first: { from, to, name, off, moon }.
function gwDates(o, n, today = tlToday()) {
  const out = [],
    long = WEEKEND[o.id]?.long || [],
    dow = new Date(today + 'T12:00:00Z').getUTCDay();
  let plain = 0;
  for (let i = 0, sat = tpShift(today, (6 - dow + 7) % 7); i < 40; i++, sat = tpShift(sat, 7)) {
    const l = long.find(([a, d]) => a <= sat && sat < tpShift(a, d));
    let a = l ? l[0] : sat,
      b = l ? tpShift(a, l[1] - 1) : tpShift(sat, 1);
    // Too many days: keep the weekend and the side with the holiday.
    while (tpDays(a, b) + 1 > n) {
      const before = tpDays(a, sat),
        after = tpDays(sat, b) - 1;
      if (after > 0 && (!before || after > before)) b = tpShift(b, -1);
      else a = tpShift(a, 1);
    }
    // Too few: a day off before a long Monday or a plain weekend, else after it.
    let off = 0;
    for (; tpDays(a, b) + 1 < n; off++)
      if (a === sat) a = tpShift(a, -1);
      else b = tpShift(b, 1);
    if (tpDays(today, a) < 2) continue;
    if (!l && ++plain > 2) continue;
    out.push({ from: a, to: b, name: l?.[2] || '', off, moon: Boolean(l?.[3]) });
  }
  return out.slice(0, 12);
}
// Places in reach for `n` days: by train, ferry or car first, then the best known short flights.
function gwPlaces(o, n) {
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
  return km < COSTS.groundKm || (km > 1500 && COSTS.cities[c.id]?.hop)
    ? 0
    : Math.round((km / 800) * 2 + 1) * 30;
}
// The open trip goes there and back by road or rail: 'train', 'ferry', 'car', '' where the way is
// not known. null for a trip that flies. The Book step and Ready to go ask, so that neither talks
// of flights for a weekend up the road.
function gwLand() {
  const o = budgetOrigin(),
    way = nearHome(o, C[S.trip[0]]);
  return way && nearHome(o, C[S.trip.at(-1)]) ? way.by : null;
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
// What `n` days there cost each, way there aside: its nights and its daily spending.
function gwCost(c, n, m) {
  const k = COSTS.cities[c.id] || { hotel: [80, 160] },
    p = S.people;
  return (
    (pick(k.hotel) * hotelFactor(c, m) * Math.ceil(p / 2) * (n - 1) + pick(dailyUSD(c)) * p * n) / p
  );
}
// "13 to 15 Feb", "30 Apr to 3 May".
function gwRange(a, b) {
  const d = { day: 'numeric' },
    dm = { day: 'numeric', month: 'short' };
  return `${stDate(a, a.slice(0, 7) === b.slice(0, 7) ? d : dm)} to ${stDate(b, dm)}`;
}
// Every way there, as [icon, words, spoken].
function gwWays(x) {
  if (x.air) return [['plane', gwMins(x.air), `about ${gwMins(x.air)} in the air`]];
  return [
    x.ride && [
      x.boat ? 'ship' : 'train',
      gwMins(x.ride),
      `about ${gwMins(x.ride)} by ${x.boat ? 'ferry' : 'train'}`,
    ],
    x.drive && [
      'car',
      gwMins(x.drive),
      `about ${gwMins(x.drive)} by car${x.sea ? ' and ferry' : ''}`,
    ],
  ].filter(Boolean);
}

function gwCard(x, o, w) {
  const { c } = x,
    m = Number(w.from.slice(5, 7)),
    abroad = c.country !== o.country,
    ways = gwWays(x),
    cost = cash(gwCost(c, gwLen, m)),
    label = `${c.name}${abroad ? `, ${c.country}, another country` : ''}: ${ways.map((y) => y[2]).join(', ')}, about ${cost} each there`;
  return `<button class="gw-card" data-action="gw-open" data-id="${c.id}" aria-label="${esc(label)}">${photoTag(c.id, '', true, true)}<b>${esc(shortName(c))}${abroad ? icon('passport') : ''}</b><span class="gw-ways">${ways.map(([i, t]) => `<i>${icon(i)}${t}</i>`).join('')}</span><small>${cost} each</small></button>`;
}
function gwGroup(key, title, list, o, w) {
  if (!list.length) return '';
  // A button that uncovers one or two more is more work than just seeing them.
  const all = gwAll === key || list.length <= GW_SHOWN + 2;
  return `<h2 class="gw-h">${title}</h2><div class="gw-grid">${(all ? list : list.slice(0, GW_SHOWN)).map((x) => gwCard(x, o, w)).join('')}</div>${!all ? `<button class="btn light small gw-all" data-action="gw-all" data-id="${key}">Show all ${list.length}</button>` : ''}`;
}
// A date as a torn calendar leaf: month, days, the holiday's name.
function gwLeaf(w, on) {
  const days =
    w.from.slice(0, 7) === w.to.slice(0, 7)
      ? `${stDate(w.from, { day: 'numeric' })}–${stDate(w.to, { day: 'numeric' })}`
      : `${stDate(w.from, { day: 'numeric' })}–${stDate(w.to, { day: 'numeric' })}`;
  return `<button class="gw-leaf${on ? ' on' : ''}" data-action="gw-date" data-id="${w.from}" aria-pressed="${on}" aria-label="${esc(`${w.name ? w.name + ', ' : ''}${stDate(w.from, { weekday: 'long', day: 'numeric', month: 'long' })} to ${stDate(w.to, { weekday: 'long', day: 'numeric', month: 'long' })}`)}"><small>${stDate(w.from, { month: 'short' })}</small><b>${days}</b><span>${esc(w.name || `${stDate(w.from, { weekday: 'short' })} to ${stDate(w.to, { weekday: 'short' })}`)}</span></button>`;
}
// "Canada", "the United States".
const gwLandName = (n) => (/^(United|Netherlands)/.test(n) ? 'the ' : '') + n;
function gwPick(list) {
  return (
    list.find((w) => w.from === gwDate) ||
    // The first long one with time to book it.
    list.find((w) => w.name && tpDays(tlToday(), w.from) >= 10) ||
    list[0]
  );
}
function renderWeekend(params) {
  headerActive('explore');
  const from = params?.get('from');
  if (ORIGIN[from]) gwFrom = from;
  const d = Number(params?.get('d'));
  if (GW_REACH[d]) gwLen = d;
  const o = gwOrigin(),
    pill = `<label class="ch-pill gw-from${o ? ' on' : ''}">${icon('home')}${originSelect('gw-from', 'Where is home?').replace(' selected', '').replace(`value="${o?.id}"`, `value="${o?.id}" selected`)}</label>`,
    head = `<div class="wrap gwpage"><div class="backline"><a href="#/">${icon('left')} Explore</a></div><h1>A weekend away</h1>${pill}`;
  if (!o) {
    $('#app').innerHTML =
      `${head}<p class="muted gw-none">Pick your home city and the places close to it show up here.</p>${footer()}</div>`;
    return;
  }
  const dates = gwDates(o, gwLen),
    w = gwPick(dates),
    { ground, fly } = gwPlaces(o, gwLen),
    abroad = gwHome || [...ground, ...fly].some((x) => x.c.country !== o.country),
    local = CITIES.some((c) => c.country === o.country && c.id !== gwSelf(o));
  $('#app').innerHTML =
    `${head}<div class="chips rowchips gw-len" role="group" aria-label="How long?">${GW_LEN.map(([n, t]) => `<button class="chip ${n === gwLen ? 'active' : ''}" data-action="gw-len" data-id="${n}" aria-pressed="${n === gwLen}">${t}</button>`).join('')}</div><div class="gw-dates" role="group" aria-label="Which weekend?">${dates.map((x) => gwLeaf(x, x === w)).join('')}</div><p class="gw-note">${icon('calendar')}<span>${esc(gwNote(w))}</span></p>${
      abroad && local
        ? `<button class="chip gw-home${gwHome ? ' active' : ''}" data-action="gw-home" aria-pressed="${gwHome}">${icon('passport')} Stay in ${esc(gwLandName(o.country))}</button>`
        : ''
    }${gwGroup('ground', 'Close to home', ground, o, w)}${gwGroup('fly', ground.length ? 'A short flight' : 'A short flight away', fly, o, w)}${
      ground.length || fly.length
        ? ''
        : `<p class="muted gw-none">Nothing in the guide is this close to ${esc(o.name)} yet.${gwLen < 4 ? ' Try a day more.' : ''}</p>`
    }<details class="gw-src"><summary>Where the times come from ${icon('down')}</summary><p>Driving: roads from © OpenStreetMap contributors, at careful speeds, so a little slower than your phone may say. Trains and ferries: usual times from the rail companies and booking sites, checked in December 2026. Flights: time in the air, worked out from the distance. Costs are for the stay, not the way there.</p></details>${footer()}</div>`;
  rowPickIntoView($('.gw-leaf.on'));
}
const gwNote = (w) =>
  w.moon
    ? 'Set by the moon, so it may move a day'
    : w.off
      ? `${w.off} day${w.off > 1 ? 's' : ''} off work`
      : w.name
        ? 'No days off needed'
        : 'Just the weekend';
function gwRedraw() {
  const y = window.scrollY,
    x = $('.gw-dates')?.scrollLeft || 0;
  renderWeekend();
  $('.gw-dates')?.scrollTo({ left: x, behavior: 'instant' });
  rowPickIntoView($('.gw-leaf.on'));
  window.scrollTo({ top: y, behavior: 'instant' });
}
// One place, one weekend: how to get there, what it costs, and the button.
function gwOpen(id) {
  const o = gwOrigin(),
    { ground, fly } = gwPlaces(o, gwLen),
    x = [...ground, ...fly].find((y) => y.c.id === id);
  if (!x) return;
  const { c } = x,
    w = gwPick(gwDates(o, gwLen)),
    m = Number(w.from.slice(5, 7)),
    row = (ico, b, t) =>
      `<li>${icon(ico)}<span><b>${b}</b>${t ? `<small>${t}</small>` : ''}</span></li>`,
    waits = S.trip.length && asEnd(planOf(S)) >= (S.startDate ? tlToday() : '');
  showModal(
    `<div class="modalcontent gw-sheet"><div class="gw-pic">${photoTag(id)}</div><h2 id="modal-heading">${esc(shortName(c))}</h2><p class="lead">${esc(gwRange(w.from, w.to))}${w.name ? ` · ${esc(w.name)}` : ''}</p><ul>${gwWays(
      x,
    )
      .map(([i, , say]) =>
        row(
          i,
          esc(say[0].toUpperCase() + say.slice(1)),
          i === 'plane' ? 'Plus the time at the airports' : '',
        ),
      )
      .join(
        '',
      )}${row('wallet', `About ${cash(gwCost(c, gwLen, m))} each`, `${gwLen - 1} night${gwLen > 2 ? 's' : ''} and days out, not the way there`)}${bestIn(c, m) ? row('sun', `At its best in ${MONTHS_LONG[m - 1]}`) : ''}${c.country !== o.country ? row('passport', `In ${esc(c.country)}`, 'Bring your passport or ID') : ''}</ul><div class="actions"><button class="btn" data-action="gw-plan" data-id="${id}">Plan this weekend ${icon('arrow')}</button><a class="btn light" href="#/city/${id}">See ${esc(shortName(c))}</a></div>${waits ? `<p class="filter-note">Your ${esc(clNames(S.trip))} plan stays safe in Your trips.</p>` : ''}</div>`,
    `A weekend in ${c.name}`,
  );
}
function gwPlan(id) {
  const o = gwOrigin(),
    w = gwPick(gwDates(o, gwLen));
  closeModal();
  if (!B().origin) B().origin = o.id;
  asStart(
    { trip: [id], days: { [id]: gwLen }, startDate: w.from, checklist: ['pl-days'] },
    `${shortName(C[id])}, ${gwRange(w.from, w.to)}.`,
  );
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
  const first = o && gwPlaces(o, gwLen);
  return {
    kind: 'weekend',
    id: said ? '?from=' + o.id : '',
    pic: (first?.ground[0] || first?.fly[0])?.c.id || 'niagara-falls',
    label: 'A weekend away',
    sub: o ? `Places close to ${o.name}` : 'Places close to home',
  };
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="gw-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'gw-open') return gwOpen(id);
  if (a === 'gw-plan') return gwPlan(id);
  if (a === 'gw-len') gwLen = Number(id);
  else if (a === 'gw-date') gwDate = id;
  else if (a === 'gw-home') gwHome = !gwHome;
  else if (a === 'gw-all') gwAll = id;
  gwRedraw();
  $(`[data-action="${a}"]${id ? `[data-id="${id}"]` : ''}`)?.focus({ preventScroll: true });
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'gw-from') return;
  gwFrom = '';
  gwDate = '';
  B().origin = e.target.value;
  persist();
  gwRedraw();
  $('#gw-from')?.focus({ preventScroll: true });
});
