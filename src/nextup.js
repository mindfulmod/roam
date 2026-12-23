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
const nuPoint = (p) => (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null);
// When to leave `from` to be at `to` by `at`, or null when there is no road to add up.
const nuBy = (at, from, to, here) =>
  from && to && from !== to && !(from.id && from.id === to.id)
    ? at - mvLeg(from, to, here).min - NU_SPARE
    : null;
const nuFive = (m) => Math.floor(m / 5) * 5;

// About when a day's first stop is worth reaching: before the crowds, else by its best hour. Only
// "about": nothing here is booked.
function nuAbout(p) {
  if (crEarly(p)) return NU_FIRST[p.crowd.calm];
  const r = timeRank(p);
  // Any hour will do: a first stop at ten.
  return r === 2 && !/lunch|midday/i.test(p.bestTime || '') ? 600 : DY_ABOUT[r];
}
// "About 9 am · leave by 8:30 am", for a first stop with no time of its own: { about, leave }.
// `until` is the next thing with a time, which the stop must not run into.
function nuFirst(p, from, here, until = Infinity) {
  if (!cityReady(p.cityId)) return {}; // its best hour is not here yet
  const about = nuAbout(p),
    by = nuBy(about, from, nuPoint(p), here);
  return by == null || until < about + 60 ? {} : { about, leave: nuFive(by) };
}

// Everything with a time on one day of the plan, in minutes after midnight today (offset: 1440
// for tomorrow). `from` is where you probably set off from, for the leave-by.
function nuTimed(dates, list, day, offset, from) {
  const d = list[tpDays(dates.first, day)],
    out = [];
  if (!d) return out;
  const here = d.to || d.city,
    station = d.to ? TV_TO_STATION + (tvLeg(d.city, d.to)?.gate || TV_SPARE) : 0,
    home = nuHome(day, dates, d);
  let train = d.to ? tvTrainAt(day, d.city, d.to) : null,
    fly = home?.flyAt ?? null;
  for (const t of tkList().filter((x) => x.day === day && x.at)) {
    const at = nuMins(t.at),
      p = nuPoint(
        validPlace(t.place) ? P[t.place] : t.spot || (t.kind === 'stay' && S.stays[here.id]),
      ),
      ev = { at, title: t.title, ico: tkIcon(t), ticket: t };
    if (t.kind === 'train' && d.to) {
      // The day's own train: one line, not two. Its time is the ticket's.
      if (train !== null && Math.abs(at - train) <= 5) train = null;
      ev.by = at - station;
    } else if (t.kind === 'flight' && home && Math.abs(at - (home.flyAt % 1440)) <= 5) {
      fly = null;
      ev.at = home.flyAt;
      if (home.ride) ev.by = home.by;
    } else if (p) {
      ev.go = p;
      ev.by = nuBy(at, from, p, here);
    } else if (!['train', 'flight'].includes(t.kind)) ev.lost = true; // no address: no leave-by
    out.push(ev);
  }
  // Stops with a time of their own (src/dayplan.js), unless a ticket already says it.
  for (const p of d.items || []) {
    const time = d.day?.at?.[p.id];
    if (!time || out.some((e) => e.ticket?.place === p.id)) continue;
    const at = nuMins(time);
    out.push({
      at,
      title: p.name,
      ico: 'pin',
      place: p.id,
      go: nuPoint(p),
      by: nuBy(at, from, nuPoint(p), here),
    });
  }
  // The group's bookings you are coming to. The day's own train and the flight home are already
  // here (tvTrainAt and lvPlan read them too), with when to leave.
  for (const b of dyBookings(day)) {
    const at = nuMins(b.time);
    if (out.some((e) => Math.abs(e.at - at) <= 5)) continue;
    if (b.type === 'train' && at === train) continue;
    if (b.type === 'flight' && fly !== null && at === fly % 1440) continue;
    const p = dyBookingPlace(b);
    out.push({
      at,
      title: b.title,
      ico: PL_TYPE_ICON[b.type] || 'receipt',
      id: b.id,
      place: p?.id,
      go: nuPoint(p),
      by: nuBy(at, from, nuPoint(p), here),
    });
  }
  if (train !== null)
    out.push({
      at: train,
      title:
        dyBookings(day).find((b) => b.type === 'train' && nuMins(b.time) === train)?.title ||
        `${tvLeg(d.city, d.to)?.by ? tvNoun(tvLeg(d.city, d.to)) : 'Train'} to ${d.to.name}`.replace(
          /^./,
          (c) => c.toUpperCase(),
        ),
      ico: TV_ICON[tvLeg(d.city, d.to)?.by] || 'train',
      by: train - station,
    });
  if (fly !== null)
    out.push({ at: fly, title: 'Your flight home', ico: 'plane', by: home.ride ? home.by : null });
  for (const e of out) {
    e.at += offset;
    if (e.by != null) e.by = nuFive(e.by) + offset;
  }
  return out;
}
// The flight home, on the trip's last day.
const nuHome = (day, dates, d) => (day === dates.last && !d.to ? lvPlan(d.city, day) : null);

