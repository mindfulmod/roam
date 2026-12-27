// Plans change: the trip moves a month, loses a few days, swaps a city, waits a year. The days follow by
// themselves, but a booking is for a date, and the app can't change it. So each time the shape of the
// plan changes, what was booked is looked at again:
//
//   - A ticket, a stay or a group booking has a part in the trip: the flight out, the first night in
//     Kyoto, day 3 in Tokyo. When that part is now on another day, or gone, it is kept in S.loose
//     until it is changed, cancelled or left as it is. Change the plan back and it is right again.
//   - Until then nothing says "booked" about it (chWord), nor "book it" (tkToBook).
//   - S.hold: the trip waits ('hold:2027-07-10') or was called off ('off:2027-07-10'), with the first
//     day it had. It has no dates meanwhile, so nothing counts down or asks. Everything else is kept.
//   - The last few shapes of the plan are kept too (tr-undo), so a change can be taken back later.
//
// On a trip with friends the route is the group's (src/plan.js), so all of this happens on every phone,
// each with its own tickets. The card is in src/changecard.js, the sheet in src/changesheet.js.
const CH_UNDO = 'tr-undo', // [{ at, say, was }], the last one first
  CH_NEWS = 'tr-news', // { trip, text }: what a friend changed, until it is read
  CH_SHAPE = ['trip', 'days', 'startDate', 'back', 'nights', 'wheels', 'firm', 'hold'];
let chBy = '', // the friend whose change is being taken in
  chSlides = {}, // cities whose days were renumbered by this change: { id: by }
  chQuiet = false; // a change being taken back: nothing new to take back

const chOff = (hold = S.hold) => (hold || '').startsWith('off'),
  // The first day it had before it was put aside.
  chHeldFrom = (hold = S.hold) => (hold || '').split(':')[1] || '',
  chHoldWord = (hold) => (chOff(hold) ? 'Called off' : 'On hold');

// ---------------------------------------------------------------- the plan as days
// Each day of plan `p`: { city, n } or, between two cities, { city: the next one, n: 0, leg }. The last
// night back in the first city is `<city>~`, or it would be taken for the first stay there.
function chLay(p) {
  const ids = (p.trip || []).filter((id) => C[id]),
    days = [];
  if (!p.startDate || !ids.length) return null;
  const back = backOf(p) ? p.back + '~' : '';
  ids.forEach((id, i) => {
    for (let n = 1; n <= (p.days?.[id] || C[id].days); n++) days.push({ city: id, n });
    const next = ids[i + 1] || back;
    if (next) days.push({ city: next, n: 0, leg: `${id}>${next}` });
  });
  if (back) days.push({ city: back, n: 1 });
  return { first: p.startDate, last: tpShift(p.startDate, days.length - 1), days };
}
// When you get to a city and when you leave it, as places in the list of days: [in, out], or null.
function chNights(lay, city) {
  const a = lay ? lay.days.findIndex((d) => d.city === city) : -1;
  if (a < 0) return null;
  const n = lay.days.slice(a + 1).findIndex((d) => d.leg?.startsWith(city + '>'));
  return [a, n < 0 ? lay.days.length - 1 : a + 1 + n];
}
// The part a booking has in the trip: "out:-1" (the evening before the first day), "home:0",
// "leg:tokyo>kyoto:0", "stay:kyoto:0", "city:tokyo:3". '' when it is not this trip's.
function chRole(b, lay) {
  const i = tpDays(lay.first, b.day),
    n = lay.days.length,
    d = lay.days[Math.min(n - 1, Math.max(0, i))];
  if (i < -2 || i > n + 1) return '';
  const edge = i <= n - 1 - i ? `out:${i}` : `home:${i - n + 1}`,
    atEdge = i <= 1 || i >= n - 2;
  if (b.kind === 'party') return b.side === 'in' ? `out:${i}` : `home:${i - n + 1}`;
  if (['flight', 'train'].includes(b.kind)) {
    if (d.leg && i >= 0 && i < n) return `leg:${d.leg}:0`;
    if (b.kind === 'flight' && atEdge) return edge;
    const by = [1, -1].find((k) => lay.days[i - k]?.leg);
    if (by) return `leg:${lay.days[i - by].leg}:${by}`;
    if (atEdge) return edge;
  }
  if (b.kind === 'stay')
    return i < 0 ? `out:${i}` : i > n - 1 ? '' : `stay:${d.city}:${i - chNights(lay, d.city)[0]}`;
  if (b.city && b.city !== d.city.replace('~', '')) return '';
  return i < 0 || i > n - 1 ? edge : `city:${d.city}:${d.n}`;
}
// The day that part is on now, or ''.
function chWant(role, lay) {
  if (!lay) return '';
  const [k, a, b] = role.split(':'),
    on = (i) => (i < 0 ? '' : tpShift(lay.first, i));
  if (k === 'out') return on(0) && tpShift(lay.first, Number(a));
  if (k === 'home') return tpShift(lay.last, Number(a));
  if (k === 'leg') {
    const i = lay.days.findIndex((d) => d.leg === a);
    return i < 0 ? '' : tpShift(lay.first, i + Number(b));
  }
  if (k === 'stay') {
    const at = chNights(lay, a);
    return at ? on(at[0] + Math.min(Number(b), Math.max(0, at[1] - at[0] - 1))) : '';
  }
  const mine = lay.days.map((d, i) => [d, i]).filter(([d]) => d.city === a);
  return mine.length ? on((mine.find(([d]) => d.n === Number(b)) || mine.at(-1))[1]) : '';
}
const chSleeps = (role, lay) => {
  const [k, a, b] = role.split(':'),
    at = k === 'stay' && b === '0' ? chNights(lay, a) : null;
  return at ? at[1] - at[0] : 0;
};

