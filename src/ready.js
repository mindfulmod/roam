// Calm before and during the trip. People worry most about what they might forget (papers,
// bookings, money, plugs, medicines) and, once there, about what today holds and what to do if
// something goes wrong. So the Route tab of a planned trip carries one card that changes with
// the calendar:
//   - before the trip, "Ready to go": a short list made for this trip's countries and places,
//     each row ticked when done, the ones worth doing now marked, a countdown beside it
//   - on the trip, "Today": which day, where, the stops, tomorrow's move, the local emergency
//     numbers as call buttons and the stay's address, big enough to show a driver
//   - afterwards, nothing
// Ticks are kept with the plan (S.checklist, ids start "rd-").

// When each kind of row is worth doing, in days before the first day.
const RD_DUE = {
  passport: 90,
  flights: 75,
  kids: 90,
  babyjab: 60,
  askbaby: 75,
  assist: 30,
  chairfly: 90,
  chairtrain: 90,
  chairways: 21,
  permit: 60,
  onward: 14,
  land: 75,
  back: 90,
  yfcard: 42,
  cover: 30,
  stays: 45,
  health: 42,
  high: 42,
  ride: 14,
  book: 30,
  seats: 30,
  pass: 14,
  insurance: 21,
  drive: 21,
  wheels: 45,
  winroads: 45,
  lights: 45,
  medicine: 14,
  food: 45,
  sleep: 7,
  room: 5,
  wash: 3,
  homescreen: 30,
  bugs: 7,
  air: 7,
  lgbtq: 14,
  drink: 3,
  smoke: 7,
  drone: 7,
  bag: 2,
  pollen: 7,
  away: 10,
  planb: 7,
  tickets: 10,
  calendar: 3,
  quake: 3,
  cash: 7,
  plug: 7,
  data: 7,
  body: 4,
  home: 7,
  airport: 3,
  pack: 3,
  weather: 14,
  hol: 30,
  forms: 3,
  offline: 2,
};
// Things to know, not things to do: they wait in "Good to know", have no tick and are not counted.
// Papers, official warnings and medicines are never in here.
const RD_TIPS = new Set(
  'hol weather sleep room wash body air pollen ride quake senior teen airport home homescreen calendar planb lights'.split(
    ' ',
  ),
);
// Booked long ago by most people. In the last week they share one fold, "Already done?".
const RD_EARLY = new Set([
  'flights',
  'stays',
  'book',
  'seats',
  'pass',
  'health',
  'assist',
  'chairfly',
  'chairtrain',
]);
const RD_LAST = 7;
const RD_MUST = new Set(['Essential', 'Book ahead', 'Online ahead', 'A few days ahead']);
// Must-book, also when the editors wrote it their own way ("Timed tickets", "A month ahead",
// "Essential: timed tickets go on sale on the 10th..."). Not "Recommended", "Same day" or the
// "reserve if offered" / "check the venue" lines.
const rdMust = (p) =>
  RD_MUST.has(p.reservation) ||
  /^(essential|timed|book (timed|a time|seats|ahead)|online|a (day|week|month|few days)|one to|several weeks|weeks ahead|1 to 2)/i.test(
    p.reservation || '',
  );

// Today as a date string, and the plan's first and last days.
function rdDates() {
  if (!S.startDate || !S.trip.length) return null;
  const first = S.startDate,
    span = totalDays() + transferDays(),
    d = new Date(first + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + span - 1);
  const all = d.toISOString().slice(0, 10),
    // Going home before the others: your trip ends on your own last day (src/comego.js).
    mine = cgEnd(first, all);
  return { first, last: mine || all, all, span, today: tlToday() };
}

// Every day of the plan in order, as buildDaysHtml lays them out: city days, then a travel day
// between two cities.
// The Trip page asks dozens of times in one drawing: worked out once there (dayMemo), handed out as
// copies, since some add to a day.
function rdDayList() {
  if (!dayMemo) return rdDayListNow();
  const key =
    'days ' + JSON.stringify([S.startDate, S.trip, S.days, S.nights, S.back, S.cruise, S.van]);
  if (!dayMemo.has(key)) dayMemo.set(key, rdDayListNow());
  return dayMemo.get(key).map((d) => ({ ...d }));
}
function rdDayListNow() {
  const out = [];
  for (let ci = 0; ci < S.trip.length; ci++) {
    const c = C[S.trip[ci]];
    for (const day of citySchedule(c).bins)
      out.push({ city: day.cz?.city || c, items: day.items, day });
    const next = C[S.trip[ci + 1]] || tripBack();
    if (!next) continue;
    // By night you are still here all day: `night`, not `to`, is where you wake up tomorrow.
    const l = leg(c, next);
    // Off the ship in the next city: a day of the cruise, not a train to book.
    if (l.ship) {
      const day = czBin(czDay(czNights()));
      out.push({ city: next, items: [], day });
      continue;
    }
    out.push(l.night ? { city: c, items: [], night: next, leg: l } : { city: c, to: next, leg: l });
  }
  // Back where the trip began: a last morning, and the flight home.
  if (tripBack()) out.push({ city: tripBack(), items: [], back: true });
  const dates = rdDates();
  if (!dates || dates.last === dates.all) return out;
  // Yours end sooner: the others may move on that day, you go home from here.
  out.length = Math.min(out.length, tpDays(dates.first, dates.last) + 1);
  if (out.at(-1).to || out.at(-1).night) out.push({ city: out.pop().city, items: [] });
  return out;
}

const rdCountries = () => {
  const seen = new Map();
  for (const c of [...S.trip.map((id) => C[id]), ...czCities()]) {
    if (c?.countryGuide && !seen.has(c.country)) seen.set(c.country, c.countryGuide);
  }
  return seen;
};
// A line that opens a city's card with the rest of it: where, what, and the whole row to tap.
const rdGo = (id, key, title, say = '') =>
  `<li><button type="button" class="rd-go" data-action="qg-jump" data-id="${id}" data-key="${key}"><span class="sl-rc"><b>${esc(title)}</b>${say ? `<small>${esc(say)}</small>` : ''}</span>${icon('arrow')}</button></li>`;
// Card or cash, drawn as a short road from a card to coins with a marker on it: 1 cards, 3 cash.
const RD_PAY = ['', 'Mostly cards', 'Cards and cash', 'Mostly cash'];
const rdPayPic = (n) =>
  `<svg class="rd-pay-pic" viewBox="0 0 96 28" aria-hidden="true" focusable="false"><rect x="1.5" y="6" width="22" height="16" rx="3"/><path d="M1.5 11.5h22M5 17.5h6"/><path class="road" d="M30 11.5h36M30 16.5h36"/><path d="M73 9.5a10 3.5 0 0 1 20 0a10 3.5 0 0 1-20 0v10a10 3.5 0 0 0 20 0v-10M73 14.5a10 3.5 0 0 0 20 0"/><rect class="mark" x="${[0, 30, 44, 58][n]}" y="7" width="8" height="14" rx="3"/></svg>`;
