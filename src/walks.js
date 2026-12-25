// Pilgrim walks, day by day: the Camino de Santiago, the Kumano Kodo and Shikoku's 88 temples
// (#/journey/camino, /kumano, /shikoku). Cousins of Hajj and Umrah (src/journey.js), which draws
// their rows and shares its styles, but a walk has stages, not rites:
//
//   - Each walk is one file of facts, words and sources (data/camino.json, kumano.json,
//     shikoku.json), kept in its city's own file, so a planned trip has it with no signal.
//   - On the trip, the city's first days are the stages: the day's walk leads Next up with what to
//     carry, and stamps are ticked off where the walk has them (two a day, or one a temple).
//   - A walk in a country already on the trip joins it as a side trip. Anywhere else it is a trip
//     of its own.
//   - The page says plainly when the season is wrong for walking.
//
// What you pick and tick is kept on this phone only (tr-camino, tr-kumano, tr-shikoku).

const CMN_CITIES = {
  camino: 'santiago-de-compostela',
  kumano: 'kumano',
  shikoku: 'tokushima',
};
const CMN_IDS = Object.keys(CMN_CITIES);
const cmnCity = (id) => C[CMN_CITIES[id]];
const cmnData = (id) => cmnCity(id)?.walk || null;
// The walk whose page is open.
const cmnHere = () => location.hash.split(/[/?]/)[2];

const cmnMemo = {};
function cmnAll(id) {
  const text = lvGet('tr-' + id),
    memo = cmnMemo[id];
  if (memo && memo[0] === text) return memo[1];
  let a = null;
  try {
    a = JSON.parse(text || '{}');
  } catch {}
  if (!a || typeof a !== 'object') a = {};
  const map = (o, ok) =>
      Object.fromEntries(
        Object.entries(o && typeof o === 'object' ? o : {}).filter(
          ([k, v]) => /^[a-z0-9-]{1,30}$/.test(k) && ok(v),
        ),
      ),
    yes = (v) => v === true,
    out = {
      on: a.on === true,
      way: typeof a.way === 'string' ? a.way : '',
      from: validDate(a.from) ? a.from : '',
      done: map(a.done, yes),
      stamps: map(a.stamps, (v) => Number.isInteger(v) && v > 0 && v < 20),
      tick: map(a.tick, yes),
      pack: map(a.pack, yes),
    };
  cmnMemo[id] = [text, out];
  return out;
}
const cmnSave = (id, x) => lvSet('tr-' + id, JSON.stringify({ ...cmnAll(id), ...x }));
function cmnState(id) {
  const a = cmnAll(id),
    d = cmnData(id),
    city = CMN_CITIES[id],
    on = a.on && S.trip.includes(city),
    wayId = Object.hasOwn(d.ways, a.way) ? a.way : Object.keys(d.ways)[0],
    way = d.ways[wayId],
    // On the trip, the trip's own dates count: they can be moved anywhere in the app.
    from = on ? (S.startDate ? tlToday(cityArrivalDate(city)) : '') : a.from;
  return {
    ...a,
    id,
    d,
    city,
    wayId,
    way,
    on,
    from,
    end: from && tpShift(from, way.stages.length - 1),
  };
}
// The walks on the trip. More than one can be: Japan has two.
const cmnLive = () =>
  CMN_IDS.filter((id) => cmnAll(id).on && cmnData(id) && S.trip.includes(CMN_CITIES[id])).map(
    cmnState,
  );
const cmnDay = (st, i) => st.from && tpShift(st.from, i);
const cmnDone = (st, id, day) =>
  Boolean(st.done[id] || (st.on && day && nuDone(day).includes('walk-' + id)));
const cmnKm = (n) => `${String(n)} km`;
const cmnHours = (s) => s.hs || `about ${s.h % 1 ? `${Math.floor(s.h)}½` : s.h} h`;
const cmnTitle = (s) => `${s.a} to ${s.b}`;

