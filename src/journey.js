// Hajj and Umrah, planned and walked (#/journey/hajj, #/journey/umrah). People lean on this for an
// act of worship, so three rules shape it:
//
//   - Every rite, date and rule comes from data/journeys.json with its source beside it: Saudi
//     Arabia's own Hajj pages, the Government of Canada, and recognised religious authorities.
//   - Where the schools differ, every view is shown under its school's name. Nothing is picked
//     quietly: until you say which school you follow, you see them all.
//   - Dates are the official calendar's, and say so; the moon decides. One tap moves the days.
//
// Before the trip it is a list with dates (account, booking, visa, vaccine). On the trip each rite
// becomes a Next up line on Today (src/nextup.js) with what to bring for it (src/bring.js), and a
// counter for the seven rounds. Kept on this phone only, never shared, and it works with no signal:
// the data travels in Mecca's own city file, which a planned trip keeps (src/offline.js).

const JN_KEY = 'tr-journey';
const JN_IDS = ['hajj', 'umrah'];
const JN_MED = 3; // days in Medina, unless the trip says otherwise
const JN_STAY = 4; // days in Mecca around an Umrah
const JN_SUN = { dawn: 'dawn', sunrise: 'sunrise', noon: 'noon', sunset: 'sunset' };
const jnData = () => C.mecca?.journeys || null;

// ---------------------------------------------------------------- what is kept
let jnMemo = ['', null];
function jnAll() {
  const text = lvGet(JN_KEY);
  if (jnMemo[1] && jnMemo[0] === text) return jnMemo[1];
  let a = null;
  try {
    a = JSON.parse(text || '{}');
  } catch {}
  if (!a || typeof a !== 'object' || Array.isArray(a)) a = {};
  const map = (o, ok) =>
    Object.fromEntries(
      Object.entries(o && typeof o === 'object' ? o : {}).filter(
        ([k, v]) => /^[a-z0-9-]{1,20}$/.test(k) && ok(v),
      ),
    );
  const one = (x) => ({
    year: /^20\d\d$/.test(x?.year) ? x.year : '',
    at: validDate(x?.at) ? x.at : '',
    type: ['tamattu', 'qiran', 'ifrad'].includes(x?.type) ? x.type : 'tamattu',
    med: ['first', 'after', 'no'].includes(x?.med) ? x.med : 'after',
    moon: [-1, 0, 1].includes(x?.moon) ? x.moon : 0,
    done: map(x?.done, (v) => v === true),
    laps: map(x?.laps, (v) => Number.isInteger(v) && v > 0 && v <= 21),
    tick: map(x?.tick, (v) => v === true),
    pack: map(x?.pack, (v) => v === true),
  });
  const out = {
    on: JN_IDS.includes(a.on) ? a.on : '',
    school: ['hanafi', 'maliki', 'shafii', 'hanbali', 'jafari'].includes(a.school) ? a.school : '',
    who: ['man', 'woman'].includes(a.who) ? a.who : '',
    hajj: one(a.hajj),
    umrah: one(a.umrah),
  };
  jnMemo = [text, out];
  return out;
}
const jnWrite = (a) => lvSet(JN_KEY, JSON.stringify(a));
// One journey with everything worked out: its days, who is going and how.
function jnState(id) {
  const a = jnAll(),
    x = a[id],
    data = jnData(),
    st = { ...x, id, school: a.school, who: a.who, on: a.on === id && jnTripOn() };
  if (id === 'hajj') {
    const years = Object.keys(data.years),
      next = years.find((y) => tpShift(data.years[y].d8, 7) >= tlToday()) || years.at(-1);
    st.year = data.years[x.year] ? x.year : next;
    st.y = data.years[st.year];
    st.d8 = tpShift(st.y.d8, st.moon);
    // From far away it is tamattu’ in the Ja‘fari school.
    if (st.school === 'jafari') st.type = 'tamattu';
    st.at = x.at && x.at <= st.d8 && x.at > tpShift(st.d8, -40) ? x.at : tpShift(st.d8, -4);
    st.leave = tpShift(st.d8, 6);
  } else {
    st.leave = st.at ? tpShift(st.at, JN_STAY - (st.med === 'after' ? 0 : 1)) : '';
    st.y = null;
  }
  return st;
}
const jnTripOn = () => S.trip.includes('mecca') && Boolean(S.startDate);
// The journey on the trip now, or null.
function jnLive() {
  const a = jnAll();
  return a.on && jnTripOn() && jnData() ? jnState(a.on) : null;
}
// Change some of it. `x` belongs to one journey, `more` (school, who, on) to both.
function jnSave(id, x = {}, more = {}) {
  const a = jnAll();
  jnWrite({ ...a, ...more, [id]: { ...a[id], ...x } });
}

