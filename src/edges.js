// First and end: the trip's first and last day hold only what fits around the flights. A plan that fills the day
// you land at 9 pm, or the morning you fly home, asks for sights nobody can reach. So:
//   - the last day ends in time to pick up the bags and leave for the airport (lvPlan, src/leave.js)
//   - the first day starts once you are through the border, in town and rid of your bags. The landing
//     time is typed on the day, or a guess ("about") from your flight ticket there
//   - a flight that lands the day after the trip's first day leaves that first day in the air
// What does not fit goes to a full day where it costs least, else it waits under "did not fit".
// No time known, nothing changes. Days set by hand or shared with the group are never changed: they
// say when they hold more than fits. Late file: until it loads, the days are as the plan made them.
//
// On a trip with friends all of this is about you, on your phone. The day the group shares goes by what
// the travellers told each other (src/meetup.js): your own flight only marks the stops that go on
// without you (feMissed).
//
// Called last by citySchedule (src/app/06-trip.js), after the weekday and ticket swaps.

const FE_MORNING = 9, // a day out starts
  FE_SHUT = 18.5, // sights close
  FE_LATE = 22, // the end of an evening
  FE_BAGS = 0.5; // to the stay and out again, or back for the bags

// Hours as "about 3:30 pm", rounded to the half hour for a guess.
const feClock = (h) => lvClock(Math.round(h * 60));
// Hours from touching down at `h` to being in town without your bags: the border, the ride from that
// airport ('land': you came by train, bus or car).
const feInTown = (c, h, via = '') =>
  h +
  (via === 'land' || gwLand() !== null
    ? 0
    : (lvAbroad(c) ? 1 : 0.5) + (lvRideTo(c, via)?.min[1] ?? 60) / 60) +
  FE_BAGS;

// When you arrive: { off: days after the trip's first, h, guess, via? } or null. On a trip with friends
// you may come later than they do (src/comego.js).
function feLanding() {
  const dates = rdDates(),
    c = C[S.trip[0]];
  if (!dates || !c) return null;
  const typed = jlLand(),
    mine = cgMine(),
    later = mine?.from > dates.first ? tpDays(dates.first, mine.from) : 0,
    at = typed || mine?.fromAt,
    guess = later ? null : feLandGuess(c, dates);
  if (at)
    return {
      off: later || (guess?.off === 1 ? 1 : 0),
      h: nuMins(at) / 60,
      guess: false,
      via: mine?.fromVia,
    };
  return guess;
}
// A take-off at `at` on `day` as hours on the clocks where it lands, counted from that day's midnight:
// 39.5 is half past three the next afternoon. Null when the clocks or the way are not known.
function feLandsAt(c, o, day, at) {
  const air = o?.zone && c.tz && flightHours(c, o)?.h,
    noon = Date.parse(day + 'T12:00:00Z');
  return air ? nuMins(at) / 60 + air + (jlOffset(c.tz, noon) - jlOffset(o.zone, noon)) / 60 : null;
}
// Before a flight is booked: from Toronto to Tokyo you land the day after you leave, whichever flight
// you take. The day to fly, for a trip whose first day is the day you land; '' where it depends.
function feFlyDay() {
  const c = C[S.trip[0]],
    o = budgetOrigin();
  if (!c || !S.startDate || !o || gwLand() !== null || tkFlights() === 'there') return '';
  if (tkFlights() === 'both' || feLanding()) return '';
  const eve = tpShift(S.startDate, -1);
  // "Night flight? Start then" was tapped (src/soon.js).
  if (lvGet(LM_LAND) === S.startDate) return eve;
  return ['09:00', '21:00'].every((at) => {
    const h = feLandsAt(c, o, eve, at);
    return h !== null && h >= 24 && h < 48;
  })
    ? eve
    : '';
}
// The first day of a trip a flight ticket starts: the day it lands.
function feTicketStart(t) {
  const c = C[S.trip[0]],
    h = t.kind === 'flight' && t.at && c ? feLandsAt(c, budgetOrigin(), t.day, t.at) : null;
  return h !== null && h >= 24 && h < 48 ? tpShift(t.day, 1) : t.day;
}
// From the one flight kept around the first day: take-off, hours in the air, the clocks between.
// Two flights there mean a change on the way, and no honest guess.
function feLandGuess(c, dates) {
  const o = budgetOrigin();
  if (!o?.zone || !c.tz || gwLand() !== null || dates.first === dates.last) return null;
  const eve = tpShift(dates.first, -1),
    mine = tkList().filter(
      (t) => t.kind === 'flight' && t.at && [eve, dates.first].includes(t.day),
    );
  if (mine.length > 1) return null;
  const day = mine[0]?.day || [eve, dates.first].find((d) => dyBookedAt('flight', d)),
    at = mine[0]?.at || (day && dyBookedAt('flight', day)),
    on = at ? feLandsAt(c, o, day, at) : null;
  if (on === null) return null;
  const h = on - (day === eve ? 24 : 0),
    off = Math.floor(h / 24);
  // Landed before the trip's first day: that day is a whole one.
  return off < 0 || off > 1 ? null : { off, h: Math.round((h - off * 24) * 2) / 2, guess: true };
}
// When you have to set off for home on your last day, from city `c`, in hours, or null with no time
// known. Going home before the others, that is your own last day, on your own phone.
function feLeaving(c = tripEnd()) {
  const dates = rdDates();
  if (!dates || !c) return null;
  if (gwLand() !== null) {
    const at = lvFlyAt(dates.last) || tkAt('train', dates.last);
    return at ? { h: nuMins(at) / 60 - 0.75, at } : null;
  }
  const p = lvPlan(c, dates.last);
  if (!p) return null;
  // No known ride to the airport: an hour, as a guess.
  return { h: p.by / 60 - (p.ride ? 0 : 1), at: lvFlyAt(dates.last), late: p.late, guess: !p.ride };
}