// ---------------------------------------------------------------- what is booked
const CH_TICKS = {
  'rd-flights': 'flight',
  'rd-stays': 'stay',
  'pl-trains': 'train',
};
// Everything with a date that is still to come: your tickets, what the group booked, a step ticked as
// booked with nothing kept for it, your own days with friends, and hours at work.
function chKept(p = S) {
  const today = tlToday(),
    out = tkList()
      .filter((t) => t.day >= today)
      .map((t) => ({
        key: t.id,
        kind: t.kind,
        day: t.day,
        at: t.at,
        title: t.title,
        place: t.place,
        city: (validPlace(t.place) && P[t.place].cityId) || '',
        ticket: true,
      })),
    plan = p.with && bkSignedIn() ? plView(p.with) : null;
  for (const i of plan?.items || []) {
    if (i.kind !== 'booking' || !i.done || !i.from || i.from < today) continue;
    if (!dyComing(plan, i).includes(plMe())) continue;
    const kind = i.type === 'ticket' ? 'sight' : i.type || 'other',
      // The same train or table on your own ticket: one row, changed in both.
      twin = out.find(
        (t) =>
          t.ticket &&
          !t.item &&
          t.kind === kind &&
          t.day === i.from &&
          ((t.at && t.at === i.time) || (t.place && t.place === i.place) || t.title === i.title),
      );
    if (twin) twin.item = i.id;
    else
      out.push({
        key: i.id,
        kind,
        day: i.from,
        to: i.to,
        at: i.time,
        title: i.title,
        place: i.place,
        city: i.city,
        item: i.id,
      });
  }
  for (const [id, kind] of Object.entries(CH_TICKS))
    if (p.checklist.includes(id) && p.startDate && !out.some((b) => b.kind === kind))
      out.push({ key: id, kind: 'tick', of: kind, day: p.startDate, title: CH_TICK_WORD[kind] });
  const mine = p.with === S.with ? cgMine() : null;
  if (mine?.from)
    out.push({ key: 'in', kind: 'party', side: 'in', day: mine.from, title: 'The day you join' });
  if (mine?.to)
    out.push({ key: 'out', kind: 'party', side: 'out', day: mine.to, title: 'The day you leave' });
  const huts = p === S || p.with === S.with ? cmnBooked() : null;
  if (huts)
    out.push({
      key: 'huts',
      kind: 'huts',
      day: huts.day,
      title: huts.n > 1 ? `${huts.n} beds on the walk` : 'Your bed on the walk',
      city: huts.city,
    });
  const work = p.work?.on ? Object.keys(p.work.days || {}).sort()[0] : '';
  if (work >= today) out.push({ key: 'work', kind: 'work', day: work, title: 'Hours at work' });
  return out;
}
const CH_TICK_WORD = { flight: 'Flights', stay: 'Places to sleep', train: 'Trains' };

