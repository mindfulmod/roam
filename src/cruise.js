// A cruise: the ship is the hotel, and every port is a few hours that end at a set time. What people
// fear is one thing, the ship leaving without them, so each day ashore is planned back from it.
//
//   - S.cruise: { on, ship, city, p, day, gap, board, sail, off, fare, ports }. It sails from `city`
//     (port `p`) on `day` and comes back there: its days are inside that city's stay, as a hut to hut
//     walk's are (src/walks.js). `ports` has one entry per day between: { sea, p } or { p, n, go, at,
//     to, back }: the port, or a name of your own, the city to spend the day in, and its hours. A sea
//     day's `p` is what the ship sails past: a glacier (COSTS.cruise.views).
//     It has its own date: moving the trip never moves it (czWarn says what no longer fits).
//   - `end`: the port it ends in, when that is another one (Vancouver to Seward). Its city has to come
//     next in the trip: then the ship is the move between the two (czHop), and the day you get off is
//     that travel day, not one more day of the stay it sailed from.
//   - Facts: data/ports.json. COSTS.ports has every port's name and cities; how to get to town comes
//     with those cities' details (c.ports). A ride nobody publishes the minutes of says so.
//   - Back on board an hour before the ship leaves, unless you typed another time; turn back for it by
//     the longest ride given, and time to spare on top (czBy).
//   - A port day's `city` in rdDayList is where you are, so words, numbers and papers are right.
//
// The cards are in src/cruisecard.js, the sheets in src/cruisesheet.js.

const CZ_BACK = 60, // minutes before sailing everyone has to be on board
  CZ_SPARE = 30, // to spare on the way back; twice that by train or after a long ride
  CZ_LAND = 30, // from the ship getting in to walking off it (our guess)
  CZ_BOAT = 30, // more, each way, where small boats bring you in
  CZ_GUESS = 60, // a ride nobody gives minutes for
  CZ_BOARD = 180, // before sailing, while you have no boarding time
  CZ_FLY = 300, // from the ship getting in to a flight home
  CZ_NEAR = 60; // this close to turning back, it leads over the next sight
// The cruise: the port and city it sails from, its day, and where it calls (src/cruise.js). `gap` is
// how many days into the stay it sails, while there are no dates. The fare stays on this phone.
function cleanCruise(z) {
  if (z?.on !== true) return { on: false };
  const time = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : ''),
    name = (t) => (typeof t === 'string' ? t.trim().slice(0, 40) : ''),
    slug = (t) => (/^[a-z-]{2,30}$/.test(t) ? t : ''),
    whole = (n, most) => Math.min(most, Math.max(0, Math.round(Number(n)) || 0));
  return {
    on: true,
    ship: name(z.ship),
    city: validCity(z.city) ? z.city : '',
    p: slug(z.p),
    ...(COSTS.ports?.[z.end] && z.end !== z.p && { end: z.end }),
    day: validDate(z.day) ? z.day : '',
    gap: whole(z.gap ?? 1, 30),
    board: time(z.board),
    sail: time(z.sail),
    off: time(z.off),
    fare: whole(z.fare, 1e7),
    ports: (Array.isArray(z.ports) ? z.ports : []).slice(0, 40).map((x) =>
      x?.sea === true
        ? { sea: true, ...(COSTS.cruise.views[x.p] && { p: x.p }) }
        : {
            p: slug(x?.p),
            n: name(x?.n),
            go: validCity(x?.go) ? x.go : '',
            at: time(x?.at),
            to: time(x?.to),
            back: time(x?.back),
          },
    ),
  };
}
S.cruise = cleanCruise(S.cruise);
const czOn = () =>
  S.cruise.on && S.trip.includes(S.cruise.city) && S.cruise.ports.length ? S.cruise : null;
const czPort = (id) => COSTS.ports?.[id] || null;
// The port a city's cruises leave from.
const czPortOf = (city) => {
  const has = (f) => Object.entries(COSTS.ports).find(([, p]) => f(p.c))?.[0];
  return has((c) => c[0] === city) || has((c) => c.includes(city)) || '';
};
const czTime = (t) => (t ? nuMins(t) : null);
// Which day of the stay it sails on, from 0.
const czFrom = () =>
  S.startDate && S.cruise.day ? tpDays(tkFirstDay(S.cruise.city), S.cruise.day) : S.cruise.gap;