// While the group's days are made (dyFreeze) or looked at, nobody's own flight counts: only what the
// travellers told each other. { plan, some }: `some`, also while one of them has not said yet.
let feGroup = null;
function feAll(plan, run, some = false) {
  const was = feGroup;
  feGroup = plan ? { plan, some } : null;
  try {
    return run();
  } finally {
    feGroup = was;
  }
}

// The hours free on day `n` (from 0) of a city: { from, to, air?, ease?, land?, leave? }, or null on a
// day no flight touches. `land` is yours (feLanding), worked out once for all the days.
function feHours(c, n, land = feLanding()) {
  const date = S.startDate && tpShift(tkFirstDay(c.id), n);
  // A wedding on the trip takes its own hours, whoever lands when (src/bigday.js).
  return date ? wgFit(feHoursOf(c, date, land), date) : null;
}
function feHoursOf(c, date, land) {
  if (feGroup) return muHours(feGroup.plan, date, feGroup.some);
  const busy = bzOn(date),
    off = !busy && bzCity(c),
    k = land ? tpDays(S.startDate, date) - land.off : NaN,
    // Before you join the others, the days are theirs.
    air = k < 0 && !lmLater(),
    leave = date === rdDates()?.last ? feLeaving(c) : null;
  if (!leave && !air && k !== 0 && !busy && !off) return null;
  const win = { from: FE_MORNING, to: FE_LATE };
  if (air) return { ...win, to: 0, air: true, land };
  if (k === 0) {
    win.land = land;
    win.from = Math.max(FE_MORNING, feInTown(c, land.h, land.via));
    win.ease = jlEase();
    if (win.ease) win.to = 20;
  }
  if (leave && !leave.late) {
    win.leave = leave;
    win.to = Math.min(win.to, leave.h - FE_BAGS);
  }
  if (busy) {
    win.busy = busy;
    win.gap = [busy[0] - BZ_BEFORE, busy[1] + BZ_AFTER];
    // Work again tomorrow: home by nine.
    if (bzOn(tpShift(date, 1))) win.to = Math.min(win.to, 21);
  }
  return win.land || win.leave || busy ? win : off ? { ...win, off: true } : null;
}