// What no longer fits, once plan `was` is `now`: { key: [its day, its part, nights] }.
function chLoosen(was, now) {
  const before = chLay(was),
    after = chLay(now),
    out = {};
  // `was` gives the ticks: one made for the old dates.
  for (const b of chKept({ ...now, startDate: was.startDate, with: now.with })) {
    const old = now.loose?.[b.key],
      same = old && (b.kind === 'tick' || old[0] === b.day),
      day = same ? old[0] : b.day,
      role = same ? old[1] : b.kind === 'tick' ? `out:0` : before && chRole(b, before),
      [k, city, n] = (role || '').split(':'),
      want = chWant(
        k === 'city' && chSlides[city] ? `city:${city}:${+n + chSlides[city]}` : role || '',
        after,
      );
    if (!role) continue;
    const nights = same ? old[2] : before ? chSleeps(role, before) : 0;
    if (b.kind === 'tick' && !same && !before) continue;
    if (want === day && (!nights || chSleeps(role, after) === nights)) continue;
    out[b.key] = [day, role, nights];
  }
  return out;
}
const chShape = (p) =>
  JSON.stringify([
    p.trip,
    (p.trip || []).map((id) => p.days?.[id] || C[id]?.days),
    p.startDate || '',
    p.back || '',
    p.hold || '',
  ]);
// Called by persist (src/app/01-core.js) before the plan is written: `text` is what is there now.
function chMoved(text) {
  // A date set by hand ends the wait.
  if (S.hold && (S.startDate || !S.trip.length)) S.hold = '';
  if (!S.trip.length) S.loose = {};
  let was;
  try {
    was = JSON.parse(text || '{}');
  } catch {
    return;
  }
  // What can be taken back is this plan's own: with another plan it would put the old trip over it.
  if (!was?.trip?.length || !S.trip.length) return chForget();
  const waits = (p) => (p.aside || []).map((x) => x.id).join();
  // Another plan came to the front (src/aside.js): nothing about this one changed.
  if (waits(was) !== waits(S) || (was.with && S.with && was.with !== S.with)) return chForget();
  if (chShape(was) === chShape(S)) return;
  const lay = chLay(was);
  if (lay && lay.last < tlToday()) return chForget();
  S.loose = chLoosen(was, S);
  if (chBy) return;
  if (!chQuiet) chKeep(was);
}