// While there are dates, `gap` follows them: on hold, the ship still sails on the same day of the stay.
function czSync() {
  const z = S.cruise;
  if (!z.on || !z.day || !S.startDate || !S.trip.includes(z.city)) return;
  const gap = tpDays(tkFirstDay(z.city), z.day);
  if (gap >= 0 && gap <= 30 && gap !== z.gap) S.cruise = { ...z, gap };
}
const czNights = () => S.cruise.ports.length + 1;
// The city it sails from, when the trip isn't there: it was taken out, or the booking pasted in names a
// port nowhere near. '' when all is well.
function czAway() {
  const z = S.cruise,
    c = czPort(z.p)?.c || [];
  if (!z.on || !z.ports.length) return '';
  if (!S.trip.includes(z.city)) return S.trip.find((id) => c.includes(id)) || c[0] || z.city;
  return !c.length || c.includes(z.city) ? '' : S.trip.find((id) => c.includes(id)) || c[0];
}
// Where a cruise ends in another city: that city, once it comes next in the trip.
const czTo = () => {
  const z = czOn(),
    c = z?.end ? czPort(z.end).c : [],
    next = z && (S.trip[S.trip.indexOf(z.city) + 1] || backOf(S));
  return next !== z?.city && c.includes(next) && !c.includes(z.city) ? C[next] : null;
};
function czHop(a, b) {
  return Boolean(b) && a?.id === S.cruise.city && czTo() === b;
}
// The days it takes of the stay it sails from.
const czSpan = () => S.cruise.ports.length + (czTo() ? 1 : 2);

// Day `k` of the cruise: 0 you board, the last you get off.
function czDay(k) {
  const z = czOn(),
    n = z?.ports.length;
  if (!z || k < 0 || k > n + 1) return null;
  const home = C[z.city],
    date = S.startDate && S.cruise.day ? tpShift(z.day, k) : '',
    base = { k, date, city: home, name: czPort(z.p)?.n || shortName(home) };
  if (k === 0)
    return {
      ...base,
      kind: 'on',
      to: czTime(z.sail) ?? 1020,
      ride: home.ports?.[z.p]?.go[z.city]?.on,
    };
  if (k === n + 1) {
    const to = czTo(),
      ride = to?.ports?.[z.end]?.go[to.id];
    return {
      ...base,
      kind: 'off',
      name: czPort(z.end)?.n || base.name,
      city: to || home,
      at: czTime(z.off) ?? 480,
      // From the dock to the city it ends near: the coach that meets ships, or the way there.
      ride: ride && { say: ride.say, min: ride.min?.[1], url: to.ports[z.end].url, ...ride.off },
    };
  }
  const x = z.ports[k - 1];
  const view = x.sea && COSTS.cruise.views[x.p];
  if (x.sea) return { ...base, kind: 'sea', name: view?.name || 'At sea', view };
  const port = czPort(x.p),
    here = C[x.go || port?.c[0] || port?.like] || null,
    // A country with no city here brings its own facts (port.f).
    fact = here?.ports?.[x.p] || port?.f,
    // Into the city, or to the town by the dock where we have no city.
    ride = x.go ? fact?.go[x.go] : fact?.town,
    at = czTime(x.at) ?? 480,
    // Leaving after midnight is still this day's.
    to = (czTime(x.to) ?? 1080) + (x.to && czTime(x.to) <= at ? 1440 : 0),
    typed = czTime(x.back),
    back = typed === null ? to - CZ_BACK : typed + (typed < at ? 1440 : 0),
    boat = port?.how === 'tender',
    min = x.go || ride ? (ride?.min?.[1] ?? CZ_GUESS) : 0,
    by = back - min - (min >= 45 ? 2 : 1) * CZ_SPARE - (boat ? CZ_BOAT : 0);
  return {
    ...base,
    kind: 'port',
    name: x.n || port?.n || (here && shortName(here)) || 'A port',
    city: here || home,
    // Nowhere in the app knows this port: its words and numbers are not ours to give.
    lost: !here,
    // Another place in the same country: its numbers and words hold, its weather and streets don't.
    like: !x.go && !port?.c.length && Boolean(here),
    go: x.go,
    at,
    to,
    back,
    by: nuFive(by),
    in: at + CZ_LAND + (boat ? CZ_BOAT : 0) + min,
    how: port?.how || '',
    say: ride?.say || '',
    see: (!x.go && fact?.see) || [],
    advice: port?.f && [port.f.country, port.f.advice],
    known: Boolean(ride?.min),
    q: fact?.q || `${x.n || port?.n || ''} cruise port`,
    url: fact?.url || '',
    fee: fact?.fee || '',
  };
}
const czAt = (date) =>
  czOn() && S.startDate && S.cruise.day ? czDay(tpDays(S.cruise.day, date)) : null;
