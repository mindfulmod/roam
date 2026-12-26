// A day that can't move: a friend's wedding. The trip is planned around one date, one hour and one
// place out of town, and the way back at one in the morning is the part nobody thinks of.
//
//   - S.wed: { on, name, day, at, to, eve, next, ride, spot }. `at` it starts, `to` you leave, `eve`
//     and `next` are the hours of a dinner the night before and a brunch the day after. `ride` is the
//     way back: 'bus', 'taxi', 'own' or 'sleep'; '' is not sorted yet. It is the group's, so it goes
//     with the route (plWaysOfPhone in src/plan.js), and never in a shared link.
//   - The days (wgFit, called by feHours in src/edges.js): the morning holds what fits before getting
//     ready, the evening before ends in time for the dinner, and the day after starts late.
//   - Next up (wgEvents, wgNow): when to leave, until when you are there, then the way back, past
//     midnight too, when the date is already tomorrow's.
//   - It has its own date: moving the trip never moves it. What no longer fits is said (wgWarn).
//
// The cards are in src/bigcard.js, the sheet that sets it all in src/bigsheet.js.

const WG_EARLY = 30, // minutes there before it starts
  WG_DRESS = 90, // minutes to get ready
  WG_CALM = 10, // the hour the day itself begins: nobody drives to a vineyard first
  WG_SLOW = 11, // the hour the day after begins
  WG_FAR = 70; // km from where you sleep that a wedding can't be
