// A big trip, where people come and go: a family reunion of ten rarely lands on one plane. Each of
// you says when you are there, if it isn't the whole trip, and how many come with you who don't use
// the app (small children, a grandparent). Two counts only, never names or ages.
//
//   - Together shows it as a road for each of you, along the days of the trip.
//   - Your own phone follows it: until you land, Today shows the way there, not sights you can't
//     reach (cgStep in Next up); your last day has your own way home (cgEnd, src/ready.js).
//   - Energy, splitting up and new costs ask only the people who are there that day.
//   - Costs count heads: a family of three is three, and any cost can be split your own way.
//   - Stops the others log on days you weren't there are marked "I wasn't there" for you.
//
// Travellers only (supabase/migrations/20261225000100_come_and_go.sql, docs/group-ease.md).
const CG_MAX = 9;
let cgForm = null; // the sheet's own answers while it is open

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
  adults: row.adults,
  kids: row.kids,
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
    row = (y) => ({
      arrives_on: y?.from || null,
      arrives_at: y?.fromAt || null,
      leaves_on: y?.to || null,
      leaves_at: y?.toAt || null,
      adults: y?.adults || 0,
      kids: y?.kids || 0,
    }),
    say = (y) => plQueue(S.with, [{ k: 'p:gparty', row: row(y) }]) && (rerenderTrip(), true),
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
// On the day you join or go home, the day's stops are the others'.
const cgTheirs = (dates) =>
  cgJoins(dates) || (dates.today === dates.last && dates.last !== dates.all)
    ? `<p class="cg-theirs">${icon('friends')} The others today</p>`
    : '';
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
        when = [
          late &&
            `from ${plShort(x.from)}${x.fromAt ? `, ${geClock(x.fromAt).replace(' ', '\u00a0')}` : ''}`,
          early &&
            `until ${plShort(x.to)}${x.toAt ? `, ${geClock(x.toAt).replace(' ', '\u00a0')}` : ''}`,
        ]
          .filter(Boolean)
          .join(' '),
        more = cgMore(x);
      return `<li>${geFace(plan, id)}<div class="cg-t"><span><b>${esc(geFirst(plan, id))}</b>${more ? ` <i aria-label="with ${esc(cgWith(x))}">+${more}</i>` : ''}</span><small>${when ? esc(when) : `<span class="sr-only">The whole trip</span>`}</small></div><div class="cg-line" aria-hidden="true"><span class="cg-road${late ? ' in' : ''}${early ? ' out' : ''}" style="left:${pct(late)}%;width:${pct(width)}%"></span>${today >= 0 && today < span.n ? `<span class="cg-now" style="left:${pct(today + 0.5)}%"></span>` : ''}</div></li>`;
    },
    total = cgAll(plan);
  return `<section class="pl-sec cg-card" aria-labelledby="cg-h"><header><h2 id="cg-h">${icon('friends')} Who’s there when</h2><button type="button" class="btn light small" data-action="cg-open">${icon('pencil')} Mine</button></header><p class="cg-ends"><b>${total} of you</b><span>${esc(plShort(span.first))}</span><span>${esc(plShort(span.last))}</span></p><ul>${plMeFirst(
    people.map((t) => t.id),
  )
    .map(row)
    .join('')}</ul></section>`;
}

