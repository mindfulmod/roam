// Going home, made calm. The last day has its own worries: when to check out and where the bags
// go, when to leave for the airport, the tax-free forms, the coins left over, what customs at
// home allows, and the flat first days back. So:
//   - the city's Practical tab carries a "Going home" card: check-out and bags, how early to be
//     at the airport and the ride there (Getting in, the other way), tax back for the country,
//     last coins, and customs at home
//   - on the trip's last day, Today carries the same as a short road: check out, leave by (from
//     the flight time, kept on this phone), tax stamp, fly, with the folds below it; the day
//     before says "Tomorrow: going home"
//
// Data: data/leave.json countries{name:{tax:{how, min?, cur?, over?, eu?, note?, src?}, bags?}},
// attached as c.leave by build.mjs (CITY_DETAIL, so the trip's offline copy keeps it).
// Airport times follow the usual airline and TSA advice (2 h within a country, 3 h abroad).

// How a refund works, as three stops on a road.
const LV_STEPS = {
  stamp: [
    ['receipt', 'In the shop', 'Ask for the tax-free form'],
    ['passport', 'Before check-in', 'Customs check, buys with you'],
    ['coin', 'Then', 'Refund desk, kiosk or app'],
  ],
  japan: [
    ['receipt', 'In the shop', 'Show your passport, pay full price'],
    ['passport', 'Before check-in', 'Customs kiosk, buys with you'],
    ['coin', 'Then', 'Refund the way the shop said'],
  ],
  after: [
    ['receipt', 'In the shop', 'Ask for the tax refund form'],
    ['passport', 'Before check-in', 'Customs may look at the buys'],
    ['coin', 'After passport control', 'Refund counter'],
  ],
  desk: [
    ['receipt', 'In the shop', 'Keep the original receipt'],
    ['phone', 'Before the airport', 'The TRS app saves time'],
    ['coin', 'After security', 'TRS desk, buys in your carry-on'],
  ],
};
const LV_TAX_SRC = 'https://www.ricksteves.com/travel-tips/money/vat-refunds';

// Customs back home. Canada in full (most of the app's travellers); a few others as a link.
const LV_HOME = {
  Canada: {
    tiles: [
      ['clock', '24 h away', 'CA$200 free'],
      ['calendar', '48 h+', 'CA$800 free'],
      ['cup', 'Alcohol', '1.5 L wine or 8.5 L beer'],
      ['food', 'Declare', 'All food, plants, animals'],
      ['coin', 'Declare', 'Cash CA$10,000+'],
    ],
    go: [
      'https://www.canada.ca/en/border-services-agency/services/arrivecan',
      'Advance Declaration',
    ],
    src: 'https://travel.gc.ca/returning/customs/bringing-to-canada/personal-exemptions-mini-guide',
    who: 'travel.gc.ca',
  },
  'United States': {
    src: 'https://www.cbp.gov/travel/us-citizens/know-before-you-go',
    who: 'CBP',
  },
  'United Kingdom': { src: 'https://www.gov.uk/duty-free-goods', who: 'GOV.UK' },
};

// The few things that make the last coins easy.
const LV_COINS = [
  ['coin', 'Spend the coins first', 'Exchanges take notes only'],
  ['key', 'Pay part of the stay in cash', 'Card for the rest'],
  ['wallet', 'Keep a few notes', 'For next time, or the ride home'],
  ['ban', 'Skip the airport exchange', 'The worst rate'],
];

// The first days back: holiday glow fades in 1–4 weeks (de Bloom, Tampere University); a gentle
// landing keeps it longer.
const LV_BACK = [
  ['calendar', 'Go back mid-week', 'A short first day'],
  ['star', 'Plan one small thing', 'Something to look forward to'],
  ['camera', 'A photo and a word a day', 'The story makes itself'],
];

// The traveller's home country (src/entry.js), Canada when none is set.
const lvHome = () => (typeof enHome === 'function' ? enHome() : 'Canada');
// Flying home from another country, or within it.
const lvAbroad = (c) => lvHome() !== c.country;
const lvBeThere = (c) => (lvAbroad(c) ? 180 : 120);