// ---------------------------------------------------------------- the rites, and when
function jnSteps(st) {
  const list = jnData()[st.id].steps.filter(
      (s) =>
        (!s.type || s.type.includes(st.type)) &&
        (!s.only || s.only.includes(st.school)) &&
        (s.g !== 'medina' || st.med !== 'no') &&
        // Sa‘i done with the arrival tawaf isn't repeated on the 10th.
        !(s.after && st.type !== 'tamattu' && jnDone(st, s.after)),
    ),
    med = list.filter((s) => s.g === 'medina'),
    rest = list.filter((s) => s.g !== 'medina');
  return st.med === 'first' ? [...med, ...rest] : [...rest, ...med];
}
// Sunrise, noon and sunset over Mecca, in minutes after midnight there. Dawn is the angle the
// Umm al-Qura calendar uses. Near enough to plan by; the adhan is what counts.
function jnSun(day, what) {
  const c = C.mecca,
    at = (z, rise) => slMins(c, slSun(day, c.lat, c.lon, z, rise));
  if (what === 'dawn') return at(108.5, true);
  if (what === 'sunrise') return at(90.833, true);
  if (what === 'sunset') return at(90.833, false);
  return Math.round((at(90.833, true) + at(90.833, false)) / 2);
}
// [day, part] from the data as a date and minutes: 0 is the 8th (or the day of the Umrah), 'a' the
// day you reach Mecca, 'z' the day you leave.
function jnAt(st, [n, part]) {
  const day =
    n === 'a' ? st.at : n === 'z' ? st.leave : tpShift(st.id === 'hajj' ? st.d8 : st.at, n);
  if (typeof part === 'number')
    return { day: tpShift(day, Math.floor(part / 24)), min: (part % 24) * 60, what: '' };
  return { day, min: jnSun(day, part), what: part };
}
function jnWin(st, s) {
  if (s.g === 'medina') {
    const d = st.on && S.trip.includes('medina') ? cityArrivalDate('medina') : null,
      day = d
        ? tlToday(d)
        : st.med === 'first'
          ? st.at && tpShift(st.at, -JN_MED)
          : st.leave && tpShift(st.leave, 1);
    return day ? { from: { day, min: 0, what: '' }, to: { day, min: 1440, what: '' } } : null;
  }
  return st.at ? { from: jnAt(st, s.from), to: jnAt(st, s.to) } : null;
}
// Ticked here, or "Done" on Next up any day of the rites.
function jnDone(st, id) {
  if (st.done[id]) return true;
  if (!st.on || !st.at) return false;
  for (let d = st.at; d <= st.leave; d = tpShift(d, 1))
    if (nuDone(d).includes('rite-' + id)) return true;
  return false;
}
function jnMark(id, step, on) {
  const st = jnState(id),
    done = { ...st.done };
  if (on) done[step] = true;
  else {
    delete done[step];
    if (st.at)
      for (let d = st.at; d <= st.leave; d = tpShift(d, 1)) {
        const was = nuDone(d);
        if (was.includes('rite-' + step))
          lvSet(nuDoneKey(d), was.filter((x) => x !== 'rite-' + step).join(','));
      }
  }
  jnSave(id, { done });
}
// The rite to be at, and the one after: { s, w, rel, open } or null. One whose time ends soonest
// leads, so the 11th's stoning isn't hidden behind a tawaf that has another day.
function jnFind(st, today, mins) {
  if (!st.at) return null;
  const rel = (x) => tpDays(today, x.day) * 1440 + x.min,
    list = jnSteps(st)
      .filter((s) => s.g !== 'medina' && !jnDone(st, s.id))
      .map((s) => {
        const w = jnWin(st, s);
        return { s, w, a: rel(w.from), b: rel(w.to) };
      }),
    open = list.filter((x) => x.a <= mins && x.b > mins).sort((p, q) => p.b - q.b || q.a - p.a)[0],
    soon = list.filter((x) => x.a > mins).sort((p, q) => p.a - q.a)[0];
  return { open: open || null, soon: soon || null };
}