// On the ship by now, or ticked off as back on it.
const czAboard = (d, mins = nuMins(tlNow())) =>
  d.kind === 'sea' ||
  (d.kind !== 'off' &&
    (mins >= (d.back ?? d.to) || nuDone(d.date).includes(d.kind === 'on' ? 'cz-on' : 'cz-back')));
const czDays = () =>
  czOn() ? Array.from({ length: S.cruise.ports.length + 2 }, (_, k) => czDay(k)) : [];
// The countries it calls at, beyond the trip's own.
const czCities = () => czDays().flatMap((d) => (d.kind === 'port' && !d.lost ? [d.city] : []));

// What fits ashore: what you saved there first, then the best of it, by the hour to turn back.
function czPicks(d) {
  if (!d.go || !d.city.items?.length) return [];
  const c = C[d.go],
    all = c.items.map((p) => P[p.id]),
    win = { from: d.in / 60, to: d.by / 60 },
    ok = (p) => !p.excursion && hav(c, p) < 40,
    mine = all.filter((p) => S.saved.includes(p.id) && ok(p));
  if (win.to - win.from < 1) return [];
  const held = fePick(mine, win, c, d.date);
  return fePick(
    all.filter((p) => p.kind === 'see' && !held.includes(p) && ok(p)),
    win,
    c,
    d.date,
    held,
  );
}
const czTitle = (d) =>
  ({ on: 'Boarding day', sea: d.view?.name || 'A day at sea', off: 'Off the ship', port: d.name })[
    d.kind
  ];
const czSub = (d) =>
  ({
    on: `On board before ${lvClock(d.to)}`,
    sea: d.view ? 'Seen from the ship' : 'Nothing to catch',
    off: `In at ${lvClock(d.at)}`,
    port: `${lvClock(d.at)} to ${lvClock(d.back)}`,
  })[d.kind];
// One day of it, as a day of the plan.
function czBin(d) {
  const items = d.kind === 'port' ? czPicks(d) : [];
  return {
    items,
    hours: items.length ? plannedHours(items) : 0,
    excursion: true,
    label: '',
    note: '',
    rite: czTitle(d),
    sub: czSub(d),
    cz: d,
  };
}
// The city's days with the cruise in them; the days around it keep what they can hold.
function czSchedule(c, sch) {
  const z = czOn();
  if (!z || c.id !== z.city) return null;
  const from = czFrom(),
    end = from + czSpan(),
    kept = new Set(
      sch.bins
        .flatMap((b, i) => (b.agreed && (i < from || i >= end) ? b.items : []))
        .map((p) => p.id),
    ),
    sights = sch.bins.flatMap((b) => b.items).filter((p) => !kept.has(p.id)),
    around = cmnAround(
      c,
      sights,
      sch.bins.map((_, i) => i).filter((i) => !sch.bins[i].agreed && (i < from || i >= end)),
      sch.bins.length,
    );
  return {
    ...sch,
    unplaced: [...new Set([...sch.unplaced, ...around.left])],
    bins: sch.bins.map((bin, i) => {
      const d = i >= from && i < end && czDay(i - from);
      if (d) {
        return czBin(d);
      }
      const items = around.out.get(i);
      return bin.agreed ? bin : { ...bin, items: items || [], hours: plannedHours(items || []) };
    }),
  };
}