// Whether these stops, in this order, fit those hours. A sight closes at the end of the afternoon, a
// sunset waits for one, and a morning market is over by the time you land at 3 pm.
function feFits(items, win) {
  let t = win.from,
    prev = null;
  for (const p of items) {
    const rank = timeRank(p),
      eve = rank >= 4 || Boolean(win.gap && p.when?.includes('eve')),
      noon =
        p.kind !== 'see' &&
        /breakfast|lunch|morning/i.test(p.bestTime || '') &&
        !/afternoon|evening|dinner|any/i.test(p.bestTime);
    if (prev) t += plannedHours([prev, p]) - prev.duration - p.duration;
    t = Math.max(t, rank >= 5 ? 18 : rank >= 4 ? 16 : 0);
    // Around the hours at work: before them if it fits, else after (src/busy.js).
    if (win.gap && t < win.gap[1] && t + p.duration > win.gap[0]) t = win.gap[1];
    t += p.duration;
    if (t > Math.min(win.to, noon ? 15.5 : eve || p.kind === 'eat' ? FE_LATE : FE_SHUT) + 0.01)
      return false;
    prev = p;
  }
  return true;
}
// The stops of a day the whole group has that go on without you: over before you are in town, or still
// to come when you leave. `b` is the day, `win` your hours, `all` the group's (null: not known).
function feMissed(b, win, all) {
  let t = all && feFits(b.items, all) ? all.from : FE_MORNING,
    prev = null;
  return b.items
    .filter((p) => {
      const rank = timeRank(p),
        at = b.at?.[p.id];
      if (prev) t += plannedHours([prev, p]) - prev.duration - p.duration;
      t = at ? nuMins(at) / 60 : Math.max(t, rank >= 5 ? 18 : rank >= 4 ? 16 : 0);
      // Half of it left is still worth joining.
      const half = t + Math.min(p.duration, 3) / 2;
      t += p.duration;
      prev = p;
      return half < win.from || half > win.to;
    })
    .map((p) => p.id);
}
const feOrder = (items) => [...items].sort((a, b) => timeRank(a) - timeRank(b));
const feWorth = (p) => (p.kind === 'see' ? { 1: 9, 2: 4 }[p.priority] || 2 : 1);
const feSum = (items) => items.reduce((n, p) => n + feWorth(p), 0);
// The best of `pool` that fits: sights first, then what is close by. `held` have a ticket that day.
function fePick(pool, win, c, date, held = []) {
  const cap = win.ease ? 4 : 24,
    most = win.ease || kdNaps() || gnAlong() ? 2 : { relaxed: 2, full: 4 }[S.pace] || 3;
  let items = [...held];
  for (const p of [...pool].sort((a, b) => feWorth(b) - feWorth(a))) {
    if (items.length >= most) break;
    if (crShutOn(p, date) || items.some((x) => x === p || hav(x, p) > 5)) continue;
    const next = feOrder([...items, p]);
    // One real climb a day on a gentle trip, as in cityAuto.
    if (gnAlong() && next.filter((x) => x.legs?.[0] === 2).length > 1) continue;
    // Nor two museums with teenagers.
    if (tnMuseums(next)) continue;
    if (plannedHours(next) <= cap && feFits(next, win)) items = next;
  }
  return items;
}