// ---------------------------------------------------------------- the trip
const cmnNeeds = (st, s) =>
  [...st.d.day, ...(s.bring || [])].map((k) => ({
    id: 'ck-' + k,
    ico: st.d.kit[k][0],
    t: st.d.kit[k][1],
  }));
const cmnShop = (id) =>
  (id.startsWith('ck-') &&
    cmnLive()
      .map((st) => st.d.kit[id.slice(3)]?.[2])
      .find(Boolean)) ||
  crcShop(id);
// Today's walk for Next up; once it is done, or in the evening, tomorrow's.
function cmnNext(today, mins) {
  for (const st of cmnLive()) {
    if (!st.from) continue;
    const n = tpDays(st.from, today),
      s = st.way.stages[n],
      line = (x, far) => ({
        id: 'walk-' + x.id,
        rite: `#/journey/${st.id}?step=${x.id}`,
        title: cmnTitle(x),
        ico: 'walk',
        way: `${far ? 'Tomorrow · ' : ''}${cmnKm(x.km)} · ${cmnHours(x)}`,
        needs: cmnNeeds(st, x),
        far,
      });
    if (n >= 0 && s && mins < 20 * 60 && !cmnDone(st, s.id, today)) return line(s, false);
    const next = n >= -1 && st.way.stages[n + 1];
    if (next && (mins >= 15 * 60 || (s && cmnDone(st, s.id, today)))) return line(next, true);
  }
  return null;
}
// The city's first days are the walk; its sights share the days after it.
function cmnSchedule(c, sch) {
  const st = cmnLive().find((x) => x.city === c.id);
  if (!st) return null;
  const n = st.way.stages.length,
    free = Math.max(0, sch.bins.length - n),
    // A day someone set by hand keeps its stops.
    kept = new Set(sch.bins.filter((b) => b.agreed).flatMap((b) => b.items.map((p) => p.id))),
    sights = sch.bins
      .flatMap((b) => b.items)
      .filter((p) => !kept.has(p.id) && !st.d.skip?.includes(p.id)),
    per = Math.ceil(sights.length / (free || 1));
  return {
    ...sch,
    unplaced: free ? sch.unplaced : [...sch.unplaced, ...sights],
    bins: sch.bins.map((bin, i) => {
      const s = st.way.stages[i];
      if (s) {
        const label = `${st.d.tag}: ${cmnTitle(s)}`;
        if (bin.agreed) return { ...bin, label };
        const sub = `${cmnKm(s.km)} · ${cmnHours(s)}`,
          href = `#/journey/${st.id}?step=${s.id}`;
        return { items: [], hours: s.h, excursion: true, label, note: '', rite: label, sub, href };
      }
      if (bin.agreed) return bin;
      const items = sights.slice((i - n) * per, (i - n + 1) * per);
      const hours = plannedHours(items);
      return { ...bin, items, hours, extras: [], label: '', note: '', excursion: false };
    }),
  };
}
const cmnFits = (st) => (S.days[st.city] || C[st.city].days) >= st.way.stages.length;
// Ready to go: a row for each walk on the trip.
const cmnReadyRows = () =>
  cmnLive().map((st) => {
    const list = cmnBefore(st),
      left = list.filter((x) => !st.tick[x.id]),
      late = left.find((x) => x.late),
      first = late || left[0],
      fits = cmnFits(st);
    return {
      id: 'walk-' + st.id,
      ico: 'walk',
      title: `${st.d.short}: before you walk`,
      short: !fits
        ? `${C[st.city].name} needs more days for this walk`
        : first
          ? `Next: ${first.t}${first.when ? ` · ${first.when}` : ''}`
          : 'All ticked',
      due: 200,
      warn: !fits || Boolean(late),
      auto: fits && !left.length,
      more: `<p>${left.length ? `${left.length} of ${list.length} still to do.` : 'Everything is ticked.'}</p><a class="btn light small" href="#/journey/${st.id}">${icon('walk')} Open the plan</a>`,
    };
  });
const cmnBefore = (st) =>
  jnDated(
    st.d.before.map((x) => [x, st.from && tpShift(st.from, -x.by)]),
    st.from,
  );
