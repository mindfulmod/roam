// Next up: the one line at the top of Today that answers "what's next, where, and when do we
// leave?" so nobody has to hold the day in their head, with your tickets beside it and
// what to bring under it (src/bring.js).
//
// The next thing with a time leads once it is near: a ticket (src/tickets.js), the travel day's
// train (src/moveday.js), the flight home (src/leave.js) or a meeting point (src/groupease.js).
// Until then it is the next stop you haven't been to. In the evening, tomorrow's first timed thing.
// It moves on by itself: by the clock, by "I'm here" in the log, by a place ticked as visited, or
// by its own tick. Drawn again each minute while on the screen; never a sound or a nudge.

const NU_NEAR = 180; // minutes ahead from which a timed thing leads over the next stop
const NU_GRACE = 10; // still "now" for this long after its time
const NU_SPARE = 10; // slack on top of the walk or ride
const NU_OVER = 90; // a stop this long past its time is behind you, logged or not
const NU_STOPS_UNTIL = 19 * 60; // no more "next stop" after this
const NU_DINNER_UNTIL = 21 * 60; // but dinner and the lights keep going
const NU_NIGHT = 240; // after the evening's last thing, how long "back to your stay" leads
const NU_FIRST = { early: 465, open: 540 }; // the calm hour at a busy sight: before 8, or at opening
let nuTick = null;

const nuMins = (at) => {
  const [h, m] = at.split(':').map(Number);
  return h * 60 + m;
};
const nuDoneKey = (day) => `tr-nextup:${day}`;
const nuDone = (day) => lvGet(nuDoneKey(day)).split(',').filter(Boolean);

// The places in the day's log that you were at: the group's on a shared trip, else your own.
function nuToday(day) {
  const trip = snShared(),
    stops = (trip ? tsVisits(trip)?.visits : tlRead().stops) || [];
  return stops.filter((s) => s.date === day && !s.away).map((s) => s.place);
}
// Today's stops already behind you: ticked here, ticked as visited, or in today's log.
const nuBeen = (day) => new Set([...nuDone(day), ...S.visited, ...nuToday(day)]);
// When the last thing was ticked today, in minutes, or null: the next stop can't have been before it.
const nuTickKey = (day) => `tr-nextup-at:${day}`;
const nuTicked = (day) => Number(lvGet(nuTickKey(day))) || null;
const nuPoint = (p) => (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null);
// When to leave `from` to be at `to` by `at`, or null when there is no road to add up.
const nuBy = (at, from, to, here) =>
  from && to && from !== to && !(from.id && from.id === to.id)
    ? at - mvLeg(from, to, here).min - NU_SPARE
    : null;
// By air: the ride to the airport, then the hours to be there first. Without a known ride, when to
// be at the airport.
function nuAir(at, from, to) {
  // Lisbon to Seville has no border either: both are in Schengen.
  const near =
      from.country === to.country || (from.entry?.zone && from.entry.zone === to.entry?.zone),
    there = at - (near ? 120 : 180),
    ride = lvRide(from)?.min[1];
  return ride == null ? { gate: there } : { by: there - ride - 15 };
}
const nuFive = (m) => Math.floor(m / 5) * 5;

// About when a day's first stop is worth reaching: before the crowds, else by its best hour. Only
// "about": nothing here is booked.
function nuAbout(p, day = tlToday()) {
  const r = timeRank(p);
  if (swIs(p)) return swStart(C[p.cityId], day);
  if (fwIs(p) && p.fw) return fwGate(p);
  // The first game drive goes out as the sun comes up.
  if (r === 0 && C[p.cityId]?.safari) return SR_DAWN;
  const about = crEarly(p)
    ? S.gentle
      ? NU_FIRST.open
      : NU_FIRST[p.crowd.calm]
    : // Any hour will do: a first stop at ten.
      r === 2 && !/lunch|midday/i.test(p.bestTime || '')
      ? 600
      : DY_ABOUT[r];
  // Teenagers sleep in: nothing before ten that has no ticket (src/teens.js).
  // Short winter days and winter opening hours (src/winter.js).
  return bzAfter(wnAbout(p, S.kids === 'teen' ? Math.max(about, 600) : about, day), day);
}
// "About 9 am · leave by 8:30 am", for a first stop with no time of its own: { about, leave }.
// `until` is the next thing with a time, which the stop must not run into.
function nuFirst(p, from, here, until = Infinity, day = tlToday()) {
  if (!cityReady(p.cityId)) return {}; // its best hour is not here yet
  // The gates of a park have an hour of their own, however far it is.
  if (fwIs(p) && p.fw) {
    const by = nuBy(fwGate(p), from, nuPoint(p), here);
    return { about: fwGate(p), gates: true, ...(by != null && { leave: nuFive(by) }) };
  }
  // Far out of town the road is the morning: when to set off, not a guess at when you get there.
  if (from && nuPoint(p) && nuFar(from, p, here) && timeRank(p) <= 2) {
    const set = wnSetOff(
      here,
      day,
      S.kids === 'teen' ? 540 : timeRank(p) === 0 && !S.gentle ? 420 : 480,
    );
    return until < set + 2 * mvLeg(from, p, here).min + 60 ? {} : { leave: set, trip: true };
  }
  // The morning after a night out for the lights starts late.
  const about = Math.max(
      nuAbout(p, day),
      wnLateNight(day) ? 600 : 0,
      wgAfter(day) ? WG_SLOW * 60 : 0,
    ),
    by = nuBy(about, from, nuPoint(p), here);
  return by == null || until < about + 60 ? {} : { about, leave: nuFive(by) };
}

