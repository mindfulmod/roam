// Long walks, day by day: the Camino de Santiago, the Kumano Kodo, Shikoku's 88 temples, the Tour du
// Mont Blanc and Alta Via 1 (#/journey/camino, /kumano, /shikoku, /tmb, /av1). Cousins of Hajj and Umrah (src/journey.js), which draws
// their rows and shares its styles, but a walk has stages, not rites:
//
//   - Each walk is one file of facts, words and sources (data/camino.json, kumano.json,
//     shikoku.json), kept in its city's own file, so a planned trip has it with no signal.
//   - On the trip, the city's first days are the stages: the day's walk leads Next up with what to
//     carry, and stamps are ticked off where the walk has them (two a day, or one a temple).
//   - A walk in a country already on the trip joins it as a side trip. Anywhere else it is a trip
//     of its own.
//   - The page says plainly when the season is wrong for walking.
//   - A walk from hut to hut (`huts`) starts some days into the stay (`gap`), so nobody lands and
//     sets off. Each night has its own bed, and those nights are not priced as a hotel in town.
//
// What you pick and tick is kept on this phone only (tr-camino, tr-kumano, tr-shikoku, tr-tmb, tr-av1).

const CMN_CITIES = {
  camino: 'santiago-de-compostela',
  kumano: 'kumano',
  shikoku: 'tokushima',
  tmb: 'chamonix',
  av1: 'dolomites',
};
const CMN_IDS = Object.keys(CMN_CITIES);
const cmnIds = () => CMN_IDS; // for the last script
const cmnCity = (id) => C[CMN_CITIES[id]];
const cmnData = (id) => cmnCity(id)?.walk || null;
// The town you sleep in before the walk. Where the city here is a whole range, the walk names it.
const cmnTown = (st) => st.d.base || shortName(C[st.city]);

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
      gap: Number.isInteger(a.gap) && a.gap >= 0 && a.gap < 30 ? a.gap : 0,
      // The bed picked for the night after each stage: its name, and whether it is booked.
      beds: map(a.beds, (v) => typeof v?.n === 'string' && v.n.length <= 60),
    };
  cmnMemo[id] = [text, out];
  return out;
}
// Is the open plan for this walk?
const cmnMyWalk = (id) => wkOn(id, cmnAll(id).on);
function cmnState(id) {
  const a = cmnAll(id),
    d = cmnData(id),
    city = CMN_CITIES[id],
    on = cmnMyWalk(id) && S.trip.includes(city),
    wayId = Object.hasOwn(d.ways, a.way) ? a.way : Object.keys(d.ways)[0],
    w = d.ways[wayId],
    // Ways that share stages name them, and `stages` beside them has each once.
    way = { ...w, stages: w.stages.map((s) => d.stages?.[s] || s) },
    gap = on && d.huts ? a.gap : 0,
    // On the trip, the trip's own dates count: they can be moved anywhere in the app.
    from = on ? (S.startDate ? tpShift(tlToday(cityArrivalDate(city)), gap) : '') : a.from;
  return {
    ...a,
    id,
    d,
    gap,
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
  CMN_IDS.filter((id) => cmnMyWalk(id) && cmnData(id) && S.trip.includes(CMN_CITIES[id])).map(
    cmnState,
  );
const cmnDay = (st, i) => st.from && tpShift(st.from, i);
const cmnDone = (st, id, day) =>
  Boolean(st.done[id] || (st.on && day && nuDone(day).includes('walk-' + id)));
// The nights between stages, each with the bed picked for it. A way that ends far from town (`out`)
// sleeps there too, and goes back the next day. A bed is booked for a date (`day`): when the walk moves
// it is not booked any more, and `was` says which night it was for.
const cmnNights = (st) =>
  st.d.huts
    ? st.way.stages.slice(0, st.way.out ? undefined : -1).map((s, i) => {
        const day = cmnDay(st, i),
          b = st.beds[s.id],
          was = b?.ok && day && validDate(b.day) && b.day !== day ? b.day : '',
          bed = b ? { ...b, ok: Boolean(b.ok && !was), was } : null;
        return {
          s,
          i,
          day,
          bed,
          hut: st.d.beds[s.beds].find((h) => h.n === bed?.n),
        };
      })
    : [];
// The beds booked for a date still to come, as one booking for what no longer fits when the trip moves
// (chKept in src/changed.js): { id, city, day: the first night, n }, or null.
function cmnBooked() {
  for (const id of CMN_IDS.filter(cmnMyWalk)) {
    const days = Object.values(cmnAll(id).beds)
      .filter((b) => b.ok && validDate(b.day) && b.day >= tlToday())
      .map((b) => b.day)
      .sort();
    if (days.length) return { id, city: CMN_CITIES[id], day: days[0], n: days.length };
  }
  return null;
}
// Those beds, changed at the huts to `by` days later, or cancelled (null).
function cmnRebook(id, by) {
  const a = cmnAll(id),
    move = (b) =>
      !b.ok || !validDate(b.day)
        ? b
        : by === null
          ? { n: b.n, ok: false }
          : { ...b, day: tpShift(b.day, by) };
  lvSet(
    'tr-' + id,
    JSON.stringify({
      ...a,
      beds: Object.fromEntries(Object.entries(a.beds).map(([k, b]) => [k, move(b)])),
    }),
  );
}
// The stay a walk is in begins `by` days sooner, and the walk keeps its dates.
function cmnSlide(city, by) {
  for (const id of CMN_IDS.filter((x) => CMN_CITIES[x] === city && cmnMyWalk(x))) {
    const a = cmnAll(id);
    lvSet('tr-' + id, JSON.stringify({ ...a, gap: Math.max(0, a.gap + by) }));
  }
}
// The hut nights of a stay in this city, for its price: dinner, bunk and breakfast each, and the
// little that is left to buy on those days.
function cmnHutCost(c, days, people, nights) {
  const st = cmnLive().find((x) => x.city === c.id && x.d.huts),
    n = st ? Math.min(cmnNights(st).length, nights, days) : 0;
  return n
    ? {
        n,
        stay: st.d.huts.bed.map((x) => toUSD(x, c.currency) * people * n),
        daily: st.d.huts.day.map((x) => toUSD(x, c.currency)),
      }
    : null;
}
// The day of the ride back to town, after the last night out: its row in `arrive`.
const cmnBack = (st) => (st.way.out ? st.d.arrive.find((x) => x.id === 'back-' + st.wayId) : null);
// A number never loses its unit to the next line.
const cmnUp = (s) => (s.up ? ` · up\u00a0${s.up.toLocaleString('en-CA')}\u00a0m` : '');
const cmnKm = (n) => `${String(n)} km`;
const cmnHours = (s) => s.hs || `about ${s.h % 1 ? `${Math.floor(s.h)}½` : s.h}\u00a0h`;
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
        way: `${cmnKm(x.km)} · ${cmnHours(x)}${cmnUp(x)}`,
        needs: cmnNeeds(st, x),
        far,
      });
    if (n >= 0 && s && mins < 20 * 60 && !cmnDone(st, s.id, today)) return line(s, false);
    const next = n >= -1 && st.way.stages[n + 1];
    if (next && (mins >= 15 * 60 || (s && cmnDone(st, s.id, today)))) return line(next, true);
    const back = cmnBack(st);
    if (
      back &&
      n === st.way.stages.length - 1 &&
      (mins >= 15 * 60 || (s && cmnDone(st, s.id, today)))
    )
      return {
        id: 'walk-' + back.id,
        rite: `#/journey/${st.id}?step=${back.id}`,
        title: back.t,
        ico: back.ico,
        way: back.s,
        needs: [],
        far: true,
      };
    if (back && n === st.way.stages.length && mins < 20 * 60 && !cmnDone(st, back.id, today))
      return {
        id: 'walk-' + back.id,
        rite: `#/journey/${st.id}?step=${back.id}`,
        title: back.t,
        ico: back.ico,
        way: back.s,
        needs: [],
      };
  }
  return null;
}
// Today's hut-to-hut stage: { st, s, i, bed }, or null in town.
function cmnTrail(date) {
  for (const st of cmnLive().filter((x) => x.d.huts && x.from)) {
    const i = tpDays(st.from, date),
      s = st.way.stages[i];
    if (s)
      return { st, s, i, bed: cmnNights(st)[i]?.bed || null, sleeps: Boolean(cmnNights(st)[i]) };
  }
  return null;
}
// "Not booked yet", or the night it was booked for before the walk moved.
const cmnNot = (bed) => (bed.was ? `Booked for ${chDay(bed.was)}` : 'Not booked yet');
// Today on the trail: tonight's bed, the way out, the cold at the top, and where the signal goes. The
// town's shops, late streets and buses are somebody else's day (rdMoment in src/ready.js).
function cmnTodayHtml(date, h) {
  const t = cmnTrail(date);
  if (!t) return '';
  const { st, s, bed, sleeps } = t,
    // Air cools by about 6.5 degrees for each 1,000 m.
    cold = Math.round(((s.high[1] - C[st.city].height) * 6.5) / 1000),
    row = (ico, b, small) =>
      `<a class="rd-line hi-today" href="#/journey/${st.id}?step=${s.id}">${icon(ico)}<span><b>${esc(b)}</b><small>${esc(small)}</small></span></a>`;
  return `<div class="hi-todaybox">${sleeps ? row('home', bed ? `Tonight: ${bed.n}` : 'No bed picked for tonight', bed ? `${bed.ok ? 'Booked' : cmnNot(bed)}${h < 17 ? ' · be there by 6 pm' : ''}` : h < 12 ? 'Ring a hut before you set off' : 'Ring a hut now') : ''}${h < 17 ? row('route', 'Tired, or a storm coming?', 'Turn back early. See the ways out') : ''}${h < 15 && cold > 4 ? row('thermo', `About ${cold}° colder at the top`, `${s.high[0]}, ${s.high[1].toLocaleString('en-CA')} m`) : ''}${h < 12 && (s.mute || st.d.patchy) ? row('phone', s.mute ? 'Often no phone signal today' : 'Phone signal comes and goes today', 'Send your “I’m OK” before you go') : ''}</div>`;
}
// Where you are, for the message to someone at home (src/safe.js).
function cmnWhere(date) {
  const t = cmnTrail(date);
  return t
    ? [
        `I’m walking ${t.st.d.the}. Today: ${cmnTitle(t.s)}.`,
        t.bed &&
          `Tonight: ${t.bed.n}${t.bed.ok ? '' : ` (${cmnNot(t.bed).replace(/^./, (x) => x.toLowerCase())})`}.`,
        `The day ends here: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.s.q)}`,
      ].filter(Boolean)
    : null;
}
// The free days around a walk from hut to hut. The day you land and the day you fly home hold two
// short things in town, and a day between them what a day can hold; the rest waits for a longer stay.
function cmnAround(c, sights, days, total) {
  const left = [...sights].sort((a, b) => a.priority - b.priority),
    out = new Map(),
    edge = (i) =>
      (i === 0 && c.id === S.trip[0]) || (i === total - 1 && c.id === S.trip.at(-1) && !tripBack());
  for (const i of [...days].sort((a, b) => edge(a) - edge(b))) {
    const [hours, stops] = edge(i) ? [3, 2] : [6, 3],
      day = [];
    for (const p of [...left])
      if (
        day.length < stops &&
        !(edge(i) && (p.duration > 1.5 || hav(c, p) > 3)) &&
        !(p.kind === 'eat' && day.some((x) => x.kind === 'eat')) &&
        plannedHours([...day, p]) <= hours
      ) {
        day.push(p);
        left.splice(left.indexOf(p), 1);
      }
    out.set(
      i,
      day.sort((a, b) => timeRank(a) - timeRank(b)),
    );
  }
  return { out, left };
}
// The city's first days are the walk; its sights share the days after it.
function cmnSchedule(c, sch) {
  const st = cmnLive().find((x) => x.city === c.id);
  if (!st) return null;
  const n = st.way.stages.length,
    back = cmnBack(st),
    // Which free day a day is: some before a walk that starts later (`gap`), the rest after it.
    end = st.gap + n + (back ? 1 : 0),
    nth = (i) => (i < st.gap ? i : i - (end - st.gap)),
    free = Math.max(0, sch.bins.length - (end - st.gap)),
    // A day someone set by hand keeps its stops.
    kept = new Set(sch.bins.filter((b) => b.agreed).flatMap((b) => b.items.map((p) => p.id))),
    sights = sch.bins
      .flatMap((b) => b.items)
      .filter((p) => !kept.has(p.id) && !st.d.skip?.includes(p.id)),
    per = Math.ceil(sights.length / (free || 1)),
    around =
      st.d.huts &&
      cmnAround(
        c,
        sights,
        sch.bins.map((_, i) => i).filter((i) => !sch.bins[i].agreed && (i < st.gap || i >= end)),
        sch.bins.length,
      );
  return {
    ...sch,
    unplaced: around
      ? [...new Set([...sch.unplaced, ...around.left])]
      : free
        ? sch.unplaced
        : [...sch.unplaced, ...sights],
    bins: sch.bins.map((bin, i) => {
      if (back && i === end - 1) {
        const href = `#/journey/${st.id}?step=${back.id}`;
        if (bin.agreed) return bin;
        return {
          items: [],
          hours: 4,
          excursion: true,
          label: back.t,
          note: '',
          rite: back.t,
          sub: back.s,
          href,
        };
      }
      const s = st.way.stages[i - st.gap];
      if (s) {
        const label = `${st.d.tag}: ${cmnTitle(s)}`;
        if (bin.agreed) return { ...bin, label };
        const bed = cmnNights(st)[i - st.gap],
          sub = `${cmnKm(s.km)} · ${cmnHours(s)}${cmnUp(s)}${bed ? ` · ${bed.bed ? `bed: ${bed.bed.n}` : 'no bed yet'}` : ''}`,
          href = `#/journey/${st.id}?step=${s.id}`;
        return {
          items: [],
          hours: s.h,
          excursion: true,
          label,
          note: '',
          rite: label,
          sub,
          href,
          trail: Boolean(st.d.huts),
        };
      }
      if (bin.agreed) return bin;
      const items = around ? around.out.get(i) : sights.slice(nth(i) * per, (nth(i) + 1) * per);
      const hours = plannedHours(items);
      return { ...bin, items, hours, extras: [], label: '', note: '', excursion: false };
    }),
  };
}
const cmnFits = (st) =>
  (S.days[st.city] || C[st.city].days) >= st.gap + st.way.stages.length + (cmnBack(st) ? 1 : 0);