const rdPayHtml = (n, [lv, say]) =>
  `<details class="rd-pay"><summary>${rdPayPic(lv)}<span class="sl-rc"><b>${esc(n)}</b><small>${RD_PAY[lv]}</small></span>${icon('down')}</summary><p>${esc(say)}</p></details>`;
const rdJoin = (xs) => listNames([...new Set(xs)]);
// A currency by the sign on its notes: "¥", "€", "MX$"; letters only where there is no sign.
const rdCash = (cur) => priceFmt(0, cur).replace(/[\d.,\s]/g, '');

// What the travel clinic is for, each piece of advice once with the countries it goes for. The
// words are the quick guide's own; insurance has its own row, so that sentence stays there.
function rdClinicHtml(clinic) {
  const said = new Map();
  for (const [n, g] of clinic)
    for (const line of g.health.split(/\.\s+/).map((x) => x.replace(/\.?$/, '.'))) {
      if (/^Bring travel insurance( with evacuation cover)?\.$/.test(line)) continue;
      const key = line.replace(/ are advised\.$/, '.');
      said.set(key, [...(said.get(key) || []), n]);
    }
  const by = new Map();
  for (const [line, ns] of said) {
    const who = listNames(ns);
    by.set(who, { n: ns.length, lines: [...(by.get(who)?.lines || []), line] });
  }
  return [...by]
    .sort((a, b) => b[1].n - a[1].n)
    .map(([who, x]) => `<p><b>${esc(who)}</b> ${esc(x.lines.join(' '))}</p>`)
    .join('');
}

// Alcohol, vapes, drones and food at the border: one row, however many of them the trip has.
const RD_BAG = { drink: 'alcohol', smoke: 'vapes', drone: 'drones' };
function rdBagRow(parts) {
  if (parts.length < 2) return parts;
  const out = parts.filter((x) => RD_BAG[x.id]).map((x) => RD_BAG[x.id]);
  return [
    {
      id: 'nobring',
      ico: 'bag',
      title: 'What not to bring',
      short: [
        out.length && listNames(out).replace(/^./, (x) => x.toUpperCase()),
        parts.some((x) => x.id === 'bag') && 'declare all food',
      ]
        .filter(Boolean)
        .join(' · '),
      due: RD_DUE.drone,
      more: parts
        .map(
          (x) =>
            `<h5 class="rd-part">${icon(x.ico)}${esc(x.title)}</h5><p>${esc(x.short)}</p>${x.more}`,
        )
        .join(''),
    },
  ];
}