const NU_FAR = 75; // minutes each way from which a stop is a day trip
const nuFar = (from, p, here) => Boolean(from && p && mvLeg(from, p, here).min > NU_FAR);
// Where you wake up: a bed ticket for the night before (a night out by Machu Picchu), else the stay.
function nuBed(day, c) {
  const x = new Date(day + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() - 1);
  const eve = x.toISOString().slice(0, 10),
    t = tkList().find((t) => t.kind === 'stay' && t.day === eve && nuPoint(t.spot));
  return t ? nuPoint(t.spot) : nuPoint(S.stays[c.id]);
}

// A timed entry the morning's trains can't make from the stay, with no bed near it yet: say so on
// every day before it, while there is still time to book one.
function nuNearHtml(today) {
  const t = tkList().find((t) => {
    const r = validPlace(t.place) && P[t.place].reach;
    if (!r?.sleep || !t.at || !(t.day > today) || nuMins(t.at) >= nuMins(r.before)) return false;
    const bed = nuBed(t.day, C[P[t.place].cityId]);
    return !bed || hav(bed, P[t.place]) > r.far;
  });
  if (!t) return '';
  const eve = new Date(t.day + 'T12:00:00Z');
  eve.setUTCDate(eve.getUTCDate() - 1);
  return `<div class="hi-todaybox"><button type="button" class="rd-line hi-today" data-action="tk-new">${icon('moon')}<span><b>Sleep in ${esc(P[t.place].reach.sleep)} on ${esc(tvDay(eve.toISOString().slice(0, 10)))}</b><small>${esc(`${P[t.place].name} at ${lvClock(nuMins(t.at))} is too early from here. Got a bed? Add it as a ticket`)}</small></span></button></div>`;
}

// Everything with a time on one day of the plan, in minutes after midnight today (offset: 1440
// for tomorrow). `from` is where you probably set off from, for the leave-by.
function nuTimed(dates, list, day, offset, from) {
  const d = list[tpDays(dates.first, day)],
    out = [];
  if (!d) return out;
  const here = d.to || d.city,
    // The ride out of this city today; by night, you are here until it goes.
    to = d.to || d.night,
    station = to && !tvDrive(d.city, to) ? tvRide(d.city, to) + tvGate(d.city, to) : 0,
    home = nuHome(day, dates, d),
    // In the city you travel to today, nothing is a ride from this morning's bed.
    start = (p) => (d.to && from && p && hav(from, p) > 60 && hav(d.to, p) < 60 ? null : from);
  let train = to && !tvDrive(d.city, to) ? tvTrainAt(day, d.city, to) : null,
    fly = home?.flyAt ?? null;
  for (const t of tkList().filter((x) => x.day === day && x.at && !x.far)) {
    // A park's ticket says when it opens; when to be there is fwNext's to say (src/parks.js).
    if (fwIs(P[t.place]) && fwIn(d.items)) continue;
    const at = nuMins(t.at),
      p = nuPoint(
        validPlace(t.place) ? P[t.place] : t.spot || (t.kind === 'stay' && S.stays[here.id]),
      ),
      ev = { at, title: t.title, ico: tkIcon(t), ticket: t };
    if (t.kind === (to && tvFlies(d.city, to) ? 'flight' : 'train') && to) {
      // The day's own train: one line, not two. Its time is the ticket's.
      if (train !== null && Math.abs(at - train) <= 5) train = null;
      ev.by = at - station;
    } else if (t.kind === 'flight' && home && Math.abs(at - (home.flyAt % 1440)) <= 5) {
      fly = null;
      ev.at = home.flyAt;
      if (home.ride) ev.by = home.by;
      else ev.gate = home.by;
    } else if (t.kind === 'flight') {
      // Changing planes on the way: you are at the airport already.
      if (
        out.some((e) => e.ticket?.kind === 'flight') ||
        (day === lmFirst(dates) && lmOut().length)
      )
        ev.way = 'change planes';
      // The flight out leaves from home, not from the city it goes to.
      else if (day === lmFirst(dates) && gwLand() === null)
        Object.assign(ev, { gate: lmGate(at), home: true });
      else Object.assign(ev, nuAir(at, d.city, d.to || d.city));
    } else if (p) {
      ev.go = p;
      ev.by = nuBy(at, start(p), p, here);
      // Out of town with a published time (data/reach.json): say which train.
      ev.way = (start(p) && mvRoad(from, p, here)?.words) || '';
      // A park shuttle's time is when it leaves its car park: the drive ends there.
      const lot = p.reach?.park;
      if (lot && start(p) && hav(from, p) > p.reach.far) {
        ev.by = at - lot.min - NU_SPARE;
        ev.way = `park at ${lot.label}`;
      }
      // Trains and buses that start too late for this slot (the entry's own `reach`).
      ev.early = Boolean(
        p.reach?.before && at < nuMins(p.reach.before) && hav(from || p, p) > p.reach.far,
      );
    } else if (!['train', 'flight'].includes(t.kind)) ev.lost = true; // no address: no leave-by
    out.push(ev);
  }
  // Stops with a time of their own (src/dayplan.js), unless a ticket already says it.
  for (const p of d.items || []) {
    const time = d.day?.at?.[p.id];
    if (!time || (fwIs(p) && p.fw) || out.some((e) => e.ticket?.place === p.id)) continue;
    const at = nuMins(time);
    out.push({
      at,
      title: p.name,
      ico: 'pin',
      place: p.id,
      go: nuPoint(p),
      by: nuBy(at, start(nuPoint(p)), nuPoint(p), here),
    });
  }
  // A wedding, the dinner before it, the brunch after (src/bigday.js).
  out.push(...wgEvents(day));
  // Boarding a ship, back on it, off it (src/cruise.js).
  out.push(...czEvents(day));
  // Hours at work (src/busy.js).
  const job = bzOn(day);
  if (job)
    out.push({
      at: job[0] * 60,
      title: 'Work',
      ico: 'work',
      id: `work-${day}`,
      until: job[1] * 60,
    });
  // The group's bookings you are coming to. The day's own train and the flight home are already
  // here (tvTrainAt and lvPlan read them too), with when to leave.
  for (const b of dyBookings(day)) {
    const at = nuMins(b.time);
    if (out.some((e) => Math.abs(e.at - at) <= 5)) continue;
    if (at === train && (b.type === 'train' || (to && tvFlies(d.city, to)))) continue;
    if (b.type === 'flight' && fly !== null && at === fly % 1440) continue;
    const p = dyBookingPlace(b);
    if (b.type === 'flight' && d.to) {
      const air = nuAir(at, d.city, d.to);
      out.push({ at, title: b.title, ico: 'plane', id: b.id, ...air });
      continue;
    }
    out.push({
      at,
      title: b.title,
      ico: PL_TYPE_ICON[b.type] || 'receipt',
      id: b.id,
      place: p?.id,
      go: nuPoint(p),
      by: nuBy(at, start(nuPoint(p)), nuPoint(p), here),
    });
  }
  if (train !== null)
    out.push({
      at: train,
      title:
        dyBookings(day).find((b) => /train|flight/.test(b.type) && nuMins(b.time) === train)
          ?.title || `${tvWord(d.city, to)} to ${to.name}`.replace(/^./, (c) => c.toUpperCase()),
      ico: tvIcon(d.city, to),
      by: train - station,
    });
  if (fly !== null)
    out.push({
      at: fly,
      title: 'Your flight home',
      ico: 'plane',
      ...(home.ride ? { by: home.by } : { gate: home.by }),
    });
  for (const e of out) {
    e.at += offset;
    // The ride itself, so someone running late can be told when they would get there.
    if (e.go && e.by != null) e.ride ??= e.at - offset - e.by - NU_SPARE;
    if (e.by != null) e.by = nuFive(e.by) + offset;
  }
  return out;
}
// The flight home, on the trip's last day.
const nuHome = (day, dates, d) =>
  day === dates.last && !d.to && !d.night ? lvPlan(d.city, day) : null;

