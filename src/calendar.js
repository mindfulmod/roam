// The calendar (#/calendar, #/calendar/2027-07, #/calendar/2027, #/calendar/all): every trip on one wall calendar.
// A trip is a road painted across its days, with each city's name on the tarmac where it starts;
// on the road today, a little car sits on today. Past days carry a picture from that day, coming
// days a picture of what is planned, and a finished trip leaves its stamp.
//   - Yours come from tpTrips() (trips.js): the plan, what this phone logged, trips with friends;
//     and from S.past, older trips put on by hand (src/pasttrips.js, which also draws "All").
//   - Friends' trips are off until asked for. Signed in, they are only the trips whose every
//     traveller said yes to you (vwSeen, viewers.js); a friend's plans never show before that.
//     Signed out, they are the sample's people. Nobody is counted, compared or put in order.
//   - Tap a free day, and another: that is the time you have. Ahead of today it becomes a trip,
//     before today it becomes one you took.
// The page is a leaf that flips up like a wall calendar: arrows, swipe, or Page Up and Page Down.
const CL_KEY = 'tr-calendar';
const CL_PAST_MAX = 200;
const clPad = (n) => String(n).padStart(2, '0');
const clIso = (y, m, d) => `${y}-${clPad(m)}-${clPad(d)}`;
const clWeekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const clLen = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const clDay = (iso, opts = { day: 'numeric', month: 'short' }) => stDate(iso, opts);
const clCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Sunday or Monday first, as the phone's region has it.
const clFirst = (() => {
  try {
    const l = new Intl.Locale(navigator.language),
      w = l.getWeekInfo?.() || l.weekInfo;
    if (w?.firstDay) return w.firstDay % 7;
    return /-(US|CA|MX|BR|JP|KR|TW|IN|ZA|IL)$/i.test(navigator.language) ? 0 : 1;
  } catch {
    return 1;
  }
})();

let clAt = null, // { y, m, year } the leaf on show; year: the whole year
  clSel = null, // { a, b } the free days picked
  clNow = [], // the trips on show, for taps
  clPick = null, // the open "where to" sheet: { a, b, past, ids }
  clWho = clReadWho();

function clReadWho() {
  try {
    const w = JSON.parse(localStorage.getItem(CL_KEY) || 'null');
    return {
      me: w?.me !== false,
      friends: w?.friends === true,
      off: Array.isArray(w?.off) ? w.off.filter((x) => typeof x === 'string').slice(0, 200) : [],
    };
  } catch {
    return { me: true, friends: false, off: [] };
  }
}
function clSaveWho() {
  try {
    localStorage.setItem(CL_KEY, JSON.stringify(clWho));
  } catch {
    /* private browsing: the choice lasts until the page closes */
  }
}