// ---------------------------------------------------------------- Next up
const CZ_NEEDS = {
  on: [
    ['czpass', 'ticket', 'Boarding pass'],
    ['passport', 'passport', 'Passport, in your hand bag'],
    ['meds', 'pill', 'Medicines and chargers too'],
    ['cznight', 'shirt', 'Clothes for tonight: cases come late'],
  ],
  port: [
    ['czcard', 'card', 'Cabin card and photo ID'],
    ['czsheet', 'camera', 'A photo of today’s sheet, with the port agent’s number'],
    ['water', 'drop', 'Water'],
  ],
  off: [
    ['passport', 'passport', 'Passport, and what is in the safe'],
    ['charger', 'plug', 'Chargers and cables'],
  ],
};
const czNeeds = (kind) => CZ_NEEDS[kind].map(([id, ico, t]) => ({ id, ico, t }));
// What has an hour on a date (nuTimed in src/nextup.js).
function czEvents(day) {
  const d = czAt(day);
  if (!d || d.kind === 'sea') return [];
  const z = S.cruise;
  if (d.kind === 'on') {
    const at = czTime(z.board) ?? d.to - CZ_BOARD,
      ride = d.ride?.min ?? C[z.city].ports?.[z.p]?.go[z.city]?.min?.[1];
    return [
      {
        at,
        title: `Board ${z.ship || 'the ship'}`,
        ico: 'ship',
        verb: 'Boards',
        id: 'cz-on',
        by: at - (ride ?? CZ_GUESS) - CZ_SPARE,
        way: d.ride
          ? d.ride.say
          : !ride
            ? 'ride time not confirmed'
            : ride > 45
              ? `allow ${durationLabel(ride)} to ${d.name}`
              : `${ride} min by taxi`,
        needs: czNeeds('on'),
      },
    ];
  }
  if (d.kind === 'off')
    return [
      {
        at: d.at,
        title: 'Off the ship',
        ico: 'ship',
        verb: 'Gets in',
        id: 'cz-off',
        way: d.ride?.say,
        needs: czNeeds('off'),
      },
    ];
  return [
    {
      at: d.back,
      title: 'Back on board',
      ico: 'ship',
      verb: 'Be on board',
      id: 'cz-back',
      by: d.by,
      near: d.back - d.by + CZ_NEAR,
      hold: d.by,
      needs: [],
    },
  ];
}
// "Tomorrow Genoa, ashore from 8 am".
function czNextSay(d) {
  const x = czDay(d.k + 1);
  return !x
    ? ''
    : x.kind === 'port'
      ? `Tomorrow ${x.name}, from ${lvClock(x.at)}`
      : x.kind === 'sea'
        ? x.view
          ? `Tomorrow ${x.name}, from the ship`
          : 'Tomorrow at sea'
        : S.cruise.end
          ? `Tomorrow ${x.name}, off the ship`
          : 'Tomorrow, home port';
}
// Before the ship is in, once you are back on it, and all day at sea; null while you are ashore.
function czNow(today, mins) {
  const d = czAt(today);
  if (!d) return null;
  const done = nuDone(today);
  // Off in a port far from its city: the way there is what comes next.
  if (d.kind === 'off')
    return d.ride?.say &&
      mins < d.at + 240 &&
      !done.includes('cz-ride') &&
      (mins >= d.at || done.includes('cz-off'))
      ? {
          id: 'cz-ride',
          title: `To ${shortName(d.city)}`,
          ico: 'bus',
          way: d.ride.say,
          needs: czNeeds('off'),
        }
      : null;
  const aboard = {
    id: `cz-night-${today}`,
    title: 'On board',
    ico: 'ship',
    way: czNextSay(d),
    quiet: true,
  };
  if (d.kind === 'sea') return { ...aboard, title: czTitle(d) };
  if (d.kind === 'on') return done.includes('cz-on') || mins >= d.to ? aboard : null;
  if (done.includes('cz-back') || mins >= d.to) return aboard;
  if (mins < d.at && !done.includes(`cz-in-${today}`))
    return {
      at: d.at,
      title: `${d.name}`,
      ico: 'ship',
      verb: 'Gets in',
      id: `cz-in-${today}`,
      needs: czNeeds('port'),
    };
  if (mins < d.back) return null;
  return {
    id: 'cz-back',
    title: `The ship leaves at ${lvClock(d.to)}`,
    ico: 'ship',
    way: 'Tap Done once you’re on board',
    needs: [],
  };
}
// Where you are, for the message to someone at home (src/safe.js).
function czWhere(date) {
  const d = czAt(date);
  if (!d) return null;
  const ship = S.cruise.ship || 'a cruise ship';
  return [
    d.kind === 'port'
      ? `I’m on ${ship}. Today: ${d.name}, back on board by ${lvClock(d.back)}.`
      : d.kind === 'sea'
        ? `I’m on ${ship}, at sea all day. I may have no signal.`
        : `${d.kind === 'on' ? 'Boarding' : 'Getting off'} ${ship} in ${d.name} today.`,
    czDay(d.k + 1)?.kind === 'port' && `${czNextSay(d)}.`,
  ].filter(Boolean);
}

