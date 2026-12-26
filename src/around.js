// Getting around, day to day. Once a traveller is in town, the small daily worries are how to pay
// for a ride, which app finds the way and calls a car, whether to walk or ride to the next place,
// and when the last train goes. Each city can carry a short card for that (Practical tab, under
// Getting in), and every trip day in Today gets walk or ride times between its stops, each one a
// tap to directions in Maps. The leg times work in every city: they only need the places' spots.
//
// Data: data/around.json cities{id:{pay:[[kind, words]], apps:[[name, map|taxi]], ride?:[a,b]
// (one ride, local money), taxi?:[a,b] (a 15-minute taxi), last?, pass?:[name, cost], tip?, url,
// src?, rough? (true: written without reading a source page, so the card claims no check)}}, attached as c.around by build.mjs (CITY_DETAIL, so the trip's offline copy keeps it).

const MV_PAY_ICON = {
  ic: 'card',
  phone: 'phone',
  tap: 'card',
  cash: 'coin',
  app: 'phone',
  pass: 'calendar',
  no: 'close',
};
const MV_CHECKED = 'Dec 2026';
// Up to this many minutes on foot, a leg between stops is a walk; past it, a ride.
const MV_WALK_MAX = 20;
// Road km at town speed; the rest of a longer ride goes quicker.
const MV_TOWN = 12;
// Nowhere to take a train: countries without a passenger railway, and two Norwegian cities off the line.
const MV_NO_RAIL =
  /^(Iceland|Malta|Cyprus|Faroe Islands|Nepal|Bhutan|Oman|Rwanda|Guatemala|Nicaragua|Belize|Honduras|Mauritius|Seychelles|Maldives|Fiji|Bahamas|Jamaica|Dominican Republic)$/;
const mvNoRail = (c) => MV_NO_RAIL.test(c.country) || /^(tromso|lofoten)$/.test(c.id);
const MV_BY = {
  train: 'train or bus',
  taxi: 'taxi',
  tour: 'tour or car',
  car: 'car',
  bus: 'bus',
  ship: 'boat',
};

