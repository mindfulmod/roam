// A big trip, where people come and go: a family reunion of ten rarely lands on one plane. Each of
// you says when you are there, if it isn't the whole trip, and how many come with you who don't use
// the app (small children, a grandparent). Two counts only, never names or ages.
//
//   - Together shows it as a road for each of you, along the days of the trip.
//   - Your own phone follows it: until you land, Today shows the way there, not sights you can't
//     reach (cgStep in Next up); your last day has your own way home (cgEnd, src/ready.js).
//   - Energy, splitting up and new costs ask only the people who are there that day.
//   - The day you all land, and the day you fly home, are in src/meetup.js. The sheet where you say
//     your days is src/meetupsheet.js.
//   - Costs count heads: a family of three is three, and any cost can be split your own way.
//   - Stops the others log on days you weren't there are marked "I wasn't there" for you.
//
// Travellers only (supabase/migrations/20261225000100_come_and_go.sql, docs/group-ease.md).
const CG_MAX = 9;
// How you get there: an airport's code, or 'land' for a train, a bus or a car; '' when not said.
const cgVia = (v) => (/^([A-Z]{3}|land)$/.test(v || '') ? v : '');

const cgClean = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((x) => tsId(x?.who))
    .map((x) => {
      const from = validDate(x.from) ? x.from : '',
        to = validDate(x.to) ? x.to : '',
        n = (v) => Math.min(CG_MAX, Math.max(0, Math.round(Number(v)) || 0));
      return {
        who: x.who,
        from,
        fromAt: from ? tlTime(x.from_at) : '',
        to,
        toAt: to ? tlTime(x.to_at) : '',
        fromVia: from ? cgVia(x.from_via) : '',
        toVia: to ? cgVia(x.to_via) : '',
        adults: n(x.adults),
        kids: n(x.kids),
      };
    });
const cgOfRow = (row, who) => ({
  who,
  from: row.arrives_on || '',
  fromAt: row.arrives_at || '',
  to: row.leaves_on || '',
  toAt: row.leaves_at || '',
  fromVia: row.arrives_via || '',
  toVia: row.leaves_via || '',
  adults: row.adults,
  kids: row.kids,
});
// The other way round, as it is sent.
const cgRowOf = (y) => ({
  arrives_on: y?.from || null,
  arrives_at: (y?.from && y.fromAt) || null,
  arrives_via: (y?.from && y.fromVia) || null,
  leaves_on: y?.to || null,
  leaves_at: (y?.to && y.toAt) || null,
  leaves_via: (y?.to && y.toVia) || null,
  adults: y?.adults || 0,
  kids: y?.kids || 0,
});
function cgApply(plan, op, me) {
  plan.parties = plan.parties.filter((x) => x.who !== me);
  plan.parties.push(cgOfRow(op.row, me));
}
async function cgSend(op, me) {
  const r = await bkChange('trip_parties', `trip_id=eq.${op.trip}&account_id=eq.${me}`, op.row);
  if (!r.ok || (Array.isArray(r.data) && r.data.length)) return r.ok ? { ok: true } : r;
  return tsIns(
    'trip_parties',
    { trip_id: op.trip, account_id: me, ...op.row },
    'trip_id,account_id',
  );
}

// ---------------------------------------------------------------- who, when, how many
const cgOf = (plan, id) => plan.parties.find((x) => x.who === id) || null;
const cgMore = (x) => (x ? x.adults + x.kids : 0);
const cgHeads = (plan, id) => 1 + cgMore(cgOf(plan, id));
const cgAll = (plan, ids = plActive(plan).map((t) => t.id)) =>
  ids.reduce((n, id) => n + cgHeads(plan, id), 0);
// Someone who gets there or goes home on a day has enough on their plate: nobody waits for their
// energy answer (the same rule as trip_energy_results in the database).
const cgFull = (x, day) => !x || ((!x.from || x.from < day) && (!x.to || x.to > day));
const cgThere = (x, day) => !x || ((!x.from || x.from <= day) && (!x.to || x.to >= day));
// The travellers who are there on a day.
const cgHere = (plan, day) => plActive(plan).filter((t) => cgThere(cgOf(plan, t.id), day));
// Your last change of a kind that is not in the fetched plan yet.
const cgLast = (k) => {
  const t = tsStore()?.trips[S.with];
  return [
    ...(t?.sent || []).filter((o) => o.k === k && o.sentAt >= (t.planAt || 0)),
    ...(tsStore()?.outbox || []).filter((o) => o.trip === S.with && o.k === k),
  ].at(-1);
};
// Your own days, read without laying out the whole plan: rdDates asks for them many times a drawing.
function cgMine() {
  if (!plTabOn()) return null;
  const t = tsStore()?.trips[S.with];
  if (!t?.plan) return null;
  const me = plMe(),
    op = cgLast('p:gparty');
  return op ? cgOfRow(op.row, me) : (t.plan.parties || []).find((x) => x.who === me) || null;
}
// Your last day, when you go home before the others: the day, or ''.
function cgEnd(first, last) {
  const to = cgMine()?.to || '';
  return to >= first && to < last ? to : '';
}
// You are not there yet: your days, else null.
function cgBefore(dates) {
  const x = cgMine();
  return x?.from > dates.first && x.from > dates.today ? x : null;
}
// You get there today, after the others did.
function cgJoins(dates) {
  const x = cgMine();
  return x?.from > dates.first && x.from === dates.today ? x : null;
}
// When you leave, for the road home (lvFlyAt in src/leave.js).
const cgLeaves = (day) => {
  const x = cgMine();
  return x && x.to === day ? x.toAt : '';
};