// The one thing to show: { title, ico, at?, by?, go?, ticket?, place?, when? } or null.
function nuPick(dates, now = new Date()) {
  const list = rdDayList(),
    today = dates.today,
    d = list[tpDays(dates.first, today)];
  if (!d) return null;
  if (cgBefore(dates)) return null;
  const mins = now.getHours() * 60 + now.getMinutes(),
    here = d.to || d.city,
    join = cgStep(dates, mins, here);
  if (join) return join;
  const been = nuBeen(today),
    items = d.items ? dyOrder(d, today) : [],
    stay = nuBed(today, d.city),
    last = nuPoint(items.findLast((p) => been.has(p.id))),
    from = last || stay,
    events = nuTimed(dates, list, today, 0, from).sort((a, b) => a.at - b.at);
  const trip = geTrip(),
    meet = trip && geMeetNow(plView(trip));
  // Apart for a while (src/split.js): your half, then the meeting. A ticket or a train of your own
  // still comes first when it is sooner.
  const apart = splNext(mins, been, from, here) || gnApartNext(mins, been, from, here);
  if (apart) {
    const own = events.find(
      (e) => (!e.place || e.id) && e.at > mins - NU_GRACE && !nuDone(today).includes(nuId(e)),
    );
    return own && (own.by ?? own.at) - mins <= SPL_LEAVE && own.at < (apart.later?.at ?? apart.at)
      ? own
      : apart;
  }
  if (
    meet &&
    geToday(meet) &&
    // Still in the air by then: the others meet, and you come later.
    !(meet.day === today && d.day?.edge?.land && d.day.edge.from * 60 > nuMins(meet.at) + 60) &&
    !plView(trip).marks.some((k) => k.meet === meet.id && k.who === plMe() && k.state === 'here')
  ) {
    const p = validPlace(meet.place) ? P[meet.place] : null;
    const go = nuPoint(p || (meet.lat !== null ? { lat: meet.lat, lon: meet.lng } : null));
    events.push({
      at: tpDays(today, meet.day) * 1440 + nuMins(meet.at),
      title: `Meet at ${meet.label}`,
      ico: 'friends',
      go,
      by:
        meet.day === today && from && go && hav(from, go) > 0.2
          ? Math.floor((nuMins(meet.at) - mvLeg(from, go, here).min - NU_SPARE) / 5) * 5
          : null,
    });
  }
  events.sort((a, b) => a.at - b.at);
  const done = nuDone(today),
    next = events.find(
      (e) => e.at > mins - NU_GRACE && !done.includes(nuId(e)) && !been.has(e.place),
    );
  // Home time: the flight has gone, and the day's stops with it.
  const flown =
    today === dates.last &&
    !d.to &&
    events.find((e) => e.ico === 'plane' && e.at + NU_GRACE <= mins);
  if (flown)
    return {
      id: `home-${today}`,
      title: 'Safe travels home',
      ico: 'plane',
      missed: !done.includes(nuId(flown)) && mins < flown.at + 180 ? flown : null,
      quiet: true,
      end: true,
    };
  // At a wedding, and the way back from it past midnight (src/bigday.js).
  const wed = wgNow(today, mins);
  if (wed) return wed;
  const ship = czNow(today, mins);
  if (ship) return ship;
  // Home from a night out for the lights: the way back, not tomorrow's plan.
  if (mins < 4 * 60 && wnLateNight(today) && stay && !done.includes(`late-${today}`))
    return {
      id: `late-${today}`,
      title: `Back to ${S.stays[d.city.id]?.label || 'your stay'}`,
      ico: 'moon',
      go: stay,
      way: '',
      quiet: true,
    };
  // On the train between two cities: when it gets in, and what comes then. Driving, you set off when
  // you like, so the road starts at the tick.
  const to = d.to || d.night,
    car = d.to && tvDrive(d.city, d.to),
    scenic = car && roDrive(d.city, d.to),
    drive = `drive-${today}`,
    out = nuTicked(today),
    ride = car
      ? done.includes(drive) && out != null
        ? { id: drive, at: out, ico: 'car' }
        : null
      : // With a change on the way, the last one is the one that gets you there.
        to && (events.findLast((e) => e.ico === 'plane') || events.find(nuRide)),
    road = `road-${today}`,
    there = ride && ride.at + (btMins(d.city, to, today, ride.at) || nuRideMins(d));
  if (
    ride &&
    (done.includes(nuId(ride)) || mins >= ride.at + NU_GRACE) &&
    mins < there &&
    !done.includes(road)
  ) {
    // A drive with stops: the next one, by the clock.
    const stop = scenic && roNext(scenic, ride.at, mins);
    return {
      id: road,
      title: `On the way to ${to.name}`,
      ico: ride.ico,
      way: [
        stop && `${stop[0]} about ${lvClock(Math.round(stop[1] / 5) * 5)}`,
        `${scenic ? 'there with all stops' : 'There'} about ${lvClock(there + tvShift(d.city, to, today))}${there >= 1440 ? ' tomorrow' : ''}`,
      ]
        .filter(Boolean)
        .join(' · ')
        .replace(/^./, (x) => x.toUpperCase()),
      then: S.stays[to.id] ? 'drop your bags' : '',
      missed: car || done.includes(nuId(ride)) ? null : ride,
      go: car ? nuPoint(S.stays[d.to.id]) || d.to : null,
      car,
      quiet: true,
    };
  }
  // The morning after a night ride: still on board, by last night's time or the usual one.
  const eve = tvLastNight(list, tpDays(dates.first, today), today);
  if (eve?.there != null && mins < eve.there && !done.includes(road))
    return {
      id: road,
      title: `On the way to ${d.city.name}`,
      ico: tvIcon(eve.from, d.city),
      way: `There about ${lvClock(eve.there)}`,
      then: S.stays[d.city.id] ? 'drop your bags' : '',
      quiet: true,
    };
  // At work: until when, and what the evening holds. A ticket close to its time still leads.
  const job = events.find(
    (e) => e.until && mins >= e.at - NU_GRACE && mins < e.until && !done.includes(nuId(e)),
  );
  if (job && !(next && next !== job && Math.min(next.by ?? next.at, next.at) - mins <= 30)) {
    const eve = items.find((p) => !been.has(p.id) && !crShutOn(p, today));
    return {
      ...job,
      now: true,
      after: next && next !== job && next.at < 1440 ? next.title : eve?.name,
    };
  }
  // A place you hold a time for has begun: it stays up while you are likely there, or late for it,
  // until the next timed thing is near.
  const on = events.findLast((e) => {
    const p = P[nuPlace(e)];
    return (
      p &&
      e.at <= mins - NU_GRACE &&
      mins < e.at + Math.min((p.duration || 1.5) * 60, 240) &&
      !done.includes(nuId(e)) &&
      !been.has(p.id)
    );
  });
  if (on && !(next && Math.min(next.by ?? next.at, next.at) - mins <= 20))
    return { ...on, now: true, later: next && next.at < 1440 ? next : null };
  // A day at a theme park, hour by hour (src/parks.js); something else with a time leads close to it.
  const fair = d.to ? null : fwNext(items, events, mins, done, from, here, today);
  if (fair && !(next && Math.min(next.by ?? next.at, next.at) - mins <= 30))
    return { ...fair, later: next && next.at < 1440 ? next : null };
  if (!fair && !d.to && fwIn(items)) been.add(fwIn(items).id);
  // An untimed stop the group put before it goes first while there is time for it.
  const soon = next ? Math.min(next.by ?? next.at, next.at) - mins : Infinity,
    before =
      d.day?.agreed &&
      next &&
      items.slice(
        0,
        items.findIndex((p) => p.id === nuPlace(next)),
      ),
    fits = (before || []).some(
      (p) =>
        !been.has(p.id) &&
        !crShutOn(p, today) &&
        !d.day.at?.[p.id] &&
        soon >= (p.duration || 1.5) * 60 + 20,
    );
  if (soon <= (next?.near ?? NU_NEAR) && !fits) return next;
  // The day hangs on a train or a flight whose time the app does not know: ask for it, first.
  const ask = `time-${today}`;
  if (!done.includes(ask) && (!d.day?.rite || d.day.cz)) {
    if (car && !ride && mins < Math.max(14 * 60, tvKit(d.city).out * 60 + nuRideMins(d))) {
      const shift = tvShift(d.city, d.to, today),
        set = scenic
          ? roLeave(scenic)
          : vnBoth(d.city, d.to)
            ? vnLeave(d.city, d.to, today)
            : tvKit(d.city).out * 60;
      return {
        id: drive,
        title: `Drive to ${d.to.name}`,
        ico: 'car',
        way: [
          scenic
            ? `${durationLabel(scenic.min[1])} and ${scenic.stops.length} stops`
            : `${durationLabel(nuRideMins(d))}`,
          mins < set && nuLeave(set, 0),
          shift && `clock ${tvClockWords(shift)} there`,
        ]
          .filter(Boolean)
          .join(' · '),
        go: nuPoint(S.stays[d.to.id]) || d.to,
        car: true,
      };
    }
    if (to && !car && !ride && mins < (d.night ? 20 : 14) * 60)
      return {
        id: ask,
        title: `${tvWord(d.city, to)} to ${to.name}`.replace(/^./, (c) => c.toUpperCase()),
        ico: tvIcon(d.city, to),
        way: tvLeg(d.city, to)?.dep
          ? `Usually ${lvClock(nuMins(tvLeg(d.city, to).dep))}. What time is yours?`
          : 'What time? Then you’ll see when to leave',
        // A flight's time lives on its ticket.
        set: tvShow(d.city, to) ? '[data-tv-time]' : 'flight',
      };
    // Day 1, and still at home: the flight there comes before anything in the city.
    if (today === dates.first && !events.some((e) => e.ico === 'plane') && !d.day?.edge?.land)
      if (lmAtHome(d.city))
        return {
          id: ask,
          title: `Your flight to ${shortName(d.city)}`,
          ico: 'plane',
          way: 'What time? Then you’ll see when to be there',
          set: 'flight',
        };
    if (today === dates.last && !d.to && !events.some((e) => e.ico === 'plane'))
      return {
        id: ask,
        title: 'Your flight home',
        ico: 'plane',
        way: 'What time? Then you’ll see when to leave',
        set: '#lv-fly',
      };
  }
  // On Hajj or an Umrah, the rite you are at, or the next one (src/journey.js).
  const rite = jnNext(today, mins);
  if (rite && (rite.at == null || rite.at < 1440)) return rite;
  // Just arrived in a city: your bags and your bed come before the sights.
  const bed = nuPoint(S.stays[here.id]),
    bedId = `bed-${here.id}`,
    lands = Math.max(17 * 60, ...events.filter(nuRide).map((e) => e.at)) + 180,
    arrived =
      (today === tpShift(dates.first, feLanding()?.off || 0) && mins < lands) ||
      (d.to && nuArrived(ride, there, mins, done.includes(road))) ||
      // Off the night train: the bags first, all morning.
      (eve && mins < Math.max(12 * 60, (eve.there ?? 480) + 240));
  if (
    arrived &&
    bed &&
    !nuDone(today).includes(bedId) &&
    !nuToday(today).some((id) => P[id]?.cityId === here.id)
  )
    return {
      id: bedId,
      title: S.stays[here.id].label,
      ico: 'key',
      go: bed,
      way: 'Drop your bags',
      later: next && next.at < 1440 ? next : null,
    };
  // Older parents or little ones: the rest after lunch is part of the day (src/gentle.js).
  const rest = gnRestNext(mins, items, been, here, d, today);
  if (rest) return rest;
  // On a day the group set, breakfast is over once a later stop has been: nobody goes back for it.
  const lastBeen = d.day?.agreed
      ? items.findLastIndex(
          (p) => been.has(p.id) || (d.day.at?.[p.id] && nuMins(d.day.at[p.id]) < mins - NU_OVER),
        )
      : -1,
    over = (p) =>
      items.indexOf(p) < lastBeen && !d.day.at?.[p.id] && DY_ABOUT[timeRank(p)] + 180 < mins,
    stop = nuOrder(items, events, mins).find(
      (p) =>
        !been.has(p.id) &&
        !over(p) &&
        mins < (timeRank(p) >= 5 || bzOn(today) ? NU_DINNER_UNTIL : NU_STOPS_UNTIL) &&
        (d.day?.agreed || nuFits(p, from, here, mins, next)),
    );
  // A stop with a time still to come says so, however far off it is.
  const own = stop && events.find((e) => nuPlace(e) === stop.id && e.at > mins - NU_GRACE);
  if (own) return own;
  if (stop) {
    // The day's first stop, before anything has been ticked: when to set off, and hours later,
    // whether you have already been.
    const fresh = !items.some((p) => been.has(p.id)),
      first = fresh ? nuFirst(stop, from, here, next?.by ?? next?.at) : {},
      since = Math.max(nuAbout(stop), out ?? 0);
    return {
      title: stop.name,
      ico: 'pin',
      place: stop.id,
      go: here.safari ? null : nuPoint(stop),
      way: [from && nuPoint(stop) ? mvLegWords(mvLeg(from, stop, here)) : '', ezUp(stop)]
        .filter(Boolean)
        .join(' · '),
      later: next && next.at < 1440 ? next : null,
      ...(first.leave > mins - NU_SPARE ? first : {}),
      asks: mins > since + Math.min((stop.duration || 1.5) * 60, 480) + 60,
      // You are most likely there: what to bring is behind you.
      begun: mins > since + 60,
    };
  }
  if (next && next.at < 1440) return next;
  // The evening's last thing has begun: after it, the way back, while rides still run. From a day
  // trip, as soon as it is done.
  const night = `night-${today}`,
    tail = events.findLast((e) => e.at >= 17 * 60 && e.at < 1440 && !nuRide(e)),
    away =
      bed &&
      !d.to &&
      items.findLast(
        (p) =>
          nuFar(bed, p, here) &&
          (been.has(p.id) || events.some((e) => nuPlace(e) === p.id && e.at < mins)),
      );
  if (away && mins < 21 * 60 && !done.includes(night))
    return {
      id: night,
      title: `Back to ${S.stays[here.id].label}`,
      ico: 'moon',
      go: bed,
      way: [mvLegWords(mvLeg(away, bed, here)), away.reach?.last].filter(Boolean).join(' · '),
      quiet: true,
    };
  if (
    bed &&
    tail &&
    !d.night &&
    mins >= tail.at &&
    mins < tail.at + NU_NIGHT &&
    !done.includes(night)
  )
    return {
      id: night,
      title: `Back to ${S.stays[here.id].label}`,
      ico: 'moon',
      go: bed,
      way: here.around?.last ? mvLast(here.around.last) : '',
      quiet: true,
    };
  if (next) return next;
  if (mins < 17 * 60) return null;
  const day = new Date(today + 'T12:00:00Z');
  day.setUTCDate(day.getUTCDate() + 1);
  const iso = day.toISOString().slice(0, 10),
    then = list[tpDays(dates.first, iso)];
  if (!then) return rite;
  const base = nuBed(iso, then.city),
    timed = [...nuTimed(dates, list, iso, 1440, base), ...(rite ? [rite] : [])].sort(
      (a, b) => a.at - b.at,
    )[0],
    first = nuOrder(then.items ? dyOrder(then, iso) : [], timed ? [timed] : [], 1440).find(
      (p) =>
        !crShutOn(p, iso) &&
        (then.day?.agreed ||
          nuFits(
            p,
            base,
            then.city,
            0,
            timed && { ...timed, by: timed.by && timed.by - 1440, at: timed.at - 1440 },
          )),
    );
  // Tomorrow is a day on the road in the van: when to set off (src/van.js).
  if (!timed && then.to && vnBoth(then.city, then.to))
    return {
      id: `drive-${iso}`,
      title: `Drive to ${then.to.name}`,
      ico: 'car',
      far: true,
      way: `${durationLabel(vnRoad(then.city, then.to).min)} · ${nuLeave(vnLeave(then.city, then.to, iso), 0)}`,
    };
  // With nothing at a set time before it, tomorrow's first stop.
  return first && (!timed || (nuPlace(timed) !== first.id && timed.at > 1440 + 11 * 60))
    ? {
        title: first.name,
        ico: 'pin',
        place: first.id,
        go: then.city.safari ? null : nuPoint(first),
        way: base && nuPoint(first) ? mvLegWords(mvLeg(base, first, then.city)) : '',
        ...nuFirst(first, base, then.city, timed ? (timed.by ?? timed.at) - 1440 : Infinity, iso),
        later: timed ? { ...timed, at: timed.at - 1440 } : null,
        far: true,
      }
    : timed || null;
}
// Whether an untimed stop leaves room for the next thing with a time: there by its likely hour,
// long enough to be worth it, and away again.
function nuFits(p, from, here, mins, next) {
  if (!next || nuPlace(next) === p.id || next.at >= 1440 || !cityReady(p.cityId)) return true;
  const ride = from && nuPoint(p) ? mvLeg(from, p, here).min : 15;
  // An hour there, and the way back to where the next thing starts from.
  return (
    Math.max(nuAbout(p), mins + ride) + 60 + ride <= (next.hold ?? next.by ?? next.gate ?? next.at)
  );
}
// The guide place an event is at: its own, or its ticket's.
const nuPlace = (e) => e.place || e.ticket?.place || '';
// The day's train (or bus, or boat) between two cities, how long it takes, and whether it is in.
const nuRide = (e) => ['train', 'plane', 'bus', 'ship', 'car'].includes(e.ico);
const nuRideMins = (d) =>
  (d.to && roDrive(d.city, d.to)
    ? roDay(roDrive(d.city, d.to))
    : tvLeg(d.city, d.to || d.night)
      ? tvLeg(d.city, d.to || d.night).min[1]
      : leg(d.city, d.to || d.night).minutes || nuAirMins(d.city, d.to || d.night)) || 60;
