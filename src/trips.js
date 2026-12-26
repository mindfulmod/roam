// Your trips. A trip is one thing from the first idea to the finished story, so the Trip tab
// follows each of yours through three stages on one page: the plan before you go, the log while
// you are there, and the story afterwards. Friends' stories reach you in the Feed instead.
//   - the plan on this phone (S.trip), and others that wait while it is open (src/aside.js)
//   - what this phone logged (roam-trip-log), split into trips over time, each with its own days
//     and its own story (#/story/my-trip-<first day>)
//   - each trip you log together with friends, once you are signed in (tlsync.js)
//   - the sample, a made-up trip that shows where a trip ends up
// The plan belongs to one of them (tpPlanHome), which then has all three stages.
// tpBarHtml draws the bar that moves between a trip's stages, at the top of its plan, its log and
// its story. With more than one trip, a row of them sits above it. The Trip tab opens the trip
// page you last had open today, otherwise your current trip at the stage it has reached.
// The trip stories (data/stories.json); story.js draws them.
const STORIES = DATA.stories || {};
const TP_STAGES = [
  ['plan', 'Plan', 'calendar'],
  ['log', 'Log', 'pin'],
  ['story', 'Story', 'route'],
];
// What the dot beside a stage says to a screen reader: the trip is at this stage now.
const TP_NOW = { plan: 'coming up', log: 'happening now', story: 'finished' };
// "3:30 pm", from "15:30".
const tpClock = (at) => {
  const [h, m] = at.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
const tpDays = (a, b) =>
  Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
// "Tokyo, Kyoto and Osaka"; a long list keeps the first two: "Tokyo, Kyoto and 4 more".
const tpTitle = (names) =>
  names.length < 4
    ? listNames(names)
    : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

// "10 to 23 Jul 2027", "28 Jul to 3 Aug 2027", or one date when the trip is a single day.
function tpRange(a, b) {
  const full = { day: 'numeric', month: 'short', year: 'numeric' };
  if (!b || a === b) return stDate(a, full);
  if (a.slice(0, 7) === b.slice(0, 7)) return `${Number(a.slice(8))} to ${stDate(b, full)}`;
  return `${stDate(a, a.slice(0, 4) === b.slice(0, 4) ? { day: 'numeric', month: 'short' } : full)} to ${stDate(b, full)}`;
}

// What this phone logged, read again only when the stored log changes.
let tpLogged = null;
function tpPhoneStops() {
  let raw = null;
  try {
    raw = localStorage.getItem(TL_KEY);
  } catch {}
  if (tpLogged?.raw !== raw) tpLogged = { raw, stops: raw ? tlRead().stops : [] };
  return tpLogged.stops;
}

// Works out when a trip happens and which stage it is at. A trip's days run from the earlier of
// its first planned and first logged day to the later of its last planned and last logged day.
function tpMake(t) {
  const days = [...new Set(t.days)].sort();
  t.from = [t.starts, days[0]].filter(Boolean).sort()[0] || '';
  t.to = [t.ends, days.at(-1)].filter(Boolean).sort().at(-1) || '';
  t.last = days.at(-1) || '';
  t.logged = days.length;
  t.now = tpNow(t);
  return t;
}
function tpNow(t, today = tlToday()) {
  if (!t.from || today < t.from) return 'plan';
  if (today <= t.to) return 'log';
  // With no end date set, a trip logged in the last two days is still under way.
  if (!t.ends && t.last && tpDays(t.last, today) <= 2) return 'log';
  return 'story';
}

// ---------------------------------------------------------------- trips over time on this phone
// One phone keeps one plan at a time and one log of everything it logged. The log falls into
// trips: a trip ends when a week passes with nothing logged, and the next stop starts another.
// Days within the plan's dates (give or take a few, for an early start or a late last leg) are
// always one trip of their own, the planned one, however long its quiet days.
const TP_GAP = 7,
  TP_SLACK = 3;
const tpShift = (d, n) => {
  const x = new Date(d + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
function tpPlanSpan() {
  const { starts, ends } = tgPlanDates();
  return starts ? { from: tpShift(starts, -TP_SLACK), to: tpShift(ends, TP_SLACK) } : null;
}
// `stops` as trips ("runs"), oldest first: { from, to, days, stops, planned }.
function tpRunsOf(stops) {
  const span = tpPlanSpan(),
    runs = [];
  for (const d of [...new Set(stops.map((s) => s.date))].sort()) {
    const r = runs.at(-1),
      inPlan = Boolean(span && d >= span.from && d <= span.to);
    if (r && r.planned === inPlan && (inPlan || tpDays(r.to, d) <= TP_GAP)) {
      r.to = d;
      r.days.push(d);
    } else runs.push({ from: d, to: d, days: [d], planned: inPlan });
  }
  for (const r of runs) r.stops = stops.filter((s) => s.date >= r.from && s.date <= r.to);
  return runs;
}
const tpRuns = () => tpRunsOf(tpPhoneStops());
// The trip a stop logged here today joins: one already under way, or null for a new one. Worked
// out by adding today to the log and seeing which trip it lands in.
function tpTodayRun(runs = tpRuns(), stops = tpPhoneStops()) {
  const today = tlToday(),
    sim = tpRunsOf([...stops, { date: today }]).find((r) => r.days.includes(today));
  return runs.find((r) => r.days.some((d) => sim.days.includes(d))) || null;
}
// The trip the plan on this phone is for (null with no plan): the trip with friends it was started
// as, or the one that shares its dates; else the trip this phone logged within its dates (for a
// plan with no dates, the one being logged now in one of its cities); else a trip of its own.
function tpPlanHome(runs = tpRuns()) {
  if (!S.trip.length) return null;
  const list = bkSignedIn() ? tsTrips() : [],
    { starts, ends } = tgPlanDates();
  let t = S.with ? list.find((x) => x.id === S.with) : null;
  if (!t && starts) {
    const over = list.filter((x) => x.starts && x.starts <= ends && (x.ends || x.starts) >= starts);
    if (over.length === 1) t = over[0];
  }
  if (t) return { shared: t.id };
  const now = tpTodayRun(runs),
    run = starts
      ? runs.find((r) => r.planned)
      : now?.stops.some((s) => S.trip.includes(s.city))
        ? now
        : null;
  return run ? { run } : { alone: true };
}
// Signed in, "#/log" opens whichever log was picked last, so the phone's own is named.
const tpPhoneLog = () => (bkSignedIn() ? '#/log?trip=phone' : '#/log');
const tpCities = (ids) => ltName(ids) || tpTitle(ids.map((id) => shortName(C[id])));
// A trip this phone logged. Its log opens at today while it is the one under way.
function tpRunTrip(r, planned, current) {
  const cities = planned ? S.trip : [...new Set(r.stops.map((s) => s.city).filter(validCity))],
    dates = planned ? tgPlanDates() : { starts: '', ends: '' };
  return tpMake({
    key: 'run:' + r.from,
    run: r,
    title: cities.length ? tpCities(cities) : 'Your trip',
    named: cities.length > 0,
    cover: planned ? S.trip[0] : r.stops.find((s) => s.place)?.place || cities[0] || '',
    starts: dates.starts,
    ends: dates.ends,
    days: r.days,
    plan: planned ? '#/trip' : '',
    log: current ? tpPhoneLog() : '#/log/' + r.to,
    story: `#/story/${TL_STORY}-${r.from}`,
  });
}
// The plan, while nothing has been logged for it: a trip of its own. Its story is still to come.
function tpPlanTrip() {
  const { starts, ends } = tgPlanDates();
  return tpMake({
    key: 'plan',
    hold: S.hold,
    title: tpCities(S.trip),
    named: true,
    cover: S.trip[0],
    starts,
    ends,
    days: [],
    plan: '#/trip',
    log: tpPhoneLog(),
    story: `#/story/${TL_STORY}-next`,
  });
}
// Nothing planned or logged yet: the log page is where a trip starts.
const tpBlank = () =>
  tpMake({
    key: 'new',
    title: 'Your trip',
    named: false,
    cover: '',
    starts: '',
    ends: '',
    days: [],
    plan: '',
    log: tpPhoneLog(),
    story: `#/story/${TL_STORY}-next`,
  });
// The trip a stop logged on this phone today goes into, for the log page: one already under way,
// else the plan while it is still to come or happening, else a new one.
function tpPhoneNow() {
  const runs = tpRuns(),
    home = tpPlanHome(runs),
    now = tpTodayRun(runs);
  if (now) return tpRunTrip(now, now === home?.run, true);
  const plan = home?.alone ? tpPlanTrip() : null;
  return plan && plan.now !== 'story' ? plan : tpBlank();
}
// What this phone logged that belongs to a trip with friends from `starts` to `ends`: the stops
// on those dates (give or take TP_SLACK days), or with no dates, those of the trip under way.
function tpBringable(starts, ends) {
  if (!starts && !ends) return tpTodayRun()?.stops || [];
  const a = tpShift(starts || ends, -TP_SLACK),
    b = tpShift(ends || starts, TP_SLACK);
  return tpPhoneStops().filter((s) => s.date >= a && s.date <= b);
}
// The trip this phone logged on `date`, or null.
function tpRunOn(date) {
  const runs = tpRuns(),
    r = runs.find((x) => x.from <= date && date <= x.to);
  return r ? tpRunTrip(r, r === tpPlanHome(runs)?.run, r === tpTodayRun(runs)) : null;
}
// The trip the plan on this phone is for, or null with no plan.
function tpOfPlan() {
  const runs = tpRuns(),
    home = tpPlanHome(runs);
  if (!home) return null;
  if (home.shared) return tpSharedById(home.shared);
  if (home.run) return tpRunTrip(home.run, true, home.run === tpTodayRun(runs));
  return tpPlanTrip();
}

// A trip you log together with friends, from the list the database keeps of them. The plan on
// this phone may be for it.
function tpShared(row, planned = tpPlanHome()?.shared === row.id) {
  const log = tsStore()?.trips[row.id]?.log,
    stops = log?.stops || [],
    dates = planned ? tgPlanDates() : { starts: '', ends: '' },
    // Waiting or called off: the dates it had count for nothing (src/changed.js).
    held = planned ? S.hold : tsStore()?.trips[row.id]?.plan?.route?.ways?.hold || '',
    // Until it begins, the trip goes by the plan on this phone, also before the list of trips has
    // heard that it moved (plMoveTrip).
    today = tlToday(),
    moved = dates.starts >= today && !(row.starts && row.starts <= today);
  return tpMake({
    key: 't:' + row.id,
    id: row.id,
    title: row.title,
    named: true,
    cover: stops.find((s) => validPlace(s.place))?.place || (planned ? S.trip[0] : ''),
    ...(held
      ? { hold: held, starts: '', ends: '' }
      : moved
        ? dates
        : { starts: row.starts || dates.starts, ends: row.ends || dates.ends }),
    days: stops.map((s) => s.day),
    plan: planned ? '#/trip' : '#/plan/' + row.id,
    log: '#/log?trip=' + row.id,
    story: '#/story/t-' + row.id,
  });
}
function tpSharedById(id) {
  const row = tsTrip(id),
    log = tsStore()?.trips[id]?.log;
  return tpShared(
    row || {
      id,
      title: log?.trip.title || STORIES['t-' + id]?.title || 'Our trip',
      starts: log?.trip.starts || '',
      ends: log?.trip.ends || '',
    },
  );
}
// The sample, as a trip of its own: no plan, a log you can click through, and its story.
function tpSample(id) {
  const st = STORIES[id];
  if (!st?.sample) return null;
  return {
    key: 'sample:' + id,
    title: st.title,
    sample: true,
    plan: '',
    log: logCan(id) ? `#/story/${id}/log` : '',
    story: `#/story/${id}`,
    now: 'story',
  };
}
// Every trip of yours: on the road first, then coming up (soonest first, those planned on this
// phone ahead of the rest), then finished ones, newest first.
function tpTrips() {
  // Before the trip log's code arrives (hosted build, a first visit), there are no trips yet.
  if (!coreDone) return [];
  const runs = tpRuns(),
    home = tpPlanHome(runs),
    now = tpTodayRun(runs),
    list = [
      ...runs.map((r) => tpRunTrip(r, r === home?.run, r === now)),
      ...(home?.alone ? [tpPlanTrip()] : []),
      ...(bkSignedIn() ? tsTrips().map((row) => tpShared(row, home?.shared === row.id)) : []),
      ...asTrips(),
    ];
  const rank = (t) =>
    ({ log: 0, plan: 1, story: 3 })[t.now] +
    // The plan that is open leads; those that wait follow it.
    (t.now === 'plan' ? (t.hold ? 1.5 : t.aside ? 0.5 : t.plan ? 0 : 1) : 0);
  return list.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.now === 'story'
        ? b.to.localeCompare(a.to)
        : (a.from || '9999').localeCompare(b.from || '9999')),
  );
}
const tpHref = (t, stage) => t[stage] || t.log || t.story || t.plan;
// Nothing was logged on trip `t`. For a trip with friends this phone cannot tell until it has
// fetched the trip's log, so one is never taken for empty.
const tpBare = (t) => !t.logged && !t.key.startsWith('t:');
// Where a trip opens: at the stage it has reached, but a trip that is over with nothing logged
// opens at its plan, where the next one starts. A trip under way that is planned on this phone
// opens on Today, which says what is next; "I'm here" there leads to the log.
const tpToday = (t) => t.now === 'log' && t.plan === '#/trip' && Boolean(S.startDate);
const tpOpen = (t) =>
  tpHref(t, tpToday(t) || (t.now === 'story' && tpBare(t) && t.plan) ? 'plan' : t.now);
// Which of your trips a story belongs to, or null for a friend's.
function tpOfStory(id) {
  const st = STORIES[id],
    mine = TL_STORY_ID.exec(id);
  if (mine) return tpRunOn(mine[1]) || tpPhoneNow();
  if (TG_STORY.test(id)) return st && !stMine(st) ? null : tpSharedById(TG_STORY.exec(id)[1]);
  return st && stMine(st) ? tpSample(id) : null;
}

// Signed in, the list of trips you log with friends comes from the database. The log fetches it
// each time it opens (tlgroup.js); any other page of a trip, and the app as it starts, fetch it at
// most every two minutes. What it changes is drawn again in place: the row, the bar and the tab.
let tpPullAt = 0,
  tpPullJob = null;
function tpPull() {
  if (!bkSignedIn() || !navigator.onLine || Date.now() - tpPullAt < 120e3) return;
  // The shared trips' code (tlsync.js) is in the late file: on a slow phone the first pull, due
  // 600 ms after opening, can come before it, so it waits for that file rather than failing.
  if (!coreDone) return void loadCore().then(tpPull, () => {});
  tpPullAt = Date.now();
  const seen = () => JSON.stringify(tsTrips().map((t) => [t.id, t.title, t.starts, t.ends])),
    was = seen();
  tpPullJob = tsPullTrips().then(
    (ok) => {
      if (!ok) tpPullAt = 0;
      tpNavHref();
      if (seen() !== was) tpRedraw();
    },
    () => (tpPullAt = 0),
  );
}

// The first home or Trip page of a visit waits a moment for that list, asked for as the app opened
// (acctOpen in backend.js), so it opens on the trip you share instead of changing to it.
function tpFirst() {
  tpPull();
  return tpPullJob && Promise.race([tpPullJob, new Promise((r) => setTimeout(r, 1500))]);
}

// ---------------------------------------------------------------- the Trip tab
// The trip page last open today, so the tab brings you back to it; after that, the current trip.
let tpLast = null;
function tpRemember(t, stage) {
  if (t.sample) return;
  tpLast = { hash: tpHref(t, stage), day: tlToday() };
  tpNavHref();
  tpPull();
}
function tpTabHref() {
  const t = tpTrips()[0];
  // On the road the tab is always Today.
  if (t && tpToday(t)) return '#/trip';
  if (tpLast?.day === tlToday()) return tpLast.hash;
  return t ? tpOpen(t) : '#/trip';
}
function tpNavHref() {
  if (!coreDone) return; // redone once the trip log's code arrives (loadCore)
  const href = tpTabHref();
  $$('.nav a[data-nav="trip"]').forEach(
    (a) => a.getAttribute('href') !== href && a.setAttribute('href', href),
  );
}
// An old link to your trips: open what the Trip tab would.
function renderMyTrips() {
  location.replace(tpTabHref());
}
// Which main tab a page sits under: your own trip's log and story under Trip, a friend's story
// under Feed. Used to slide the page the right way between tabs.
function tpTabOf(parts) {
  if (['log', 'my-trips', 'plan', 'calendar'].includes(parts[0])) return 'trip';
  if (parts[0] !== 'story') return parts[0];
  const id = parts[1] || '',
    st = STORIES[id];
  return TL_STORY_ID.test(id) || TG_STORY.test(id) || (st && stMine(st)) ? 'trip' : 'feed';
}

// ---------------------------------------------------------------- the bar and the row
function tpWhen(t) {
  if (t.now === 'log') {
    const n = t.from ? tpDays(t.from, tlToday()) + 1 : 0;
    return n > 0 ? `On the road · day ${n}` : 'On the road';
  }
  if (t.hold && t.now === 'plan') return chHoldWord(t.hold);
  if (t.now === 'plan')
    return t.from
      ? `Coming up · ${stDate(t.from, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : 'Planning';
  return t.logged
    ? `Story · ${stDate(t.to, { month: 'short', year: 'numeric' })}`
    : `Over · nothing logged`;
}
function tpRowHtml(list, cur) {
  if (!list.length) return '';
  return `<section class="tp-trips" aria-labelledby="tp-trips-h"><h2 id="tp-trips-h">Your trips</h2><div class="tp-row">${list
    .map((t) => {
      const on = t.key === cur?.key;
      return `<a class="tp-trip${on ? ' on' : ''}" href="${esc(tpOpen(t))}"${on ? ' aria-current="true"' : ''}>${poRow(t)}<span><strong>${esc(t.title)}</strong><small>${esc(tpWhen(t))}</small></span></a>`;
    })
    .join('')}</div></section>`;
}
// What the bar of trip `t` shows, to tell when it needs drawing again.
const tpSig = (t) => [t.key, t.plan, t.log, t.story, t.now].join(' ');
// The stages of trip `t`, with `at` the one open. A dot marks the stage the trip is at now.
// `tpOn` keeps what the page's bar shows, so it can be drawn again when the list of trips changes.
let tpOn = null;
function tpBarHtml(t, at, { row = true } = {}) {
  if (!t) return '';
  tpOn = { key: t.key, at, row, sig: tpSig(t) };
  const list = row && !t.sample ? tpTrips() : [],
    stages = TP_STAGES.filter(([k]) => t[k]);
  return (
    (list.length > 1 ? tpRowHtml(list, t) : '') +
    `<div class="tp-line"><nav class="tp-bar" aria-label="This trip’s plan, log and story" style="--n:${stages.length}">${stages
      .map(
        ([k, label, ic]) =>
          `<a class="tp-stage${k === at ? ' on' : ''}" href="${esc(t[k])}"${k === at ? ' aria-current="page"' : ''}>${icon(ic)}<span>${k === 'plan' && tpToday(t) ? 'Today' : label}</span>${k === t.now ? `<i class="tp-now" aria-hidden="true"></i><span class="sr-only">, ${TP_NOW[k]}</span>` : ''}</a>`,
      )
      .join('')}</nav>` +
    `${tpLeafHtml()}</div>`
  );
}
// The way to the calendar (calendar.js), beside the bar: a small calendar leaf showing today.
function tpLeafHtml() {
  const t = tlToday();
  return `<a class="tp-leaf" href="#/calendar" aria-label="Calendar of your trips"><small>${stDate(t, { month: 'short' })}</small><b>${Number(t.slice(8))}</b></a>`;
}
// Draws the bar (and the row above it) again in place, for trip `t`.
function tpSwap(t, at, opts) {
  const bar = $('#app .tp-line');
  if (!bar || !t) return;
  $('#app .tp-trips')?.remove();
  bar.outerHTML = tpBarHtml(t, at, opts);
}
function tpRedraw() {
  if (location.hash.startsWith('#/trip')) {
    // The plan page with nothing planned shows only the row, and is quickly drawn again whole.
    if (!S.trip.length) return renderTrip();
    // The plan's own trip can change with the list: a phone that had not fetched it yet learns
    // only now that the plan is for a trip with friends. Its bar and its "over" card follow.
    const t = tpOfPlan(),
      card = $('#app .tp-next'),
      next = t?.now === 'story' ? tpNextHtml(t) : '';
    tpSwap(t, 'plan');
    if (card) card.outerHTML = next;
    else if (next) $('#app .tp-line')?.insertAdjacentHTML('afterend', next);
    return;
  }
  const key = tpOn?.key || '',
    t = key.startsWith('t:')
      ? tpSharedById(key.slice(2))
      : [...tpTrips(), tpPhoneNow()].find((x) => x.key === key);
  tpSwap(t, tpOn?.at, { row: tpOn?.row });
}
// A trip that is over keeps its plan until you plan the next one.
function tpNextHtml(t) {
  const bare = tpBare(t),
    wait = asNext();
  return `<section class="tp-next${bare ? '' : ' over'}"><span><strong>${bare ? 'These dates have passed' : 'This trip is over'}</strong><small>${bare ? 'Nothing was logged on them.' : 'Its log and its story stay under Your trips.'} ${wait ? '' : 'Planning the next trip clears this plan. '}Your saved places stay.</small>${bare || !t.story ? '' : `<a class="tp-storylink" href="${esc(t.story)}">${icon('route')}<b>The story</b></a>`}</span>${wait ? `<a class="btn" href="${esc(wait.plan)}">${esc(clNames(wait.aside.trip))} is next ${icon('arrow')}</a>` : ''}<button class="btn${wait ? ' light' : ''}" data-action="tp-next">Plan ${wait ? 'another' : 'the next'} trip</button></section>`;
}
function tpNextTrip() {
  const was = { trip: S.trip, startDate: S.startDate, with: S.with };
  Object.assign(S, { trip: [], startDate: '', with: '' });
  persist();
  route();
  toast('Ready for the next trip. The last one stays under Your trips.', {
    label: 'Undo',
    run() {
      if (S.trip.length) return;
      Object.assign(S, was);
      persist();
      route();
    },
  });
}
document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-action="tp-next"]')) tpNextTrip();
});
// Where a trip ends up, for anyone with no story of their own yet: the sample, as a door.
function tpExampleHtml() {
  const id = Object.keys(STORIES).find((k) => STORIES[k].sample && stMine(STORIES[k])),
    st = STORIES[id];
  if (!st) return '';
  return `<a class="tp-example" href="#/story/${esc(id)}">${photoTag(st.cover)}<span><em>Sample</em><strong>Where a trip ends up</strong><small>Plan, log, and it becomes a story.</small></span>${icon('arrow')}</a>`;
}
// Signed in, the Trip tab's link is right from the start: it may lead to a trip with friends.
setTimeout(tpPull, 600);
// The home page's small door into the sample story, beside Help me choose. Once you have a trip
// of your own, your stories live in the Trip tab and this door closes.
function storyTile() {
  const id = Object.keys(STORIES)[0],
    st = STORIES[id];
  if (!st || tpTrips().length) return '';
  return `<a class="hq hq-story" href="#/story/${id}">${photoTag(st.cover)}<span><strong>Trip stories</strong><small>A Japan sample</small></span></a>`;
}
