// Here for work: the hours that are taken, and a plan for the ones that are left. The app fills every
// day from nine as if all of it were free; on a work trip most of the week starts at half past five.
//
//   - S.work: { on, days: { 'YYYY-MM-DD': ['09:00', '17:00'] }, pays: ['travel', 'stay'] }, kept on
//     this phone and in its copies, never in a shared link or a group's plan.
//   - Until hours are set, a work trip is taken to be weekdays, nine to five: not the day you land,
//     the day you fly home, or a public holiday there. The sheet that changes them is src/workdays.js.
//   - The day plan (bzPlan, called by feDays in src/edges.js): evenings get what is good in the
//     evening, free days the best of the rest, and nothing stands in the working hours.
//   - Next up says "Work, until 5 pm", Today keeps its morning tips for mornings you have, and jet
//     lag's daylight is told around the meetings.

const BZ_BEFORE = 0.5, // hours: ready and on the way before the first meeting
  BZ_AFTER = 0.75, // out of the last one and to somewhere else
  BZ_USUAL = ['09:00', '17:00'],
  // Weekends of Friday and Saturday; elsewhere Saturday and Sunday.
  BZ_FRIDAY = new Set([
    'Egypt',
    'Iraq',
    'Israel and Palestine',
    'Jordan',
    'Maldives',
    'Oman',
    'Qatar',
    'Saudi Arabia',
  ]);
const bzHour = (t) => nuMins(t) / 60;

// The days in each city, travel days left out: [{ date, c }].
function bzTrip() {
  return S.startDate
    ? S.trip.flatMap((id) => {
        const from = tkFirstDay(id);
        return Array.from({ length: S.days[id] || C[id].days }, (_, i) => ({
          date: tpShift(from, i),
          c: C[id],
        }));
      })
    : [];
}
// The hours as set, or the usual ones for a work trip that has none on its dates yet.
function bzHours() {
  if (!S.work.on || !S.startDate) return {};
  const list = bzTrip(),
    set = Object.fromEntries(
      list.filter((d) => S.work.days[d.date]).map((d) => [d.date, S.work.days[d.date]]),
    );
  if (Object.keys(set).length) return set;
  const week = (d) => {
      const n = new Date(d.date + 'T12:00:00Z').getUTCDay();
      return BZ_FRIDAY.has(d.c.country) ? n < 5 : n > 0 && n < 6;
    },
    work = list.filter((d) => week(d) && !d.c.hol?.d?.some((h) => h[0] === d.date)),
    inner = work.filter((d) => d !== list[0] && d !== list.at(-1));
  return Object.fromEntries((inner.length ? inner : work).map((d) => [d.date, BZ_USUAL]));
}
// The hours taken on a date, [9, 17], or null.
function bzOn(date) {
  const h = S.work.on && bzHours()[date];
  return h ? h.map(bzHour) : null;
}
function bzCity(c) {
  if (!S.work.on) return false;
  const hours = bzHours();
  return bzTrip().some((d) => d.c === c && hours[d.date]);
}
// A guess at a stop's hour that falls while you work moves to when you are out again.
function bzAfter(at, date) {
  const b = bzOn(date);
  return b && at > (b[0] - BZ_BEFORE) * 60 - 60 && at < (b[1] + BZ_AFTER) * 60
    ? (b[1] + BZ_AFTER) * 60
    : at;
}