// The rows for this trip, from its countries' quick guide and the places in its days.
function rdItems() {
  const k = rdCountries(),
    rows = [],
    dates = rdDates(),
    togo = dates ? tpDays(dates.today, dates.first) : null;
  const add = (id, ico, title, short, more = '', auto = false) => {
    // Booked, but for the days the trip had before (src/changed.js).
    const moved = chWord('rd-' + id);
    rows.push({ id, ico, title, short: moved || short, more, auto, moved });
  };
  // Passport date, visa and arrival forms for this trip's countries (src/entry.js).
  const border = enReadyRows();
  // Hajj or Umrah on the trip: booking, visa, vaccine, each by its date (src/journey.js).
  const rite = jnReadyRow();
  if (rite) rows.push(rite);
  // Where the official advice is not to go: read it before anything is booked (src/advice.js).
  rows.unshift(...adReadyRows());
  // A pilgrim walk on the trip: beds, trains, what to practise (src/walks.js).
  rows.push(...cmnReadyRows(), ...crcReadyRows());
  if (border.length) rows.push(...border);
  else if (!budgetOrigin() || S.trip.some((id) => C[id].country !== enHome()))
    add('passport', 'passport', 'Passport', 'Valid 6+ months after you fly home');
  // Tickets kept here are booked already (src/tickets.js). Up the road, the way there is a train or
  // the car (src/weekend.js).
  const flights = tkFlights(),
    [wayIco, wayName, wayWhen] = gwRow();
  // Past the time to book, "2–3 months before" only sounds like being late.
  const wayLate = togo != null && togo < (gwLand() === null ? 45 : 14);
  add(
    'flights',
    wayIco,
    wayName,
    tkWay()[flights] ||
      (lmLate() && lmBook('rd-flights')) ||
      (wayLate ? 'Booked? Tick it off' : wayWhen),
    roFlyHomeHtml(),
    flights === 'both',
  );
  if (gwLand() !== null) rows.at(-1).due = 28;
  // Each child's passport and a consent letter, when kids are along (src/kids.js).
  const kids = typeof kdReadyRow === 'function' ? kdReadyRow() : null;
  if (kids) rows.push(kids, ...kdBabyRows());
  // Help at the airport, when older parents or slower walkers are along (src/gentle.js).
  const assist = typeof gnReadyRow === 'function' ? gnReadyRow() : null;
  if (assist) rows.push(assist);
  // Over-65 prices at this trip's sights and on its trains (src/senior.js).
  // Flying with a wheelchair, its space on the trains, the ways in (src/chair.js).
  rows.push(...whReadyRows());
  // Who still counts as a child, with teenagers along (src/teens.js).
  const teen = tnReadyRow();
  if (teen) rows.push(teen);
  const senior = snReadyRow();
  if (senior) rows.push(senior);
  // Where you sleep in each city: the Where to stay card (src/wherestay.js) helps pick the area.
  // On a trip left open, only as far as it is fixed (src/longtrip.js).
  const beds = [...new Set(S.trip)].filter((id) => C[id] && !ltOpenStop(id)),
    booked = beds.filter((id) => tkBed(id));
  if (beds.length)
    add(
      'stays',
      'pin',
      'Places to sleep',
      booked.length === beds.length
        ? ltLoose()
          ? 'Every fixed stop set'
          : 'Every city set'
        : `${booked.length} of ${beds.length} cities set`,
      `<ul class="rd-beds">${beds
        .map(
          (id) =>
            `<li>${tkBed(id) ? icon('check') : icon('pin')}<b>${esc(C[id].name)}</b>${tkBed(id) ? `<span>${esc(tkBed(id))}</span>` : `${vnIn(id) ? external(vnParksUrl(C[id]), 'Campsites ↗') : ''}${!vnIn(id) && STAY_CITIES.has(id) ? `<button class="inline-link" data-action="ws-jump" data-id="${id}" aria-label="Which area in ${esc(C[id].name)}?">Areas</button>` : ''}<button class="inline-link" data-action="edit-stay" data-id="${id}" aria-label="Add my stay in ${esc(C[id].name)}">${icon('plus')}Add</button>`}</li>`,
        )
        .join(
          '',
        )}</ul>${booked.length < beds.length && !beds.every(vnIn) ? (S.chair ? whRoomHtml() : gnRoomHtml()) : ''}`,
    );
  const places = rdDayList().flatMap((d) => d.items || []),
    all = places.filter((p) => rdMust(p) || p.reservation === 'Recommended'),
    left = tkToBook(all),
    must = left.filter(rdMust),
    worth = left.filter((p) => !rdMust(p));
  if (!left.length && all.some((p) => tkFor(p.id)))
    add('book', 'calendar', 'Book ahead', 'Tickets kept', '', true);
  else if (left.length) {
    // Tickets that open on a set day have a line of their own, so they aren't named twice.
    const dated = bwTickets(),
      line = (b, xs) => {
        const rest = xs.filter((p) => !dated.some((x) => x.id === p.id));
        return rest.length
          ? `<p class="rd-places"><b>${b}</b> ${rest.map(link).join(' · ')}</p>`
          : '';
      };
    const link = (p) =>
      `<button class="inline-link" data-action="place" data-id="${p.id}">${esc(p.name)}</button>`;
    add(
      'book',
      'calendar',
      'Book ahead',
      must.length
        ? `${must.length} must-book${worth.length ? `, ${worth.length} worth it` : ''}`
        : `${worth.length} worth booking`,
      `${dated.length ? bwTicketList(dated) : ''}${line('Must', must)}${line('Worth it', worth)}`,
    );
  }
  // Lift passes, lessons and skis, by when they cost least (src/ski.js).
  // A wedding: where it is, the ride back (src/bigday.js).
  const wed = wgReadyRow();
  if (wed) rows.push(wed);
  const ship = czReadyRow();
  if (ship) rows.push(ship);
  const van = vnReadyRow();
  if (van) rows.push(van);
  const slopes = swReadyRow();
  if (slopes) rows.push(slopes);
  // What the parks on the trip charge, or that they are free on its dates (src/roads.js).
  const pass = roReadyRow();
  if (pass) rows.push(pass);
  // Travel insurance for this trip: what home pays, care costs, what to cover (src/insure.js).
  rows.push(isReadyRow());
  const clinic = [...k].filter(([, g]) =>
    /malaria|yellow fever|travel clinic|typhoid|rabies|hepatitis/i.test(g.health || ''),
  );
  if (clinic.length)
    add(
      'health',
      'health',
      'Travel clinic',
      `${clinic.some(([, g]) => /malaria/i.test(g.health)) ? 'Vaccines and malaria' : 'Vaccines'} · ${togo != null && togo < 35 ? 'still worth a call' : '6 weeks before'}`,
      rdClinicHtml(clinic),
    );
  // Sleeping high or a sight up high: the trip by height, an easy first day (src/high.js).
  const high = hiReadyRow();
  if (high) rows.push(high);
  // Boats that rock and bendy roads on the trip, the seat and the pills (src/ride.js).
  const ride = rsReadyRow();
  if (ride) rows.push(ride);
  // Medicines: what this trip's countries say about the ones you bring (src/meds.js).
  rows.push(mdReadyRow());
  // An allergy or a diet: pens, the airline, the meal on board, the card in each language (src/food.js).
  const eat = fdReadyRow();
  if (eat) rows.push(eat);
  // Checking in: hours, city taxes and door notes for each stay (src/room.js).
  const room = typeof rmReadyRow === 'function' ? rmReadyRow() : null;
  if (room) rows.push(room);
  // Past a week: the days to wash, and how it works in each city (src/wash.js).
  const wash = typeof cwReadyRow === 'function' ? cwReadyRow() : null;
  if (wash) rows.push(wash);
  // Dengue, malaria, ticks or rabies on the trip: repellent, the clinic, hands off (src/bugs.js).
  const bugs = typeof bbReadyRow === 'function' ? bbReadyRow(clinic.length > 0) : null;
  if (bugs) rows.push(bugs);
  // Smoke, smog or dust seasons on the trip's dates: masks, the morning check (src/air.js).
  const air = typeof aqReadyRow === 'function' ? aqReadyRow() : null;
  if (air) rows.push(air);
  // A trip country where same-sex relations are illegal (src/lgbtq.js).
  const lgbtq = typeof lqReadyRow === 'function' ? lqReadyRow() : null;
  if (lgbtq) rows.push(lgbtq);
  // A trip country that bans alcohol or takes it at the airport (src/drink.js).
  const drink = typeof dkReadyRow === 'function' ? dkReadyRow() : null;
  // A trip country that bans vapes (src/smoke.js).
  const smoke = typeof smReadyRow === 'function' ? smReadyRow() : null;
  // A trip country that takes drones at customs (src/drone.js).
  const drone = typeof drReadyRow === 'function' ? drReadyRow() : null;
  // A trip country that wants all food declared at the border (src/bag.js).
  const bag = typeof bgReadyRow === 'function' ? bgReadyRow() : null;
  rows.push(...rdBagRow([drink, smoke, drone, bag].filter(Boolean)));
  // Pollen seasons on the trip's dates: hay fever tablets (src/pollen.js).
  const pollen = typeof poReadyRow === 'function' ? poReadyRow() : null;
  if (pollen) rows.push(pollen);
  // Mail, a key, plants, the heating: home while you're away (src/away.js).
  if (typeof awReadyRow === 'function') rows.push(awReadyRow());
  // Find My, a second card, a paper copy: if the phone is lost (src/planb.js).
  const planb = typeof pbReadyRow === 'function' ? pbReadyRow() : null;
  if (planb) rows.push(planb);
  // QR codes and bookings, gathered on this phone (src/tickets.js).
  rows.push(tkReadyRow());
  // Those times in the phone's own calendar, for when it is locked (src/calalert.js).
  const cal = caReadyRow();
  if (cal) rows.push(cal);
  // The app's icon on the home screen, so the phone opens on what is next (src/homescreen.js).
  const icn = hsReadyRow();
  if (icn && !icn.auto) rows.push(icn);
  // Strong-quake countries on the trip: phone alerts on, the local app (src/quake.js).
  const quake = typeof qkReadyRow === 'function' ? qkReadyRow() : null;
  if (quake) rows.push(quake);
  // Holidays, big weeks and shut Sundays on the trip's dates (src/holidays.js).
  const hol = typeof hdReadyRow === 'function' ? hdReadyRow() : null;
  if (hol) rows.push(hol);
  // Early light, hot nights, a dawn call or loud streets on the trip (src/sleep.js).
  const sleep = slReadyRow();
  if (sleep) rows.push(sleep);
  const cashy = [...k].filter(([, g]) => (g.pay?.[0] || 1) >= 2),
    money = [...new Set(S.trip.map((id) => C[id].currency).filter(Boolean))];
  add(
    'cash',
    'coin',
    cashy.length ? 'Some cash' : 'Cards',
    cashy.length ? `Carry some ${rdJoin(money.map(rdCash))}` : 'Cards work almost everywhere',
    [...k]
      .filter(([, g]) => g.pay?.[1])
      .map(([n, g]) => rdPayHtml(n, g.pay))
      .join(''),
  );
  // Plug adapter and phone data, from each country's sockets and phone facts (src/connect.js).
  const plug = cnPlugRow(),
    data = cnDataRow();
  if (plug) rows.push({ id: 'plug', ico: 'plug', ...plug });
  if (data) rows.push({ id: 'data', ico: 'wifi', ...data });
  // Driving: licence and IDP for the trip's cities where a car helps (src/drive.js).
  const drive = dvReadyRow();
  if (drive) rows.push(drive);
  // Days out of town, by tour or in a rental car; dark evenings for the northern lights (src/winter.js).
  // Winter tires, before the car is booked (src/winroads.js).
  rows.push(...[wnReadyRow(), wrReadyRow(), lnReadyRow()].filter(Boolean));
  // Jet lag: the time difference, nights before, the plane, landing, first days (src/jetlag.js).
  const jl = jlInfo();
  if (jl) add('body', 'moon', 'Body clock', jlShort(jl), jlReadyHtml(jl));
  // Home: when to call, how often to check in, the route sent home once (src/athome.js).
  const hm = hmReadyRow();
  if (hm) rows.push(hm);
  // The airport, step by step, before a first flight abroad (src/fly.js).
  const fly = flReadyRow();
  if (fly) rows.push(fly);
  // Seats for the moves between cities, each with the day it opens (src/moveday.js).
  const seats = tvReadyRow();
  if (seats) rows.push(seats);
  // What to pack for this trip's weather and places (src/pack.js).
  add(
    'pack',
    'bag',
    'Pack',
    pkShort(),
    `${S.startDate && pkCount().l.dated ? `<ul class="pk-tiles mini">${pkList().stops.map(pkTile).join('')}</ul>` : ''}<button class="btn light small" data-action="pk-open">${icon('bag')} Open the list</button>`,
  );
  // Heat, a rainy season or a storm season on the trip's dates (src/wx.js).
  const wx = wxReadyRow();
  if (wx) rows.push(wx);
  add(
    'offline',
    'download',
    'Offline copy',
    offReady() ? 'Kept on this phone' : 'Open the app once on wifi',
    `${kpNote().at ? `<p>Last copy of your trip: ${esc(kpWhen(kpNote().at))}.</p>` : ''}<button class="btn light small" data-action="export">${icon('download')} Save a copy of my trip</button>`,
  );
  return rows.map((r) => ({
    ...r,
    due: r.due ?? RD_DUE[r.id],
    tip:
      RD_TIPS.has(r.id) ||
      // Repellent is packing advice once the clinic row has the malaria part.
      (r.id === 'bugs' && !(r.due > RD_DUE.bugs)) ||
      (r.id === 'cash' && !cashy.length) ||
      // By the last week the pills are sorted: what is left is going slow on day 1.
      (r.id === 'high' && togo != null && togo <= RD_LAST),
    done:
      !r.moved &&
      ((!r.warn && r.auto) ||
        (!r.warn && S.checklist.includes('rd-' + r.id)) ||
        (r.id === 'offline' && offReady()) ||
        (r.id === 'pack' && pkDone()) ||
        (r.id === 'stays' && /^Every/.test(r.short))),
  }));
}