// Ready to go: a row for each walk on the trip.
const cmnReadyRows = () =>
  cmnLive().map((st) => {
    const list = cmnBefore(st),
      left = list.filter((x) => !st.tick[x.id]),
      late = left.find((x) => x.late),
      first = late || left[0],
      fits = cmnFits(st),
      nights = cmnNights(st),
      none = nights.filter((x) => !x.bed?.ok).length,
      moved = nights.filter((x) => x.bed?.was).length;
    return {
      id: 'walk-' + st.id,
      ico: 'walk',
      title: `${st.d.short}: before you walk`,
      short: !fits
        ? `${cmnTown(st)} needs more days for this walk`
        : none && none < nights.length
          ? `${none} night${none > 1 ? 's' : ''} still without a bed`
          : first
            ? `Next: ${first.t}${first.when ? ` · ${first.when}` : ''}`
            : 'All ticked',
      due: 200,
      warn: !fits || Boolean(late || moved),
      auto: fits && !left.length,
      more: `<p>${left.length ? `${left.length} of ${list.length} still to do.` : 'Everything is ticked.'}</p><a class="btn light small" href="#/journey/${st.id}">${icon('walk')} Open the plan</a>`,
    };
  });
// What belongs to the way picked, where a walk's ways differ.
const cmnMine = (st, list) => list.filter((x) => !x.way || x.way.includes(st.wayId));
function cmnBefore(st) {
  const nights = cmnNights(st),
    // Every night booked: nothing left to say about beds.
    slept = nights.length > 0 && nights.every((x) => x.bed?.ok),
    list = cmnMine(st, st.d.before).filter((x) => !(slept && x.id === 'beds'));
  return jnDated(
    // `opens` is a day bookings start, not a day to be done by.
    list.map((x) =>
      x.opens ? [{ ...x, date: 1 }, x.opens] : [x, st.from && tpShift(st.from, -x.by)],
    ),
    st.from,
    // A date that has gone helps nobody.
  ).map((x) => (x.late ? { ...x, when: 'as soon as you can' } : x));
}