// ---------------------------------------------------------------- Today
// The day you join: when you get there, then your bed, then whatever the others are up to.
function cgStep(dates, mins, here) {
  const x = cgJoins(dates),
    at = x?.fromAt ? nuMins(x.fromAt) : null,
    done = x ? nuDone(dates.today) : [],
    stay = S.stays[here.id],
    bed = `bed-${here.id}`;
  if (!x) return null;
  if (at !== null && mins < at && !done.includes('join'))
    return { id: 'join', title: `You get to ${here.name}`, ico: 'route', at };
  if (stay && !done.includes(bed) && (at === null || mins < at + 240))
    return {
      id: bed,
      title: stay.label,
      ico: 'key',
      go: nuPoint(stay),
      way: 'Drop your bags',
      quiet: true,
    };
  return null;
}
// "Only me": you land a day after the trip begins, and the trip stays as it is for the others.
function cgLandLater() {
  const x = cgMine(),
    say = (y) => plQueue(S.with, [{ k: 'p:gparty', row: cgRowOf(y) }]) && (rerenderTrip(), true),
    day = tpShift(S.startDate, 1);
  if (say({ ...x, from: day, fromAt: '' }))
    toast(`You join on ${plShort(day)}. The trip stays as it is for the others.`, {
      label: 'Undo',
      run: () => say(x),
    });
}
// Before you join: the others are there, you are still getting ready.
function cgWaitHtml(dates, x) {
  const d = rdDayList()[tpDays(dates.first, dates.today)],
    here = d?.to || d?.city,
    n = tpDays(dates.today, x.from);
  return `<section class="cg-wait">${icon('friends')}<div><b>You join ${n === 1 ? 'tomorrow' : `in ${n} days`}</b><p>${esc(stDate(x.from, { weekday: 'long', day: 'numeric', month: 'long' }))}${x.fromAt ? `, ${esc(geClock(x.fromAt))}` : ''}.${here ? ` The others are in ${esc(here.name)}.` : ''}</p></div><button type="button" class="btn light small" data-action="cg-open">Change</button></section>`;
}
// Home already while the others go on: no Today of somebody else's city.
const cgHomeHtml = (dates) =>
  `<section class="cg-wait">${icon('home')}<div><b>You’re home</b><p>The others are there until ${esc(stDate(dates.all, { day: 'numeric', month: 'long' }))}.</p></div><a class="btn light small" href="#/log?trip=${S.with}">See their days</a></section>`;
// On the day you join or go home: what the others do before you are there or after you leave, by
// name. With no time known, the day's stops are all theirs.
function cgTheirs(dates, day) {
  const words = (t) => `<p class="cg-theirs">${icon('friends')}<span>${esc(t)}</span></p>`,
    miss = (day?.miss || []).map((id) => P[id].name);
  if (miss.length)
    return words(
      `${day.edge.land ? 'Before you’re there' : 'After you leave'}, the others: ${listNames(miss)}`,
    );
  return day?.edge?.land ||
    day?.edge?.leave ||
    !(cgJoins(dates) || (dates.today === dates.last && dates.last !== dates.all))
    ? ''
    : words('The others today');
}
// Somebody else gets here or goes home today: one quiet line, so there is a hug at the door.
function cgTodayHtml(plan) {
  const day = tlToday(),
    { starts, ends } = plan.trip,
    line = (t, at, words) =>
      `<li>${geFace(plan, t.id)}<span><b>${esc(geFirst(plan, t.id))}</b> ${words}${at ? `, ${esc(geClock(at))}` : ''}</span></li>`,
    came = plActive(plan)
      .filter((t) => t.id !== plMe())
      .flatMap((t) => {
        const x = cgOf(plan, t.id);
        return [
          x?.from === day && x.from > starts && line(t, x.fromAt, 'joins today'),
          x?.to === day && x.to < ends && line(t, x.toAt, 'goes home today'),
        ];
      })
      .filter(Boolean),
    rows = [...came, ...gkTodayRows(plan)];
  return rows.length ? `<ul class="cg-today">${rows.join('')}</ul>` : '';
}