// ---------------------------------------------------------------- Today
const jnGo = (s) => {
  if (s.go) return { lat: s.go[0], lon: s.go[1] };
  return s.at ? nuPoint(P[s.at]) : null;
};
const jnSpell = (t) => (typeof t === 'string' ? t : t[jnAll().who] || t[''] || t.man);
// What one rite asks you to have on you, for src/bring.js.
function jnNeeds(st, s) {
  // A Ja‘fari man in ihram doesn't travel under a moving shade.
  const no = st.school === 'jafari' && st.who !== 'woman' && s.id === 'to-arafat';
  return (s.bring || [])
    .filter((k) => !(no && k === 'umbrella'))
    .map((k) => ({ id: 'rk-' + k, ico: jnData().kit[k][0], t: jnSpell(jnData().kit[k][1]) }));
}
const jnShop = (id) => (id.startsWith('rk-') ? jnData()?.kit[id.slice(3)]?.[2] || '' : cmnShop(id));
// The rite as a Next up line: { id, title, ico, way | at, go, needs, rite } or null.
function jnNext(today, mins) {
  const st = jnLive();
  if (!st) return cmnNext(today, mins) || crcNext(today, mins);
  const f = jnFind(st, today, mins);
  if (!f) return null;
  const line = (x) => ({
    id: 'rite-' + x.s.id,
    rite: `#/journey/${st.id}?step=${x.s.id}`,
    title: x.s.t,
    ico: x.s.ico,
    go: jnGo(x.s),
    needs: jnNeeds(st, x.s),
  });
  if (f.open) {
    const end = JN_SUN[f.open.w.to.what],
      then = f.soon && f.soon.a < 1440 ? { at: f.soon.a, title: f.soon.s.t } : null;
    return {
      ...line(f.open),
      way: end
        ? `Until ${end}${then && f.soon.a === f.open.b ? '' : `, about ${lvClock(((f.open.b % 1440) + 1440) % 1440)}`}`
        : f.open.s.opt
          ? 'If you stayed the night'
          : f.open.s.sub,
      later: then,
    };
  }
  if (f.soon && (f.soon.a < 1440 || (mins >= 17 * 60 && f.soon.a < 2880)))
    return { ...line(f.soon), at: f.soon.a };
  return null;
}
// The day plan on the days of the rites: the rite's place and name, not sightseeing. A day someone
// set by hand keeps their stops. Called by citySchedule (src/app/06-trip.js).
function jnSchedule(c, sch) {
  if (c.id !== 'mecca') return cmnSchedule(c, sch) || crcSchedule(c, sch);
  const st = jnLive();
  if (!st?.at) return null;
  const j = jnData()[st.id],
    first = tlToday(cityArrivalDate('mecca')),
    zero = st.id === 'hajj' ? st.d8 : st.at,
    rites = new Set(j.places);
  return {
    ...sch,
    unplaced: sch.unplaced.filter((p) => !rites.has(p.id)),
    bins: sch.bins.map((bin, i) => {
      const day = tpShift(first, i),
        n = tpDays(zero, day),
        arriving = st.id === 'hajj' && day === st.at,
        label = arriving ? (st.type === 'tamattu' ? 'Umrah' : 'Arrival tawaf') : j.days[n];
      if (!label) {
        if (bin.agreed || !bin.items.some((p) => rites.has(p.id))) return { ...bin, extras: [] };
        const items = bin.items.filter((p) => !rites.has(p.id));
        return { ...bin, items, extras: [], label: '', note: '', excursion: false };
      }
      if (bin.agreed) return { ...bin, label };
      return {
        items: [P[arriving ? 'mecca-mecca-masjid-al-haram' : j.places[n]]],
        hours: 4,
        excursion: true,
        label,
        note: '',
        rite: label,
      };
    }),
  };
}
// Does the trip still cover the days of Hajj? Dates and cities can be changed anywhere in the app.
function jnFits(st) {
  if (st.id !== 'hajj') return true;
  const a = tlToday(cityArrivalDate('mecca')),
    b = tpShift(a, (S.days.mecca || C.mecca.days) - 1);
  return a <= st.d8 && b >= tpShift(st.d8, 4);
}
// A tourist e-visa doesn't allow Hajj, so the border card must not offer one (src/entry.js).
function jnEntry(c) {
  if (c.country !== 'Saudi Arabia' || jnLive()?.id !== 'hajj') return c.entry;
  return {
    ...c.entry,
    need: 'visa',
    name: 'Hajj visa, with your Nusuk package. No other visa allows Hajj',
    short: 'Hajj visa',
    url: 'https://hajj.nusuk.sa/',
    days: 0,
  };
}
// Ready to go: one row, with what is next on the list.
function jnReadyRow() {
  const st = jnLive();
  if (!st) return null;
  const list = jnBefore(st),
    left = list.filter((x) => !st.tick[x.id]),
    late = left.find((x) => x.late),
    first = late || left[0],
    fits = jnFits(st);
  return {
    id: 'rite',
    ico: 'dome',
    title: `${jnData()[st.id].name}: papers and preparation`,
    short: !fits
      ? 'Your dates miss days of Hajj'
      : first
        ? `Next: ${first.t}${first.when ? ` · ${first.when}` : ''}`
        : 'All ticked',
    due: 400,
    warn: !fits || Boolean(late),
    auto: fits && !left.length,
    more: `<p>${left.length ? `${left.length} of ${list.length} still to do.` : 'Everything is ticked.'}</p><a class="btn light small" href="#/journey/${st.id}">${icon('dome')} Open the ${jnData()[st.id].name} plan</a>`,
  };
}