// Your own wheels here: a town where a car is the way, or a stop on a road trip.
function mvWheels(c) {
  if (dvCar(c) === 2 || wnRents(c) || vnIn(c.id)) return true;
  const i = S.trip.indexOf(c.id),
    prev = C[S.trip[i - 1]],
    next = C[S.trip[i + 1]];
  return Boolean(i >= 0 && ((prev && tvDrive(prev, c)) || (next && tvDrive(c, next))));
}
// The few places no road estimate fits say it themselves (`reach` in the city's file): Machu Picchu
// by road, train and bus; Zion's canyon by the park shuttle. `near` is from beside it.
function mvReach(p, km) {
  const r = p.reach;
  if (!r) return null;
  return r.near && km < r.far
    ? { by: 'bus', min: r.near, mode: 'transit', way: r.nearWay }
    : { by: r.by, min: r.min, mode: 'transit', way: r.way };
}
// A published time to a place out of town (data/reach.json), when the other end is in the town it
// is counted from: { km, road, to } with `to` for the way back. Between two far stops: null.
const MV_IN_TOWN = 15;
function mvRoad(a, b, c) {
  const one = (p, e, back) => {
    const r = p.road;
    if (!r || e.road) return null;
    const hub = { lat: r.at[0], lon: r.at[1] };
    if (hav(e, hub) > MV_IN_TOWN || hav(e, p) < 0.6 * hav(hub, p)) return null;
    const wheels = mvWheels(c);
    if (wheels && r.by !== 'car' && !r.car) return null; // you drive, and only the train is known
    const car = r.by === 'car' || wheels,
      [lo, hi] = wheels && r.car ? r.car : r.min,
      // By car the road starts at your door; else there is a station to get to first.
      first = car ? 0 : mvLeg(e, hub, c).min;
    return {
      by: car ? 'car' : r.by,
      min: Math.ceil((hi + first + ((!car && r.on) || 0)) / 5) * 5,
      mode: car ? 'driving' : 'transit',
      words: `${mvSpan(lo, hi)} by ${wheels ? 'car' : r.way} ${back ? 'to' : 'from'} ${r.from}`,
    };
  };
  return one(b, a, false) || one(a, b, true);
}
// "45 min", "25–40 min", "1 h 20–1 h 40".
function mvSpan(lo, hi) {
  if (hi < 90) return lo === hi ? `${lo} min` : `${lo}–${hi} min`;
  const h = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`);
  return lo === hi ? h(lo) : `${h(lo)}–${h(hi)}`;
}
// The place's own page: how long the road is, as published, with where that comes from.
function mvPlaceHtml(p) {
  const r = p?.road;
  if (!r) return '';
  const car = r.car ? ` · ${mvSpan(...r.car)} by car` : '';
  return `<div class="ez-place mv-place"><span class="ez-ico" aria-hidden="true">${icon(r.by)}</span><span><small>Getting there</small><b>${esc(mvSpan(...r.min))} from ${esc(r.from)}</b><span class="ez-way">${icon('arrow')}${esc(`By ${r.way}${car}`)}</span>${external(r.src, `${esc(new URL(r.src).hostname.replace(/^(www|en)\./, ''))} ↗`, 'mv-src')}</span></div>`;
}
// One leg: walk minutes, or a rough ride time by transit, your own car, or a taxi where transit is
// thin. Out of town the road opens up.
function mvLeg(a, b, c) {
  // On safari nobody walks or drives alone: the guide has the car at your tent (src/safari.js).
  if (c?.safari) return { by: 'car', min: 0, mode: 'driving', words: 'With your guide, from camp' };
  const km = hav(a, b),
    set = mvReach(b, km) || mvReach(a, km),
    walk = Math.max(1, Math.round((km * 1.25 * 60) / 4.5));
  // Going easy on the legs (src/legs.js): a ride sooner.
  // Eight minutes on the map is a hard eight minutes when it is all uphill: a ride up to a real climb.
  const easy = typeof ezEasy === 'function' && ezEasy(),
    max = !easy ? MV_WALK_MAX : P[b.id]?.legs?.[0] === 2 ? EZ_UP_MAX : EZ_WALK_MAX;
  // An island is never a walk, however near it is.
  if (set && (set.by === 'ship' || set.min >= 60 || walk > max)) return set;
  const known = mvRoad(a, b, c);
  if (known) return known;
  if (walk <= max) return { by: 'walk', min: walk, mode: 'walking' };
  // A wheelchair rides the bus where the metro has stairs, at a bus's pace (src/chair.js).
  const rampBus = S.chair && c.chair?.by === 'bus',
    wheels = mvWheels(c),
    transit = !wheels && (c.guide?.transit?.[0] ?? 3) >= 3,
    road = km * 1.3,
    town = Math.min(road, MV_TOWN),
    min = wheels
      ? 5 + (town * 60) / 30 + ((road - town) * 60) / 60
      : (transit ? 8 + (town * 60) / (rampBus ? 12 : 20) : 4 + (town * 60) / 25) +
        ((road - town) * 60) / 40;
  return {
    // Nobody takes a taxi for two hours: that far out it is a tour, or a rental car.
    by: wheels
      ? 'car'
      : transit
        ? rampBus || mvNoRail(c)
          ? 'bus'
          : 'train'
        : min > 60
          ? 'tour'
          : 'taxi',
    min: Math.max(10, Math.round(min / 5) * 5),
    mode: transit ? 'transit' : 'driving',
  };
}
function mvLegWords(l) {
  if (l.words) return l.words;
  return l.by === 'walk'
    ? `${l.min} min ${S.chair ? 'along the street' : 'walk'}`
    : `About ${l.min >= 90 ? durationLabel(l.min) : `${l.min} min`} by ${l.way || MV_BY[l.by]}`;
}

// A small road sign between two stops in Today's row: an icon and minutes; tap for directions.
function mvLegHtml(a, b, c) {
  if (!Number.isFinite(a?.lat) || !Number.isFinite(b?.lat)) return '';
  const l = mvLeg(a, b, c);
  return `<a class="mv-leg mv-${l.by}" href="${esc(mapsDirections([a, b], l.mode))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(`${mvLegWords(l)} to ${b.name || 'the next stop'}: directions`)}">${icon(l.by === 'tour' ? 'car' : l.by === 'walk' && S.chair ? 'wheel' : l.by)}<b>${l.by === 'walk' ? '' : '~'}${l.min}</b><small>min</small></a>`;
}

// Today's stops with the legs between them, starting from the stay when it is on the map.
function mvStopsHtml(c, items, stopHtml) {
  if (c.safari) return items.map(stopHtml).join('');
  const st = S.stays[c.id],
    from = st && Number.isFinite(st.lat) ? { ...st, name: 'Your stay' } : null;
  let prev = from,
    out = from
      ? `<span class="mv-from" title="From your stay">${icon('pin')}<small>Stay</small></span>`
      : '';
  for (const p of items) {
    if (prev) out += mvLegHtml(prev, p, c);
    out += stopHtml(p);
    prev = p;
  }
  return out;
}

// "00:30" -> "12:30 am", "00:00" -> "midnight": the same clock as the rest of the app.
const mvClock = (t) =>
  t.replace(/\b([01]\d|2[0-3]):([0-5]\d)\b/g, (_, h, m) =>
    h === '00' && m === '00'
      ? 'midnight'
      : `${Number(h) % 12 || 12}${m === '00' ? '' : ':' + m} ${h < 12 ? 'am' : 'pm'}`,
  );
const mvLast = (t) =>
  /^About /.test(t) ? `Last ride about ${mvClock(t.slice(6))}` : `Last ride: ${mvClock(t)}`;

// The line under Today's stops: how to pay and when the last ride goes, a tap to the full card.
function mvTodayHtml(c) {
  const a = c.around;
  if (!a || c.safari) return '';
  const pay = a.pay.find(([k]) => k !== 'no');
  return `<button type="button" class="mv-today" data-action="qg-jump" data-id="${c.id}" data-key="around" aria-label="Getting around ${esc(c.name)}">${pay ? `<span>${icon(MV_PAY_ICON[pay[0]] || 'card')}${esc(pay[1])}</span>` : ''}${a.last ? `<span>${icon('moon')}${esc(mvLast(a.last))}</span>` : ''}${icon('arrow')}</button>`;
}

function mvCost(r, cur) {
  return { local: mnRange(r, cur), home: mnHomeRange(r, cur) };
}
function mvTile(ico, label, r, cur) {
  const k = mvCost(r, cur);
  return `<li class="mv-tile">${icon(ico)}<small>${esc(label)}</small><b>${esc(k.local)}</b>${k.home ? `<small class="mv-home">${esc(k.home)}</small>` : ''}</li>`;
}

// The city's card on the Practical tab.
// Big stations (data/moves.json cities[id].big): one tip each, folded so the card stays short.
function mvBigHtml(c) {
  const list = c.moveDrop?.big || [];
  if (!list.length) return '';
  return `<details class="lv-fold mv-big" data-keep="mv-big"><summary>${icon('pin')}Big stations${icon('down')}</summary><ul class="lv-list">${list.map(([n, t]) => `<li>${icon('train')}<span><b>${esc(n)}</b><small>${esc(t)}</small></span></li>`).join('')}</ul></details>`;
}

function aroundHtml(c) {
  const a = c.around;
  if (!a) return '';
  const cur = c.currency;
  const pay = a.pay
    .map(
      ([k, t]) =>
        `<li class="mv-pay mv-pay-${k}">${icon(MV_PAY_ICON[k] || 'card')}<span>${esc(t)}</span></li>`,
    )
    .join('');
  const tiles = [
    a.ride && mvTile('train', 'One ride', a.ride, cur),
    a.taxi && mvTile('taxi', '15 min taxi', a.taxi, cur),
    a.pass && mvTile('calendar', a.pass[0], [a.pass[1], a.pass[1]], cur),
    a.last &&
      `<li class="mv-tile mv-last">${icon('moon')}<small>Last ride</small><b>${esc(mvClock(a.last))}</b></li>`,
  ].filter(Boolean);
  const roles = [
    ['map', 'map', 'Find the way'],
    ['taxi', 'taxi', 'Call a car'],
  ]
    .map(([role, ico, label]) => {
      const xs = a.apps.filter((x) => x[1] === role).map((x) => x[0]);
      return xs.length
        ? `<li class="mv-app">${icon(ico)}<small>${label}</small><b>${esc(xs.join(' · '))}</b></li>`
        : '';
    })
    .join('');
  const links = [external(a.url, 'Wikivoyage ↗'), a.src && external(a.src, 'Official ↗')]
    .filter(Boolean)
    .join(' · ');
  return `<section class="aroundcard" id="qg-around" aria-labelledby="mv-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('route')}</span><div><h3 id="mv-h-${c.id}">Getting around</h3><p>Day to day in ${esc(c.name)}</p></div></header>${qgTransit(c)}<h4 class="mv-sub">Pay for rides</h4><ul class="mv-pays">${pay}</ul>${tiles.length ? `<ul class="mv-tiles">${tiles.join('')}</ul>` : ''}${roles ? `<ul class="mv-apps">${roles}</ul>` : ''}${a.tip ? `<p class="mv-tip">${icon('star')}<span>${esc(a.tip)}</span></p>` : ''}${mvBigHtml(c)}<p class="mv-fine">${a.rough ? 'A rough guide, not checked yet' : `${a.ride || a.taxi || a.pass ? 'Rough fares, each · checked' : 'Checked'} ${esc(MV_CHECKED)}`} · ${links}</p></section>`;
}