// ---------------------------------------------------------------- the sheet
function cgSheet() {
  const f = cgForm,
    step = (key, label, sub) =>
      `<div class="cg-step"><span><b>${label}</b><small>${sub}</small></span><span class="stepper"><button type="button" data-action="cg-n" data-key="${key}" data-dir="-1" aria-label="Fewer: ${label}"${f[key] ? '' : ' disabled'}>${icon('minus')}</button><strong aria-live="polite">${f[key]}</strong><button type="button" data-action="cg-n" data-key="${key}" data-dir="1" aria-label="More: ${label}"${f[key] < CG_MAX ? '' : ' disabled'}>${icon('plus')}</button></span></div>`,
    when = (key, ico, label) =>
      `<fieldset class="cg-when"><legend>${icon(ico)} ${label}</legend><input type="date" id="cg-${key}" value="${esc(f[key])}" min="${f.min}" max="${f.max}" aria-label="${label}, day"><input type="time" id="cg-${key}At" value="${esc(f[key + 'At'])}" aria-label="${label}, time if you know it"></fieldset>`;
  return `<div class="ge-sheet cg-sheet"><h2 tabindex="-1">${icon('calendar')} Your days</h2>${when('from', 'plane', 'You get there')}${when('to', 'home', 'You go home')}<p class="ge-q">${icon('friends')} Coming with you, without the app</p>${step('adults', 'Grown-ups', 'A partner, a grandparent')}${step('kids', 'Children', 'Only how many, never names')}<p class="cg-note">${icon('eyeoff')} Only the people on this trip see this</p><button type="button" class="btn" data-action="cg-save">${icon('check')} Save</button></div>`;
}
function cgOpen(trip) {
  const plan = plView(trip),
    span = plan && cgSpan(plan);
  if (!span) return;
  const x = cgOf(plan, plMe());
  cgForm = {
    trip,
    first: span.first,
    last: span.last,
    // A few days either side: some come early and stay on.
    min: tpShift(span.first, -30),
    max: tpShift(span.last, 30),
    from: x?.from || span.first,
    fromAt: x?.fromAt || '',
    to: x?.to || span.last,
    toAt: x?.toAt || '',
    adults: x?.adults || 0,
    kids: x?.kids || 0,
  };
  geOpen = '';
  showModal(cgSheet(), 'Your days');
}
function cgSave() {
  const f = cgForm;
  if (!f) return;
  if (f.from && f.to && f.from > f.to) return toast('You go home before you get there.');
  // The whole trip is no answer at all, so it still holds when the trip moves.
  const from = f.from && (f.from !== f.first || f.fromAt) ? f.from : null,
    to = f.to && (f.to !== f.last || f.toAt) ? f.to : null,
    plan = plView(f.trip),
    was = plan ? cgAll(plan) : 0,
    ok = plQueue(f.trip, [
      {
        k: 'p:gparty',
        row: {
          arrives_on: from,
          arrives_at: (from && f.fromAt) || null,
          leaves_on: to,
          leaves_at: (to && f.toAt) || null,
          adults: f.adults,
          kids: f.kids,
        },
      },
    ]);
  if (!ok) return;
  // The number of travellers follows, unless it was set by hand to something else.
  if (S.with === f.trip && S.people === was) {
    S.people = cgAll(plView(f.trip));
    persist();
  }
  closeModal();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  plChanged(f.trip);
  toast('Saved. The others see it too.');
}
// Stops the others log while you aren't there (src/split.js marks them "I wasn't there").
const cgMissed = (plan, me, day) => !cgThere(cgOf(plan, me), day);

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="cg-"]');
  if (!b) return;
  const { action, key, dir } = b.dataset;
  if (action === 'cg-open') cgOpen(PL?.trip || S.with);
  else if (action === 'cg-save') cgSave();
  else if (action === 'cg-n' && cgForm) {
    cgForm[key] = Math.min(CG_MAX, Math.max(0, cgForm[key] + Number(dir)));
    const at = `.cg-sheet [data-key="${key}"][data-dir="${dir}"]`;
    $('.cg-sheet').outerHTML = cgSheet();
    ($(at)?.disabled ? $(`.cg-sheet [data-key="${key}"]:not(:disabled)`) : $(at))?.focus({
      preventScroll: true,
    });
  }
});
document.addEventListener('change', (e) => {
  const m = e.target.id?.match(/^cg-(from|to)(At)?$/);
  if (!m || !cgForm) return;
  const v = e.target.value;
  cgForm[m[1] + (m[2] || '')] = m[2] ? tlTime(v) : validDate(v) ? v : '';
});