// A flight with no stored time: 800 km an hour, and half an hour to go up and come down.
const nuAirMins = (a, b) =>
  tvBy(a, b) === 'flight' ? Math.round(((hav(a, b) / 800) * 60 + 30) / 10) * 10 : 0;
const nuArrived = (ride, there, mins, off) =>
  mins < 21 * 60 && (off || (ride ? mins >= there : mins >= 14 * 60));
// The day's open stops as they are likely to happen: a stop with a time hours away lets the ones
// with none go first, and one whose time is long past is behind you.
function nuOrder(items, events = [], mins = nuMins(tlNow())) {
  const today = tlToday(),
    at = (p) => events.find((e) => nuPlace(e) === p.id)?.at ?? null,
    open = items.filter(
      (p) => !(mins < 1440 && (crShutOn(p, today) || (at(p) !== null && at(p) < mins - NU_OVER))),
    ),
    far = (p) => at(p) !== null && at(p) - mins > NU_NEAR;
  return [...open.filter((p) => !far(p)), ...open.filter(far)];
}
const nuId = (e) => e.ticket?.id || e.place || e.id || `${e.ico}${e.at}`;

// "1 pm · leave by 12:05 pm", "Tomorrow · About 25 min on foot".
function nuWords(e, mins = nuMins(tlNow())) {
  const far = e.far || e.at >= 1440;
  return (
    e.now && e.until
      ? [`Until ${lvClock(e.until)}`, e.after && `then ${e.after}`]
      : e.now
        ? [
            `Since ${lvClock(e.at)}`,
            e.ticket && mins < e.at + 60 && 'late? Ask at the door',
            e.later && `then ${lvClock(e.later.at).replace(' ', '\u00a0')} ${e.later.title}`,
          ]
        : e.at == null
          ? [
              e.leave == null
                ? far && 'Tomorrow'
                : e.trip
                  ? far
                    ? 'Tomorrow, a day trip'
                    : 'A day trip'
                  : e.gates
                    ? `${far ? 'Tomorrow, gates' : 'Gates'} by ${lvClock(e.about)}`
                    : `${far ? 'Tomorrow about' : 'About'} ${lvClock(e.about)}`,
              e.leave == null ? e.way : nuLeave(e.leave, far ? 0 : mins),
              e.leave != null && far && nuUp(e.leave),
              e.then && `then ${e.then}`,
              e.later &&
                (e.later.near
                  ? `turn back by ${lvClock(e.later.by).replace(' ', '\u00a0')}`
                  : `then ${lvClock(e.later.at).replace(' ', '\u00a0')} ${e.later.title}`),
            ]
          : [
              `${far ? 'Tomorrow ' : ''}${lvClock(e.at)}`,
              far && e.early && 'too early from here · go tonight, or ask for a later slot',
              !(far && e.early) && e.by != null && e.at > mins && nuLeave(e.by, mins, e),
              !e.early && (e.by != null || e.way === 'change planes') && e.at > mins && e.way,
              e.gate != null &&
                e.at > mins &&
                `airport by ${lvClock(e.gate)}`.replace(/ /g, '\u00a0'),
              e.by != null && far && !e.early && nuUp(e.by - 1440),
            ]
  )
    .filter(Boolean)
    .join(' · ');
}
// Too late to be there on time: when you would be.
const nuLate = (e, mins) => (e?.ride != null && mins + e.ride > e.at + 4 ? mins + e.ride : null);
const nuLeave = (by, mins, e = null) =>
  by <= mins
    ? nuLate(e, mins)
      ? `go now, there about ${lvClock(nuLate(e, mins))}`.replace(/ (am|pm)/, '\u00a0$1')
      : 'time to go'
    : `leave by ${lvClock(by)}`.replace(/ /g, '\u00a0');
