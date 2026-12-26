// A ski week, when the people going aren't the same. An expert wants the first lift, two of you have
// never stood on skis, one doesn't ski at all, and the plan used to give all four one ski day and a
// summer lake. In a town with lifts (data/ski.json) this says, day by day, who is where and when you
// meet again.
//
//   - S.ski: { on, first, none, days }. `first` ski for the first time, `none` don't ski, the rest of
//     the travellers do. `days`: city -> day numbers, only once you have changed them. It goes with
//     the group's route (plWaysOfPhone in src/plan.js), as it is the group's.
//   - Which days are for skiing (swNums) and the days themselves (swBin) are in src/app/06-trip.js:
//     every day but the one you land and the one you leave, with an easy day after three.
//   - swTracks: the day as three ski-run signs and a flag. The app only gives the hours the resort
//     published for that date, and says so when it has none.
//   - The sheet that sets it all, with what to book, is src/skisheet.js. Its cost: src/budget.js.

// The day numbers in a city that hold skiing, set by hand or not.
function swDays(c) {
  if (!swHere(c)) return [];
  const p = swOf(c).p,
    set = S.agreed[c.id],
    auto = swNums(c);
  return Array.from({ length: S.days[c.id] || c.days }, (_, i) => i + 1).filter((n) =>
    set?.[n] ? set[n].some(([id]) => id === p) : auto.includes(n),
  );
}
const swDate = (c, n) => (S.startDate ? tpShift(tkFirstDay(c.id), n - 1) : '');
// The row of a table of dates that holds on a date: [from, ...], the last one that has begun.
const swFrom = (rows, date) => (date && rows?.findLast(([from]) => from <= date)) || null;
// Lift hours on a date, in minutes: [open, close], or null where the resort's own aren't known.
function swHours(c, date) {
  const s = c.ski,
    row = date && s?.season && date >= s.season[0] && date <= s.season[1] && swFrom(s.hours, date);
  return row ? [nuMins(row[1]), nuMins(row[2])] : null;
}
// Lifts lit after dark, where the resort says which nights: [from, to, until, where, weekdays].
function swNight(c, date) {
  const row =
    date &&
    c.ski?.night?.find(
      ([from, to, , , wd]) =>
        date >= from && date <= to && (!wd || wd.includes(new Date(`${date}T12:00Z`).getUTCDay())),
    );
  return row ? `Night skiing${row[3] ? ` at ${row[3]}` : ''} until ${lvClock(nuMins(row[2]))}` : '';
}
// Time to be at the lifts: just before they open.
const swStart = (c, date) => (swHours(c, date)?.[0] ?? 540) - 15;
// When everyone is down again: half an hour after the last lift.
const swMeetAt = (c, date) => (swHours(c, date)?.[1] ?? 960) + 30;
const swIs = (p) => Boolean(p && swOf(C[p.cityId])?.p === p.id && swHere(C[p.cityId]));

// Somewhere for whoever doesn't ski, a new one each ski day, never on a day it is shut.
function swOff(c) {
  const out = new Map();
  if (!swWho().none) return out;
  const set = Object.values(S.agreed[c.id] || {}).flatMap((l) => l.map(([id]) => id)),
    pool = (c.ski?.off || [])
      .map((id) => P[id])
      .filter((p) => p && srInSeason(p) && !set.includes(p.id) && !wkShutStay(p));
  for (const n of swDays(c)) {
    const p = pool.find((x) => ![...out.values()].includes(x) && !crShutOn(x, swDate(c, n)));
    if (p) out.set(n, p);
  }
  return out;
}

// Who is where on ski day `n`: [{ mark, who, say, sub, place }].
function swTracks(c, n) {
  const date = swDate(c, n),
    at = swDays(c).indexOf(n),
    k = c.ski || {},
    lifts = swHours(c, date),
    { first, none } = swWho(),
    good = Math.max(0, S.people - first - none),
    out = [];
  if (good || !first)
    out.push({
      mark: 'black',
      who: 'On skis',
      say: lifts ? `Lifts ${lvClock(lifts[0])} to ${lvClock(lifts[1])}` : 'Lifts from the morning',
      sub: lifts ? swNight(c, date) : 'Hours not checked for this day',
    });
  if (first) {
    const days = k.lesson?.days || 3,
      l = swFrom(k.lesson?.hours, lifts && date),
      where = k.lesson?.at;
    out.push(
      at < days
        ? {
            mark: 'green',
            who: 'First time',
            say: l?.[2]
              ? `Lesson ${lvClock(nuMins(l[2]))} to ${lvClock(nuMins(l[3]))}`
              : `Lesson, day ${at + 1}`,
            sub: [l && `Be there ${lvClock(nuMins(l[1]))}`, where].filter(Boolean).join(', '),
          }
        : { mark: 'green', who: 'First time', say: 'Easy green runs', sub: 'Slowly, together' },
    );
  }
  if (none) {
    const p = swOff(c).get(n);
    out.push({
      mark: 'off',
      who: 'Off skis',
      say: p ? p.name : 'A slow day in town',
      sub: !p
        ? ''
        : hav(c, p) > 25
          ? 'A day out: back for dinner'
          : rdMust(p) || p.reservation === 'Recommended'
            ? 'Book it ahead'
            : '',
      place: p,
    });
  }
  if (first || none || S.people > 1)
    out.push({
      mark: 'flag',
      who: 'All of you',
      say: `Meet ${lvClock(swMeetAt(c, date))}`,
      sub: k.meet?.label || 'At your stay',
    });
  return out;
}