// The one thing to show: { title, ico, at?, by?, go?, ticket?, place?, when? } or null.
function nuPick(dates, now = new Date()) {
  const list = rdDayList(),
    today = dates.today,
    d = list[tpDays(dates.first, today)];
  if (!d) return null;
  const mins = now.getHours() * 60 + now.getMinutes(),
    here = d.to || d.city,
    been = nuBeen(today),
    items = d.items ? dyOrder(d, today) : [],
    stay = nuPoint(S.stays[d.city.id]),
    last = nuPoint(items.findLast((p) => been.has(p.id))),
    from = last || stay,
    events = nuTimed(dates, list, today, 0, from).sort((a, b) => a.at - b.at);
  const trip = geTrip(),
    meet = trip && geMeetNow(plView(trip));
  // Apart for a while (src/split.js): your half, then the meeting. A ticket or a train of your own
  // still comes first when it is sooner.
  const apart = splNext(mins, been, from, here);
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
  // On the train between two cities: when it gets in, and what comes then.
  const ride = d.to && events.find(nuRide),
    road = `road-${today}`,
    there = ride && ride.at + nuRideMins(d);
  if (
    ride &&
    (done.includes(nuId(ride)) || mins >= ride.at + NU_GRACE) &&
    mins < there &&
    !done.includes(road)
  )
    return {
      id: road,
      title: `On the way to ${d.to.name}`,
      ico: ride.ico,
      way: `There about ${lvClock(there + tvShift(d.city, d.to, today))}`,
      then: S.stays[d.to.id] ? 'drop your bags' : '',
      quiet: true,
    };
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
  if (soon <= NU_NEAR && !fits) return next;
  // The day hangs on a train or a flight whose time the app does not know: ask for it, first.
  const ask = `time-${today}`;
  if (!done.includes(ask) && !d.day?.rite) {
    if (d.to && !ride && mins < 14 * 60)
      return {
        id: ask,
        title: `${tvNoun(tvLeg(d.city, d.to))} to ${d.to.name}`.replace(/^./, (c) =>
          c.toUpperCase(),
        ),
        ico: TV_ICON[tvLeg(d.city, d.to)?.by] || 'train',
        way: 'What time? Then you’ll see when to leave',
        set: '[data-tv-time]',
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
      (today === dates.first && mins < lands) ||
      (d.to && nuArrived(ride, there, mins, done.includes(road)));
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
  // On a day the group set, breakfast is over once a later stop has been: nobody goes back for it.
  const lastBeen = d.day?.agreed
      ? items.findLastIndex(
          (p) => been.has(p.id) || (d.day.at?.[p.id] && nuMins(d.day.at[p.id]) < mins - NU_OVER),
        )
      : -1,
    over = (p) =>
      items.indexOf(p) < lastBeen && !d.day.at?.[p.id] && DY_ABOUT[timeRank(p)] + 180 < mins,
    stop =
      mins < NU_STOPS_UNTIL &&
      nuOrder(items, events, mins).find((p) => !been.has(p.id) && !over(p));
  // A stop with a time still to come says so, however far off it is.
  const own = stop && events.find((e) => nuPlace(e) === stop.id && e.at > mins - NU_GRACE);
  if (own) return own;
  if (stop) {
    // The day's first stop, before anything has been ticked: when to set off, and hours later,
    // whether you have already been.
    const fresh = !items.some((p) => been.has(p.id)),
      first = fresh ? nuFirst(stop, from, here, next?.by ?? next?.at) : {};
    return {
      title: stop.name,
      ico: 'pin',
      place: stop.id,
      go: nuPoint(stop),
      way: from && nuPoint(stop) ? mvLegWords(mvLeg(from, stop, here)) : '',
      later: next && next.at < 1440 ? next : null,
      ...(first.leave > mins - NU_SPARE ? first : {}),
      asks: fresh && mins > nuAbout(stop) + (stop.duration || 1.5) * 60 + 60,
    };
  }
  if (next && next.at < 1440) return next;
  // The evening's last thing has begun: after it, the way back, while rides still run.
  const night = `night-${today}`,
    tail = events.findLast((e) => e.at >= 17 * 60 && e.at < 1440 && !nuRide(e));
  if (bed && tail && mins >= tail.at && mins < tail.at + NU_NIGHT && !done.includes(night))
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
  const base = nuPoint(S.stays[then.city.id]),
    timed = [...nuTimed(dates, list, iso, 1440, base), ...(rite ? [rite] : [])].sort(
      (a, b) => a.at - b.at,
    )[0],
    first = nuOrder(then.items ? dyOrder(then, iso) : [], timed ? [timed] : [], 1440).find(
      (p) => !crShutOn(p, iso),
    );
  // With nothing at a set time before it, tomorrow's first stop.
  return first && (!timed || (nuPlace(timed) !== first.id && timed.at > 1440 + 11 * 60))
    ? {
        title: first.name,
        ico: 'pin',
        place: first.id,
        go: nuPoint(first),
        way: base && nuPoint(first) ? mvLegWords(mvLeg(base, first, then.city)) : '',
        ...nuFirst(first, base, then.city, timed ? (timed.by ?? timed.at) - 1440 : Infinity),
        later: timed ? { ...timed, at: timed.at - 1440 } : null,
        far: true,
      }
    : timed || null;
}
// The guide place an event is at: its own, or its ticket's.
const nuPlace = (e) => e.place || e.ticket?.place || '';
// The day's train (or bus, or boat) between two cities, how long it takes, and whether it is in.
const nuRide = (e) => ['train', 'plane', 'bus', 'ship', 'car'].includes(e.ico);
const nuRideMins = (d) =>
  (tvLeg(d.city, d.to) ? tvLeg(d.city, d.to).min[1] : leg(d.city, d.to).minutes) || 60;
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
    e.at == null
      ? [
          e.leave == null
            ? far && 'Tomorrow'
            : `${far ? 'Tomorrow about' : 'About'} ${lvClock(e.about)}`,
          e.leave == null ? e.way : nuLeave(e.leave, far ? 0 : mins),
          e.leave != null && far && nuUp(e.leave),
          e.then && `then ${e.then}`,
          e.later && `then ${lvClock(e.later.at).replace(' ', '\u00a0')} ${e.later.title}`,
        ]
      : [
          `${far ? 'Tomorrow ' : ''}${lvClock(e.at)}`,
          e.by != null && e.at > mins && nuLeave(e.by, mins),
          e.by != null && far && nuUp(e.by - 1440),
        ]
  )
    .filter(Boolean)
    .join(' · ');
}
const nuLeave = (by, mins) =>
  by <= mins ? 'time to go' : `leave by ${lvClock(by)}`.replace(/ /g, '\u00a0');