// The city's days with the trip's first and last fitted to the flights.
function feDays(c, sch) {
  const from = S.startDate && tkFirstDay(c.id),
    land = from && !feGroup ? feLanding() : null,
    wins = from ? sch.bins.map((_, i) => feHours(c, i, land)) : [];
  if (!wins.some(Boolean)) return sch;
  if (wins.some((w) => w?.busy)) return bzPlan(c, sch, wins, from);
  const bins = [...sch.bins],
    date = (i) => tpShift(from, i),
    tickets = new Map(tkTrip().map((t) => [t.place, t.day])),
    held = (b, i) => b.items.filter((p) => tickets.get(p.id) === date(i)),
    fixed = (b) => b.agreed || b.blockDays || b.continuation || b.rite || b.ski,
    // A gentle first day kept some stops back: a full day can have them again.
    whole = (b) => (b.easy ? feOrder([...b.items, ...(b.extras || [])]) : b.items),
    // Days you are not there for are no place for a sight you'd miss.
    stays = feGroup ? null : cgMine(),
    away = (i) =>
      Boolean((stays?.from && date(i) < stays.from) || (stays?.to && date(i) > stays.to)),
    // Once the trip is on, its other days stay as you have read them.
    begun = tlToday() > S.startDate;
  let spare = [...sch.unplaced],
    fell = []; // what the other end of the trip had no room for
  const left = (pool, win, day, mine = []) =>
    fePick(
      pool.filter((p) => !tickets.has(p.id) && !p.excursion && hav(c, p) < 40),
      win,
      c,
      day,
      mine,
    );
  const make = (b, items, win) => {
    const same = items.length === b.items.length && items.every((p) => b.items.includes(p));
    return {
      ...b,
      items,
      hours: plannedHours(items),
      excursion: items.some((p) => p.excursion || p.duration >= 6 || hav(c, p) > 40),
      extras: win ? [] : b.extras,
      easy: Boolean(win?.ease),
      edge: win,
      ...(same
        ? {}
        : {
            label: [...new Set(items.map((p) => p.area))].join(' / '),
            note: '',
            paceWarning: false,
          }),
    };
  };
  // The shortest day first, so it gets the day that loses least.
  const order = wins
    .map((w, i) => [w, i])
    .filter(([w]) => w)
    .sort(([a], [b]) => a.to - a.from - (b.to - b.from));
  for (const [win, i] of order) {
    const b = bins[i];
    if (fixed(b)) {
      const theirs =
        b.agreed && !win.busy && !feGroup && (win.land || win.leave || !win.wed) && dyShared();
      bins[i] = {
        ...b,
        edge: win,
        // On a day everyone has, your own hours change nothing: they only say what goes on without you.
        miss: theirs ? feMissed(b, win, muHours(muPlan(), date(i), true)) : [],
        over: !theirs && b.items.length > 0 && !feFits(b.items, win),
      };
      continue;
    }
    if (
      b.items.length &&
      (b.easy || !win.ease) &&
      feFits(b.items, win) &&
      feSum(left(fell, win, date(i))) <= feSum(b.items)
    ) {
      // "If you have energy" is for a day with room at its end.
      const more = win.leave || win.from > 11 ? b.extras || [] : [];
      bins[i] = { ...b, edge: win, extras: more.length ? [] : b.extras };
      spare = [...more, ...spare];
      continue;
    }
    const mine = held(b, i),
      lost = (x, day) => {
        const pool = whole(x).filter((p) => !mine.includes(p));
        return feSum(pool) - feSum(fePick(pool, win, c, day).filter((p) => pool.includes(p)));
      };
    let j = i;
    if (!mine.length && !begun) {
      let least = lost(b, date(i));
      bins.forEach((x, k) => {
        if (k === i || wins[k] || away(k) || fixed(x) || held(x, k).length) return;
        const shut = whole(b).filter((p) => crShutOn(p, date(k))).length,
          l = lost(x, date(i)) + shut * 4;
        if (l < least) [least, j] = [l, k];
      });
    }
    const src = bins[j];
    if (j !== i) bins[j] = { ...make(b, whole(b)), extras: b.easy ? [] : b.extras };
    const own = whole(src).filter((p) => !mine.includes(p));
    let items = fePick(own, win, c, date(i), mine);
    // Something left out may be worth more in these hours than what that day has.
    const other = left(spare, win, date(i), mine);
    if (feSum(other) > feSum(items)) items = other;
    bins[i] = make(src, items, win);
    fell = [...new Set([...own, ...(src.extras || [])])].filter((p) => !items.includes(p));
    spare = [...fell, ...spare.filter((p) => !items.includes(p) && !fell.includes(p))];
  }
  // With days set by hand, what the app left out of its own is not a list to clear.
  const quiet = !sch.manual && Object.keys(S.agreed[c.id] || {}).length;
  return { ...sch, bins, unplaced: quiet ? sch.unplaced : spare };
}