// ---------------------------------------------------------------- the trips
// A trip on the calendar: { key, mine, title, from, to, kind, who, days, href, sample }.
// kind: 'plan' (coming), 'log' (now) or 'story' (over). days: date -> { city, stops, pics }, where
// a stop is a place id or a name. who: the friends on it, as { id, name, color }.
function clTrip(t) {
  const days = t.days,
    first = [...days.keys()].sort().map((d) => days.get(d).city),
    start = first.find(Boolean) || t.city || '';
  // Every day has a city: a quiet day is still in the last one.
  let at = start;
  t.list = [];
  for (let d = t.from, n = 0; d <= t.to && n < 400; d = tpShift(d, 1), n++) {
    const x = days.get(d) || { stops: [], pics: [] };
    at = x.city || at;
    t.list.push({ date: d, city: at, stops: x.stops, pics: x.pics });
  }
  t.to = t.list.at(-1)?.date || t.to;
  t.by = new Map(t.list.map((x) => [x.date, x]));
  t.cities = [...new Set(t.list.map((x) => x.city).filter(Boolean))];
  return t;
}
// Photos of a shared trip's stop, without those a traveller hid.
const clShown = (s, trip) => s.photos.filter((p) => !p.hidden).map((p) => ({ id: p.id, trip }));
const clPut = (days, date, city) => {
  if (!days.has(date)) days.set(date, { city: '', stops: [], pics: [] });
  const x = days.get(date);
  if (city && !x.city) x.city = city;
  return x;
};
function clPlanDays(days) {
  if (!S.startDate || !S.trip.length) return;
  rdDayList().forEach((d, i) => {
    const date = tpShift(S.startDate, i);
    if (days.has(date)) return; // what really happened that day wins over the plan
    const x = clPut(days, date, d.to && i ? d.to.id : d.city.id);
    for (const p of d.items || []) x.stops.push(p.id);
  });
}
function clMine() {
  const out = [];
  for (const t of tpTrips()) {
    if (!t.from) continue;
    const days = new Map(),
      id = t.id || '',
      row = { who: [] };
    if (t.run)
      for (const s of t.run.stops) {
        const x = clPut(days, s.date, s.city);
        x.stops.push(s.place || s.name);
        x.pics.push(...s.photos.map((p) => ({ id: p.id })));
      }
    if (id) {
      const v = tsVisits(id),
        plan = plStored(id);
      for (const s of v?.visits || []) {
        const x = clPut(days, s.date, s.city);
        x.stops.push(s.place || s.name);
        x.pics.push(...clShown(s, id));
      }
      row.who = (v?.log.travellers || plan?.travellers || [])
        .filter((x) => x.status === 'active' && x.id !== tsMe())
        .map((x) => ({ id: x.id, name: x.name, color: acctColor(x.id) }));
      if (t.plan !== '#/trip' && plan?.route?.starts) {
        let d = plan.route.starts;
        plan.route.cities.forEach((c, i) => {
          for (let n = 0; n < c.days + (i ? 1 : 0); n++, d = tpShift(d, 1))
            if (!days.has(d) && validCity(c.city)) clPut(days, d, c.city);
        });
      }
    }
    if (t.plan === '#/trip') clPlanDays(days);
    if (t.aside) for (const [d, city] of asDays(t.aside)) clPut(days, d, city);
    const cover = validCity(t.cover) ? t.cover : P[t.cover]?.cityId || '';
    out.push(
      clTrip({
        ...row,
        key: t.key,
        mine: true,
        title: t.title,
        from: t.from,
        to: t.to || t.from,
        kind: t.now,
        bare: tpBare(t),
        days,
        city: cover,
        href: tpOpen(t),
        src: t,
      }),
    );
  }
  for (const p of S.past) {
    const days = new Map(),
      span = tpDays(p.from, p.to) + 1;
    // Several cities share the days out evenly, in the order they were picked.
    p.cities.forEach((c, i) =>
      clPut(days, tpShift(p.from, Math.floor((i * span) / p.cities.length)), c),
    );
    // The places you loved go on the day their city begins, and your own photos on the first.
    for (const id of p.places)
      [...days.values()].find((x) => x.city === P[id].cityId)?.stops.push(id);
    clPut(days, p.from).pics.push(...p.photos.map((id) => ({ id })));
    out.push(
      clTrip({
        key: 'past:' + p.id,
        mine: true,
        title: clNames(p.cities),
        from: p.from,
        to: p.to,
        kind: 'story',
        who: [],
        days,
        hand: p.id,
        rough: p.rough,
        label: ptLabel(p),
        short: ptShort(p),
        word: p.word,
      }),
    );
    // More cities than days: every one still counts as been to.
    out.at(-1).cities = [...p.cities];
  }
  return out;
}
// The sample's year is 2028, going on 2029. Shown on a real calendar it would be years ahead, so
// it moves by whole years to where its last trip has just been and its next plans are coming.
function clSampleShift() {
  const t = tlToday(),
    y = Number(t.slice(0, 4)) - 2028;
  return t.slice(5) > '09-10' ? y : y - 1;
}
const clMoveYear = (iso, n) => `${Number(iso.slice(0, 4)) + n}${iso.slice(4)}`;
// Friends' trips with days, and `some`: trips a friend only tells the month of.
function clFriends() {
  const trips = [],
    some = [];
  if (bkSignedIn()) {
    for (const t of vwSeen()) {
      if (!t.starts) continue;
      const days = new Map(),
        v = tsVisits(t.id),
        over = (t.ends || t.starts) < tlToday();
      for (const s of v?.visits || []) {
        const x = clPut(days, s.date, s.city);
        x.stops.push(s.place || s.name);
        x.pics.push(...clShown(s, t.id));
      }
      trips.push(
        clTrip({
          key: 'f:' + t.id,
          mine: false,
          title: t.title,
          from: t.starts,
          to: t.ends && t.ends >= t.starts ? t.ends : t.starts,
          kind: over ? 'story' : t.starts > tlToday() ? 'plan' : 'log',
          // Only names come with a shared trip, so a friend is known here by name.
          who: t.travellers.map((n) => ({ id: n, name: n, color: acctColor(n) })),
          days,
          href: '#/story/t-' + t.id,
          shot: t.cover ? { id: t.cover, trip: t.id } : null,
        }),
      );
    }
    return { trips, some };
  }
  const by = clSampleShift(),
    face = (id) => {
      const p = socPerson(id);
      return { id, name: p.name, color: p.color };
    },
    ok = (id) => id !== socMe() && socFriends().includes(id) && !SOCS.muted.includes(id);
  for (const [sid, st] of Object.entries(STORIES)) {
    const who = st.sample && socCanSee(sid) ? st.travellers.map((t) => t.id).filter(ok) : [];
    if (!who.length) continue;
    const days = new Map();
    for (const d of st.days) {
      const real = d.stops.filter((s) => !s.leg);
      const x = clPut(
        days,
        clMoveYear(d.date, by),
        real.map((s) => (s.place ? P[s.place]?.cityId : s.city)).find(validCity),
      );
      x.stops.push(...real.map((s) => s.place || s.name));
    }
    const all = [...days.keys()].sort();
    trips.push(
      clTrip({
        key: 'f:' + sid,
        mine: false,
        sample: true,
        title: st.title,
        from: all[0],
        to: all.at(-1),
        kind: 'story',
        who: who.map(face),
        days,
        href: '#/story/' + sid,
      }),
    );
  }
  const seen = new Set();
  for (const id of socFriends().filter(ok)) {
    const p = socPerson(id);
    for (const h of p.history) {
      const city = h.cities.find(validCity),
        key = `${h.year}-${h.month}-${h.country}`;
      if (h.story || !h.month || !city || seen.has(key + id)) continue;
      seen.add(key + id);
      some.push({ who: face(id), city, month: `${h.year + by}-${clPad(h.month)}`, past: true });
    }
    for (const n of p.next)
      if (n.show && validCity(n.city) && clMoveYear(n.month, by) >= tlToday().slice(0, 7))
        some.push({ who: face(id), city: n.city, month: clMoveYear(n.month, by), past: false });
  }
  return { trips, some };
}
// Everyone who can be switched on or off, and what is on show now.
function clGather() {
  const f = clFriends(),
    people = new Map();
  for (const w of [...f.trips.flatMap((t) => t.who), ...f.some.map((x) => x.who)])
    if (!people.has(w.id)) people.set(w.id, w);
  const on = (id) => clWho.friends && !clWho.off.includes(id),
    all = clMine(),
    // A trip whose days are not known has no road to draw: it stands under its month or its year.
    mine = all.filter((t) => !t.rough);
  return {
    mine,
    loose: clWho.me ? all.filter((t) => t.rough) : [],
    people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name)),
    trips: [...(clWho.me ? mine : []), ...f.trips.filter((t) => t.who.some((w) => on(w.id)))].sort(
      (a, b) => b.mine - a.mine || a.from.localeCompare(b.from),
    ),
    some: f.some.filter((x) => on(x.who.id)),
  };
}