function rdRow(r) {
  const tick = r.tip
    ? ''
    : `<label class="tick rd-tick"><input type="checkbox" data-checklist="rd-${r.id}" aria-label="${esc(r.title)} done" ${r.done ? 'checked' : ''}><span aria-hidden="true">${icon('check')}</span></label>`;
  const top = `${tick}<span class="qg-ico">${icon(r.ico)}</span><span class="qg-main"><span class="qg-top"><h4>${esc(r.title)}</h4>${(r.warn || r.soon) && !r.done ? '<span class="rd-soon">Now</span>' : ''}</span><span class="rd-short">${esc(r.short)}</span></span>`;
  const cls = `rd-row${r.tip ? ' tip' : r.done ? ' done' : ''}${r.warn ? ' warn' : ''}`;
  return r.more
    ? `<details class="${cls}" data-keep="rd-${r.id}"><summary>${top}${icon('down')}</summary><div class="qg-more">${r.more}</div></details>`
    : `<div class="${cls}">${top}</div>`;
}

// "Ready to go": one line until opened, so the plan stays light.
function rdReadyHtml(dates) {
  jlKeepHome(dates?.first);
  const items = rdItems(),
    left = dates ? tpDays(dates.today, dates.first) : null,
    rows = items.filter((r) => !r.tip),
    done = rows.filter((r) => r.done).length,
    // In the last days the arrival forms open: they go up with the passport and the visa.
    rank = (r) => (r.id === 'forms' && left != null && left <= r.due ? RD_DUE.permit : r.due),
    order = [...items].sort((a, b) => a.done - b.done || rank(b) - rank(a)),
    // Before there are dates nothing is due, so nothing is counted either.
    ring = !dates
      ? `<span class="rd-ring rd-idle" aria-hidden="true">${icon('check')}</span>`
      : `<span class="rd-ring" style="--p:${Math.round((done / rows.length) * 100)}" role="img" aria-label="${done} of ${rows.length} ready"><b>${done}</b><small>/${rows.length}</small></span>`,
    when =
      left == null
        ? 'Starts once you pick dates'
        : left === 0
          ? 'Today!'
          : left === 1
            ? 'Tomorrow'
            : left < 22
              ? `${left} days to go`
              : left < 120
                ? `${Math.round(left / 7)} weeks to go`
                : `${Math.round(left / 30.4)} months to go`;
  return `<details class="rd-card rd-ready" data-keep="ready"><summary>${ring}<span class="rd-title"><h2>${done === rows.length ? 'All set' : 'Ready to go'}</h2><small>${icon('calendar')}${esc(when)}</small></span>${offSlot()}${icon('down')}</summary><div class="rd-rows" id="rd-rows">${rdGroupsHtml(order, left)}</div></details>`;
}