// An hour from bed to the door; not worth saying once the start is a slow one.
const nuUp = (by) => by > 60 && by <= 9 * 60 && `up by ${lvClock(by - 60)}`.replace(/ /g, '\u00a0');
// How "Go" asks the map to get there.
const nuHow = (e, here) =>
  e.car ||
  (e.go?.reach?.park && mvWheels(here)) ||
  /by car/.test(e.way || '') ||
  (mvWheels(here) && !/walk|shuttle|train/.test(e.way || ''))
    ? 'driving'
    : 'transit';
function nuHtml() {
  const dates = rdDates(),
    eve = dates && dates.today < lmFirst(dates) ? lmFly(dates) : null;
  if (!dates || (dates.today < dates.first && !eve) || dates.today > dates.last) return '';
  const e = eve || nuPick(dates),
    now = new Date(),
    mins = now.getHours() * 60 + now.getMinutes(),
    n = tkList().filter((t) => !t.day || t.day >= dates.today).length,
    pouch = (wide) =>
      `<button type="button" class="nu-pouch${wide ? ' wide' : ''}" data-action="tk-pouch">${icon('ticket')}<span>Tickets</span>${n && wide ? `<small>${n}</small>` : ''}</button>`;
  clearTimeout(nuTick);
  nuTick = setTimeout(nuRefresh, 60e3 - (Date.now() % 60e3) + 50);
  if (!e) return `<div class="nu" id="nu">${pouch(true)}</div>`;
  const d = rdDayList()[tpDays(dates.first, dates.today)],
    here = d ? d.to || d.city : C[S.trip[0]],
    missed = e.missed || (nuRide(e) && nuTight(e, mins) ? e : null),
    how = nuHow(e, here),
    far = e.far || e.at >= 1440,
    leave = e.by != null && e.at > mins,
    line = nuWords(e, mins),
    body = `<span class="nu-ico">${icon(e.ico)}</span><span class="nu-t"><small>${e.asks ? 'Been here yet?' : e.now || e.inside ? 'Now' : e.end ? (eve ? 'In the air' : 'The last leg') : 'Next up'}</small><b>${esc(e.title)}</b>${line ? `<span class="nu-when${e.by != null && leave && e.by - mins <= 15 ? ' soon' : ''}">${esc(line)}</span>` : ''}</span>`;
  return `<div class="nu" id="nu" role="group" aria-label="Next up">${
    e.ticket
      ? `<button type="button" class="nu-main" data-action="tk-show" data-id="${e.ticket.id}">${body}</button>`
      : e.rite
        ? `<a class="nu-main" href="${esc(e.rite)}">${body}</a>`
        : e.fw
          ? `<button type="button" class="nu-main" data-action="fw-open" data-id="${esc(e.fw)}">${body}</button>`
          : e.place
            ? `<button type="button" class="nu-main" data-action="place" data-id="${esc(e.place)}">${body}</button>`
            : e.set
              ? `<button type="button" class="nu-main" data-action="nu-set" data-key="${esc(e.set)}">${body}</button>`
              : `<div class="nu-main">${body}</div>`
  }<div class="nu-side"${eve ? ' hidden' : ''}><a class="nu-big" href="#/now" aria-label="Big view of what’s next">${icon('expand')}<span>Big view</span></a>${hrBtn('nu-big')}</div><div class="nu-acts">${e.go ? external(mapsDirections([e.go.reach?.park || e.go], how), `${icon('route')}<span>Go</span>`, 'nu-act') : e.set ? `<button type="button" class="nu-act" data-action="nu-set" data-key="${esc(e.set)}">${icon('clock')}<span>Add time</span></button>` : e.lost ? `<button type="button" class="nu-act" data-action="tk-edit" data-id="${e.ticket.id}" data-key="where">${icon('pin')}<span>Where?</span></button>` : ''}${e.ticket || e.pass ? `<button type="button" class="nu-act" data-action="tk-show" data-id="${e.pass || e.ticket.id}">${icon('ticket')}<span>Show</span></button>` : ''}${e.part ? `<button type="button" class="nu-act" data-action="${e.part}">${icon('fork')}<span>Some go on</span></button>` : ''}${missed ? `<button type="button" class="nu-act" data-action="nu-missed">${icon('clock')}<span>Missed it?</span></button>` : ''}${far || e.end ? '' : `${e.asks ? `<button type="button" class="nu-act" data-action="nu-done" data-key="skip" data-id="${esc(nuId(e))}">${icon('close')}<span>Skip it</span></button>` : ''}<button type="button" class="nu-act" data-action="nu-done" data-id="${esc([nuId(e), e.ticket?.place].filter(Boolean).join())}" aria-label="${e.set ? 'Skip' : 'Done'}, show what's next">${icon('check')}<span>${e.set ? 'Skip' : 'Done'}</span></button>`}${e.ticket || e.pass || (e.asks && !n) ? '' : pouch(false)}</div>${brHtml(e, dates.today)}</div>`;
}
// Only this line, so nothing else on the page moves or folds.
function nuRefresh() {
  const box = $('#nu');
  if (!box) return;
  // Someone is typing what to bring: leave the line alone until they are done.
  if (box.querySelector('.br-form input')?.value) return;
  const inside = box.contains(document.activeElement) && document.activeElement.dataset.action;
  box.outerHTML = nuHtml();
  if (inside) $(`#nu [data-action="${inside}"]`)?.focus({ preventScroll: true });
}
// Within a quarter of an hour of leaving for something with a time: "Leave by 2:45 pm", for the
// bar on every other screen (src/bring.js). Null when there is nothing to leave for yet.
function nuGoing() {
  if (!S.trip.length || !moreDone) return null;
  const dates = rdDates();
  if (!dates || dates.today < dates.first || dates.today > dates.last) return null;
  // Station times come with the cities' details; opened straight on another page, fetch them.
  const d = rdDayList()[tpDays(dates.first, dates.today)],
    miss = [d?.city, d?.to].filter((c) => c && !cityReady(c.id));
  if (miss.length) {
    loadCities(miss.map((c) => c.id)).then(brFlag, () => {});
    return null;
  }
  const e = nuPick(dates),
    mins = nuMins(tlNow());
  if (e?.at == null || e.by == null || e.at >= 1440 || e.at <= mins || e.by - mins > 15)
    return null;
  return {
    title: e.title,
    ico: e.ico,
    words: nuLeave(e.by, mins, e)
      .replace(/\u00a0/g, ' ')
      .replace(/^./, (c) => c.toUpperCase()),
  };
}
document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-action="nu-missed"]')) return nuMissedOpen();
  const s = e.target.closest?.('[data-action="nu-set"]');
  if (s?.dataset.key === 'flight') {
    return withTap(() => {
      tkForm();
      $(`.tk-kind[data-key="flight"]`)?.click();
    });
  }
  const input = s && $(s.dataset.key);
  if (input) {
    input.scrollIntoView({ block: 'center' });
    return withTap(() => {
      const box = $(s.dataset.key);
      if (box) pikOpen(box);
    });
  }
  const b = e.target.closest?.('[data-action="nu-done"]');
  if (!b) return;
  const day = tlToday(),
    was = lvGet(nuDoneKey(day)),
    wasAt = lvGet(nuTickKey(day));
  lvSet(nuTickKey(day), String(nuMins(tlNow())));
  lvSet(nuDoneKey(day), [...nuDone(day), b.dataset.id].join(','));
  brDraw();
  toast(b.dataset.key === 'skip' ? 'Skipped for today.' : 'Done. On to the next.', {
    label: 'Undo',
    run() {
      lvSet(nuDoneKey(day), was);
      lvSet(nuTickKey(day), wasAt);
      brDraw();
    },
  });
});
// ------------------------------------------------------------------------ the one you missed
// A train or flight you can't make any more, or one already gone.
const nuTight = (e, mins) =>
  e.at < 1440 && e.ico !== 'car' && mins >= e.at - (e.ico === 'plane' ? 45 : 5);