// ---------------------------------------------------------------- how it looks
// The signs at the top of a run: a black diamond, a green circle; a cup for off the snow, a flag.
const SW_MARK = {
  black: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12Z"/>',
  green: '<circle cx="12" cy="12" r="9"/>',
  off: '<path d="M4 8h12v6a6 6 0 0 1-12 0Z"/><path class="sw-line" d="M16 9.5h1.5a2.8 2.8 0 0 1 0 5.6H16M8 5V2.5M12 5V2.5"/>',
  flag: '<path class="sw-line" d="M6 22V3"/><path d="M6 3.5 20 8 6 13Z"/>',
};
const swMark = (k) =>
  `<svg class="sw-mark sw-${k}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SW_MARK[k]}</svg>`;
const swRows = (c, n) =>
  `<ul class="sw-runs">${swTracks(c, n)
    .map(
      (t) =>
        `<li>${swMark(t.mark)}<span><small>${t.who}</small><b>${t.place ? `<button type="button" class="inline-link" data-action="place" data-id="${t.place.id}">${esc(t.say)}</button>` : esc(t.say)}</b>${t.sub ? `<i>${esc(t.sub)}</i>` : ''}</span></li>`,
    )
    .join('')}</ul>`;
// In the day's card on the Trip page.
const swDayHtml = (c, n) => (swDays(c).includes(n) ? swRows(c, n) : '');

// Over the days: how many are for skiing, one tap to change; or, in the season, the question.
function swPaceHtml() {
  const towns = S.trip.map((id) => C[id]).filter((c) => swOf(c) && swTime(c));
  if (!towns.length || (!S.ski.on && !S.startDate)) return '';
  if (!S.ski.on)
    return `<button type="button" class="kd-pace bz-pace" data-action="sw-open">${icon('ski')}<span><b>Here to ski?</b></span><small>Plan it</small></button>`;
  const n = towns.reduce((t, c) => t + swDays(c).length, 0),
    { first, none } = swWho();
  return `<button type="button" class="kd-pace bz-pace" data-action="sw-open">${icon('ski')}<span><b>${n} ski day${n === 1 ? '' : 's'}</b>${first ? `, ${first} for the first time` : ''}${none ? `, ${none} not skiing` : ''}</span><small>Change</small></button>`;
}

// Our mountain for Today: the chairs ride up the cable while the lifts run, the sun crosses, and by
// night the groomers' lamps are out on the runs.
function swPic(mins, hours) {
  const [a, z] = hours || [540, 960],
    night = mins >= 1050 || mins < 420,
    run = mins >= a && mins < z,
    x = Math.round(40 + Math.max(0, Math.min(1, (mins - 480) / 540)) * 250),
    chair = (t) =>
      `<g transform="translate(${Math.round(38 + t * 176)} ${Math.round(75 - t * 48)})"><path class="sw-hang" d="M0 0v7"/><path class="sw-chair" d="M-6 7v8H6V7"/></g>`;
  return `<svg class="sw-pic${night ? ' night' : ''}" viewBox="0 0 330 104" aria-hidden="true" focusable="false">${
    night
      ? '<g class="sw-stars"><circle cx="34" cy="14" r="1.4"/><circle cx="92" cy="24" r="1.4"/><circle cx="150" cy="10" r="1.4"/><circle cx="286" cy="16" r="1.4"/><circle cx="312" cy="38" r="1.4"/></g>'
      : `<circle class="sw-sun" cx="${x}" cy="${mins < 750 ? 20 : 16}" r="8"/>`
  }<path class="sw-far" d="M0 70 44 38l26 18 40-38 34 30 24-16 40 34h122v38H0z"/><path class="sw-hill" d="M0 92c60-6 96-34 140-50 30-11 50-22 78-24 34 14 62 46 112 58v28H0z"/><path class="sw-run" d="M216 24c-14 14 10 20-12 32s-8 22-40 40M224 24c10 18 34 22 38 40s22 22 30 32"/><path class="sw-cable" d="M30 77 222 25"/><path class="sw-post" d="M30 77v20M126 51v24M222 18v14"/><path class="sw-tree" d="m52 98 7-16 7 16zM72 99l6-13 6 13zM300 98l7-16 7 16z"/><path class="sw-hut" d="M12 98V84l10-7 10 7v14z"/>${
    run ? [0.12, 0.38, 0.64, 0.9].map(chair).join('') : ''
  }${night ? '<path class="sw-lamp" d="m186 62 10-3v7zM256 70l10-3v7z"/>' : ''}</svg>`;
}
// Today, on a ski day: the mountain, who is where, and what to check before going up.
function swTodayHtml(c, date) {
  const n = S.startDate ? tpDays(tkFirstDay(c.id), date) + 1 : 0,
    days = swDays(c),
    mins = nuMins(tlNow()),
    hours = swHours(c, date);
  if (!days.includes(n) || mins >= 1200) return '';
  const down = mins >= swMeetAt(c, date) + 45,
    again = days.includes(n + 1),
    { live, avalanche } = c.ski?.links || {},
    links = [
      live && external(live, 'What’s open ↗'),
      avalanche &&
        S.people > swWho().first + swWho().none &&
        external(avalanche, 'Leaving the runs? Avalanche forecast ↗'),
    ].filter(Boolean);
  return `<section class="sw-today" aria-label="${down ? 'After skiing' : 'A ski day'}">${swPic(mins, hours)}${
    down
      ? `<p class="sw-say">${icon('moon')}<span><b>Boots off. Dry them by the heater, not on it.</b>${again ? `<small>Lifts again ${esc(lvClock(swStart(c, tpShift(date, 1)) + 15))} tomorrow</small>` : ''}</span></p>`
      : `${swRows(c, n)}${links.length ? `<p class="sw-links">${links.join('')}</p>` : ''}`
  }</section>`;
}