// Twenty-six rows at once is a wall. Only what's worth doing now stays out (at least 3, so months
// ahead still shows the next steps). The rest wait in folds that show their icons: "Later", by
// when; "Already done?", in the last week, for what was booked long ago; "Good to know", for
// advice with nothing to tick; and "Done". A row moves by itself when its time comes.
function rdSplit(order, left) {
  const now = [],
    later = [],
    early = [],
    tips = [],
    done = [],
    wait = [],
    last = left != null && left <= RD_LAST;
  // Some cities with a bed and one without is a gap, not a forgotten tick; airport help can be
  // asked for until two days before.
  const old = (r) =>
    last &&
    !lmLate() &&
    RD_EARLY.has(r.id) &&
    !(r.id === 'stays' && !r.short.startsWith('0 ')) &&
    !(r.id === 'assist' && left >= 2);
  for (const r of order) {
    if (r.tip) tips.push(r);
    else if (r.done) done.push(r);
    else if (r.warn || r.soon) now.push(r);
    // Decided days ago: what a short trip can do without is not on the list (src/soon.js).
    else if (lmWaits(r)) wait.push(r);
    else if (old(r)) early.push(r);
    else if (left != null && left <= r.due) now.push(r);
    else later.push(r);
  }
  while (now.length < 3 && later.length) now.push(later.shift());
  // A fold of one or two rows saves nothing.
  if (later.length < 3) now.push(...later.splice(0));
  if (early.length < 2) now.push(...early.splice(0));
  return { now, later, early, wait, tips, done };
}
// "Later" by when, so a long list reads as a few short ones.
const RD_WHEN = [
  [60, 'Two months before or more'],
  [28, 'A month or so before'],
  [10, 'Two or three weeks before'],
  [0, 'The last week'],
];
function rdLaterHtml(rows) {
  const at = (r) => RD_WHEN.find(([d]) => r.due >= d)[1];
  return rows
    .map(
      (r, i) =>
        `${i && at(rows[i - 1]) === at(r) ? '' : `<h5 class="rd-when">${at(r)}</h5>`}${rdRow(r)}`,
    )
    .join('');
}
function rdGroupsHtml(order, left) {
  const { now, later, early, wait, tips, done } = rdSplit(order, left),
    fold = (key, label, rows, ics, body = rows.map(rdRow).join('')) =>
      rows.length
        ? `<details class="rd-more rd-fold" data-keep="${key}"><summary><span class="rd-more-t">${label}</span><span class="rd-more-ic" aria-hidden="true">${ics ? rows.map((r) => icon(r.ico)).join('') : ''}</span>${icon('down')}</summary><div class="rd-more-body">${body}</div></details>`
        : '';
  return (
    now.map(rdRow).join('') +
    fold(
      'rd-early',
      `Already done? · ${early.length}`,
      early,
      true,
      `${early.map(rdRow).join('')}<button type="button" class="btn light small rd-all" data-action="rd-all">${icon('check')} Yes, all done</button>`,
    ) +
    fold('rd-later', `Later · ${later.length}`, later, true, rdLaterHtml(later)) +
    fold('rd-wait', `Can wait, or skip · ${wait.length}`, wait, true) +
    fold('rd-tips', 'Good to know', tips, true) +
    fold('rd-done', `Done · ${done.length}`, done, false)
  );
}
// "Yes, all done": ticks every row of its fold.
function rdTickAll(btn) {
  for (const t of btn.closest('.rd-fold').querySelectorAll('.rd-tick input:not(:checked)')) {
    t.checked = true;
    t.dispatchEvent(new Event('change', { bubbles: true }));
  }
  btn.remove();
}

// "110 police · 119 ambulance, fire" -> call buttons.
function rdCalls(text) {
  const out = [],
    cap = (t) => t.charAt(0).toUpperCase() + t.slice(1),
    call = (n, what) =>
      out.push(
        `<a class="rd-call" href="tel:${n}">${icon('phone')}<b>${n}</b><small>${esc(cap(what))}</small></a>`,
      );
  // "112 (100 police, 102 ambulance)", "999 or 112", "10111 police", "107 ambulance (Buenos Aires)".
  for (const part of String(text || '').split(/·|;/)) {
    const m = part.trim().match(/^(\d{2,5})((?:\s+or\s+\d{2,5})*)\s*(?:\(([^)]*)\))?\s*(.*)$/);
    if (!m) continue;
    const what = (m[4] || 'all emergencies').split(',')[0].trim();
    for (const n of [m[1], ...(m[2].match(/\d{2,5}/g) || [])]) call(n, what);
    for (const sub of (m[3] || '').split(',')) {
      const inner = sub.trim().match(/^(\d{2,5})\s*(.*)$/);
      if (inner) call(inner[1], inner[2]);
    }
  }
  return out.join('');
}