// ---------------------------------------------------------------- the page
function clOpenAt() {
  const today = tlToday(),
    mine = clMine(),
    next =
      mine.find((t) => t.kind === 'log') ||
      mine.filter((t) => t.from > today).sort((a, b) => a.from.localeCompare(b.from))[0],
    d = next && next.kind !== 'log' ? next.from : today;
  return { y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)), year: false };
}
function renderCalendar(at, params) {
  headerActive('trip');
  document.title = 'Calendar · Tandem Roads';
  if (params?.get('who') === 'friends') {
    clWho.friends = true;
    clWho.off = [];
    clSaveWho();
  }
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(at),
    y = Number(m?.[1]);
  if (m && y >= 1950 && y <= 2100 && (!m[2] || (Number(m[2]) >= 1 && Number(m[2]) <= 12)))
    clAt = { y, m: Number(m[2]) || clAt?.m || 1, year: !m[2] };
  else clAt = clOpenAt();
  clAt.all = at === 'all';
  clSel = null;
  $('#app').innerHTML =
    `<div class="wrap cl-page"><header class="cl-top"><h1>Calendar</h1><div class="cl-mode" role="group" aria-label="Show">${[
      ['month', 'Month'],
      ['year', 'Year'],
      ['all', 'All'],
    ]
      .map(([k, l]) => `<button data-action="cl-mode" data-id="${k}">${l}</button>`)
      .join(
        '',
      )}</div></header><div id="cl-who"></div><div id="cl-body"></div><div id="cl-bar" aria-live="polite"></div>${footer()}</div>`;
  clDraw();
  clAddress();
  // A link to one trip put on by hand opens it over the rest.
  if (clAt.all && params?.get('trip')) ptSheet(params.get('trip'));
  // What the pictures and the names of each day need, if it is not here yet.
  const need = S.startDate ? S.trip.filter((id) => !cityReady(id)) : [];
  if (need.length) loadCities(need).then(clAgain, () => {});
  if (bkSignedIn() && navigator.onLine) {
    tpPull();
    vwPullShared().then(
      (ok) => ok && clAgain(),
      () => {},
    );
  }
}
const clHere = () => location.hash.startsWith('#/calendar') && Boolean($('.cl-page'));
const clAgain = () => {
  if (clHere()) clDraw();
  // An open passport takes the new stamp (src/passport.js).
  else document.dispatchEvent(new Event('trips-changed'));
};
// The address follows the leaf, so Back from a story returns to the month it was opened from.
function clAddress() {
  const path = clAt.all
    ? 'calendar/all'
    : `calendar/${clAt.y}${clAt.year ? '' : '-' + clPad(clAt.m)}`;
  if (location.hash === '#/' + path) return;
  history.replaceState(history.state, '', '#/' + path);
  if (routeTrail.at(-1) === routePath) routeTrail[routeTrail.length - 1] = path;
  routePath = path;
  lastHash = location.hash;
}
function clDraw(flip = 0) {
  const g = clGather(),
    body = $('#cl-body'),
    old = flip && !clCalm() ? body.querySelector('.cl-leaf:not(.cl-ghost)') : null;
  clNow = g.trips;
  $$('[data-action="cl-mode"]').forEach((b) => {
    const on = b.dataset.id === (clAt.all ? 'all' : clAt.year ? 'year' : 'month');
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('#cl-who').innerHTML = clAt.all ? '' : clWhoHtml(g);
  socLeave(); // the map of every trip, if it was on show
  body.innerHTML = clAt.all ? ptAllHtml() : clAt.year ? clYearHtml(g) : clMonthHtml(g);
  body.classList.toggle('cl-is-year', clAt.year);
  if (clAt.all) ptMapReady(ptMine());
  clSky();
  tlpFill(body);
  clBar();
  if (old) clFlip(old, flip);
}
// A city's skyline comes with the rest of its details, so a city not opened yet is fetched first.
function clSky() {
  skylineLoad();
  const box = $('#cl-body .cl-leaf:not(.cl-ghost) .cl-sky'),
    c = C[box?.dataset.city];
  if (!c || c.skyline) return;
  loadCity(c.id).then(
    () => {
      if (!box.isConnected || !c.skyline) return;
      box.innerHTML = citySkyline(c, Number(box.dataset.month));
      skylineLoad();
    },
    () => {},
  );
}
// Forward, the old leaf lifts off over the top binding; back, the earlier one drops down over it.
function clFlip(old, dir) {
  const box = $('#cl-body .cl-stack'),
    leaf = box?.querySelector('.cl-leaf');
  if (!leaf) return;
  old.classList.remove('cl-drop');
  old.classList.add('cl-ghost');
  if (dir > 0) old.classList.add('cl-lift');
  else leaf.classList.add('cl-drop');
  old.setAttribute('aria-hidden', 'true');
  old.inert = true;
  box.append(old);
  setTimeout(() => {
    old.remove();
    leaf.classList.remove('cl-drop');
  }, 460);
}
function clGo(y, m, year = false, all = false) {
  const was = clAt.y * 12 + clAt.m,
    now = y * 12 + m,
    same = clAt.year === year && !clAt.all && !all;
  if (now < 1950 * 12 + 1 || now > 2100 * 12 + 12) return;
  clAt = { y, m, year, all };
  clDraw(same ? Math.sign(now - was) : 0);
  clAddress();
}
function clStep(n) {
  if (clAt.year) return clGo(clAt.y + n, clAt.m, true);
  const k = clAt.y * 12 + clAt.m - 1 + n;
  clGo(Math.floor(k / 12), (k % 12) + 1);
}

// ---------------------------------------------------------------- who is on it
const clFace = (w, cls = '') => fcAvatar(w, 'soc-av ' + cls);
function clWhoHtml(g) {
  const chip = (action, id, on, html) =>
    `<button class="cl-chip${on ? ' on' : ''}" data-action="${action}" data-id="${esc(id)}" aria-pressed="${on}">${html}</button>`;
  const none = clWho.friends && !g.people.length;
  return (
    `<div class="cl-chips" role="group" aria-label="Whose trips">${chip('cl-me', 'me', clWho.me, `<i class="cl-key" aria-hidden="true"></i>Mine`)}${chip('cl-friends', 'friends', clWho.friends, `${icon('friends')}Friends`)}${
      clWho.friends && !bkSignedIn() && g.people.length ? socSample() : ''
    }</div>${
      clWho.friends && g.people.length
        ? `<div class="cl-chips cl-people" role="group" aria-label="Which friends">${g.people
            .map((w) =>
              chip('cl-one', w.id, !clWho.off.includes(w.id), `${clFace(w, 'tiny')}${esc(w.name)}`),
            )
            .join('')}</div>`
        : ''
    }` +
    (none
      ? `<p class="cl-note">${icon('eye')}<span>A friend’s trip shows here once everyone on it says yes to you.</span></p>`
      : '')
  );
}

// ---------------------------------------------------------------- a month
const clIn = (t, a, b) => t.from <= b && t.to >= a;
function clMonthHtml(g) {
  const { y, m } = clAt,
    a = clIso(y, m, 1),
    len = clLen(y, m),
    b = clIso(y, m, len),
    trips = g.trips.filter((t) => clIn(t, a, b)),
    lead = (clWeekday(a) - clFirst + 7) % 7,
    weeks = Math.ceil((lead + len) / 7),
    today = tlToday(),
    some = g.some.filter((x) => x.month === a.slice(0, 7)),
    loose = g.loose.filter((t) => t.rough === 'month' && t.from === a),
    names = Array.from({ length: 7 }, (_, i) =>
      intlFmt('DateTimeFormat', 'en-GB', { weekday: 'short', timeZone: 'UTC' }).format(
        new Date(Date.UTC(2023, 0, 1 + clFirst + i, 12)),
      ),
    );
  let rows = '';
  for (let w = 0; w < weeks; w++) {
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = w * 7 + i - lead + 1;
      return d >= 1 && d <= len ? clIso(y, m, d) : '';
    });
    rows += clWeekHtml(dates, trips, today);
  }
  const title = `${MONTHS_LONG[m - 1]} ${y}`,
    idea = trips.length || some.length || loose.length ? null : clIdea(m),
    sky = clSkyCity(trips, a, b) || C[loose[0]?.cities[0] || some[0]?.city] || idea;
  return (
    `<div class="cl-cols"><div class="cl-leafbox">${clHeadHtml(title)}<div class="cl-stack"><section class="cl-leaf" aria-label="${title}">` +
    `<div class="cl-sky" aria-hidden="true"${sky ? ` data-city="${sky.id}" data-month="${m}"` : ''}>${sky ? citySkyline(sky, m) : ''}</div>` +
    `<div class="cl-names" aria-hidden="true">${names.map((n) => `<span>${n}</span>`).join('')}</div>` +
    `<div class="cl-weeks">${rows}</div></section></div></div>` +
    `<div class="cl-side">${[...trips, ...loose].map(clTicketHtml).join('')}${clSomeHtml(some)}${clJumpHtml(g, a, b)}${idea ? clIdeaHtml(idea, m, b < today) : ''}</div></div>`
  );
}
const clHeadHtml = (title) =>
  `<div class="cl-head"><button class="cl-arrow" data-action="cl-step" data-id="-1" aria-label="Back">${icon('left')}</button><h2 id="cl-title" aria-live="polite">${title}</h2><button class="cl-arrow" data-action="cl-step" data-id="1" aria-label="Forward">${icon('arrow')}</button></div>`;