// The ride to each airport: Getting in (src/arrive.js), the other way. The easy way, else the first.
function lvRides(c) {
  // A town with no airport of its own: the drive to one (src/roads.js).
  if (!c.arrive) return roReturn(roRides(c));
  // A rental car goes to the airport with you, and half an hour goes to handing it back.
  const drop = vnIn(c.id) && !S.van.last ? 60 : wnRents(c) ? 30 : 0,
    wheels = mvWheels(c);
  const rides = (c.arrive.hubs || [])
    .filter((h) => h.kind === 'air')
    .map((hub) => {
      const ways = hub.ways.filter((w, i, xs) => !w.then && (xs.length === 1 || w.by !== 'walk')),
        way = ways.find((w) => w.easy) || ways[0];
      if (!way) return null;
      const taxi = drop && ways.find((w) => w.by === 'taxi');
      if (taxi)
        return {
          hub,
          way: { by: 'car', line: vnIn(c.id) ? 'By van, and give it back' : 'Your rental car' },
          min: taxi.min.map((m) => m + drop),
        };
      // On a road trip the car you came in is the way to the plane, not the shuttle beside it.
      const road = wheels && ways.find(lvHire);
      if (road) return { hub, way: road, min: road.min.map((m) => m + drop) };
      // A way with a next leg takes that leg's time too.
      const next = hub.ways[hub.ways.indexOf(way) + 1],
        then = next?.then ? next : null,
        min = [way.min[0] + (then?.min[0] || 0), way.min[1] + (then?.min[1] || 0)];
      return { hub, way, min };
    })
    .filter(Boolean);
  return roReturn(rides);
}
// The first airport is the main one (Getting in lists it first).
const lvRide = (c) => lvRides(c)[0] || null;
const lvHire = (w) => w.by === 'car' && /^hire car/i.test(w.line || '');
// Leaving in a car is just the road; "Hire car" is what the card says on the way in.
const lvWay = (r) => (lvHire(r.way) && 'By road') || r.way.line || AR_WORD[r.way.by] || r.way.by;

// "Over €100 in one shop", "Any amount", "Over R250 in all".
function lvMin(t) {
  if (t.min == null) return 'Ask the shop';
  if (!t.min) return 'Any amount';
  return `${t.over ? 'Over' : 'From'} ${priceFmt(t.min, t.cur)}`;
}

function lvTaxHtml(c, slim = false) {
  const t = c.leave?.tax;
  if (!t) return '';
  if (t.how === 'none')
    return `<p class="en-note lv-none">${icon('receipt')}<span>No tax refund for visitors here.</span></p>`;
  const steps = LV_STEPS[t.how] || LV_STEPS.stamp,
    where = c.country === 'South Africa' ? 'For the whole trip' : 'In one shop',
    road = `<ol class="lv-road">${steps.map(([ico, when, what]) => `<li>${icon(ico)}<small>${esc(when)}</small><b>${esc(what)}</b></li>`).join('')}</ol>`;
  return `${slim ? '' : `<h4 class="mv-sub">Tax back</h4>`}<ul class="en-tiles lv-tax"><li class="en-tag en-free">${icon('receipt')}<small>${esc(where)}</small><b>${esc(lvMin(t))}</b></li>${t.eu ? `<li class="en-tag">${icon('passport')}<small>In the EU</small><b>Stamp where you leave it</b></li>` : ''}</ul>${road}${t.note ? `<p class="en-note">${icon('info')}<span>${esc(t.note)}</span></p>` : ''}`;
}