// ---------------------------------------------------------------- on the day's card
// "Lands about 3:30 pm", "Leave by 9:50 am".
const feLandWords = (l) =>
  `${gwLand() !== null ? 'There' : 'Lands'} ${l.guess ? 'about ' : ''}${feClock(l.h)}`;
const feLeaveWords = (l) =>
  `Leave by ${l.guess ? 'about ' : ''}${feClock(Math.floor(l.h * 12 + 0.01) / 12)}`;
const fePeek = (win) =>
  win
    ? [
        win.air ? 'In the air' : win.land && feLandWords(win.land),
        win.leave && feLeaveWords(win.leave),
      ]
        .filter(Boolean)
        .map((t) => `<small class="day-peek">${icon(feIcon())}${esc(t)}</small>`)
        .join('') +
      bzPeek(win) +
      wgPeek(win)
    : '';
const feIcon = () => (gwLand() === null ? 'plane' : 'train');
// What an empty first or last day is for, instead of "a free day".
const feEmpty = (win) =>
  !win
    ? ''
    : win.air
      ? 'Still in the air. Your days start when you land.'
      : win.busy
        ? 'Dinner close by, then an early night.'
        : win.leave
          ? 'Check out, then head home.'
          : win.wed && !win.land
            ? { day: 'A slow morning. Eat something.', eve: 'Keep it easy.', after: 'Sleep in.' }[
                win.wed
              ]
            : 'Drop your bags, eat something, sleep.';
const feTitle = (win) =>
  !win
    ? ''
    : win.air
      ? 'On the way'
      : win.busy
        ? 'A work day'
        : win.leave
          ? 'Going home'
          : win.wed && !win.land
            ? { day: 'The wedding', eve: 'The night before', after: 'A slow day' }[win.wed]
            : 'Arriving';
// The flight times, asked for where they change the plan: on the first and the last day.
function feAsk(c, n, day) {
  if (!S.startDate) return '';
  const date = tpShift(tkFirstDay(c.id), n),
    // Your own first and last day, which may not be the others'.
    first = date === lmFirst({ first: S.startDate }),
    last = date === rdDates()?.last,
    group = muLine(date, day);
  if (day.rite) return '';
  if (!first && !last) return group;
  const land = gwLand() !== null,
    win = day.edge,
    box = (k, label, v) =>
      `<label class="lv-fly">${icon(feIcon())}${label} <input type="time" id="fe-${k}" data-edge="${k}" value="${esc(v)}"></label>`,
    said = [
      win?.land?.guess && `${feLandWords(win.land)}, going by your ticket.`,
      win?.leave && `${feLeaveWords(win.leave)}.`,
      last && !land && !win?.leave && roFarWords(c),
      day.over && 'This day holds more than fits around it.',
      first && feFlyDay() && `To land on ${feDay(S.startDate)}, fly on ${feDay(feFlyDay())}.`,
    ].filter(Boolean),
    // A first day spent on the plane is a night of hotel and a day of plans that never happen.
    move =
      win?.air && (S.days[c.id] || c.days) > 1 && tlToday() < S.startDate && !lmLater()
        ? feMoveHtml(`Start on ${feDay(tpShift(S.startDate, 1))}, when you land`)
        : '';
  return `${group}<div class="fe-ask"><div class="lv-inputs">${first ? box('land', land ? 'There at' : 'Lands at', jlLand() || muTold('in')?.at || '') : ''}${last ? box('home', land ? 'Leaves at' : 'My flight', feHomeAt()) : ''}</div>${said.length ? `<p class="fe-said">${esc(said.join(' '))}</p>` : ''}${move}${first ? muTellHtml('in') : ''}${last ? muTellHtml('out') : ''}</div>`;
}
// The day card for flying home from where the trip began (tripBack): the flight, and when to leave.
function feHomeHtml() {
  const l = feLeaving();
  return `<div class="fe-ask"><div class="lv-inputs"><label class="lv-fly">${icon('plane')}My flight <input type="time" id="fe-home" data-edge="home" value="${esc(feHomeAt())}"></label></div>${l ? `<p class="fe-said">${esc(feLeaveWords(l))}.</p>` : ''}${muTellHtml('out')}</div>${muLine(rdDates()?.last)}`;
}
const feDay = (iso) =>
  dateGB(new Date(iso + 'T12:00:00Z'), { day: 'numeric', month: 'short', timeZone: 'UTC' });