// The skyline over the days: the city you spend most of the month's trip in.
function clSkyCity(trips, a, b) {
  const n = {};
  const t = trips[0];
  for (const x of t?.list || [])
    if (x.city && x.date >= a && x.date <= b) n[x.city] = (n[x.city] || 0) + 1;
  const id = Object.keys(n).sort((p, q) => n[q] - n[p])[0];
  return id ? C[id] : null;
}
function clWeekHtml(dates, trips, today) {
  const from = dates.find(Boolean),
    to = dates.findLast(Boolean),
    lanes = [];
  let roads = '';
  for (const t of trips) {
    if (!clIn(t, from, to)) continue;
    const a = dates.indexOf(t.from < from ? from : t.from),
      b = dates.indexOf(t.to > to ? to : t.to);
    let lane = lanes.findIndex((end) => end < a);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = b;
    roads += clRoadHtml(t, dates.slice(a, b + 1), a, lane, today);
  }
  const cells = dates
    .map((d, i) =>
      d ? clDayHtml(d, i, trips, today) : `<span class="cl-gap" style="--c:${i + 1}"></span>`,
    )
    .join('');
  return `<div class="cl-week${lanes.length ? '' : ' free'}" style="--lanes:${lanes.length}">${cells}${roads}</div>`;
}
// One week's stretch of a trip: the city's name where its days begin, then the painted line.
function clRoadHtml(t, dates, col, lane, today) {
  const legs = [];
  for (const d of dates) {
    const city = t.by.get(d)?.city || '',
      last = legs.at(-1);
    if (last && last.city === city) last.n++;
    else legs.push({ city, n: 1 });
  }
  const now = t.kind === 'log' ? dates.indexOf(today) : -1,
    cls = [
      t.mine ? 'mine' : 'theirs',
      t.from === dates[0] ? 'starts' : '',
      t.to === dates.at(-1) ? 'ends' : '',
      t.kind,
    ].join(' ');
  return `<span class="cl-road ${cls}" aria-hidden="true" style="--c:${col + 1};--n:${dates.length};--lane:${lane + 2}${t.mine ? '' : `;--who:${esc(t.who[0]?.color || '')}`}">${legs
    .map(
      (l, i) =>
        `<span class="cl-leg${l.n === 1 ? ' one' : ''}" style="flex-grow:${l.n}">${!t.mine && !i && t.from === dates[0] && t.who[0] ? clFace(t.who[0], 'tiny') : ''}<b>${esc(l.city ? shortName(C[l.city]) : t.title)}</b><i></i></span>`,
    )
    .join(
      '',
    )}${now >= 0 ? `<span class="cl-car" style="--at:${(now + 0.5) / dates.length}">${icon('car')}</span>` : ''}</span>`;
}
// The picture on a day: your own photo, else the day's first place. A quiet day has none, except
// the day a city begins.
function clPicHtml(t, d) {
  const x = t.by.get(d);
  if (!x) return '';
  if (x.pics.length) return clShot(x.pics[0]);
  const place = x.stops.find((s) => P[s] && PHOTO[s]);
  if (place) return photoTag(place, '', true, true);
  const before = t.by.get(tpShift(d, -1));
  if (d === t.from && t.shot) return clShot(t.shot);
  return x.city && x.city !== before?.city && PHOTO[x.city] ? photoTag(x.city, '', true, true) : '';
}
const clShot = (p) =>
  `<img class="tl-photo photo" data-tlp="${esc(p.id)}"${p.trip ? ` data-trip="${esc(p.trip)}"` : ''} alt="" decoding="async">`;