const wgOn = () => (S.wed.on && S.wed.day && S.startDate && S.trip.length ? S.wed : null);
// "Anna and Marco" is whose it is; "Nonna's party" is already what it is.
const wgName = () => {
  const n = S.wed.name;
  return !n
    ? 'The wedding'
    : /wedding|party|nozze|mariage|boda|day\b|[’']s /i.test(n)
      ? n
      : `${n}’s wedding`;
};
const wgAt = () => nuMins(S.wed.at || '16:00');
// When you leave it, in minutes from that day's midnight (1500 is one in the morning), or null.
function wgEnd() {
  if (!S.wed.to) return null;
  const m = nuMins(S.wed.to);
  return m <= wgAt() ? m + 1440 : m;
}
const wgAfter = (date) => Boolean(wgOn() && date === tpShift(S.wed.day, 1));
// Where that day falls in the trip: { lay, i, d, c }; `d` is null outside it.
function wgLay() {
  const lay = chLay(S),
    i = tpDays(lay.first, S.wed.day),
    d = lay.days[i] || null;
  return { lay, i, d, c: C[(d || lay.days[0]).city.replace('~', '')] };
}
// The trip has dates, and that day is not one of them.
const wgOut = () => Boolean(wgOn() && !wgLay().d);
const wgBed = () => nuPoint(S.stays[wgLay().c.id]);
// When to leave the stay for it, in minutes, or null while there is no road to add up.
function wgBy() {
  if (S.wed.ride === 'sleep') return wgAt() - NU_SPARE;
  const by = nuBy(wgAt() - WG_EARLY, wgBed(), nuPoint(S.wed.spot), wgLay().c);
  return by == null ? null : nuFive(by);
}
const wgDress = () => (wgBy() ?? wgAt() - WG_EARLY - 45) - WG_DRESS;

// The hours of a day with the wedding in them; `win` is what the flights left (src/edges.js).
function wgFit(win, date) {
  const w = wgOn();
  if (!w || !date) return win;
  const free = win || { from: FE_MORNING, to: FE_LATE };
  if (date === w.day)
    return {
      ...free,
      from: Math.max(free.from, WG_CALM),
      to: Math.min(free.to, wgDress() / 60),
      wed: 'day',
    };
  if (w.eve && date === tpShift(w.day, -1))
    return { ...free, to: Math.min(free.to, nuMins(w.eve) / 60 - 1), wed: 'eve' };
  if (wgAfter(date))
    return {
      ...free,
      from: Math.max(free.from, WG_SLOW, w.next ? nuMins(w.next) / 60 + 2.5 : 0),
      wed: 'after',
    };
  return win;
}

// ---------------------------------------------------------------- Next up
const WG_BACK = {
  bus: ['the bus back', 'The wedding bus'],
  taxi: ['your driver', 'Your driver'],
  own: ['the drive back', 'Whoever drank nothing drives'],
  sleep: ['bed', 'Sleeping there'],
};
const WG_NEEDS = [
  { id: 'wgcard', ico: 'gift', t: 'The card and the gift' },
  { id: 'wgwrap', ico: 'shirt', t: 'A wrap, for church and later' },
  { id: 'wgflat', ico: 'walk', t: 'Flat shoes for the dancing' },
  { id: 'battery', ico: 'phone', t: 'Phone charged' },
];
// What has an hour on a date (nuTimed in src/nextup.js).
function wgEvents(day) {
  const w = wgOn(),
    out = [];
  if (!w) return out;
  if (day === w.day) {
    const at = wgAt(),
      by = wgBy(),
      go = w.ride === 'sleep' ? null : nuPoint(w.spot),
      ride = by == null || !go ? null : at - WG_EARLY - NU_SPARE - by;
    out.push({
      at,
      title: wgName(),
      ico: 'rings',
      id: 'wg',
      wed: true,
      go,
      by,
      ride,
      way: go && by != null ? mvLegWords(mvLeg(wgBed(), go, wgLay().c)) : '',
      hold: wgDress(),
      needs: [
        ...WG_NEEDS,
        ...(w.ride === 'taxi' ? [{ id: 'wgback', ico: 'taxi', t: 'Your driver’s number' }] : []),
      ],
    });
  }
  if (w.eve && day === tpShift(w.day, -1))
    out.push({ at: nuMins(w.eve), title: 'Dinner the night before', ico: 'food', id: 'wg-eve' });
  if (w.next && wgAfter(day))
    out.push({ at: nuMins(w.next), title: 'Brunch the day after', ico: 'cup', id: 'wg-next' });
  return out;
}
// While you are there, and on the way back, before or after midnight; null at any other hour.
function wgNow(today, mins) {
  const w = wgOn(),
    late = wgAfter(today) && mins < 300;
  if (!w || (!late && today !== w.day)) return null;
  const now = mins + (late ? 1440 : 0),
    done = nuDone(w.day).concat(late ? nuDone(today) : []),
    end = wgEnd(),
    left = done.includes('wg');
  if (now < wgAt() - NU_GRACE || (now < wgAt() && left)) return null;
  const back = WG_BACK[w.ride];
  if (!left && (end === null ? !late : now < end))
    return {
      at: wgAt(),
      title: wgName(),
      ico: 'rings',
      id: 'wg',
      wed: true,
      now: true,
      until: end,
      after: back?.[0],
      quiet: true,
    };
  // The way back leads for three hours, until it is ticked.
  if (done.includes('wg-home') || (end !== null && now > end + 180)) return null;
  const c = wgLay().c;
  return {
    id: 'wg-home',
    title: w.ride === 'sleep' ? 'Good night' : `Back to ${S.stays[c.id]?.label || 'your stay'}`,
    ico: 'moon',
    go: w.ride === 'sleep' ? null : wgBed(),
    way: back?.[1] || (c.around?.last ? mvLast(c.around.last) : ''),
    quiet: true,
  };
}

// ---------------------------------------------------------------- what doesn't fit
// The first day that puts you there two nights before, or straight into the later city it is near.
function wgStart() {
  const lay = chLay({ ...S, startDate: S.startDate || S.wed.day }),
    spot = nuPoint(S.wed.spot),
    km = (id) => (spot ? hav(C[id], spot) : 0),
    id = S.trip.reduce((a, b) => (km(b) < km(a) - 5 ? b : a)),
    k = lay.days.findIndex((d) => d.city === id && d.n);
  return tpShift(S.wed.day, -(k + Math.min(k ? 1 : 2, tfDays(id) - 1)));
}
// [{ say, fix? }], what matters most first. `fix` is 'start', 'sooner' or 'longer'.
function wgWarn() {
  if (!wgOn()) return [];
  const { lay, i, d, c } = wgLay(),
    out = [],
    spot = nuPoint(S.wed.spot),
    mine = cgMine(),
    first = mine?.from || S.startDate,
    last = mine?.to || lay.last,
    begun = tlToday() >= S.startDate,
    add = (say, fix) => out.push({ say, ...(fix && !begun && { fix }) });
  if (!d) add(`Your trip ${i < 0 ? 'starts after' : 'ends before'} the wedding`, 'start');
  else if (!d.n) {
    const [a, b] = d.leg.split('>').map((id) => shortName(C[id.replace('~', '')]));
    add(`You go from ${a} to ${b} that day`, 'start');
  } else if (spot && hav(c, spot) > WG_FAR)
    add(
      `You’re in ${shortName(c)} that day, ${Math.round(hav(c, spot) / 10) * 10} km away`,
      S.trip.some((id) => hav(C[id], spot) <= WG_FAR) && 'start',
    );
  if (d && gwLand() === null) {
    const n = tpDays(first, S.wed.day),
      own = first === S.startDate && 'sooner';
    if (n === 0) add('You land on the day itself', own);
    else if (n === 1) add('You land the day before. A late flight or bag has no room', own);
    if (last === S.wed.day) add('You go home on the day itself', !mine?.to && 'longer');
  }
  if (d?.n && lay.days[i + 1]?.leg) add('You travel the next day. Pick a late train');
  // Friends who come later: only what they said themselves (src/comego.js).
  const plan = muPlan();
  for (const t of plan ? plActive(plan) : []) {
    const from = t.id !== plMe() && cgOf(plan, t.id)?.from;
    if (from && from >= S.wed.day)
      add(`${geFirst(plan, t.id)} lands ${from === S.wed.day ? 'that day' : 'after it'}`);
  }
  return out;
}
// How many of you need a way back.
function wgHeads() {
  const plan = muPlan();
  return plan
    ? cgAll(
        plan,
        cgHere(plan, S.wed.day).map((t) => t.id),
      )
    : S.people;
}
// In the log's list of places, on the day (src/triplog.js).
const wgStop = (date) =>
  wgOn()?.day === date && nuPoint(S.wed.spot)
    ? {
        name: wgName(),
        area: S.wed.spot.label,
        city: wgLay().c.id,
        lat: S.wed.spot.lat,
        lon: S.wed.spot.lon,
      }
    : null;
