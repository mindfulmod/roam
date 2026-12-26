// In the Buddha's footsteps (#/journey/buddha): the four holy places of Buddhism, in India and
// Nepal. A cousin of Hajj (src/journey.js) and of the walks (src/walks.js), which draw its rows, but
// here each stage is a place in a different city, so the plan is a whole route:
//
//   - Three ways to go. The first visits India before Nepal, because India's e-Visa lets you out by
//     land at Sunauli but not in. The way that starts in Nepal says so before anything is planned.
//   - On the trip, each city's first day opens with its holy place, and Next up leads with it.
//   - Facts, words and sources sit in data/buddha.json, in Bodh Gaya's own file, so a planned trip
//     has them with no signal.
//
// What you pick and tick is kept on this phone only (tr-buddha).

const CRC_KEY = 'tr-buddha';
const CRC_CITY = 'bodh-gaya';
const crcData = () => C[CRC_CITY]?.circuit || null;

let crcMemo = ['', null];
function crcAll() {
  const text = lvGet(CRC_KEY);
  if (crcMemo[1] && crcMemo[0] === text) return crcMemo[1];
  let a = null;
  try {
    a = JSON.parse(text || '{}');
  } catch {}
  if (!a || typeof a !== 'object') a = {};
  const ticks = (o) =>
      Object.fromEntries(
        Object.entries(o && typeof o === 'object' ? o : {}).filter(
          ([k, v]) => /^[a-zA-Z]{1,20}$/.test(k) && v === true,
        ),
      ),
    out = {
      on: a.on === true,
      way: ['four', 'india', 'life'].includes(a.way) ? a.way : 'four',
      from: validDate(a.from) ? a.from : '',
      done: ticks(a.done),
      tick: ticks(a.tick),
      pack: ticks(a.pack),
    };
  crcMemo = [text, out];
  return out;
}
const crcSave = (x) => lvSet(CRC_KEY, JSON.stringify({ ...crcAll(), ...x }));
function crcState() {
  const a = crcAll(),
    d = crcData(),
    way = d.ways[a.way],
    cities = way.stops.map(([id]) => id),
    on = wkOn('buddha', a.on) && cities.every((id) => S.trip.includes(id)),
    // Off the trip, a day to travel sits between two places, as it does on one.
    starts = {};
  let day = a.from;
  for (const [id, n] of way.stops) {
    starts[id] = on ? (S.startDate ? tlToday(cityArrivalDate(id)) : '') : day;
    day = day && tpShift(day, n + 1);
  }
  const first = starts[cities[0]],
    last = way.stops.at(-1),
    end = starts[last[0]] && tpShift(starts[last[0]], (on ? crcStay(last[0]) : last[1]) - 1);
  return { ...a, d, wayId: a.way, way, cities, on, starts, from: first, end };
}
const crcStay = (id) => S.days[id] || C[id].days;
const crcLive = () => (crcData() && crcState().on ? crcState() : null);
const crcNepal = (st) => st.cities.includes('lumbini');
const crcDone = (st, id) => {
  const s = st.d.stages[id],
    day = st.starts[id];
  return Boolean(st.done[s.id] || (st.on && day && nuDone(day).includes('holy-' + s.id)));
};

// ---------------------------------------------------------------- the trip
const crcNeeds = (st) =>
  st.d.day.map((k) => ({ id: 'cb-' + k, ico: st.d.kit[k][0], t: st.d.kit[k][1] }));
const crcShop = (id) => (id.startsWith('cb-') ? crcData()?.kit[id.slice(3)]?.[2] || '' : '');
// The holy place leads the first day in its city, until it is ticked or evening comes.
function crcNext(today, mins) {
  const st = crcLive(),
    id = st && mins < 17 * 60 && st.cities.find((x) => st.starts[x] === today);
  if (!id || crcDone(st, id)) return null;
  const s = st.d.stages[id];
  return {
    id: 'holy-' + s.id,
    rite: `#/journey/buddha?step=${s.id}`,
    title: s.t,
    ico: s.ico,
    way: s.s,
    go: mapsDirections([P[s.at]], id === 'varanasi' ? 'driving' : 'walking'),
    needs: crcNeeds(st),
  };
}
// Each city's first day opens with its holy place. A day someone set by hand is left alone.
function crcSchedule(c, sch) {
  const st = crcLive();
  if (!st?.cities.includes(c.id) || !sch.bins.length || sch.bins[0].agreed) return null;
  const s = st.d.stages[c.id],
    at = sch.bins.findIndex((b) => b.items.some((p) => p.id === s.at));
  if (at > 0 && sch.bins[at].agreed) return null;
  const without = (l) => l.filter((p) => p.id !== s.at);
  return {
    ...sch,
    unplaced: without(sch.unplaced),
    bins: sch.bins.map((b, i) => {
      if (i && i !== at) return b;
      const items = i ? without(b.items) : [P[s.at], ...without(b.items)];
      return {
        ...b,
        items,
        hours: plannedHours(items),
        ...(i ? {} : { label: s.t, rite: s.t, excursion: false, note: '' }),
      };
    }),
  };
}
const crcBefore = (st) =>
  jnDated(
    st.d.before
      .filter((x) => !x.ways || x.ways.includes(st.wayId))
      // Before you leave home, or before one of the places.
      .map((x) => {
        const day = x.at ? st.starts[x.at] : st.from;
        return [x, day && tpShift(day, -x.by)];
      }),
    st.from,
  );
function crcReadyRows() {
  const st = crcLive();
  if (!st) return [];
  const list = crcBefore(st),
    left = list.filter((x) => !st.tick[x.id]),
    late = left.find((x) => x.late),
    first = late || left[0];
  return [
    {
      id: 'circuit',
      ico: 'temple',
      title: `${st.d.short}: visas and trains`,
      short: first ? `Next: ${first.t}${first.when ? ` · ${first.when}` : ''}` : 'All ticked',
      due: 300,
      warn: Boolean(late),
      auto: !left.length,
      more: `<p>${left.length ? `${left.length} of ${list.length} still to do.` : 'Everything is ticked.'}</p><a class="btn light small" href="#/journey/buddha">${icon('temple')} Open the plan</a>`,
    },
  ];
}