function clDayHtml(d, i, trips, today) {
  const on = trips.filter((t) => t.by.has(d)),
    pic = on.map((t) => clPicHtml(t, d)).find(Boolean) || '',
    sel = clSel && d >= clSel.a && d <= clSel.b,
    words = [
      clDay(d, { weekday: 'long', day: 'numeric', month: 'long' }),
      d === today ? 'today' : '',
      ...on.map((t) => {
        const c = t.by.get(d).city;
        return `${t.mine ? '' : t.who.map((w) => w.name).join(', ') + ' in '}${c ? C[c].name : t.title}`;
      }),
    ].filter(Boolean);
  return `<button class="cl-day${d === today ? ' today' : ''}${d < today ? ' gone' : ''}${on.length ? ' trip' : ''}${pic ? ' pic' : ''}${sel ? ' sel' : ''}" style="--c:${i + 1}" data-action="cl-day" data-id="${d}" tabindex="${d === clFocusDay(today) ? 0 : -1}" aria-label="${esc(words.join(', '))}"${on.length ? '' : ` aria-pressed="${Boolean(sel)}"`}><span class="cl-num">${Number(d.slice(8))}</span>${pic ? `<span class="cl-snap" aria-hidden="true">${pic}</span>` : ''}</button>`;
}
// One day of the month takes the Tab key; the arrow keys move from there.
function clFocusDay(today) {
  const key = `${clAt.y}-${clPad(clAt.m)}`;
  return today.startsWith(key) ? today : key + '-01';
}
// Quick ways to the next trip, the last one and today, when they are on another page.
function clJumpHtml(g, a, b) {
  const today = tlToday(),
    mine = clWho.me ? g.mine : [],
    next = mine.filter((t) => t.from > today).sort((p, q) => p.from.localeCompare(q.from))[0],
    last = mine.filter((t) => t.to < today).sort((p, q) => q.to.localeCompare(p.to))[0],
    to = [
      a <= today && today <= b ? null : [today, 'Today'],
      next && !clIn(next, a, b) ? [next.from, `Next: ${clShort(next)}`] : null,
      last && !clIn(last, a, b) ? [last.from, `Last: ${clShort(last)}`] : null,
    ].filter(Boolean);
  return to.length
    ? `<div class="cl-jumps">${to.map(([d, l]) => `<button class="cl-jump" data-action="cl-to" data-id="${d}">${esc(l)}</button>`).join('')}</div>`
    : '';
}
const clShort = (t) => (t.cities.length ? shortName(C[t.cities[0]]) : t.title);
// A trip's ticket under the month: its picture, its days, and on the stub the days to go, or the
// stamp it left.
function clTicketHtml(t) {
  const today = tlToday(),
    city = t.cities[0],
    pic = t.shot ? clShot(t.shot) : clCover(t),
    n = tpDays(today, t.from);
  let stub;
  if (t.kind === 'plan')
    stub =
      n > 0
        ? `<b>${n}</b><em>${n === 1 ? 'day' : 'days'}</em>`
        : `<b>${icon('check')}</b><em>today</em>`;
  else if (t.kind === 'log')
    stub = `<b>${tpDays(t.from, today) + 1}</b><em>of ${tpDays(t.from, t.to) + 1}</em>`;
  else stub = city && !t.bare ? stStamp(C[city], clStampDay(t), 0) : `<b>${icon('calendar')}</b>`;
  const faces = t.who.length
      ? `<span class="soc-faces cl-faces">${t.who
          .slice(0, 5)
          .map((w) => clFace(w, 'tiny'))
          .join('')}</span>`
      : '',
    names = t.mine ? '' : listNames(t.who.map((w) => w.name)),
    body = `${pic || `<i>${icon('route')}</i>`}<span class="hn-tk-body"><strong>${esc(t.title)}</strong><small>${esc(t.label || tpRange(t.from, t.to))}${t.word ? ` · ${esc(t.word)}` : ''}</small>${faces ? `<small class="cl-with">${faces}<span${names ? '' : ' class="sr-only"'}>${esc(names || 'with ' + listNames(t.who.map((w) => w.name)))}</span></small>` : ''}</span><span class="hn-stub${t.kind === 'story' ? ' cl-stamped' : ''}">${stub}</span>`;
  return t.hand
    ? `<button class="hn-ticket cl-ticket" data-action="cl-hand" data-id="${esc(t.hand)}">${body}</button>`
    : `<a class="hn-ticket cl-ticket" href="${esc(t.href)}">${body}</a>`;
}
const clStampDay = (t) => t.short || clDay(t.from, { month: 'short', year: 'numeric' });
function clCover(t) {
  for (const x of t.list) if (x.pics.length) return clShot(x.pics[0]);
  const spec =
    t.mine === false || !t.mine
      ? null
      : t.src
        ? poOf(t.src)
        : poSpec({ key: t.key, cities: clStays(t), from: t.from, who: [poMe()] });
  const place = t.kind === 'story' ? t.list.flatMap((x) => x.stops).find((s) => PHOTO[s]) : '',
    id = place || t.cities[0];
  return poTag(spec, 'small', id && PHOTO[id] ? photoTag(id, '', true, true) : '', false);
}
// The cities of a trip with their days, in order.
const clStays = (t) =>
  t.cities.map((id) => ({ id, days: t.list.filter((x) => x.city === id).length }));
