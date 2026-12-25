// The trips behind the calendar, and what else shows them: "a year ago" on home, a city's own trips,
// older trips put on by hand (src/pasttrips.js). The calendar's page is src/calendar.js, which
// comes later (scripts/app-files.mjs), so nothing here may lean on what it draws with.
const CL_PAST_MAX = 200;
const clPad = (n) => String(n).padStart(2, '0');
const clIso = (y, m, d) => `${y}-${clPad(m)}-${clPad(d)}`;
const clWeekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const clLen = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const clDay = (iso, opts = { day: 'numeric', month: 'short' }) => stDate(iso, opts);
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
const clMoveYear = (iso, n) => `${Number(iso.slice(0, 4)) + n}${iso.slice(4)}`;
const clHere = () => location.hash.startsWith('#/calendar') && Boolean($('.cl-page'));
const clAgain = () => {
  if (clHere()) clDraw();
  // An open passport takes the new stamp (src/passport.js).
  else document.dispatchEvent(new Event('trips-changed'));
};
const clShot = (p) =>
  `<img class="tl-photo photo" data-tlp="${esc(p.id)}"${p.trip ? ` data-trip="${esc(p.trip)}"` : ''} alt="" decoding="async">`;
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