// An hour from bed to the door; not worth saying once the start is a slow one.
const nuUp = (by) => by > 60 && by <= 9 * 60 && `up by ${lvClock(by - 60)}`.replace(/ /g, '\u00a0');
function nuHtml() {
  const dates = rdDates();
  if (!dates || dates.today < dates.first || dates.today > dates.last) return '';
  const e = nuPick(dates),
    now = new Date(),
    mins = now.getHours() * 60 + now.getMinutes(),
    n = tkList().filter((t) => !t.day || t.day >= dates.today).length,
    pouch = (wide) =>
      `<button type="button" class="nu-pouch${wide ? ' wide' : ''}" data-action="tk-pouch">${icon('ticket')}<span>Tickets</span>${n && wide ? `<small>${n}</small>` : ''}</button>`;
  clearTimeout(nuTick);
  nuTick = setTimeout(nuRefresh, 60e3 - (Date.now() % 60e3) + 50);
  if (!e) return `<div class="nu" id="nu">${pouch(true)}</div>`;
  const far = e.far || e.at >= 1440,
    leave = e.by != null && e.at > mins,
    line = nuWords(e, mins),
    body = `<span class="nu-ico">${icon(e.ico)}</span><span class="nu-t"><small>${e.asks ? 'Been here yet?' : 'Next up'}</small><b>${esc(e.title)}</b>${line ? `<span class="nu-when${e.by != null && leave && e.by - mins <= 15 ? ' soon' : ''}">${esc(line)}</span>` : ''}</span>`;
  return `<div class="nu" id="nu" role="group" aria-label="Next up">${
    e.ticket
      ? `<button type="button" class="nu-main" data-action="tk-show" data-id="${e.ticket.id}">${body}</button>`
      : e.rite
        ? `<a class="nu-main" href="${esc(e.rite)}">${body}</a>`
        : e.place
          ? `<button type="button" class="nu-main" data-action="place" data-id="${esc(e.place)}">${body}</button>`
          : e.set
            ? `<button type="button" class="nu-main" data-action="nu-set" data-key="${esc(e.set)}">${body}</button>`
            : `<div class="nu-main">${body}</div>`
  }<div class="nu-acts">${e.go ? external(mapsDirections([e.go], 'transit'), `${icon('route')}<span>Go</span>`, 'nu-act') : e.set ? `<button type="button" class="nu-act" data-action="nu-set" data-key="${esc(e.set)}">${icon('clock')}<span>Add time</span></button>` : e.lost ? `<button type="button" class="nu-act" data-action="tk-edit" data-id="${e.ticket.id}" data-key="where">${icon('pin')}<span>Where?</span></button>` : ''}${e.ticket ? `<button type="button" class="nu-act" data-action="tk-show" data-id="${e.ticket.id}">${icon('ticket')}<span>Show</span></button>` : ''}${far ? '' : `<button type="button" class="nu-act" data-action="nu-done" data-id="${esc([nuId(e), e.ticket?.place].filter(Boolean).join())}" aria-label="${e.set ? 'Skip' : 'Done'}, show what's next">${icon('check')}<span>${e.set ? 'Skip' : 'Done'}</span></button>`}${e.ticket ? '' : pouch(false)}</div>${brHtml(e, dates.today)}</div>`;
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
    words: nuLeave(e.by, mins)
      .replace(/\u00a0/g, ' ')
      .replace(/^./, (c) => c.toUpperCase()),
  };
}
document.addEventListener('click', (e) => {
  const s = e.target.closest?.('[data-action="nu-set"]'),
    input = s && $(s.dataset.key);
  if (input) {
    input.scrollIntoView({ block: 'center' });
    input.focus({ preventScroll: true });
    try {
      input.showPicker?.();
    } catch {
      // Some phones open the clock only on a tap of the box itself: it is in view and focused.
    }
  }
  const b = e.target.closest?.('[data-action="nu-done"]');
  if (!b) return;
  const day = tlToday(),
    was = lvGet(nuDoneKey(day));
  lvSet(nuDoneKey(day), [...nuDone(day), b.dataset.id].join(','));
  brDraw();
  toast('Done. On to the next.', {
    label: 'Undo',
    run() {
      lvSet(nuDoneKey(day), was);
      brDraw();
    },
  });
});
// Back from another app or a locked phone: the minute may have moved on a lot.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) nuRefresh();
});