// "Today", on the trip: open at the top of the Route tab.
// One-handed reach: on phones "What now?" rides just above the tab bar while the top of Today is
// read, with "I'm here" and Help beside it, then settles into its place in the card (position:
// sticky, src/reach.css). Desktop shows the plain row.
function rdDockHtml(here, stops, trail) {
  return `<div class="rd-dock">${trail ? '' : nnTodayHtml(here, stops)}<div class="rd-dock-more" aria-label="Quick"><a class="rd-dock-btn" href="${esc(snShared() ? `#/log?trip=${snShared()}` : tpPhoneLog())}">${icon('pin')}<span>I'm here</span></a><button type="button" class="rd-dock-btn rd-dock-help" data-action="help" data-id="${here.id}" aria-label="Something wrong?">${icon('shield')}<span>Help</span></button></div></div>`;
}
function rdTodayHtml(dates) {
  const list = rdDayList(),
    i = tpDays(dates.first, dates.today),
    d0 = list[i];
  if (!d0) return '';
  // Open stops first, the busiest early one leading; shut ones last (src/crowd.js).
  const d = dyToday(d0, dates.today);
  const c = d.city,
    here = d.to ? d.to : c,
    k = here.countryGuide || {},
    next = list[i + 1],
    stay = S.stays[here.id],
    areas = (d.items || []).map((p) => p.area).filter((x, j, a) => x && a.indexOf(x) === j);
  const title = d.to
    ? `${c.name} to ${d.to.name}`
    : d.night
      ? `${d.leg.mode.split(',')[0]} to ${d.night.name}`
      : d.day?.rite
        ? d.day.rite
        : d.day?.edge?.wed === 'day'
          ? wgName()
          : d.items.length
            ? areas.slice(0, 2).join(' & ') || c.name
            : d.back
              ? 'Going home'
              : feTitle(d.day?.edge) || 'A free day';
  // A travel day: the road from check-out to check-in, seats and bags (src/moveday.js).
  const stops = d.to
    ? tvShow(c, d.to)
      ? tvTodayHtml(c, d.to, dates.today)
      : `<p class="rd-line">${icon(tvIcon(c, d.to))}<span>${esc(d.leg.mode)}${d.leg.minutes ? ' · ' + esc(durationLabel(d.leg.minutes)) : ''}${tvFlyNote(c, d.to) ? `<br><small>${esc(tvFlyNote(c, d.to))}</small>` : ''}</span></p>`
    : d.night
      ? tvTodayHtml(c, d.night, dates.today)
      : d.items.length
        ? // Walk or ride minutes between the stops (src/around.js), each a tap to directions.
          `<div class="rd-stops">${mvStopsHtml(c, d.items, (p) => `<button class="rd-stop${S.visited.includes(p.id) ? ' done' : ''}${crShutOn(p, dates.today) ? ' cr-off' : ''}" data-action="place" data-id="${p.id}">${photoTag(p.id)}<span>${d.at?.[p.id] ? `<time class="dy-at">${tpClock(d.at[p.id])}</time>` : ''}${esc(p.name)}</span></button>`)}</div>`
        : d.day?.rite || d.back
          ? '' // a day of walking the Camino: Next up has it; flying home, the road below
          : d.day?.edge || c.safari
            ? `<p class="rd-line">${icon(d.day?.edge ? 'bag' : 'sun')}${feEmpty(d.day?.edge) || SR_FREE}</p>`
            : stillNote('rest', 'Rest, wander, or add a place');
  // The last day carries the road home (src/leave.js); the day before says it is coming.
  const last = i === list.length - 1 && !d.to,
    go = next?.to || next?.night,
    tomorrow =
      go && !d.to
        ? `<p class="rd-line rd-next">${icon(tvIcon(c, go))}<span>Tomorrow: ${esc(tvMode(c, go))} to ${esc(go.name)}${next.to && tvFlyNote(c, go) ? `<br><small>${esc(tvFlyNote(c, go))}</small>` : ''}</span></p>${tvTomorrowHtml(c, go, tpShift(dates.today, 1))}`
        : i === list.length - 2 && !d.to && !d.night
          ? lvTomorrowHtml(list.at(-1).city, dates)
          : next?.back
            ? lvTomorrowHtml(next.city, dates)
            : '';
  // Arriving somewhere new: the first day of the trip, or a flying travel day. A train day's own
  // road already says where it lands, so the airports would only be noise there.
  // The first day can be the one in the air: then landing, and all that comes with it, is the next.
  const road = d.to && tvShow(c, d.to),
    air = Boolean(d.day?.edge?.air),
    since = i - (feLanding()?.off || 0),
    arrive =
      ((since === 0 && !d.to) || d.to || cgJoins(dates)) && !road && (here.arrive || here.arrival)
        ? `<details class="rd-arrive"${here.arrive && new Date().getHours() < 17 ? ' open' : ''}><summary>${icon('plane')}Getting in${icon('down')}</summary>${here.arrive ? arriveHtml(here, true) : `<p>${esc(here.arrival)}</p>`}</details>`
        : '';
  // What matters at this hour leads; the rest waits, folded, in "More for today".
  // Once the flight home has gone, the city's evening is somebody else's.
  const flown = nuPick(dates)?.end,
    { now, more } = flown
      ? { now: hmTodayHtml(here, i, dates.today), more: [] }
      : air
        ? { now: '', more: [] }
        : rdMoment(here, d, i, dates.today, Boolean(arrive), since);
  // Three countries in a week: the one number that works in all of them.
  const cz = d.day?.cz,
    // On the ship: no city's numbers, and nothing nearby to eat.
    sea = cz && czAboard(cz),
    calls = sea || cz?.lost ? '' : rdCalls(d.day?.trail ? '112' : k.emergency);
  return `<section class="rd-card rd-today" aria-label="Today"><div class="rd-head"><span class="rd-ring rd-day" style="--p:${Math.round(((i + 1) / list.length) * 100)}" role="img" aria-label="Day ${i + 1} of ${list.length}"><b>${i + 1}</b><small>/${list.length}</small></span><span class="rd-title"><span class="eyebrow">Today · ${esc(d.day?.trail ? 'On the trail' : cz ? (cz.kind === 'port' ? 'In port' : 'Your cruise') : here.name)}</span><h2>${esc(title)}</h2></span>${offSlot()}<button class="iconbtn" data-action="rd-day" data-id="${i + 1}" aria-label="Open today in the day plan">${icon('down')}</button></div>${nuHtml()}${czTodayHtml(cz)}${stops && (d.items?.length || d.day?.miss?.length) ? cgTheirs(dates, d.day) : ''}${sea ? '' : stops}${dyTodayHtml(d, list)}${last ? lvTodayHtml(here, dates) : ''}${since <= 0 ? arrive : ''}${now ? `<div class="rd-now">${now}</div>` : ''}${snTodayHtml(
    here.id,
    (d.items || []).map((p) => p.id),
  )}${geTodayHtml()}${air ? '' : rdDockHtml(here, d.to ? [] : d.items || [], d.day?.trail || sea || cz?.like || cz?.lost)}${czTomorrow(dates.today) || tomorrow}${since <= 0 ? '' : arrive}${rdMoreHtml(more)}<div class="rd-help">${calls ? `<div class="rd-calls" aria-label="Emergency numbers in ${esc(here.country)}">${calls}</div>` : ''}<div class="rd-tools">${stay ? `<button class="btn light small rd-staybtn" data-action="rd-stay" data-id="${here.id}">${icon('pin')} My stay</button>` : ''}${here.say?.length ? `<button class="btn light small rd-staybtn" data-action="say" data-id="${here.id}">${icon('chat')} Say it</button>` : ''}${flTodayButton(d, i)}${fdButton(here, 'btn light small rd-staybtn')}<button class="btn light small rd-staybtn" data-action="sf-share" data-id="${here.id}">${icon('share')} Let someone know</button><button class="btn light small rd-staybtn" data-action="help" data-id="${here.id}">${icon('shield')} Something wrong?</button></div></div></section>`;
}