// ---------------------------------------------------------------- the days
// All the city's places are dealt again: free days would else keep whatever the plan had put on them
// while the best sights stood on a Wednesday at eleven. Days set by hand, and rites, stay as they are.
function bzPlan(c, sch, wins, from) {
  const date = (i) => tpShift(from, i),
    tickets = new Map(tkTrip().map((t) => [t.place, t.day])),
    fixed = (b) => b.agreed || b.rite,
    bins = [...sch.bins],
    mine = bins.map((b, i) =>
      fixed(b)
        ? []
        : [...b.items, ...(b.extras || [])].filter((p) => tickets.get(p.id) === date(i)),
    ),
    kept = new Set(mine.flat());
  let pool = [
    ...new Set([
      ...bins.flatMap((b) => (fixed(b) ? [] : [...b.items, ...(b.extras || [])])),
      ...sch.unplaced,
    ]),
  ].filter((p) => !kept.has(p));
  const near = (p) => !p.excursion && hav(c, p) < 40,
    dusk = (p) => timeRank(p) >= 4 || p.when?.includes('eve');
  const order = wins
    .map((w, i) => ({ w, i, eve: Boolean(w.busy) && w.gap[0] - w.from < 2 }))
    // Evenings first, from what evenings are good for; then the whole days; the edges last.
    .sort((a, b) => b.eve - a.eve || Boolean(b.w.off) - Boolean(a.w.off) || a.i - b.i);
  for (const { w, i, eve } of order) {
    const b = bins[i];
    if (fixed(b)) {
      bins[i] = {
        ...b,
        edge: w.off ? null : w,
        off: w.off && b.items.length > 0,
        over: b.items.length > 0 && !feFits(b.items, w),
      };
      continue;
    }
    // An evening is too short for the far side of town, or a mall at the airport.
    const can = pool.filter((p) => near(p) && (!eve || (dusk(p) && hav(c, p) < 12))),
      pick = (held) => fePick(can, w, c, date(i), held);
    let items = pick(mine[i]);
    // A whole day keeps to one side of town: the side that holds the most, not the one the first
    // sight happens to be on.
    if (!eve && !mine[i].length)
      for (const p of can) {
        if (feWorth(p) < 4 || crShutOn(p, date(i)) || !feFits([p], w)) continue;
        const other = pick([p]);
        if (feSum(other) > feSum(items)) items = other;
      }
    pool = pool.filter((p) => !items.includes(p));
    bins[i] = {
      items: feOrder(items),
      at: b.at,
      hours: plannedHours(items),
      excursion: false,
      extras: [],
      easy: Boolean(w.ease),
      label: '',
      note: '',
      edge: w.off ? null : w,
      off: Boolean(w.off),
    };
  }
  const quiet = !sch.manual && Object.keys(S.agreed[c.id] || {}).length;
  return { ...sch, bins, unplaced: quiet ? sch.unplaced : pool };
}

// ---------------------------------------------------------------- how it looks
const bzClock = (h) => lvClock(Math.round(h * 60));
const bzSpan = (b) => `${bzClock(b[0])} to ${bzClock(b[1])}`;
const bzPeek = (win) =>
  win.busy
    ? `<small class="day-peek">${icon('work')}${esc(`Work ${bzSpan(win.busy)}`)}</small>`
    : '';