let nuLost = null;
function nuMissedOpen() {
  const dates = rdDates(),
    e = dates && nuPick(dates);
  nuLost = e?.missed || (e && nuRide(e) ? e : null);
  if (!nuLost) return;
  const d = rdDayList()[tpDays(dates.first, dates.today)],
    air = nuLost.ico === 'plane',
    to = d.to || d.night,
    what = air ? 'flight' : to ? tvWord(d.city, to) : 'ride';
  showModal(
    `<div class="tk-sheet nu-missed"><h2 tabindex="-1">Missed the ${esc(what)}?</h2><p>It happens. One step at a time.</p>${hpMissed(d.city)}<form class="nu-next"><label class="lv-fly">${icon(nuLost.ico)}The next one <input type="time" name="at" required aria-label="When the next ${esc(what)} leaves"></label><button type="submit" class="btn">Use this time</button></form></div>`,
    `Missed the ${what}`,
  );
}
// The new time goes wherever the old one lives, and the rest of the day follows it.
function nuRebook(at) {
  const dates = rdDates(),
    e = nuLost,
    d = dates && rdDayList()[tpDays(dates.first, dates.today)];
  if (!e || !d) return;
  const day = dates.today,
    old = `${String(Math.floor((e.at % 1440) / 60)).padStart(2, '0')}:${String(e.at % 60).padStart(2, '0')}`,
    t =
      e.ticket || tkList().find((x) => x.day === day && x.at === old && TK_RIDES.includes(x.kind));
  if (t) tkWrite([...tkList().filter((x) => x.id !== t.id), { ...t, at }]);
  const to = d.to || d.night;
  if (to && (e.ico !== 'plane' || tvShow(d.city, to))) lvSet(tvTimeKey(day, d.city, to), at);
  if (day === dates.last && !to && (!t || lvGet(lvFlyKey(day)))) lvSet(lvFlyKey(day), at);
  // It is still to come, so nothing about it is done.
  const gone = [nuId(e), t?.id, `road-${day}`, `home-${day}`];
  lvSet(
    nuDoneKey(day),
    nuDone(day)
      .filter((x) => !gone.includes(x))
      .join(','),
  );
  nuLost = null;
  closeModal('user');
  route();
  brFlag();
  toast('Your day now follows the new time.');
}
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.nu-next')) return;
  e.preventDefault();
  const at = String(new FormData(e.target).get('at') || '');
  if (/^\d{2}:\d{2}$/.test(at)) nuRebook(at);
});
// Back from another app or a locked phone: the minute may have moved on a lot.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) nuRefresh();
});