// Today's small lines, sorted by the hour: mornings get the weather, the crowds and the body
// clock; evenings get the night chip, the way back and the last ride. A line that already said its
// piece elsewhere on the card (the Getting in card has the tap card and the taxis) waits in More.
// Returns { now, more: [[icon, label, html]] }.
// `since` counts days from the landing.
function rdMoment(here, d, i, date, arriving, since = i) {
  const h = new Date().getHours(),
    eve = h >= 17,
    am = h < 11,
    travel = Boolean(d.to),
    now = [],
    more = [];
  // In a park, the town's crowds, kitchens and last trains are somebody else's day (src/parks.js).
  const fair = !travel && fwIn(d.items);
  const put = (show, ico, label, html) => {
    if (!html) return;
    if (show) now.push(html);
    else more.push([ico, label, html]);
  };
  // From hut to hut the city is behind you (src/walks.js).
  if (d.day?.trail && cmnTrail(date)) {
    put(true, 'home', 'Tonight', cmnTodayHtml(date, h));
    put(hmTodayShow(here, i, date), 'home', 'Home', hmTodayHtml(here, i, date));
    put(true, 'cloud', 'Weather', wxFcHtml(here, date));
    put(uvTodayNow(here, date) || !uvFor(here, date), 'sun', 'Sun', uvTodayHtml(here, date));
    put(mdTodayNow(here, date), 'pill', 'Medicine', mdTodayHtml(here, date));
    put(false, 'leaf', 'Pollen', poSeasonToday(here, date));
    return { now: now.join(''), more };
  }
  // On a cruise: the port's own weather, sun and light; nothing about hotels, trains or the night there.
  const cz = d.day?.cz;
  if (cz) {
    const ashore = cz.kind === 'port' && !cz.lost && !cz.like && !czAboard(cz);
    if (ashore) {
      put(true, 'lantern', 'Festival', hdFestHtml(here, date));
      put(
        true,
        'calendar',
        'Shut today',
        crTodayHtml(
          (d.items || []).filter((p) => crShutOn(p, date)),
          date,
        ),
      );
      put(true, 'sun', 'Weather', rdWeatherHtml(here, date));
      put(uvTodayNow(here, date), 'sun', 'Sun', uvTodayHtml(here, date));
      put(h < 12, 'shirt', 'Wear today', etTodayHtml(here, d));
      put(false, 'stairs', 'On foot', ezTodayHtml(here, d.items));
      put(false, 'receipt', 'Fair prices', frTodayHtml(here));
      put(false, 'drop', 'Toilets', looTodayHtml(here));
    }
    put(mdTodayNow(here, date), 'pill', 'Medicine', mdTodayHtml(here, date));
    put(hmTodayShow(here, i, date), 'home', 'Home', hmTodayHtml(here, i, date));
    return { now: now.join(''), more };
  }
  // A festival held on this very day, in the city you sleep in; from the afternoon, tomorrow's
  // (src/holidays.js). A parade closes streets and starts early: worth more than the weather.
  put(true, 'lantern', 'Festival', hdFestHtml(here, date));
  put(h >= 15, 'lantern', 'Tomorrow', hdFestTomorrow(rdDayList()[i + 1]?.city, date));
  // Winter roads before a drive, and the evening before (src/winroads.js).
  put(h < 15, 'car', 'Roads', wnRoadHtml(here, d, date) || vnRoadsHtml(d));
  // The day you fetch the van or give it back, and where to stand tonight (src/vancard.js).
  put(true, 'camper', 'Camper van', vnTodayHtml(here, d, date, h));
  if (!travel) {
    // A shut stop matters all day; beating the crowds only before they come.
    const shut = crTodayHtml(
        (d.items || []).filter((p) => crShutOn(p, date)),
        date,
      ),
      early = crTodayHtml(
        (d.items || []).filter((p) => !crShutOn(p, date)),
        date,
        d.at,
      );
    put(true, 'calendar', 'Shut today', shut);
    // A holiday or big week today, or the weekly rule: shops shut Sundays (src/holidays.js).
    const hol = hdTodayHtml(here, date) || '';
    put(h < 12 || hol.includes('hd-real'), 'calendar', 'Days off', hol);
    // A morning ticket sets the start: nobody is told to be somewhere else at eight.
    const booked =
      tkList().some((t) => t.day === date && t.at && t.at < '10:30') || bzOn(date)?.[0] < 10.5;
    // Once the quiet hour has gone, saying so helps nobody.
    put(am && !booked, 'clock', 'Crowds', booked || fair ? '' : early);
    // One weather line: the usual high and low, with heat or storms in the same chip.
    const wx = rdWeatherHtml(here, date);
    put(h < 15 || (!eve && /wx-today/.test(wx)), 'sun', 'Weather', wx);
    // On foot today: how far between stops, which stop is a climb (src/legs.js).
    const foot = ezTodayHtml(here, d.items);
    put(ezTodayNow(here, d.items, am), 'stairs', 'On foot', foot);
    put(false, 'walk', 'Go easy', foot && !(S.gentle && ezEasy()) ? ezSwitch(' small') : '');
    // A rest after lunch with little ones or slower walkers, leading around midday (src/gentle.js).
    put(gnTodayNow(), 'moon', 'Rest time', gnTodayHtml(here, d, date));
    // The first two days in a high city, and a high sight today (src/high.js).
    put(hiTodayNow(here, d, i, am), 'peak', 'Up high', hiTodayHtml(here, d, i));
    // Lunch before kitchens close, dinner late or early, at the hour there (src/hours.js).
    const oh = ohToday(here);
    put(oh.lead, 'food', 'Meal times', fair ? '' : oh.html);
    // A temple, mosque or onsen today: what to wear or bring, before leaving (src/manners.js).
    // Bring, under Next up, already asks for the same things when they are for today.
    put(h < 12 && !brWears(here, d), 'shirt', 'Wear today', etTodayHtml(here, d));
  }
  put(true, 'train', 'Half fare', tnRideHtml(here, since));
  if (!travel) put(tnSplitNow(), 'fork', 'Split up', tnSplitHtml());
  put(true, 'wheel', 'Wheelchair', whTodayHtml(here, i));
  if (travel) put(true, 'peak', 'Up high', hiTodayHtml(here, d, i));
  // A timed entry too early to reach from the stay that morning (src/nextup.js).
  put(true, 'moon', 'Sleep nearer', nuNearHtml(date));
  // Park shuttle seats that go on sale two days before (src/bookwhen.js).
  put(true, 'ticket', 'Seats open', bwTodayHtml(date));
  // A boat that rocks or a bendy road today: the seat and the pills, before setting off (src/ride.js).
  put(h < 15, 'ship', 'Ride', rsTodayHtml(here, d));
  // A ski day: who is where, the lift hours, when you meet (src/ski.js).
  if (!travel) put(true, 'ski', 'Skiing', swTodayHtml(here, date));
  // A day at a theme park, and the evening before it (src/parks.js).
  if (fair) now.unshift(fwTodayHtml(d, date));
  if (eve) put(true, 'fair', 'Tomorrow', fwEveHtml(rdDayList()[i + 1], tpShift(date, 1)));
  // A wedding today, tomorrow or last night (src/bigcard.js).
  const wed = wgTodayHtml(here, date);
  if (wed) now.unshift(wed);
  // On safari: the shape of the day, and the guard after dark (src/safari.js).
  if (!travel) put(true, 'paw', 'Safari', srTodayHtml(here));
  // A trick to know at one of today's stops, before setting off (src/traps.js).
  put(h < 13, 'shield', 'Heads-up', tpTodayHtml(here, d));
  // Something small to look for, never more than a line in the fold (src/spots.js).
  put(false, 'eye', 'To spot', spTodayHtml(here, d));
  // It leads for two days, then waits in More.
  put(!eve && since < 2, 'sun', 'Body clock', jlTodayHtml(since, date));
  put(eve, 'moon', 'After dark', fair ? '' : sfTodayHtml(here));
  // Out alone: a running "back by" leads; travelling alone, the pick waits in More (src/solo.js).
  put(soTodayNow(here), 'solo', 'Out alone', soTodayHtml(here));
  // Home: the clock there, a good time to call, "I'm OK" and how today feels (src/athome.js).
  put(hmTodayShow(here, i, date), 'home', 'Home', hmTodayHtml(here, i, date));
  put(eve || (!arriving && since === 0), 'card', 'Getting around', fair ? '' : mvTodayHtml(here));
  put(false, 'receipt', 'Fair prices', frTodayHtml(here));
  put(false, 'drop', 'Toilets', looTodayHtml(here));
  // A wash day: the usual way and its price, leading all day (src/wash.js).
  put(true, 'shirt', 'Wash day', cwTodayHtml(here, i));
  // Mosquito months: repellent in the morning for dengue, before dusk elsewhere (src/bugs.js).
  // It leads on the first two days in a city, then waits in More.
  put(
    bbTodayNow(here) && rdDayList()[i - 2]?.city !== here,
    'drop',
    'Mosquitoes',
    bbTodayHtml(here, date),
  );
  // A beach among today's stops: the flag to read, the lifeguards (src/beach.js).
  put(h < 15, 'wave', 'Beach', bcTodayHtml(here, d));
  // The air forecast: a chip when it passes AQI 100, filled in when it comes; else a hazy season
  // line in More (src/air.js).
  put(true, 'cloud', 'Air', aqTodayHtml(here, date));
  put(false, 'cloud', 'Air', aqSeasonToday(here, date));
  // High pollen in the live forecast (Europe), else a season line in More (src/pollen.js).
  put(h < 13, 'leaf', 'Pollen', poTodayHtml(here, date));
  put(false, 'leaf', 'Pollen', poSeasonToday(here, date));
  // UV 6+ in the day's forecast: shade, hat, sunscreen, leading until 3 pm (src/sun.js).
  put(
    !travel && (uvTodayNow(here, date) || !uvFor(here, date)),
    'sun',
    'Sun',
    travel ? '' : uvTodayHtml(here, date),
  );
  // Passport on you where the law wants the real one or ID (src/entry.js); up front on arrival.
  put(arriving && since === 0, 'passport', 'ID', enTodayHtml(here));
  // Cars keep the other side from home: which way to look first, up front on arrival day.
  put(arriving, 'walk', 'Crossing', dvTodayHtml(here));
  // Adrenaline pens in the heat, the first two days of a hot stop (src/food.js).
  put(!eve && rdDayList()[i - 2]?.city !== here, 'needle', 'Pens', fdTodayHtml(here, date));
  // Medicine time in local time, leading in the two hours before it (src/meds.js).
  put(mdTodayNow(here, date), 'pill', 'Medicine', mdTodayHtml(here, date));
  // The day you reach a city: when check-in opens and the door code (src/room.js).
  // A travel day's own road has it at its last step.
  if (!d.night && !(travel && tvShow(d.city, d.to)))
    put(
      since === 0 || travel || Boolean(rdDayList()[i - 1]?.night),
      'key',
      'Checking in',
      rmTodayHtml(here),
    );
  // Sunset, dark and golden light; back from the trail before dark (src/dusk.js).
  if (!travel) put(duskNow(here, d, date), 'sun', 'Sunset', duskTodayHtml(here, d, date));
  // Winter roads tomorrow (src/winroads.js), and tonight's northern lights sky (src/winter.js).
  put(eve, 'car', 'Roads', eve ? wnRoadHtml(here, rdDayList()[i + 1], tpShift(date, 1), true) : '');
  put(h >= 12, 'star', 'Northern lights', lnTodayHtml(here, date));
  // Leave times in the phone's calendar; up front once the plan has moved on (src/calalert.js).
  put(caMoved(), 'calendar', 'Calendar', caTodayHtml());
  // Shops shut tomorrow: buy water and snacks today (src/holidays.js).
  put(eve, 'bag', 'Tomorrow', hdTomorrowHtml(here, date));
  // Tonight's light and sounds, and a calm word on a first night somewhere new (src/sleep.js).
  put(h >= 19, 'moon', 'Tonight', slTodayHtml(here, d, i, date));
  return { now: now.join(''), more };
}