// ---------------------------------------------------------------- bring and pack
const SW_BRING = [
  ['skipass', 'ticket', 'Your lift pass, zipped in a pocket'],
  ['helmet', 'shield', 'Helmet and goggles'],
  ['warm', 'shirt', 'Ski gloves and a warm layer'],
  ['sunscreen', 'sun', 'Sunscreen: snow throws the sun back'],
];
function swPackRows(stops) {
  const why = stops.filter((s) => swHere(s.c)).map((s) => s.c.name);
  if (!why.length) return [];
  return [
    { id: 'sw-wear', ico: 'shirt', title: 'Ski jacket and trousers, or rent them there', why },
    { id: 'sw-kit', ico: 'snow', title: 'Goggles, ski gloves, long ski socks', why },
    { id: 'sw-base', ico: 'shirt', title: 'Two thin warm layers. No cotton', why },
    { id: 'sw-helmet', ico: 'shield', title: 'A helmet, yours or rented', why },
  ];
}

// ---------------------------------------------------------------- splitting up and meeting again
// The meeting point and its hour, ready in "Split up, meet again" (src/groupease.js).
function swMeetSpot() {
  const c = C[geCityToday()],
    m = c?.ski?.meet,
    date = tlToday();
  if (!c || !S.startDate || !swDays(c).includes(tpDays(tkFirstDay(c.id), date) + 1)) return null;
  return {
    time: mtClock(swMeetAt(c, date)),
    off: swOff(c).get(tpDays(tkFirstDay(c.id), date) + 1),
    lesson: swWho().first > 0,
    spot: m && { key: 'ski', label: m.label, lat: m.at[0], lon: m.at[1], ic: 'ski' },
  };
}
const mtClock = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// ---------------------------------------------------------------- Ready to go
function swReadyRow() {
  const c = S.trip.map((id) => C[id]).find((x) => swHere(x) && swDays(x).length);
  if (!c) return null;
  const k = c.ski || {},
    // Where passes don't sell out, the lessons are what fills up.
    teach = Boolean(k.pass?.open && swWho().first && k.lesson?.ahead),
    ahead = (teach ? k.lesson : k.pass)?.ahead || 14,
    what = teach ? 'lessons' : 'passes',
    day = S.startDate && swDate(c, swDays(c)[0]),
    by = day && tpShift(day, -ahead),
    late = by && by < tlToday();
  return {
    id: 'ski',
    ico: 'ski',
    title: swWho().first ? 'Passes, lessons, skis' : 'Passes and skis',
    short: !by
      ? teach
        ? 'Lessons fill up first'
        : 'Passes cost less ahead'
      : late
        ? teach
          ? 'Book lessons now: they fill up'
          : k.pass?.open
            ? 'Buy passes online'
            : 'Buy passes now: they can sell out'
        : `${teach ? 'Book' : 'Buy'} ${what} by ${psDay(by)}`,
    due: ahead + 14,
    more: `<button type="button" class="btn light small" data-action="sw-open">${icon('ski')} Who skis, and what to book</button>`,
  };
}