// ---------------------------------------------------------------- what doesn't fit
// [{ say, fix? }], what matters most first. `fix` is 'fit', 'sooner' or 'longer'.
function czWarn() {
  const away = czAway(),
    z = czOn();
  if (away)
    return [
      {
        say: `It sails from ${czPort(S.cruise.p)?.n || shortName(C[away])}. ${S.trip.includes(away) ? 'Plan it from' : 'Add'} ${shortName(C[away])}`,
        ...(!(S.startDate && tlToday() >= S.startDate) && { fix: 'fit' }),
      },
    ];
  if (!z) return [];
  const out = [],
    from = czFrom(),
    total = S.days[z.city] || C[z.city].days,
    end = from + czSpan(),
    to = czTo(),
    last = czPort(z.end),
    begun = S.startDate && tlToday() >= S.startDate,
    add = (say, fix) => out.push({ say, ...(fix && !begun && { fix }) });
  if (last && !to && !last.c.includes(z.city))
    add(
      ...(czEndAt() < 0
        ? [`We don’t know the way home from ${last.n} yet`]
        : [`It ends in ${last.n}. Add ${shortName(C[last.c[0]])} for the way home`, 'fit']),
    );
  if (from < 0 || from >= total)
    add(`You’re not in ${shortName(C[z.city])} the day it sails`, 'fit');
  else if (end > total) add('You’re home before the cruise is', 'fit');
  else if (to && end < total)
    add(`The plan is still in ${shortName(C[z.city])} after it sails`, 'fit');
  else {
    if (from === 0 && z.city === S.trip[0] && gwLand() === null)
      add('You land the day it sails. A late flight means missing it', 'sooner');
    const fly =
      S.startDate && !to && end === total && z.city === S.trip.at(-1) && rdDates()
        ? lvFlyAt(rdDates().last)
        : '';
    if (fly && nuMins(fly) - (czTime(z.off) ?? 480) < CZ_FLY)
      add('Your flight is less than 5 hours after the ship gets in', 'longer');
  }
  return out;
}
// Where its last city goes in the trip: right after the one it sails from. -1 where we have no city
// there, or you have been to it earlier in the trip.
function czEndAt() {
  const c = czPort(S.cruise.end)?.c || [],
    from = S.trip.indexOf(S.cruise.city),
    at = S.trip.findIndex((id) => c.includes(id));
  return !c.length || (at >= 0 && at < from && !(at === 0 && from === S.trip.length - 1))
    ? -1
    : from + 1;
}
// The coaches to the first port and from the last, dollars each; null where nobody publishes one.
const czCoach = () => {
  const [on, off] = [czDay(0), czDay(czNights())].map((d) => d?.ride?.usd || 0);
  return on || off ? { on, off } : null;
};
// The nights on board for the city's price: no hotel, the tips the line adds each night, and half a
// day's spending on the days ashore (ours). The fare is its own line.
const CZ_TIPS = 12, // euros a night, an adult: MSC, Mediterranean
  CZ_TIPS_US = 18; // US dollars: Holland America, 2026
// It calls in the United States, or starts there: its passport rules, and its nightly charge.
const czUs = () => [S.cruise, ...S.cruise.ports].some((x) => czPort(x.p)?.us);
function czCost(c, days, people, nights) {
  const z = czOn();
  if (!z || c.id !== z.city) return null;
  const n = Math.min(czNights(), nights),
    ports = z.ports.filter((x) => !x.sea).length,
    tips = (czUs() ? CZ_TIPS_US : toUSD(CZ_TIPS, 'EUR')) * people * n;
  return {
    n,
    cz: true,
    stay: [tips, tips],
    daily: dailyUSD(c).map(
      (x) => (x * 0.5 * ports + (czCoach()?.on || 0) + (czCoach()?.off || 0)) / Math.max(1, n),
    ),
  };
}