function clSomeHtml(some) {
  if (!some.length) return '';
  return `<section class="cl-some"><h3>Some time this month</h3><div>${some
    .map(
      (x) =>
        `<a class="cl-someone" href="#/city/${x.city}">${photoTag(x.city, '', true, true)}<span>${clFace(x.who, 'tiny')}<strong>${esc(x.who.name)}</strong></span><small>${esc(C[x.city].name)}</small></a>`,
    )
    .join('')}</div></section>`;
}
// A month with nothing on it: somewhere that is at its best then, one you saved from if there is
// one. It changes with the month and the year, not each time you look.
function clIdea(m) {
  const mine = [...new Set(S.saved.map((id) => P[id]?.cityId).filter(validCity))]
      .map((id) => C[id])
      .filter((c) => bestIn(c, m)),
    pool = mine.length
      ? mine
      : CITIES.filter((c) => bestIn(c, m) && cityRanking(c, 'tourism'))
          .sort((a, b) => cityRanking(a, 'tourism').rank - cityRanking(b, 'tourism').rank)
          .slice(0, 12);
  return pool[(clAt.y * 5 + m) % (pool.length || 1)] || null;
}
function clIdeaHtml(c, m, past) {
  return `<div class="cl-idea"><a href="#/city/${c.id}">${photoTag(c.id, '', true, true)}<span><strong>${esc(c.name)}</strong><small>At its best in ${MONTHS_LONG[m - 1]}</small></span></a><p>${icon('hand')}<span>${past ? 'Away this month? Tap the first and last day.' : 'Tap two days to start a trip.'}</span></p>${past ? ptAddBtn('Or just say when', 'small ghost') : ''}</div>`;
}

// ---------------------------------------------------------------- a year
function clYearHtml(g) {
  const y = clAt.y,
    today = tlToday(),
    trips = g.trips.filter((t) => clIn(t, y + '-01-01', y + '-12-31')),
    loose = g.loose.filter((t) => t.from.startsWith(y + '-')),
    mine = [
      ...trips.filter((t) => t.mine && t.kind === 'story' && !t.bare && t.cities.length),
      ...loose,
    ];
  const months = MONTHS_LONG.map((name, i) => {
    const m = i + 1,
      a = clIso(y, m, 1),
      len = clLen(y, m),
      b = clIso(y, m, len),
      here = trips.filter((t) => clIn(t, a, b)),
      some = g.some.filter((x) => x.month === a.slice(0, 7)),
      month = loose.filter((t) => t.rough === 'month' && t.from === a),
      lead = (clWeekday(a) - clFirst + 7) % 7;
    let dots = '';
    for (let d = 1; d <= len; d++) {
      const iso = clIso(y, m, d),
        t = here.find((x) => iso >= x.from && iso <= x.to);
      dots += `<i${d === 1 ? ` style="--c:${lead + 1}${t && !t.mine ? `;--who:${esc(t.who[0]?.color || '')}` : ''}"` : t && !t.mine ? ` style="--who:${esc(t.who[0]?.color || '')}"` : ''} class="${t ? (t.mine ? 'mine' : 'theirs') : ''}${iso === today ? ' today' : ''}"></i>`;
    }
    const c = clCover(here[0] || month[0] || { list: [], cities: [] }),
      words = [
        ...[...here, ...month].map((t) => t.title),
        ...some.map((x) => `${x.who.name}, ${C[x.city].name}`),
      ];
    return `<button class="cl-mini${here.length + month.length ? ' has' : ''}" data-action="cl-to" data-id="${a}" aria-label="${esc([`${name} ${y}`, ...words].join(', '))}"><span class="cl-mini-h"><strong>${name.slice(0, 3)}</strong>${
      c ||
      some
        .map((x) => clFace(x.who, 'tiny'))
        .slice(0, 2)
        .join('')
    }</span><span class="cl-dots" aria-hidden="true">${dots}</span></button>`;
  }).join('');
  const stamps = mine
    .sort((a, b) => a.from.localeCompare(b.from))
    .flatMap((t) => t.cities.map((c) => [c, t]))
    .slice(0, 24);
  return `<div class="cl-leafbox">${clHeadHtml(y)}<div class="cl-stack"><section class="cl-leaf cl-year" aria-label="${y}">${months}</section></div></div>${
    stamps.length
      ? `<section class="cl-stamps"><h3>Your ${y} in stamps</h3><div class="st-stamps">${stamps
          .map(([c, t], i) =>
            t.hand
              ? `<button data-action="cl-hand" data-id="${esc(t.hand)}">${stStamp(C[c], clStampDay(t), i)}</button>`
              : `<a href="${esc(t.href)}">${stStamp(C[c], clStampDay(t), i)}</a>`,
          )
          .join('')}</div></section>`
      : ''
  }${String(y) <= today.slice(0, 4) ? `<div class="pt-more">${ptAddBtn('Add trips you took', 'small ghost')}</div>` : ''}`;
}

// ---------------------------------------------------------------- a day of a trip
function clDaySheet(d) {
  const on = clNow.filter((t) => t.by.has(d));
  if (!on.length) return;
  const today = tlToday();
  const part = (t) => {
    const x = t.by.get(d),
      n = tpDays(t.from, d) + 1,
      c = C[x.city],
      stops = [...new Set(x.stops)].slice(0, 8),
      run = t.src?.run && x.pics.length + x.stops.length && d <= today,
      link = t.hand
        ? `<button class="btn small ghost" data-action="cl-hand" data-id="${esc(t.hand)}">${icon('pencil')} Change</button>`
        : !t.mine
          ? `<a class="btn small" href="${esc(t.href)}">${icon('route')} See the story</a>`
          : t.src?.plan === '#/trip' && d >= today
            ? `<button class="btn small" data-action="cl-plan-day" data-id="${n}">${icon('calendar')} Open the day</button>`
            : run && !t.id
              ? `<a class="btn small" href="#/log/${d}">${icon('pin')} Open the day</a>`
              : `<a class="btn small" href="${esc(t.href)}">${icon('route')} Open the trip</a>`;
    return `<section class="cl-dpart"><header>${t.mine ? '' : clFace(t.who[0])}<span><strong>${t.mine ? '' : `${esc(t.who[0].name)} · `}${esc(c ? c.name : t.title)}</strong><small>Day ${n} of ${t.list.length}</small></span></header>${
      x.pics.length ? `<div class="cl-shots">${x.pics.slice(0, 6).map(clShot).join('')}</div>` : ''
    }${
      stops.length
        ? `<ul class="cl-stops">${stops
            .map((s) =>
              P[s]
                ? `<li><button data-action="place" data-id="${esc(s)}">${photoTag(s, '', true, true)}<span>${esc(P[s].name)}</span></button></li>`
                : `<li><span class="cl-plain">${icon('pin')}<span>${esc(s)}</span></span></li>`,
            )
            .join('')}</ul>`
        : t.mine && !t.hand && d >= today
          ? '<p class="muted">A free day.</p>'
          : c && !x.pics.length
            ? `<a class="cl-citypic" href="#/city/${c.id}">${photoTag(c.id)}</a>`
            : ''
    }<div class="actions">${link}</div></section>`;
  };
  const title = clDay(d, { weekday: 'long', day: 'numeric', month: 'long' });
  showModal(
    `<div class="modalcontent cl-sheet"><h2 id="modal-heading">${esc(title)}</h2>${on.map(part).join('')}</div>`,
    'A day',
  );
  tlpFill($('.cl-sheet'));
}