// ---------------------------------------------------------------- before you go
function jnBefore(st) {
  const land = st.at && st.med === 'first' ? tpShift(st.at, -JN_MED) : st.at;
  const list = jnData()
    [st.id].before.filter((x) => (!x.w || st.who !== 'man') && (!x.m || st.med !== 'no'))
    .map((x) => [x, x.date ? st.y?.[x.date] : land && tpShift(land, -x.by)]);
  return jnDated(list, land);
}
// Each thing to do beforehand with its date in words: `date` in the data opens then, `by` is due.
function jnDated(list, start) {
  const today = tlToday(),
    opt = { day: 'numeric', month: 'short' };
  return list.map(([x, date]) => {
    if (!date) return { ...x, when: x.date ? 'date not announced yet' : '' };
    const n = tpDays(today, date),
      long = date.slice(0, 4) !== today.slice(0, 4) ? { ...opt, year: 'numeric' } : opt;
    if (x.date)
      return {
        ...x,
        when: n > 1 ? `opens ${stDate(date, long)}` : n === 1 ? 'opens tomorrow' : 'open now',
      };
    return { ...x, when: `by ${stDate(date, long)}`, late: n < 0 && today < start };
  });
}
const jnLinks = (keys, src = jnData().src) =>
  `<p class="jn-src">${(keys || [])
    .map((k) => src[k])
    .map(([t, u]) => external(u, `${esc(t)} ↗`))
    .join('')}</p>`;
const jnBeforeHtml = (st) => jnRowsHtml(jnBefore(st), st.tick, 'jn', jnData().src);
// `pre` names whose ticks they are (the walks draw their own, src/walks.js).
function jnRowsHtml(list, ticked, pre, src) {
  return list
    .map(
      (x) =>
        `<details class="rd-row jn-row${ticked[x.id] ? ' done' : ''}${x.late && !ticked[x.id] ? ' warn' : ''}" data-keep="${pre}-${x.id}"><summary><label class="tick rd-tick"><input type="checkbox" data-${pre}-tick="${x.id}" aria-label="${esc(x.t)} done" ${ticked[x.id] ? 'checked' : ''}><span aria-hidden="true">${icon('check')}</span></label><span class="qg-ico">${icon(x.ico)}</span><span class="qg-main"><span class="qg-top"><h3>${esc(x.t)}</h3>${x.late && !ticked[x.id] ? '<span class="rd-soon">Now</span>' : ''}</span><span class="rd-short">${esc(x.s)}${x.when ? `<b class="jn-by">${esc(x.when)}</b>` : ''}</span></span>${icon('down')}</summary><div class="qg-more">${x.p.map((p) => `<p>${esc(p)}</p>`).join('')}${x.url ? external(x.url, `${esc(x.go)} ↗`, 'btn light small') : ''}${x.src ? jnLinks(x.src, src) : ''}</div></details>`,
    )
    .join('');
}

