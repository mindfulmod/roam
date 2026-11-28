// Your trips. A trip is one thing from the first idea to the finished story, so the Trip tab
// follows each of yours through three stages on one page: the plan before you go, the log while
// you are there, and the story afterwards. Friends' stories reach you in the Feed instead.
//   - the trip on this phone: your plan (S.trip) and what this phone logged (roam-trip-log)
//   - each trip you log together with friends, once you are signed in (tlsync.js)
//   - the sample, a made-up trip that shows where a trip ends up
// tpBarHtml draws the bar that moves between a trip's stages, at the top of its plan, its log and
// its story. With more than one trip, a row of them sits above it. The Trip tab opens the trip
// page you last had open today, otherwise your current trip at the stage it has reached.
const TP_STAGES = [
  ['plan', 'Plan', 'calendar'],
  ['log', 'Log', 'pin'],
  ['story', 'Story', 'route'],
];
// What the dot beside a stage says to a screen reader: the trip is at this stage now.
const TP_NOW = { plan: 'coming up', log: 'happening now', story: 'finished' };
const tpDays = (a, b) =>
  Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
// "Tokyo, Kyoto and Osaka"; a long list keeps the first two: "Tokyo, Kyoto and 4 more".
const tpTitle = (names) =>
  names.length < 4
    ? listNames(names)
    : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