// ---------------------------------------------------------------- saying it, and taking it back
const chDay = (iso) => stDate(iso, { day: 'numeric', month: 'short' });
// "moved the trip to 10 Aug", for you ("You ...") or a friend.
function chSaid(was, now) {
  const out = was.trip.filter((id) => !now.trip.includes(id) && C[id]),
    add = now.trip.filter((id) => !was.trip.includes(id)),
    names = (ids) => listNames(ids.map((id) => shortName(C[id]))),
    len = (p) => chLay({ ...p, startDate: '2027-01-01' })?.days.length;
  if (now.hold !== (was.hold || ''))
    return now.hold
      ? chOff(now.hold)
        ? 'called the trip off'
        : 'put the trip on hold'
      : 'picked the trip up again';
  if (out.length && add.length) return `put ${names(add)} in for ${names(out)}`;
  if (out.length) return `took out ${names(out)}`;
  if (add.length) return `added ${names(add)}`;
  if (now.startDate && now.startDate !== was.startDate)
    return `moved the trip to ${chDay(now.startDate)}`;
  if (len(was) !== len(now)) return `made the trip ${len(now)} days`;
  return 'changed the route';
}
function chUndos() {
  try {
    const list = JSON.parse(localStorage.getItem(CH_UNDO) || '[]');
    return (Array.isArray(list) ? list : []).filter((u) => Array.isArray(u?.was?.trip));
  } catch {
    return [];
  }
}
const chForget = () => void (lvGet(CH_UNDO) && lvSet(CH_UNDO, ''));
function chKeep(was) {
  const list = chUndos(),
    keep = {};
  for (const k of [...CH_SHAPE, 'agreed', 'stays', 'ski', 'with'])
    keep[k] = BY_CITY.includes(k)
      ? Object.fromEntries(was.trip.filter((id) => was[k]?.[id]).map((id) => [id, was[k][id]]))
      : (was[k] ?? '');
  if (was.cruise?.on) keep.gap = was.cruise.gap;
  // Tapping a day off, one at a time, is one change.
  const last = list[0],
    steps = (a, b) =>
      a.startDate === b.startDate && a.hold === b.hold && a.trip.join() === b.trip.join();
  if (last && Date.now() - last.at < 90e3 && steps(last.was, keep) && steps(keep, S))
    Object.assign(last, { at: Date.now(), say: chSaid(last.was, S) });
  else list.unshift({ at: Date.now(), say: chSaid(keep, S), was: keep });
  lvSet(CH_UNDO, JSON.stringify(list.slice(0, 5)));
}
// Keeps the plan after the first city `id` began `by` days sooner while its days kept their dates (feSlide
// in src/edges.js): day 3 there is day 4 now, so what is booked for it still fits.
function chSlid(id, by) {
  chSlides = { [id]: by };
  try {
    persist();
  } finally {
    chSlides = {};
  }
  const [u, ...rest] = chUndos();
  if (u) lvSet(CH_UNDO, JSON.stringify([{ ...u, slid: [id, by] }, ...rest]));
}
// The changes that can still be taken back: this plan's, and never past what a friend did since.
const chBack = () => chUndos().filter((u) => (u.was.with || '') === S.with && u.was.trip.length);
function chUndo(i = 0) {
  const u = chBack()[i];
  if (!u) return;
  const { agreed, stays } = u.was,
    shape = Object.fromEntries(CH_SHAPE.map((k) => [k, u.was[k]]));
  // Days renumbered since go back to their numbers: every change up to this one, the last first.
  const slid = chBack()
    .slice(0, i + 1)
    .filter((x) => x.slid);
  chQuiet = true;
  try {
    Object.assign(S, shape, {
      days: { ...S.days, ...shape.days },
      nights: shape.nights || [],
      wheels: shape.wheels || [],
      agreed: { ...agreed, ...S.agreed },
      stays: { ...stays, ...S.stays },
    });
    // With no dates, the day it sails is counted from the start of the stay.
    if (!S.startDate && S.cruise.on && Number.isInteger(u.was.gap))
      S.cruise = { ...S.cruise, gap: u.was.gap };
    for (const x of slid) {
      const [id, by] = x.slid;
      if (x.was.agreed?.[id]) S.agreed[id] = x.was.agreed[id];
      else delete S.agreed[id];
      S.ski = cleanSki({ ...S.ski, days: x.was.ski?.days });
      cmnSlide(id, -by);
      chSlides[id] = (chSlides[id] || 0) - by;
    }
    persist();
    const trip = dyShared();
    for (const {
      slid: [id],
    } of trip ? slid : [])
      if (S.agreed[id]) dyQueue(trip, id, Object.keys(S.agreed[id]).map(Number));
  } finally {
    chQuiet = false;
    chSlides = {};
  }
  lvSet(CH_UNDO, JSON.stringify(chUndos().filter((x) => x.at < u.at)));
  route();
}
// Said after a change, with the way back.
function chToast(more = '') {
  const u = chBack()[0],
    n = chList().length,
    // Called off or waiting, a booking has no new day to go to.
    left = S.hold ? (n > 1 ? 'still stand' : 'still stands') : 'to change';
  if (!u) return;
  toast(
    `You ${u.say}.${n ? ` ${n} booking${n > 1 ? 's' : ''} ${left}.` : ''}${more && ' ' + more}`,
    { label: 'Undo', run: () => chUndo() },
  );
}
// A friend's change, taken in by src/plan.js: said on the page until it is read.
function chTake(who, was, run) {
  chBy = who;
  try {
    run();
  } finally {
    chBy = '';
  }
  const text = `${who} ${chSaid(was, S)}.`;
  chTell(S.with, text);
  return text;
}
const chTell = (trip, text) => lvSet(CH_NEWS, JSON.stringify({ trip, text }));
// Someone left a trip with friends: fewer to count, and their place on what is booked.
function chLeft(trip, before, now) {
  const on = (p) => plActive(p).map((t) => t.id),
    gone = before ? on(before).filter((id) => !on(now).includes(id)) : [];
  if (!gone.length || S.with !== trip) return;
  if (S.people === cgAll(before)) {
    S.people = Math.max(1, cgAll(now));
    persist();
  }
  const today = tlToday(),
    n = now.items.filter(
      (i) =>
        i.kind === 'booking' &&
        i.done &&
        i.from >= today &&
        (!i.who || i.who.some((id) => gone.includes(id))),
    ).length;
  chTell(
    trip,
    `${listNames(gone.map((id) => plName(before, id)))} left the trip.${n ? ` Check the numbers on ${n} booking${n > 1 ? 's' : ''}.` : ''}`,
  );
}