// ---------------------------------------------------------------- picking free days
function clTap(d) {
  if (clNow.some((t) => t.by.has(d))) return clDaySheet(d);
  if (!clSel || clSel.a !== clSel.b) clSel = { a: d, b: d };
  else if (clSel.a === d) clSel = null;
  else clSel = d < clSel.a ? { a: d, b: clSel.a } : { a: clSel.a, b: d };
  // Only the days change, so the page stays as it is under the finger.
  $$('.cl-leaf:not(.cl-ghost) .cl-day').forEach((b) => {
    const on = Boolean(clSel && b.dataset.id >= clSel.a && b.dataset.id <= clSel.b);
    b.classList.toggle('sel', on);
    if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(on));
  });
  navigator.vibrate?.(8);
  clBar();
}
const clPastSel = () => clSel.b < tlToday();
function clBar() {
  const el = $('#cl-bar');
  if (!el) return;
  if (!clSel) return void (el.innerHTML = '');
  const n = tpDays(clSel.a, clSel.b) + 1;
  el.innerHTML = `<div class="cl-pickbar"><span><strong>${esc(n > 1 ? `${clDay(clSel.a)} to ${clDay(clSel.b)}` : clDay(clSel.a, { weekday: 'short', day: 'numeric', month: 'short' }))}</strong><small>${n > 1 ? `${n} days` : 'Now tap the last day'}</small></span><button class="btn small" data-action="cl-start">${clPastSel() ? 'I was away' : 'Plan a trip'}</button><button class="iconbtn" data-action="cl-clear" aria-label="Clear the days">${icon('close')}</button></div>`;
}
// Where to, or where were you. Tap the cities in order.
function clStart() {
  if (!clSel) return;
  const past = clPastSel(),
    a = !past && clSel.a < tlToday() ? tlToday() : clSel.a,
    plan = tpOfPlan();
  clPick = { a, b: clSel.b, past, ids: [] };
  // With a plan open, these days may be for that one: offer to move it before starting another.
  if (!past && plan && plan.now !== 'story') return clMoveSheet(plan);
  clPickSheet();
}
function clMoveSheet(plan) {
  showModal(
    `<div class="modalcontent cl-sheet"><h2 id="modal-heading">From ${esc(clDay(clPick.a, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2><button class="cl-choice" data-action="cl-move">${photoTag(S.trip[0], '', true, true)}<span><strong>${plan.from ? 'Move' : 'Start'} ${esc(clNames(S.trip))}</strong><small>${totalDays() + transferDays()} days${plan.id ? ' · for everyone on the trip' : ''}</small></span>${icon('arrow')}</button><button class="cl-choice" data-action="cl-fresh"><i>${icon('plus')}</i><span><strong>Somewhere new</strong><small>${esc(clNames(S.trip))} waits in Your trips</small></span>${icon('arrow')}</button></div>`,
    'Start here',
  );
}
function clPickSheet() {
  const { a, b, past } = clPick;
  showModal(
    `<div class="modalcontent cl-sheet cl-pick"><h2 id="modal-heading">${past ? 'Where were you?' : 'Where to?'}</h2><p class="cl-span">${icon('calendar')}${esc(tpRange(a, b))}</p><label class="sr-only" for="cl-q">Find a city</label><input id="cl-q" type="search" placeholder="Find a city" autocomplete="off"><div id="cl-chosen" aria-live="polite"></div><div id="cl-found" class="cl-found"></div></div>`,
    past ? 'A trip you took' : 'A new trip',
  );
  clPickDraw();
}
function clPickDraw() {
  if (!clPick || !$('#cl-found')) return;
  const q = $('#cl-q').value,
    m = Number(clPick.a.slice(5, 7)),
    saved = new Set(S.saved.map((id) => P[id]?.cityId)),
    // Coming up, the cities at their best then lead, those you saved from first.
    order = pickOrder(),
    base = clPick.past
      ? order
      : [...order].sort((x, y) => bestIn(y, m) - bestIn(x, m) || saved.has(y.id) - saved.has(x.id)),
    found = q.trim() ? forgive(order, q, 'pick', pickCityNames, pickCityMore) : base,
    list = found.slice(0, 12);
  $('#cl-found').innerHTML = list.length
    ? list
        .map((c) => {
          const on = clPick.ids.indexOf(c.id);
          return `<button class="cl-city${on >= 0 ? ' on' : ''}" data-action="cl-city" data-id="${c.id}" aria-pressed="${on >= 0}">${photoTag(c.id, '', true, true)}<span><strong>${esc(c.name)}</strong><small>${esc(c.country)}</small></span>${on >= 0 ? `<b>${on + 1}</b>` : ''}</button>`;
        })
        .join('')
    : '<p class="muted">Not in the guide yet.</p>';
  $('#cl-chosen').innerHTML = clPick.ids.length
    ? `<button class="btn cl-save" data-action="cl-save">${clPick.past ? 'Stamp' : 'Plan'} ${esc(clNames(clPick.ids))}</button>`
    : '';
}
function clSave() {
  const { a, b, past, ids } = clPick,
    span = tpDays(a, b) + 1;
  if (!ids.length) return;
  clPick = null;
  clSel = null;
  if (past) {
    ptPut({ ids, when: { from: a, to: b, rough: '' } });
    persist();
    closeModal();
    clWho.me = true;
    clSaveWho();
    clDraw();
    mvBigStamp(C[ids[0]], clDay(a, { month: 'short', year: 'numeric' }), clNames(ids));
    return;
  }
  const // A day is kept free for each move between cities; the rest are shared out.
    free = Math.max(ids.length, span - (ids.length - 1)),
    days = {};
  ids.forEach((id, i) => {
    const n = Math.floor(((i + 1) * free) / ids.length) - Math.floor((i * free) / ids.length);
    days[id] = Math.min(21, Math.max(1, n));
  });
  closeModal();
  asStart({ trip: [...ids], days, startDate: a }, `${clNames(ids)}, from ${clDay(a)}.`);
}
function clMove() {
  const was = S.startDate,
    from = clPick.a;
  S.startDate = from;
  persist();
  clPick = null;
  clSel = null;
  closeModal();
  clDraw();
  toast(`${clNames(S.trip)} starts ${clDay(from)}.`, {
    label: 'Undo',
    run() {
      S.startDate = was;
      persist();
      clAgain();
    },
  });
}
function clHandOff(id) {
  const was = S.past;
  S.past = S.past.filter((p) => p.id !== id);
  persist();
  closeModal();
  clAgain();
  toast('Taken off the calendar.', {
    label: 'Undo',
    run() {
      S.past = was;
      persist();
      clAgain();
    },
  });
}