// "10 Jul to 23 Jul 2027", or one date when the trip is a single day.
function tpRange(a, b) {
  const full = { day: 'numeric', month: 'short', year: 'numeric' };
  if (!b || a === b) return stDate(a, full);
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

// The trip on this phone. `always` makes one even with no plan and nothing logged yet, for the
// log page, where a trip starts.
function tpPhone(always = false) {
  const stops = tpPhoneStops(),
    plan = S.trip.length > 0;
  if (!plan && !stops.length && !always) return null;
  const cities = plan ? S.trip : [...new Set(stops.map((s) => s.city).filter(validCity))],
    { starts, ends } = tgPlanDates();
  return tpMake({
    key: 'phone',
    title: cities.length ? tpTitle(cities.map((id) => C[id].name)) : 'Your trip',
    named: cities.length > 0,
    cover: plan ? S.trip[0] : stops.find((s) => s.place)?.place || cities[0] || '',
    starts,
    ends,
    days: stops.map((s) => s.date),
    plan: '#/trip',
    // Signed in, "#/log" opens whichever log was picked last, so the phone's own is named.
    log: bkSignedIn() ? '#/log?trip=phone' : '#/log',
    story: '#/story/' + TL_STORY,
  });
}
// A trip you log together with friends, from the list the database keeps of them.
function tpShared(row) {
  const log = tsStore()?.trips[row.id]?.log,
    stops = log?.stops || [];
  return tpMake({
    key: 't:' + row.id,
    id: row.id,
    title: row.title,
    named: true,
    cover: stops.find((s) => validPlace(s.place))?.place || '',
    starts: row.starts,
    ends: row.ends,
    days: stops.map((s) => s.day),
    plan: '',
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
// Every trip of yours: on the road first, then coming up (soonest first, the plan on this phone
// ahead of the rest), then finished ones, newest first.
function tpTrips() {
  const list = [tpPhone(), ...(bkSignedIn() ? tsTrips().map(tpShared) : [])].filter(Boolean);
  const rank = (t) =>
    ({ log: 0, plan: 1, story: 3 })[t.now] + (t.now === 'plan' && t.key !== 'phone' ? 1 : 0);
  return list.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.now === 'story'
        ? b.to.localeCompare(a.to)
        : (a.from || '9999').localeCompare(b.from || '9999')),
  );
}
const tpHref = (t, stage) => t[stage] || t.log || t.story;
// Which of your trips a story belongs to, or null for a friend's.
function tpOfStory(id) {
  const st = STORIES[id];
  if (id === TL_STORY) return tpPhone(true);
  if (TG_STORY.test(id)) return st && !stMine(st) ? null : tpSharedById(TG_STORY.exec(id)[1]);
  return st && stMine(st) ? tpSample(id) : null;
}

// Signed in, the list of trips you log with friends comes from the database. The log fetches it
// each time it opens (tlgroup.js); any other page of a trip, and the app as it starts, fetch it at
// most every two minutes. What it changes is drawn again in place: the row, the bar and the tab.
let tpPullAt = 0;
function tpPull() {
  if (!bkSignedIn() || !navigator.onLine || Date.now() - tpPullAt < 120e3) return;
  tpPullAt = Date.now();
  const seen = () => JSON.stringify(tsTrips().map((t) => [t.id, t.title, t.starts, t.ends])),
    was = seen();
  tsPullTrips().then(
    (ok) => {
      if (!ok) tpPullAt = 0;
      tpNavHref();
      if (seen() !== was) tpRedraw();
    },
    () => (tpPullAt = 0),
  );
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
  if (tpLast?.day === tlToday()) return tpLast.hash;
  const t = tpTrips()[0];
  return t ? tpHref(t, t.now) : '#/trip';
}
function tpNavHref() {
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
  if (parts[0] === 'log' || parts[0] === 'my-trips') return 'trip';
  if (parts[0] !== 'story') return parts[0];
  const id = parts[1] || '',
    st = STORIES[id];
  return id === TL_STORY || TG_STORY.test(id) || (st && stMine(st)) ? 'trip' : 'feed';
}

// ---------------------------------------------------------------- the bar and the row
function tpWhen(t) {
  if (t.now === 'log') {
    const n = t.from ? tpDays(t.from, tlToday()) + 1 : 0;
    return n > 0 ? `On the road · day ${n}` : 'On the road';
  }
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
      return `<a class="tp-trip${on ? ' on' : ''}" href="${esc(tpHref(t, t.now))}"${on ? ' aria-current="true"' : ''}>${t.cover && (PHOTO[t.cover] || P[t.cover]) ? photoTag(t.cover) : `<i>${icon('route')}</i>`}<span><strong>${esc(t.title)}</strong><small>${esc(tpWhen(t))}</small></span></a>`;
    })
    .join('')}</div></section>`;
}
// The stages of trip `t`, with `at` the one open. A dot marks the stage the trip is at now.
// `tpOn` keeps what the page's bar shows, so it can be drawn again when the list of trips changes.
let tpOn = null;
function tpBarHtml(t, at, { row = true } = {}) {
  if (!t) return '';
  tpOn = { key: t.key, at, row };
  const list = row && !t.sample ? tpTrips() : [],
    stages = TP_STAGES.filter(([k]) => t[k]);
  return (
    (list.length > 1 ? tpRowHtml(list, t) : '') +
    `<nav class="tp-bar" aria-label="This trip’s plan, log and story" style="--n:${stages.length}">${stages
      .map(
        ([k, label, ic]) =>
          `<a class="tp-stage${k === at ? ' on' : ''}" href="${esc(t[k])}"${k === at ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${k === t.now ? `<i class="tp-now" aria-hidden="true"></i><span class="sr-only">, ${TP_NOW[k]}</span>` : ''}</a>`,
      )
      .join('')}</nav>`
  );
}
function tpRedraw() {
  // The plan page with nothing planned shows only the row, and is quickly drawn again whole.
  if (location.hash.startsWith('#/trip') && !tpPhone()) return renderTrip();
  const bar = $('#app .tp-bar'),
    key = tpOn?.key || '',
    t = key === 'phone' ? tpPhone(true) : key.startsWith('t:') ? tpSharedById(key.slice(2)) : null;
  if (!bar || !t) return;
  $('#app .tp-trips')?.remove();
  bar.outerHTML = tpBarHtml(t, tpOn.at, { row: tpOn.row });
}
// Where a trip ends up, for anyone with no story of their own yet: the sample, as a door.
function tpExampleHtml() {
  const id = Object.keys(STORIES).find((k) => STORIES[k].sample && stMine(STORIES[k])),
    st = STORIES[id];
  if (!st) return '';
  return `<a class="tp-example" href="#/story/${esc(id)}">${photoTag(st.cover)}<span><em>Sample</em><strong>Where a trip ends up</strong><small>Plan it here, tap “I’m here” as you go, and it tells itself as a story. See a finished one.</small></span>${icon('arrow')}</a>`;
}
// Signed in, the Trip tab's link is right from the start: it may lead to a trip with friends.
setTimeout(tpPull, 600);