// ---------------------------------------------------------------- what still has to be changed
// Each one with the day it should be on now ('' when its part is gone), first things first.
const CH_ORDER = ['flight', 'stay', 'train', 'sight', 'food'];
function chList() {
  if (!Object.keys(S.loose).length) return [];
  const lay = chLay(S),
    rank = (b) => (CH_ORDER.indexOf(b.of || b.kind) + 9) % 9;
  return chKept({ ...S, startDate: S.startDate || chHeldFrom() || tlToday() })
    .filter((b) => S.loose[b.key] && (b.kind === 'tick' || S.loose[b.key][0] === b.day))
    .map((b) => {
      const [day, role, nights] = S.loose[b.key];
      return { ...b, day, role, nights, want: chWant(role, lay), sleeps: chSleeps(role, lay) };
    })
    .sort((a, b) => rank(a) - rank(b) || a.day.localeCompare(b.day));
}
// Ticked as booked by hand again: the ones of its kind have been changed.
function chTicked(id) {
  const kind = { 'rd-book': 'sight', ...CH_TICKS }[id],
    done = kind ? chList().filter((b) => (b.of || b.kind) === kind) : [];
  if (done.length)
    S.loose = Object.fromEntries(
      Object.entries(S.loose).filter(([k]) => !done.some((b) => b.key === k)),
    );
}
const chTickets = () => tkList().filter((t) => S.loose[t.id]?.[0] === t.day);
// For the steps that say "booked" (Book, Ready to go): "2 to change", or ''.
function chWord(id) {
  const kind = { 'rd-book': 'sight', ...CH_TICKS }[id],
    n = chList().filter((b) => (b.of || b.kind) === kind).length;
  return n ? (n > 1 ? `${n} bookings to change` : 'Your booking to change') : '';
}