// On a trip with friends one flight doesn't move everyone's first day: only yours, unless you all fly.
const feMoveHtml = (words) =>
  geTrip()
    ? `<span class="fe-moves">${words && `<small>${words}?</small>`}<button type="button" class="btn light small fe-move" data-action="fe-mine">${icon('solo')} Only me</button><button type="button" class="btn light small fe-move" data-action="fe-move">${icon('friends')} All of us</button></span>`
    : `<button type="button" class="btn light small fe-move" data-action="fe-move">${icon('calendar')} ${words}</button>`;
// The trip starts the day you land: a day later, with one day fewer in its first city, so every other
// day keeps its date. Days already set move with their dates; what stood on the lost day joins the next.
// The stay in the trip's first city begins `by` days sooner (or later, below 0) while everything in it
// keeps its date: the numbers of the ski days and the start of a walk move with it.
function feSlide(id, by) {
  const ski = S.ski.days[id];
  if (ski)
    S.ski = {
      ...S.ski,
      days: { ...S.ski.days, [id]: ski.map((n) => n + by).filter((n) => n > 0) },
    };
  cmnSlide(id, by);
}
function feMoveOn() {
  const id = S.trip[0],
    n = S.days[id] || C[id].days,
    land = jlLand();
  if (n < 2) return;
  const was = asSnap(),
    set = S.agreed[id],
    days = {};
  if (set) {
    const all = (k) => set[k] || [],
      seen = new Set(all(2).map((s) => s[0]));
    days[1] = [...all(2), ...all(1).filter((s) => !seen.has(s[0]))];
    for (let k = 3; k <= n; k++) if (set[k]) days[k - 1] = set[k];
    S.agreed[id] = days;
  }
  S.startDate = tpShift(S.startDate, 1);
  S.days[id] = n - 1;
  feSlide(id, -1);
  if (land) lvSet(jlLandKey(), land);
  lvSet(LM_LAND, S.startDate);
  chSlid(id, -1);
  const trip = dyShared(),
    tell = (list) =>
      trip &&
      list &&
      plQueue(
        trip,
        Object.keys(list).map((k) => dyOp(id, Number(k))),
      );
  tell(set && days);
  rerenderTrip();
  toast(`Your trip starts ${feDay(S.startDate)}, the day you land.`, {
    label: 'Undo',
    run: () => {
      cmnSlide(id, 1);
      asUndo(was);
      tell(set);
    },
  });
}
document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-action="fe-move"]')) feMoveOn();
  else if (e.target.closest?.('[data-action="fe-mine"]')) cgLandLater();
});
const feHomeAt = () => {
  const d = rdDates()?.last;
  return lvFlyAt(d) || (gwLand() !== null ? tkAt('train', d) : '');
};

// A time picker says "change" at every turn of its wheel, so the days are drawn again once it rests
// or is left.
let feWait = 0;
function feRedraw() {
  clearTimeout(feWait);
  feWait = 0;
  if (!$('#day-plans')) return;
  const id = document.activeElement?.dataset?.edge && document.activeElement.id;
  rerenderTrip();
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
}
document.addEventListener('change', (e) => {
  const x = e.target.closest?.('[data-edge], #jl-land, #lv-fly');
  if (!x) return;
  if (x.dataset.edge === 'land') lvSet(jlLandKey(), x.value);
  if (x.dataset.edge === 'home') lvSet(lvFlyKey(rdDates()?.last), x.value);
  muKeep(x);
  clearTimeout(feWait);
  if (x.dataset.edge) feWait = setTimeout(feRedraw, 1500);
  else feWait = -1;
});
document.addEventListener('focusout', (e) => {
  // After a moment, so the tap that left the box still lands on its button.
  if (feWait && e.target.matches?.('[data-edge], #jl-land, #lv-fly')) setTimeout(feRedraw, 400);
});