const jnDay = (iso, o = { weekday: 'short', day: 'numeric', month: 'short' }) => stDate(iso, o);
// The doors to them: on their cities' pages, on the pilgrimage feel, and in the search on Explore.
const JN_DOORS = {
  hajj: ['dome', 'Plan Hajj', 'Booking, days, rites'],
  umrah: ['dome', 'Plan Umrah', 'Permit, rites, packing'],
  camino: ['walk', 'Walk the Camino', 'Spain: stages, stamps, beds'],
  buddha: ['temple', 'In the Buddha’s footsteps', 'India and Nepal: four holy places'],
  kumano: ['torii', 'Walk the Kumano Kodo', 'Japan: half a day, or more'],
  shikoku: ['temple', 'Walk Shikoku’s temples', 'Japan: the first 5, 10 or 17'],
  tmb: ['peak', 'Walk around Mont Blanc', 'Hut to hut: 4, 7 or 11 days'],
};
const jnDoors = (ids = Object.keys(JN_DOORS).filter((id) => id !== 'tmb')) =>
  !ids.length
    ? ''
    : `<nav class="jn-doors" aria-label="Plan a long walk or pilgrimage">${ids
        .map((id) => {
          const [ico, t, s] = JN_DOORS[id];
          return `<a href="#/journey/${id}">${icon(ico)}<span><b>${t}</b><small>${s}</small></span>${icon('arrow')}</a>`;
        })
        .join('')}</nav>`;
// Cities a short walk makes an easy side trip from.
const JN_NEAR = {
  buddha: ['bodh-gaya', 'varanasi', 'kushinagar', 'lumbini'],
  kumano: ['osaka', 'kyoto', 'koyasan'],
  shikoku: ['naoshima', 'kobe'],
  tmb: ['geneva', 'annecy'],
};
// The city is where the journey itself is, not just a train ride from it.
const jnStartsHere = (c) =>
  ['mecca', 'medina', ...JN_NEAR.buddha, ...Object.values(CMN_CITIES)].includes(c.id);
const jnCityHtml = (c) =>
  ['mecca', 'medina'].includes(c.id)
    ? jnDoors(['hajj', 'umrah'])
    : jnDoors(
        ['buddha', ...CMN_IDS].filter(
          (id) => CMN_CITIES[id] === c.id || JN_NEAR[id]?.includes(c.id),
        ),
      );
// What a search is asking for: "hajj", "camino", or any pilgrimage.
function jnSearchHtml(q) {
  if (/\b(hajj?|umrah?)\b/i.test(q)) return jnDoors(['hajj', 'umrah']);
  if (/\b(camino|compostela|santiago de|way of st)/i.test(q)) return jnDoors(['camino']);
  if (/\b(kumano|hongu|nachi)\b/i.test(q)) return jnDoors(['kumano']);
  if (/\b(shikoku|henro|ohenro|88 temples?)\b/i.test(q)) return jnDoors(['shikoku']);
  if (/\b(buddh\w*|bodh ?gaya|sarnath|kushinagar|lumbini)\b/i.test(q)) return jnDoors(['buddha']);
  if (
    /\b(tmb|tour (du|de|of|around) (the )?mont|mont blanc (tour|hike|trek|walk)|hut[ -]to[ -]hut|hut (hike|trek|walk))/i.test(
      q,
    )
  )
    return jnDoors(['tmb']);
  const gone = /\b(alta via|haute route|walker.?s haute)\b/i.exec(q);
  if (gone)
    return `<p class="sg-none">The ${/alta/i.test(gone[1]) ? 'Alta Via' : 'Haute Route'} isn’t here yet. This one is:</p>${jnDoors(['tmb'])}`;
  return /\bpilgrim/i.test(q) ? jnDoors() : '';
}