// Things to tap open: last coins, customs at home, first days back.
function lvFolds(c, today = false) {
  const home = lvHome(),
    h = lvAbroad(c) && LV_HOME[home],
    list = (xs) =>
      `<ul class="lv-list">${xs.map(([ico, a, b]) => `<li>${icon(ico)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span></li>`).join('')}</ul>`;
  const coins =
    lvAbroad(c) &&
    `<details class="lv-fold" data-keep="lv-coins"><summary>${icon('coin')}Last coins${icon('down')}</summary>${list(LV_COINS)}</details>`;
  const customs =
    h &&
    `<details class="lv-fold" data-keep="lv-customs"><summary>${icon('passport')}Back in ${esc(home)}${icon('down')}</summary>${h.tiles ? `<ul class="en-tiles">${h.tiles.map(([ico, a, b]) => `<li class="en-tag">${icon(ico)}<small>${esc(a)}</small><b>${esc(b)}</b></li>`).join('')}</ul>` : ''}<p class="lv-links">${h.go ? `${external(h.go[0], `${esc(h.go[1])} ↗`)} · ` : ''}${external(h.src, `What you can bring · ${esc(h.who)} ↗`)}</p></details>`;
  const body = lvBodyBack(c),
    back =
      today &&
      `<details class="lv-fold" data-keep="lv-back"><summary>${icon('home')}First days back${icon('down')}</summary>${body}${list(LV_BACK)}<p class="lv-links">${external('https://www.tuni.fi/en/news/simple-tips-keeping-post-holiday-glow', 'Keeping the glow · Tampere University ↗')}</p></details>`;
  return [coins, customs, back].filter(Boolean).join('');
}

// Home's clock against this city's: the body is set to here by now, so the jump is the other way.
function lvBodyBack(c) {
  if (typeof jlHome !== 'function' || !c.tz) return '';
  const home = jlHome();
  if (!home?.zone || home.zone === c.tz) return '';
  const at = Date.now(),
    clock = (jlOffset(home.zone, at) - jlOffset(c.tz, at)) / 60;
  // The body takes the shorter way round, as in src/jetlag.js: 13 h behind is 11 h ahead.
  let shift = ((clock % 24) + 24) % 24;
  if (shift >= 12) shift -= 24;
  if (Math.abs(shift) < 3) return '';
  // Body set earlier (east): morning light helps; later (west): evening light.
  const east = shift > 0,
    days = Math.ceil(Math.abs(shift) / (east ? 1 : 1.5)),
    settle = days > 7 ? 'a week or more' : `about ${days} days`;
  return `<p class="lv-body">${icon(east ? 'sun' : 'moon')}<span><b>${east ? 'Morning' : 'Evening'} light helps</b><small>Home clock ${String(Math.abs(clock)).replace('.5', '½')} h ${clock > 0 ? 'ahead' : 'behind'} · ${settle} to settle</small></span></p>`;
}

// The tiles at the top: check-out, bags, the airport, the ride.
function lvTiles(c) {
  const be = lvBeThere(c),
    tiles = [
      `<li class="en-tag">${icon('key')}<small>Check out</small><b>Usually 10–11 am</b></li>`,
      `<li class="en-tag">${icon('bag')}<small>Bags</small><b>Most stays keep them</b></li>`,
      `<li class="en-tag en-free">${icon('plane')}<small>At the airport</small><b>${be / 60} h before</b><span class="en-when">${lvAbroad(c) ? 'Flying abroad' : `Flying within ${esc(c.country)}`}</span></li>`,
      ...lvRides(c)
        .slice(0, 2)
        .map(
          (r) =>
            `<li class="en-tag">${icon(AR_ICON[r.way.by] || 'route')}<small>To ${esc(r.hub.code || r.hub.name)}</small><b>${esc(lvWay(r))}</b><span class="en-when">${esc(arTime(r.min))}${r.way.cost?.[1] ? ` · ${esc(mnRange(r.way.cost, c.currency))}` : ''}</span></li>`,
        ),
    ];
  return `<ul class="en-tiles">${tiles.filter(Boolean).join('')}</ul>${c.leave?.bags ? `<p class="en-note">${icon('bag')}<span>${esc(c.leave.bags)}</span></p>` : ''}`;
}

// The card on the city's Practical tab.
function leaveHtml(c) {
  const t = c.leave?.tax,
    src = t?.src || (t?.how === 'none' ? '' : LV_TAX_SRC);
  return `<section class="leavecard" id="city-leave" aria-labelledby="lv-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('home')}</span><div><h3 id="lv-h-${c.id}">Going home</h3><p>Leaving ${esc(c.name)}</p></div></header>${lvTiles(c)}${lvTaxHtml(c)}${lvFolds(c)}<p class="mv-fine">Checked ${esc(LV_CHECKED)}${t && t.how !== 'none' ? ' · rough minimums, rules change' : ''}${src ? ` · ${external(src, 'Tax back ↗')}` : ''}</p></section>`;
}
const LV_CHECKED = 'Dec 2026';

// ------------------------------------------------------------------------------ the last day
const lvFlyKey = (d) => `tr-fly:${d || ''}:${tripEnd()?.id || ''}`;
const lvTaxKey = (d) => `tr-taxbuys:${d || ''}`;
function lvGet(k) {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
}
function lvSet(k, v) {
  if (v) return void keepWrite(k, v);
  try {
    localStorage.removeItem(k);
  } catch {}
}
// "1:45 pm", from minutes after midnight.
function lvClock(m) {
  return jlHour((((m % 1440) + 1440) % 1440) / 60);
}
// The flight home: typed here, else your own ticket, else the group's booking for the day.
const lvFlyAt = (d) =>
  lvGet(lvFlyKey(d)) || tkAt('flight', d) || dyBookedAt('flight', d) || cgLeaves(d);
// When to leave the stay: the flight, less the time at the airport, the tax stop, the ride and a
// quarter hour spare, rounded down to five minutes. A flight so early that this lands before
// midnight is read as tonight's, just after midnight (a red-eye after the last day), not the
// night before the last day. Without a known ride (no airport in Getting in) there is no honest
// leave-by, so the road says when to be at the airport instead.
const lvPlan = (c, d) => lvPlanFor(c, lvFlyAt(d), lvVia(d), lvGet(lvTaxKey(d)) === '1');
// The airport you said you leave from (src/comego.js), or 'land' for a train, bus or car.
const lvVia = (d) => {
  const x = cgMine();
  return x?.to === d ? x.toVia : '';
};
// The ride to that airport, else to the main one.
const lvRideTo = (c, via) =>
  via === 'land' ? null : lvRides(c).find((r) => via && r.hub.code === via) || lvRide(c);
// The same for anyone's flight: src/meetup.js asks for each of the group.
function lvPlanFor(c, fly, via = '', tax = false) {
  const m = fly.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const land = via === 'land',
    ride = land ? 30 : lvRideTo(c, via)?.min[1],
    at = +m[1] * 60 + +m[2] - (land ? 0 : lvBeThere(c)) - (tax ? 30 : 0);
  let flyAt = +m[1] * 60 + +m[2],
    by = ride == null ? at : Math.floor((at - ride - 15) / 5) * 5;
  const late = by < 0;
  if (late) ((flyAt += 1440), (by += 1440));
  return { flyAt, by, late, ride: ride != null, early: !late && by < 600 };
}
function lvLeaveText(c, d) {
  const p = lvPlan(c, d);
  if (!p) return `${lvBeThere(c) / 60} h at the airport, plus the ride`;
  return `${p.ride ? 'Leave by' : 'At the airport by'} ${lvClock(p.by)}`;
}

// Today on the last day: the road home and the folds.
function lvTodayHtml(c, dates) {
  const d = dates.last,
    t = c.leave?.tax,
    taxy = t && t.how !== 'none' && lvAbroad(c),
    fly = lvFlyAt(d),
    tax = lvGet(lvTaxKey(d)) === '1',
    byLand = lvVia(d) === 'land',
    r = lvRideTo(c, lvVia(d)),
    p = lvPlan(c, d);
  // Checking out before dawn: pay the night before. Flying after midnight: keep the bags till dark.
  const out = p?.early
    ? 'Pay the bill the night before'
    : p?.late
      ? 'Ask for a late check-out, or leave your bags'
      : 'Ask them to keep your bags';
  const stops = [
    czAt(d)
      ? ['ship', 'Off the ship', 'Collect your cases on the quay']
      : vnBackToday(d)
        ? ['camper', 'Empty the tanks, fill up', 'Take your things out while it is quiet']
        : ['key', 'Check out', out],
    [
      r ? AR_ICON[r.way.by] || 'route' : 'route',
      `<span class="lv-by">${esc(lvLeaveText(c, d))}</span>`,
      r
        ? `${esc(lvWay(r))} to ${esc(r.hub.code || r.hub.name)} · ${esc(arTime(r.min))}`
        : p
          ? 'Leave early enough for the ride there'
          : byLand
            ? ''
            : 'To the airport',
      true,
    ],
    taxy && tax && ['receipt', 'Tax stamp', 'Before you check your bag'],
    [
      byLand ? 'train' : 'plane',
      byLand ? 'Head home' : 'Fly home',
      p ? `${lvClock(p.flyAt)}${p.late ? ', just after midnight' : ''}` : '',
    ],
  ].filter(Boolean);
  const road = `<ol class="lv-road lv-day">${stops.map(([ico, a, b, raw]) => `<li>${icon(ico)}<b>${raw ? a : esc(a)}</b>${b ? `<small>${raw ? b : esc(b)}</small>` : ''}</li>`).join('')}</ol>`;
  const inputs = `<div class="lv-inputs"><label class="lv-fly">${icon('plane')}My flight <input type="time" id="lv-fly" value="${esc(fly)}"></label>${taxy ? `<button type="button" class="lv-taxbtn" data-action="lv-tax" aria-pressed="${tax}">${icon('receipt')}Tax-free buys</button>` : ''}</div>`;
  const taxFold = taxy
    ? `<details class="lv-fold" data-keep="lv-tax"><summary>${icon('receipt')}Tax back${icon('down')}</summary>${lvTaxHtml(c, true)}</details>`
    : '';
  return `<section class="lv-today" aria-label="Going home"><h3>${icon('home')}Going home</h3>${inputs}${road}${c.leave?.bags ? `<p class="en-note">${icon('bag')}<span>${esc(c.leave.bags)}</span></p>` : ''}${taxFold}${lvFolds(c, true)}</section>`;
}
// The day before: one line, so tonight's packing is not a surprise, and the flight time, so an
// early start shows a day ahead (Today on the last day comes too late for a 6 am flight).
function lvTomorrowHtml(c, dates) {
  const d = dates?.last,
    p = c && lvPlan(c, d),
    when = p ? ` · ${p.ride ? 'leave by' : 'at the airport by'} ${lvClock(p.by)}` : '';
  return `<div class="lv-tomorrow"><p class="rd-line rd-next">${icon('home')}<span>Tomorrow: going home${esc(when)}</span></p>${c ? `<label class="lv-fly">${icon('plane')}My flight <input type="time" id="lv-fly" value="${esc(lvFlyAt(d))}"></label>` : ''}</div>`;
}

// Redraw the road when the flight time or the tax toggle changes, without drawing the page.
function lvRedraw() {
  const box = $('.lv-today'),
    dates = typeof rdDates === 'function' ? rdDates() : null,
    // Yours may end before the others' does, in another city.
    c = dates && rdDayList().at(-1)?.city;
  if (!c) return;
  const tom = $('.lv-tomorrow');
  if (tom) {
    const t = document.createElement('div');
    t.innerHTML = lvTomorrowHtml(c, dates);
    tom.querySelector('.rd-next').replaceWith(t.querySelector('.rd-next'));
  }
  if (!box) return;
  const open = [...box.querySelectorAll('details[open]')].map((x) => x.dataset.keep),
    tmp = document.createElement('div');
  tmp.innerHTML = lvTodayHtml(c, dates);
  const fresh = tmp.firstElementChild;
  for (const k of open) fresh.querySelector(`details[data-keep="${k}"]`)?.setAttribute('open', '');
  box.querySelector('.lv-road').replaceWith(fresh.querySelector('.lv-road'));
}
document.addEventListener('change', (e) => {
  const x = e.target.closest?.('#lv-fly');
  if (!x) return;
  const dates = rdDates();
  lvSet(lvFlyKey(dates?.last), x.value);
  lvRedraw();
});
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="lv-tax"]');
  if (!b) return;
  const dates = rdDates(),
    on = b.getAttribute('aria-pressed') !== 'true';
  lvSet(lvTaxKey(dates?.last), on ? '1' : '');
  b.setAttribute('aria-pressed', String(on));
  lvRedraw();
});