// ---------------------------------------------------------------- taps, keys, swipes
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="cl-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'cl-day') clTap(id);
  else if (a === 'cl-step') {
    clStep(Number(id));
    $(`[data-action="cl-step"][data-id="${id}"]`)?.focus({ preventScroll: true });
  } else if (a === 'cl-mode') clGo(clAt.y, clAt.m, id === 'year', id === 'all');
  else if (a === 'cl-to') {
    clGo(Number(id.slice(0, 4)), Number(id.slice(5, 7)));
    if (window.scrollY > 200) window.scrollTo({ top: 0, behavior: 'instant' });
  } else if (a === 'cl-me' || a === 'cl-friends' || a === 'cl-one') {
    if (a === 'cl-me') clWho.me = !clWho.me;
    else if (a === 'cl-friends') clWho.friends = !clWho.friends;
    else
      clWho.off = clWho.off.includes(id) ? clWho.off.filter((x) => x !== id) : [...clWho.off, id];
    clSaveWho();
    clDraw();
    $$(`[data-action="${a}"]`)
      .find((x) => x.dataset.id === id)
      ?.focus({ preventScroll: true });
  } else if (a === 'cl-clear') {
    const back = clSel?.a;
    clSel = null;
    clDraw();
    $(`.cl-day[data-id="${back}"]`)?.focus({ preventScroll: true });
  } else if (a === 'cl-start') clStart();
  else if (a === 'cl-move') clMove();
  else if (a === 'cl-fresh') clPickSheet();
  else if (a === 'cl-city') {
    clPick.ids = clPick.ids.includes(id)
      ? clPick.ids.filter((x) => x !== id)
      : [...clPick.ids, id].slice(0, 12);
    clPickDraw();
    $(`.cl-city[data-id="${id}"]`)?.focus({ preventScroll: true });
  } else if (a === 'cl-save') clSave();
  else if (a === 'cl-plan-day') {
    closeModal();
    tripTab = 'plan';
    location.hash = '#/trip';
    // The plan draws first, then opens at that day.
    const go = (n) =>
      $('.trippage details.daycard') || n < 1
        ? rdOpenDay(Number(id))
        : setTimeout(() => go(n - 1), 100);
    setTimeout(() => go(30), 60);
  } else if (a === 'cl-hand') ptSheet(id);
  else if (a === 'cl-hand-off') clHandOff(id);
  else if (a === 'cl-hand-cities') ptOpen(id);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'cl-q') clPickDraw();
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('form.cl-hand');
  if (!f) return;
  e.preventDefault();
  const from = f.elements.from.value,
    to = f.elements.to.value;
  if (!validDate(from) || !validDate(to)) return;
  if (to < from) return toast('The last day is before the first.');
  S.past = S.past.map((p) => (p.id === f.dataset.id ? { ...p, from, to, rough: '' } : p));
  persist();
  closeModal();
  if (clHere() && clAt.all) clDraw();
  else if (clHere()) clGo(Number(from.slice(0, 4)), Number(from.slice(5, 7)));
});
document.addEventListener('keydown', (e) => {
  const b = e.target.closest?.('.cl-day');
  if (!b || e.altKey || e.ctrlKey || e.metaKey) return;
  const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  let to = by ? tpShift(b.dataset.id, by) : '';
  if (e.key === 'PageUp' || e.key === 'PageDown') {
    const k = clAt.y * 12 + clAt.m - 1 + (e.key === 'PageDown' ? 1 : -1),
      y = Math.floor(k / 12),
      m = (k % 12) + 1;
    to = clIso(y, m, Math.min(Number(b.dataset.id.slice(8)), clLen(y, m)));
  }
  if (!to) return;
  e.preventDefault();
  if (to.slice(0, 7) !== b.dataset.id.slice(0, 7))
    clGo(Number(to.slice(0, 4)), Number(to.slice(5, 7)));
  const next = $(`.cl-leaf:not(.cl-ghost) .cl-day[data-id="${to}"]`);
  if (!next) return;
  $$('.cl-day[tabindex="0"]').forEach((x) => (x.tabIndex = -1));
  next.tabIndex = 0;
  next.focus();
});
let clTouch = null;
document.addEventListener(
  'touchstart',
  (e) => {
    clTouch =
      e.touches.length === 1 && e.target.closest?.('.cl-leafbox')
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
        : null;
  },
  { passive: true },
);
document.addEventListener(
  'touchend',
  (e) => {
    if (!clTouch || !clHere()) return;
    const t = e.changedTouches[0],
      dx = t.clientX - clTouch.x,
      dy = t.clientY - clTouch.y;
    clTouch = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) clStep(dx < 0 ? 1 : -1);
  },
  { passive: true },
);