// A day as a road from seven to eleven at night: closed off while you work, open the rest.
function bzRoad(b) {
  const x = (h) => ((Math.min(23, Math.max(7, h)) - 7) / 16) * 200;
  let shut = '';
  if (b) {
    const [a, z] = b.map(x),
      bars = [];
    for (let i = a + 6; i < z - 2; i += 9) bars.push(`M${i.toFixed(1)} 19l5-14`);
    shut = `<rect class="bz-shut" x="${a}" y="3" width="${z - a}" height="18" rx="3"/><path class="bz-bars" d="${bars.join('')}"/><path class="bz-gate" d="M${a} 1v22M${z} 1v22"/>`;
  }
  return `<svg class="bz-road" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true"><rect class="bz-tar" x="0" y="3" width="200" height="18" rx="9"/><path class="bz-dash" d="M8 12h184"/>${shut}</svg>`;
}
// In the day's card: the road, the hours, and what stands in their way.
function bzDayHtml(iso, day) {
  const b = bzOn(iso);
  if (!b) return '';
  const held = tkList().filter(
      (t) =>
        t.day === iso &&
        t.at &&
        !['stay', 'flight', 'train'].includes(t.kind) &&
        bzHour(t.at) > b[0] - BZ_BEFORE &&
        bzHour(t.at) < b[1],
    ),
    said = held.length
      ? `${held[0].title} at ${lvClock(nuMins(held[0].at))} is in your work hours.`
      : day.over && day.agreed
        ? 'This day holds more than fits around work.'
        : '';
  return `<button type="button" class="bz-day" data-action="bz-open"><span class="bz-day-t">${icon('work')}<b>${esc(bzSpan(b))}</b><small>Change</small></span>${bzRoad(b)}</button>${said ? `<p class="fe-said">${esc(said)}</p>` : ''}`;
}
// "Wed to Fri", "Mon, Thu".
function bzDaysWords(dates) {
  const name = (d) => stDate(d, { weekday: 'short', ...(dates.length > 7 && { day: 'numeric' }) }),
    runs = [];
  for (const d of dates) {
    const last = runs.at(-1);
    if (last && tpShift(last.at(-1), 1) === d) last.push(d);
    else runs.push([d]);
  }
  return runs
    .map((r) => (r.length > 1 ? `${name(r[0])} to ${name(r.at(-1))}` : name(r[0])))
    .join(', ');
}
// Over the days: which are for work, one tap to change.
function bzPaceHtml() {
  if (!S.work.on) return '';
  const hours = bzHours(),
    dates = Object.keys(hours).sort(),
    same = new Set(Object.values(hours).map(String)).size === 1;
  return `<button type="button" class="kd-pace bz-pace" data-action="bz-open">${icon('work')}<span>${
    dates.length
      ? `<b>Work ${esc(bzDaysWords(dates))}</b>${same ? `, ${esc(bzSpan(hours[dates[0]].map(bzHour)))}` : ''}`
      : S.startDate
        ? 'No work days yet'
        : '<b>Work trip</b>, pick your dates'
  }</span><small>Change</small></button>`;
}

// ---------------------------------------------------------------- body clock, bag
// The daylight that helps, when most of it is spent in a meeting room; '' where work leaves it be.
function bzSun(sun, date) {
  const b = bzOn(date);
  if (!b) return '';
  const bits = [];
  if (sun && sun[0] < b[1] && sun[1] > b[0]) {
    const late = Math.max(sun[0], b[1]),
      early = Math.min(sun[1], b[0]);
    const spans = [
      early - sun[0] >= 0.5 && jlSpan([sun[0], early]),
      // Lunch, as long as it is in the hours that help.
      sun[0] <= 13 && sun[1] >= 13 && b[0] < 12 && b[1] > 14 && 'at lunch',
      sun[1] - late >= 0.5 && jlSpan([late, sun[1]]),
    ].filter(Boolean);
    if (!spans.length) return bzCoffee();
    bits.push(`<span class="pm">${icon('sun')}Outside ${esc(listNames(spans))}</span>`);
  } else if (sun) bits.push(`<span class="pm">${icon('sun')}Daylight ${jlSpan(sun)}</span>`);
  return bits.join('') + bzCoffee();
}
// CDC Yellow Book: coffee by day helps, none in the six hours before bed (bed at ten).
const bzCoffee = () => `<span class="pm">${icon('cup')}Coffee until 4 pm</span>`;
// Before the trip: what the first meeting feels like.
function bzBodyHtml(j) {
  const list = bzTrip(),
    hours = bzHours(),
    d = list.slice(0, 4).find((x) => x.c === j.c && hours[x.date]);
  if (!d) return '';
  const at = bzHour(hours[d.date][0]);
  return `<h5>${icon('work')}First work day</h5><p class="jl-tip">${icon('clock')}${esc(`${stDate(d.date, { weekday: 'long' })} ${bzClock(at)} is ${jlHour(at - j.ahead)} at home.`)}</p><p class="jl-tip">${icon('sun')}Lunch outside. Coffee until 4 pm.</p>`;
}
function bzPackRows() {
  if (!S.work.on) return [];
  return [
    { id: 'bz-wear', ico: 'shirt', title: 'Work clothes and shoes, in your carry-on', why: [] },
    { id: 'bz-kit', ico: 'work', title: 'Laptop, charger, work papers', why: [] },
  ];
}