// ---------------------------------------------------------------- on Together
const cgWith = (x) =>
  [
    x.adults && `${x.adults} grown-up${x.adults > 1 ? 's' : ''}`,
    x.kids && `${x.kids} ${x.kids > 1 ? 'children' : 'child'}`,
  ]
    .filter(Boolean)
    .join(' and ');
// The trip's days, as this phone's route has them, else as the trip was made.
function cgSpan(plan) {
  const cities = plan.route?.cities || [],
    first = plan.route?.starts || plan.trip.starts;
  if (!first) return null;
  const last = cities.length
    ? tpShift(first, plRouteDays(plan.route) - 1)
    : plan.trip.ends || first;
  return { first, last, n: tpDays(first, last) + 1 };
}
const cgSaid = (plan) =>
  plActive(plan).some((t) => {
    const x = cgOf(plan, t.id);
    return x && (x.from || x.to || cgMore(x));
  });
// Said for dates the trip has since moved away from: no answer until they move it too (src/changed.js).
const cgOld = (x, span) =>
  Boolean(x?.from && (x.from > span.last || x.from < tpShift(span.first, -7))) ||
  Boolean(x?.to && (x.to < span.first || x.to > tpShift(span.last, 7)));
// Nobody has said anything yet: one row that asks. Then a road for each of you.
function cgHtml(plan) {
  const span = cgSpan(plan),
    people = plActive(plan);
  if (!span || people.length < 2 || span.last < tlToday()) return '';
  if (!cgSaid(plan))
    return `<button type="button" class="ge-row" data-action="cg-open">${icon('calendar')}<span><b>There the whole time?</b><small>Your days, and who comes with you</small></span>${icon('arrow')}</button>`;

  const pct = (n) => ((n / span.n) * 100).toFixed(2),
    today = tpDays(span.first, tlToday()),
    row = (id) => {
      const x = cgOf(plan, id) || { from: '', to: '', fromAt: '', toAt: '', adults: 0, kids: 0 },
        late = x.from > span.first ? Math.min(span.n - 1, tpDays(span.first, x.from)) : 0,
        early = x.to && x.to < span.last ? Math.max(0, tpDays(x.to, span.last)) : 0,
        width = Math.max(1, span.n - late - early),
        old = cgOld(x, span),
        when = (
          old
            ? [`was ${plShort(x.from || x.to)}, before the move`]
            : [
                late &&
                  `from ${plShort(x.from)}${x.fromAt ? `, ${geClock(x.fromAt).replace(' ', '\u00a0')}` : ''}`,
                early &&
                  `until ${plShort(x.to)}${x.toAt ? `, ${geClock(x.toAt).replace(' ', '\u00a0')}` : ''}`,
              ]
        )
          .filter(Boolean)
          .join(' '),
        more = cgMore(x);
      return `<li>${geFace(plan, id)}<div class="cg-t"><span><b>${esc(geFirst(plan, id))}</b>${more ? ` <i aria-label="with ${esc(cgWith(x))}">+${more}</i>` : ''}</span><small>${when ? esc(when) : `<span class="sr-only">The whole trip</span>`}</small></div><div class="cg-line" aria-hidden="true">${old ? '' : `<span class="cg-road${late ? ' in' : ''}${early ? ' out' : ''}" style="left:${pct(late)}%;width:${pct(width)}%"></span>`}${today >= 0 && today < span.n ? `<span class="cg-now" style="left:${pct(today + 0.5)}%"></span>` : ''}</div></li>`;
    },
    total = cgAll(plan);
  return `<section class="pl-sec cg-card" aria-labelledby="cg-h"><header><h2 id="cg-h">${icon('friends')} Who’s there when</h2><button type="button" class="btn light small" data-action="cg-open">${icon('pencil')} Mine</button></header><p class="cg-ends"><b>${total} of you</b><span>${esc(plShort(span.first))}</span><span>${esc(plShort(span.last))}</span></p><ul>${plMeFirst(
    people.map((t) => t.id),
  )
    .map(row)
    .join(
      '',
    )}</ul>${plan.trip.id === S.with ? muLine(span.first, null, plan) + muLine(span.last, null, plan) : ''}</section>`;
}

// Stops the others log while you aren't there (src/split.js marks them "I wasn't there").
const cgMissed = (plan, me, day) => !cgThere(cgOf(plan, me), day);