// The usual weather and, in heat or storm season, the chip that opens what to do, as one row.
function rdWeatherHtml(c, date) {
  // A forecast heatwave or cold snap (src/wx.js) sits under the usual line; fills in when it comes.
  return rdUsualWeather(c, date) + wxFcHtml(c, date);
}
function rdUsualWeather(c, date) {
  const wx = wxTodayHtml(c, date),
    pk = pkTodayHtml(c, date);
  if (!wx) return pk;
  if (!pk) return wx;
  const w = c.climate,
    m = Number(date.slice(5, 7)) - 1;
  return wx.replace(
    '</span>',
    `<small class="rd-temp pk-today">Usually ${w.hi[m]}° / ${w.lo[m]}°</small></span>`,
  );
}

// The folded rest of the day: its icons show on the closed fold, so it says what is inside
// without words.
function rdMoreHtml(more) {
  if (!more.length) return '';
  return `<details class="rd-more" data-keep="rd-more"><summary><span class="rd-more-t">More for today</span><span class="rd-more-ic" aria-hidden="true">${[...new Set(more.map(([ico]) => ico))].map((x) => icon(x)).join('')}</span>${icon('down')}</summary><div class="rd-more-body">${more.map(([, , html]) => html).join('')}</div></details>`;
}

// The card for the plan's dates, or nothing once the trip is over.
function rdCardHtml() {
  if (!S.trip.length) return '';
  const dates = rdDates();
  if (dates && dates.today > dates.last) return dates.today <= dates.all ? cgHomeHtml(dates) : '';
  // The others are there and you are still on your way: what is left to get ready.
  const wait = dates && dates.today >= dates.first && cgBefore(dates);
  if (wait)
    return lmFlyHtml(dates) + cgWaitHtml(dates, wait) + rdReadyHtml({ ...dates, first: wait.from });
  if (dates && dates.today >= dates.first) return rdTodayHtml(dates);
  return rdReadyHtml(dates);
}

// A tick changes the ring and the row in place, without drawing the page again.
function rdTicked(input) {
  // A small tick inside a row (Home while you're away) counts itself first.
  if (/^(aw|pb)-/.test(input.dataset.checklist || '')) return awTicked(input);
  const row = input.closest('.rd-row');
  if (!row) return;
  row.classList.toggle('done', input.checked);
  const card = row.closest('.rd-ready'),
    all = card.querySelectorAll('.rd-tick input'),
    done = [...all].filter((x) => x.checked).length,
    ring = card.querySelector('.rd-ring');
  // Before there are dates the ring counts nothing.
  if (!ring.classList.contains('rd-idle')) {
    ring.style.setProperty('--p', Math.round((done / all.length) * 100));
    ring.setAttribute('aria-label', `${done} of ${all.length} ready`);
    ring.querySelector('b').textContent = done;
  }
  card.querySelector('.rd-title h2').textContent = done === all.length ? 'All set' : 'Ready to go';
  if (input.checked) row.querySelector('.rd-soon')?.remove();
  if (done === all.length) toast('All set. Enjoy the trip!');
}

// The stay's name and address, large, to show a driver or ask the way.
function rdShowStay(cid) {
  const s = S.stays[cid],
    c = C[cid];
  if (!s) return;
  showModal(
    `<div class="rd-stay"><span class="eyebrow">${esc(c.name)}</span><h2>${esc(s.label)}</h2>${sayHereLine(c)}${s.address ? `<p class="rd-address">${esc(s.address)}</p>` : ''}${rmDoorBig(cid)}<div class="actions">${external(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`, `${icon('route')} Directions`, 'btn')}<button type="button" class="btn light" data-action="rm-door" data-id="${cid}">${icon('key')} Door notes</button></div></div>`,
    'My stay',
  );
}

// Opens today's day in the plan below and brings it into view.
function rdOpenDay(n) {
  const d = $(`.trippage details[data-keep="day-${n}"]`);
  if (!d) return;
  // A day behind you sits in the fold above today's, one of a long trip in its city's.
  for (let x = d; x; x = x.parentElement.closest('details')) x.open = true;
  d.scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}

// A row opened inside a closed fold (kept open from last time, or opened from elsewhere)
// opens its fold too, so it never opens out of sight.
document.addEventListener(
  'toggle',
  (e) => {
    const d = e.target;
    if (d.open && d.matches?.('.rd-fold .rd-row')) d.closest('.rd-fold').open = true;
  },
  true,
);
