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

// ---------------------------------------------------------------- where the schools differ
function jnDiffHtml(key, st) {
  const d = jnData().diffs[key],
    names = jnData().schools,
    of = (s) => d.s[s] || (s === 'jafari' ? '' : d.sunni) || '';
  if (d.w && st.who === 'man') return '';
  const by = new Map();
  for (const s of Object.keys(names)) if (of(s)) by.set(of(s), [...(by.get(of(s)) || []), s]);
  const row = ([text, who]) =>
      `<li${who.includes(st.school) ? ' class="mine"' : ''}><b>${esc(who.length === 4 && !who.includes('jafari') ? 'The four Sunni schools' : who.map((s) => names[s]).join(', '))}</b><span>${esc(text)}</span></li>`,
    rows = [...by],
    mine = st.school && rows.find(([, who]) => who.includes(st.school)),
    rest = mine ? rows.filter((r) => r !== mine) : rows,
    all = d.all ? `<p class="jn-all">${icon('check')}<span>${esc(d.all)}</span></p>` : '';
  return `<div class="jn-diff"><h4>${esc(d.q)}</h4>${mine ? `<ul>${row(mine)}</ul>` : ''}${all}${rest.length ? (mine ? `<details class="soft-fold"><summary>The other schools</summary><ul>${rest.map(row).join('')}</ul></details>` : `<ul>${rest.map(row).join('')}</ul>`) : ''}${jnLinks(d.src)}</div>`;
}
const jnDiffs = (keys, st) => (keys || []).map((k) => jnDiffHtml(k, st)).join('');

// ---------------------------------------------------------------- one rite
const jnDay = (iso, o = { weekday: 'short', day: 'numeric', month: 'short' }) => stDate(iso, o);
// "Noon to sunset", "After sunset, to sunrise", with the clock in Mecca beside it.
function jnWhen(st, s, clock) {
  const w = jnWin(st, s);
  if (!w || (!w.from.what && !w.to.what)) return '';
  const a = JN_SUN[w.from.what],
    b = JN_SUN[w.to.what],
    words = a && b ? `${a} to ${b}` : a ? `from ${a}` : `until ${b}`;
  if (!clock) return words;
  const t = (x) => `about ${slClock(x.min, true)}`;
  return `${words.charAt(0).toUpperCase() + words.slice(1)} (${[a && t(w.from), b && t(w.to)].filter(Boolean).join(' to ')} in Mecca)`;
}
function jnCountHtml(st, s) {
  const n = st.laps[s.id] || 0,
    all = s.laps,
    full = n >= all,
    three = all === 21,
    set = Math.min(2, Math.floor(n / 7)),
    of7 = three ? n - set * 7 : n,
    word = s.words || 'round',
    say = full
      ? three
        ? 'All three done'
        : 'Seven done'
      : three
        ? `${['Small', 'Middle', 'Large'][set]} pillar`
        : s.words === 'walk'
          ? n % 2
            ? 'Now: Marwah to Safa'
            : 'Now: Safa to Marwah'
          : n
            ? `${n} done`
            : `Tap after each ${word}`;
  return `<div class="jn-count" id="jn-count"><button type="button" class="jn-ring${full ? ' full' : ''}" style="--p:${Math.round((of7 / 7) * 100)}" data-action="jn-lap" data-id="${s.id}" data-n="1" aria-label="Count one ${word}, ${of7} of 7 so far"${full ? ' disabled' : ''}><b>${of7}</b><small>of 7</small></button><p aria-live="polite">${esc(say)}</p><div class="jn-count-acts">${n ? `<button type="button" class="btn light small" data-action="jn-lap" data-id="${s.id}" data-n="-1">One back</button><button type="button" class="btn light small" data-action="jn-lap" data-id="${s.id}" data-n="0">Start again</button>` : ''}</div></div>`;
}
const jnDuaHtml = (k) => {
  const d = jnData().duas[k];
  return `<figure class="jn-dua"><figcaption>${esc(d.t)}</figcaption><p lang="ar" dir="rtl">${esc(d.ar)}</p><p class="jn-la">${esc(d.la)}</p><p>${esc(d.en)}</p></figure>`;
};
function jnNoHtml(st) {
  const no = jnData().no,
    list = [
      ...(st.who !== 'woman'
        ? no.man.map((t) => (st.who ? t : `Men: ${t.charAt(0).toLowerCase()}${t.slice(1)}`))
        : []),
      ...(st.who !== 'man'
        ? no.woman.map((t) => (st.who ? t : `Women: ${t.charAt(0).toLowerCase()}${t.slice(1)}`))
        : []),
      ...no.all,
    ];
  return `<h3>Not while in ihram</h3><ul class="jn-no">${list.map((t) => `<li>${icon('close')}${esc(t)}</li>`).join('')}</ul>`;
}
let jnOpen = null, // the open sheet: { id, step }
  jnWake = null;
function jnStepHtml(st, s) {
  const j = jnData(),
    done = jnDone(st, s.id),
    w = jnWin(st, s),
    when = jnWhen(st, s, true),
    go = jnGo(s),
    to = go
      ? mapsDirections([go], 'transit')
      : s.q
        ? `https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=${encodeURIComponent(s.q)}`
        : '',
    intent = s.intent ? { tamattu: 'umrah', qiran: 'both', ifrad: 'hajj' }[st.type] : '',
    duas = [intent, ...(s.dua || [])].filter(Boolean),
    needs = jnNeeds(st, s),
    diffs = jnDiffs(s.diff, st),
    hours = s.rawdah ? Object.entries(j.rawdahHours).filter(([k]) => !st.who || k === st.who) : [];
  return `<div class="modalcontent jn-sheet"><h2 id="modal-heading" tabindex="-1">${esc(s.t)}</h2><p class="jn-sub">${esc(s.sub)}</p>${s.g !== 'medina' && w ? `<p class="jn-when">${icon('clock')}<span>${esc(jnDay(w.from.day, { weekday: 'long', day: 'numeric', month: 'long' }))}${when ? `. ${esc(when)}` : ''}</span></p>` : ''}${s.laps ? jnCountHtml(st, s) : ''}<ol class="jn-do">${s.do.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>${s.extra?.[st.school] ? `<p class="jn-all">${icon('info')}<span>${esc(s.extra[st.school])}</span></p>` : ''}${s.miqat ? `<p class="jn-miqat">${icon('sign')}<span><b>${esc(j.miqat[st.med === 'first' ? 'first' : 'fly'][0])}</b>${esc(j.miqat[st.med === 'first' ? 'first' : 'fly'][1])}</span></p>` : ''}${hours.map(([k, l]) => `<p class="jn-miqat">${icon('clock')}<span><b>${k === 'man' ? 'Men' : 'Women'}</b>${l.map(esc).join('<br>')}</span></p>`).join('')}${duas.map(jnDuaHtml).join('')}${s.no ? jnNoHtml(st) : ''}${needs.length ? `<h3>On you</h3><ul class="jn-kit">${needs.map((x) => `<li>${icon(x.ico)}${esc(x.t)}</li>`).join('')}</ul>` : ''}${diffs ? `<h3>${st.school ? 'In your school' : 'Where the schools differ'}</h3>${diffs}` : ''}<p class="jn-calm">Not sure? Your group’s guide or your own scholar has the last word.</p>${jnLinks(s.src)}<div class="jn-foot">${to ? external(to, `${icon('route')} Go`, 'btn light') : ''}<button type="button" class="btn" data-action="jn-done" data-id="${s.id}" data-key="${done ? 0 : 1}">${done ? 'Not done yet' : `${icon('check')} Done`}</button></div></div>`;
}
function jnStepSheet(id, step) {
  const st = jnState(id),
    s = jnSteps(st).find((x) => x.id === step);
  if (!s) return;
  jnOpen = { id, step };
  showModal(jnStepHtml(st, s), s.t);
}
// The screen stays lit while counting, where the phone allows it.
async function jnAwake() {
  if (jnWake || !navigator.wakeLock) return;
  try {
    jnWake = await navigator.wakeLock.request('screen');
    jnWake.addEventListener('release', () => (jnWake = null));
  } catch {
    jnWake = null;
  }
}

// ---------------------------------------------------------------- the page
const jnPick = (k, list, now, id) =>
  `<div class="chips rowchips jn-chips" role="group" aria-label="${esc(k[1])}">${list.map(([v, t]) => `<button type="button" class="chip${v === now ? ' active' : ''}" aria-pressed="${v === now}" data-action="jn-set" data-id="${id}" data-k="${k[0]}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
const jnField = (label, body, note = '') =>
  `<div class="jn-field"><h3>${label}</h3>${body}${note ? `<p>${note}</p>` : ''}</div>`;
// Close to the days, the one thing only the sky can say. It stands on the page, not in a fold.
function jnMoonHtml(st) {
  if (st.id !== 'hajj' || Math.abs(tpDays(tlToday(), st.y.d8)) > 24) return '';
  const days = [-1, 0, 1].map((n) => [String(n), jnDay(tpShift(st.y.d8, n))]);
  return `<div class="jn-note jn-moonpick">${jnField('The 8th of Dhu al-Hijjah was announced as', jnPick(['moon', '8 Dhu al-Hijjah'], days, String(st.moon), st.id))}</div>`;
}
function jnSetHtml(st) {
  const j = jnData(),
    hajj = st.id === 'hajj',
    date = `<input type="date" id="jn-at" aria-label="${hajj ? 'The day you reach Mecca' : 'The day of your Umrah'}" value="${st.at}"${hajj ? ` min="${tpShift(st.d8, -39)}" max="${st.d8}"` : ''}>`;
  return [
    hajj &&
      jnField(
        'Year',
        jnPick(
          ['year', 'Year'],
          Object.keys(j.years)
            .filter((y) => tpShift(j.years[y].d8, 7) >= tlToday())
            .map((y) => [y, y]),
          st.year,
          st.id,
        ),
      ),
    jnField(
      hajj ? 'I reach Mecca on' : 'My Umrah is on',
      date,
      hajj ? 'Use your package’s dates once you have them.' : '',
    ),
    jnField(
      'Medina',
      jnPick(
        ['med', 'Medina'],
        [
          ['first', 'Before Mecca'],
          ['after', 'After Mecca'],
          ['no', 'Not this time'],
        ],
        st.med,
        st.id,
      ),
    ),
    hajj &&
      jnField(
        'Kind of Hajj',
        st.school === 'jafari'
          ? `<p>Tamattu’, as the Ja‘fari school asks of people from far away.</p>`
          : jnPick(
              ['type', 'Kind of Hajj'],
              Object.entries(j.types).map(([k, v]) => [k, v[0]]),
              st.type,
              st.id,
            ),
        st.school === 'jafari' ? '' : `${esc(j.types[st.type][1])}`,
      ) +
        (st.school === 'jafari'
          ? ''
          : `<details class="soft-fold jn-why"><summary>Which do the schools prefer?</summary>${jnDiffHtml('type', st)}</details>`),
    jnField(
      'School you follow',
      jnPick(
        ['school', 'School you follow'],
        [['', 'Show me all'], ...Object.entries(j.schools)],
        st.school,
        st.id,
      ),
    ),
    jnField(
      'Clothing for',
      jnPick(
        ['who', 'Clothing for'],
        [
          ['', 'Both'],
          ['man', 'A man'],
          ['woman', 'A woman'],
        ],
        st.who,
        st.id,
      ),
    ),
  ]
    .filter(Boolean)
    .join('');
}
function jnNotes(st) {
  const out = [],
    years = Object.values(jnData().years),
    say = (a, b) =>
      `${jnDay(a, { day: 'numeric', month: 'long' })} to ${jnDay(b, { day: 'numeric', month: 'long', year: 'numeric' })}`,
    add = (ico, html, bad) =>
      out.push(`<p class="jn-note${bad ? ' bad' : ''}">${icon(ico)}<span>${html}</span></p>`);
  if (st.on && !jnFits(st))
    add(
      'info',
      '<b>Your trip misses days of Hajj.</b> Mecca has to cover 8 to 12 Dhu al-Hijjah.',
      true,
    );
  if (st.id === 'umrah' && st.at) {
    const shut = years.find((y) => st.at >= y.shut[0] && st.at <= y.shut[1]),
      late = years.find((y) => st.at > y.enter && st.at < y.shut[0]),
      ram = years.find((y) => st.at >= y.ram[0] && st.at <= y.ram[1]);
    if (shut)
      add(
        'ban',
        `<b>Mecca is closed to visitors then.</b> From about ${esc(say(...shut.shut))} only people with a Hajj permit may enter. Pick another date.`,
        true,
      );
    else if (late)
      add(
        'info',
        `<b>Close to the Hajj season.</b> On an Umrah visa you have to land by ${esc(jnDay(late.enter, { day: 'numeric', month: 'long' }))} and leave by ${esc(jnDay(late.leave, { day: 'numeric', month: 'long' }))}${late.official ? '' : ', expected'}. On another visa, ask before you book.`,
        true,
      );
    else if (ram)
      add(
        'moon',
        `<b>Ramadan.</b> Umrah is loved then, and it is the busiest time${st.at >= ram.last10 ? ', these last ten nights most of all' : ''}. Book early.`,
      );
  }
  if (enHome() === EN_FOR) {
    const adv = C.mecca.countryGuide?.advisory;
    if (adv?.[0] >= 3)
      add(
        'shield',
        `<b>Canada’s advice for Saudi Arabia: ${esc(QG.advisory[adv[0]].toLowerCase())}</b> (${esc(jnDay(adv[1], { day: 'numeric', month: 'long' }))}). Check that your travel insurance still covers you. ${external(jnData().src.advice[1], 'Read it now ↗')}`,
        true,
      );
  } else
    add(
      'globe',
      'Written for people going from Canada. Your country may have its own Hajj office and rules.',
    );
  const m = st.id === 'hajj' ? st.d8 : st.at,
    hi = m && C.mecca.climate?.hi?.[Number(m.slice(5, 7)) - 1];
  if (hi >= 35)
    add(
      'thermo',
      `Around ${hi}° by day in ${MONTHS_LONG[Number(m.slice(5, 7)) - 1]}. Water, shade and slow afternoons.`,
    );
  return out.join('');
}
function jnDaysHtml(st) {
  const groups = jnData()[st.id].groups,
    today = tlToday(),
    now = new Date(),
    f =
      st.at && today >= st.at && today <= st.leave
        ? jnFind(st, today, now.getHours() * 60 + now.getMinutes())
        : null,
    cur = f?.open?.s.id,
    steps = jnSteps(st);
  return [...new Set(steps.map((s) => s.g))]
    .map((g) => {
      const list = steps.filter((s) => s.g === g),
        w = jnWin(st, list[0]),
        day = w && g !== 'medina' ? w.from.day : '';
      return `<section class="jn-day"><header><h3>${esc(groups[g])}</h3>${day ? `<span>${esc(jnDay(day))}</span>` : g === 'medina' ? '<span>Not a rite, but dear to many</span>' : ''}</header><ol>${list
        .map((s) => {
          const done = jnDone(st, s.id),
            when = jnWhen(st, s);
          return `<li class="${done ? 'done' : ''}${cur === s.id ? ' now' : ''}${s.key ? ' key' : ''}"><button type="button" data-action="jn-step" data-id="${s.id}"><i>${icon(done ? 'check' : s.ico)}</i><span><b>${esc(s.t)}${s.opt && g !== 'medina' ? ' <em>if you stay</em>' : ''}</b><small>${esc(s.sub)}</small></span><time>${cur === s.id ? 'Now' : esc(when)}</time>${done ? '<span class="sr-only">Done</span>' : ''}</button></li>`;
        })
        .join('')}</ol></section>`;
    })
    .join('');
}
function jnPackHtml(st) {
  const keys = [...new Set(jnSteps(st).flatMap((s) => s.bring || []))].filter(
      (k) => !/^(card|permit|stones|meet)/.test(k),
    ),
    kit = jnData().kit,
    n = keys.filter((k) => st.pack[k]).length;
  return `<details class="jn-fold" data-keep="jn-pack"><summary>${icon('bag')}<b>Pack for the rites</b><small>${n} of ${keys.length}</small>${icon('down')}</summary><ul class="jn-pack">${keys.map((k) => `<li><label><input type="checkbox" data-jn-pack="${k}" ${st.pack[k] ? 'checked' : ''}>${icon(kit[k][0])}<span>${esc(jnSpell(kit[k][1]))}</span></label></li>`).join('')}</ul><p class="jn-calm">On the day, Next up asks for each of these before you set off.</p></details>`;
}
// The trip this plan makes: { trip, days, startDate }.
function jnTrip(st) {
  if (!st.at) return null;
  const last =
      st.id === 'hajj' ? tpShift(st.d8, st.med === 'after' ? 5 : 6) : tpShift(st.at, JN_STAY - 1),
    // Coming from Medina, the day you reach Mecca is the travel day between the two.
    first = st.med === 'first' ? tpShift(st.at, 1) : st.at,
    days = { mecca: Math.min(21, tpDays(first, last) + 1) };
  if (st.med !== 'no') days.medina = JN_MED;
  return {
    trip: { first: ['medina', 'mecca'], after: ['mecca', 'medina'], no: ['mecca'] }[st.med],
    days,
    startDate: st.med === 'first' ? tpShift(st.at, -JN_MED) : st.at,
  };
}
const jnSame = (t) =>
  S.startDate === t.startDate &&
  S.trip.join() === t.trip.join() &&
  t.trip.every((id) => (S.days[id] || C[id].days) === t.days[id]);
function jnPlanHtml(st) {
  const t = jnTrip(st);
  if (!t) return `<p class="jn-calm">Pick your date above, and this becomes your trip.</p>`;
  if (st.on && jnSame(t))
    return `<a class="btn light" href="#/trip">${icon('check')} On your trip. Open it</a>`;
  return `<button type="button" class="btn" data-action="jn-plan">${icon('calendar')} ${st.on ? 'Update my trip' : 'Put it on my trip'}</button><small>${esc(tpRange(t.startDate, tpShift(t.startDate, Object.values(t.days).reduce((a, b) => a + b, 0) + t.trip.length - 2)))} · Today then guides you rite by rite</small>`;
}
function renderJourney(id, params, keep = null) {
  if (CMN_IDS.includes(id)) return renderWalk(id, params, keep);
  if (id === 'buddha') return renderCircuit(params, keep);
  if (!JN_IDS.includes(id)) return void (location.hash = '#/journey/hajj');
  headerActive('trip');
  if (
    !withCities(
      ['mecca', 'medina'],
      () => renderJourney(id, params),
      () => ($('#app').innerHTML = loadingPage()),
    )
  )
    return;
  const j = jnData(),
    st = jnState(id),
    hajj = id === 'hajj',
    d = rdDates(),
    onTrip = st.on && d && d.today >= d.first && d.today <= d.last,
    when = hajj
      ? `${tpRange(st.d8, tpShift(st.d8, 5))}, ${st.y.h} AH`
      : st.at
        ? jnDay(st.at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        : 'Any time but the Hajj season',
    set = jnAll()[id].at || jnAll().school || jnAll().who;
  document.title = `${j[id].name} · Tandem Roads`;
  $('#app').innerHTML =
    `<div class="wrap jn-page">${jnBack()}<nav class="jn-seg" aria-label="Journey">${JN_IDS.map((x) => `<a href="#/journey/${x}"${x === id ? ' aria-current="page"' : ''}>${j[x].name}</a>`).join('')}</nav><section class="cityhero jn-hero">${photoTag('mecca', '', false)}<span class="hero-credit">${photoCredit('mecca')}</span><div class="cityherotext"><h1>${j[id].name}</h1><p>${esc(when)}</p>${hajj ? '<p class="jn-moon">Expected dates. The new moon confirms them about ten days before.</p>' : ''}</div></section>${onTrip ? nuHtml() : ''}${jnMoonHtml(st)}${jnNotes(st)}<details class="jn-fold jn-set" data-keep="jn-set"${keep ? (keep.has('jn-set') ? ' open' : '') : set ? '' : ' open'}><summary>${icon('sliders')}<b>My ${j[id].name}</b><small>${esc([hajj ? j.types[st.type][0] : st.at ? jnDay(st.at) : 'Add a date', st.school ? j.schools[st.school] : 'All schools'].join(' · '))}</small>${icon('down')}</summary>${jnSetHtml(st)}</details><div class="jn-plan">${jnPlanHtml(st)}</div><h2>Before you go</h2><div class="rd-rows jn-before">${jnBeforeHtml(st)}</div>${jnPackHtml(st)}<h2>${hajj ? 'Day by day' : 'Step by step'}</h2>${jnDaysHtml(st)}<details class="jn-fold" data-keep="jn-diffs"><summary>${icon('book')}<b>Where the schools differ</b>${icon('down')}</summary>${jnDiffs([...new Set(jnSteps({ ...st, school: '', type: 'tamattu' }).flatMap((s) => s.diff || [])), 'nisa'], st)}</details><details class="jn-fold" data-keep="jn-help"><summary>${icon('phone')}<b>Numbers to keep</b>${icon('down')}</summary><div class="rd-calls">${[
      ['911', 'Emergency'],
      ['1966', 'Hajj and Umrah help'],
      ['937', 'Medical advice'],
    ]
      .map(
        ([n, t]) =>
          `<a class="rd-call" href="tel:${n}">${icon('phone')}<b>${n}</b><small>${t}</small></a>`,
      )
      .join(
        '',
      )}${enHome() === EN_FOR ? `<a class="rd-call" href="tel:+16139968885">${icon('phone')}<b>+1 613 996 8885</b><small>Canada, day and night</small></a>` : ''}</div></details><p class="jn-calm">This helps you travel and remember. It isn’t a ruling: ask your scholar or your group’s guide. Only Muslims may enter Mecca. Checked ${esc(jnDay(j.checked, { day: 'numeric', month: 'long', year: 'numeric' }))}; what you tick stays on this phone.</p><details class="soft-fold"><summary>All sources</summary>${jnLinks(Object.keys(j.src))}</details>${footer()}</div>`;
  keep?.forEach((k) => $(`.jn-page details[data-keep="${k}"]`)?.setAttribute('open', ''));
  const step = !keep && params?.get('step');
  if (step) jnStepSheet(id, step);
}
// Draw again where you are: folds stay as they were, and so does the page under your thumb.
function jnRedraw(focus) {
  const id = location.hash.split(/[/?]/)[2];
  if (!$('.jn-page')) return;
  // What was tapped stays under the finger, also when a note above it comes or goes.
  const y = window.scrollY,
    top = focus && $(focus)?.getBoundingClientRect().top,
    open = new Set($$('.jn-page details[open][data-keep]').map((d) => d.dataset.keep));
  renderJourney(id, null, open);
  window.scrollTo({ top: y, behavior: 'instant' });
  const at = focus && $(focus);
  if (!at) return;
  if (top != null)
    window.scrollBy({ top: at.getBoundingClientRect().top - top, behavior: 'instant' });
  at.focus({ preventScroll: true });
}
// The way back to the page that led here, past any switch between Hajj and Umrah.
const jnBack = () =>
  `<div class="backline">${backLinkTo(routeTrail.findLast((p) => !p.startsWith('journey/')))}</div>`;
// The doors to them: on their cities' pages, on the pilgrimage feel, and in the search on Explore.
const JN_DOORS = {
  hajj: ['dome', 'Plan Hajj', 'Booking, days, rites'],
  umrah: ['dome', 'Plan Umrah', 'Permit, rites, packing'],
  camino: ['walk', 'Walk the Camino', 'Spain: stages, stamps, beds'],
  buddha: ['temple', 'In the Buddha’s footsteps', 'India and Nepal: four holy places'],
  kumano: ['torii', 'Walk the Kumano Kodo', 'Japan: half a day, or more'],
  shikoku: ['temple', 'Walk Shikoku’s temples', 'Japan: the first 5, 10 or 17'],
};
const jnDoors = (ids = Object.keys(JN_DOORS)) =>
  !ids.length
    ? ''
    : `<nav class="jn-doors" aria-label="Plan a pilgrimage">${ids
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
};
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
  return /\bpilgrim/i.test(q) ? jnDoors() : '';
}

const jnReplaceHtml = (action, name) =>
  `<div class="modalcontent"><h2 id="modal-heading">Take the place of ${esc(listNames(S.trip.map((x) => C[x].name)))}?</h2><p>One plan is kept at a time. You can undo it right after.</p><div class="actions"><button class="btn" data-action="${action}">Yes, plan ${esc(name)}</button><button class="btn light" data-action="close-modal">Keep it</button></div></div>`;
function jnPlan(id) {
  const st = jnState(id),
    t = jnTrip(st);
  if (!t) return;
  const was = { trip: S.trip, days: { ...S.days }, startDate: S.startDate, with: S.with },
    on = jnAll().on;
  Object.assign(S, {
    trip: t.trip,
    days: { ...S.days, ...t.days },
    startDate: t.startDate,
    with: '',
  });
  persist();
  jnSave(id, { at: st.at, ...(id === 'hajj' ? { year: st.year } : {}) }, { on: id });
  closeModal();
  jnRedraw();
  toast(`${jnData()[id].name} is your trip now.`, {
    label: 'Undo',
    run() {
      Object.assign(S, was);
      persist();
      jnSave(id, {}, { on });
      jnRedraw();
    },
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="jn-"]');
  if (!b) return;
  const { action, id } = b.dataset,
    page = location.hash.split(/[/?]/)[2];
  if (action === 'jn-step') return jnStepSheet(page, id);
  if (action === 'jn-set') {
    const { k, v } = b.dataset,
      sel = `[data-action="jn-set"][data-k="${k}"][data-v="${v}"]`;
    if (k === 'school' || k === 'who') jnSave(id, {}, { [k]: v });
    // Another year is another Hajj: its ticks start fresh.
    else if (k === 'year')
      jnSave(
        id,
        v === jnState(id).year ? {} : { year: v, at: '', moon: 0, done: {}, laps: {}, tick: {} },
      );
    else jnSave(id, { [k]: k === 'moon' ? Number(v) : v });
    return jnRedraw(sel);
  }
  if (action === 'jn-plan') {
    // One plan lives on the phone at a time: say whose place it takes.
    if (!S.trip.length || jnAll().on === page) return jnPlan(page);
    return showModal(jnReplaceHtml('jn-plan-yes', jnData()[page].name), 'Your trip');
  }
  if (action === 'jn-plan-yes') return jnPlan(page);
  if (!jnOpen) return;
  const st = jnState(jnOpen.id),
    s = jnSteps(st).find((x) => x.id === jnOpen.step);
  if (action === 'jn-lap' && s) {
    const by = Number(b.dataset.n),
      n = by ? Math.max(0, Math.min(s.laps, (st.laps[s.id] || 0) + by)) : 0,
      laps = { ...st.laps, [s.id]: n };
    if (!n) delete laps[s.id];
    jnSave(jnOpen.id, { laps });
    $('#jn-count').outerHTML = jnCountHtml(jnState(jnOpen.id), s);
    (
      $(`#jn-count [data-n="${by}"]:not([disabled])`) ||
      $('#jn-count .jn-ring:not([disabled])') ||
      $('.jn-sheet [data-action="jn-done"]')
    )?.focus({ preventScroll: true });
    jnAwake();
  } else if (action === 'jn-done') {
    jnMark(jnOpen.id, id, b.dataset.key === '1');
    closeModal('user');
    if ($('.jn-page')) jnRedraw(`[data-action="jn-step"][data-id="${id}"]`);
    brDraw();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target,
    id = location.hash.split(/[/?]/)[2];
  if (!t.closest?.('.jn-page')) return;
  const flip = (k, key) => {
    const x = { ...jnState(id)[k] };
    if (t.checked) x[key] = true;
    else delete x[key];
    jnSave(id, { [k]: x });
  };
  if (t.dataset.jnTick) {
    flip('tick', t.dataset.jnTick);
    jnRedraw(`[data-jn-tick="${t.dataset.jnTick}"]`);
  } else if (t.dataset.jnPack) {
    flip('pack', t.dataset.jnPack);
    jnRedraw(`[data-jn-pack="${t.dataset.jnPack}"]`);
  } else if (t.id === 'jn-at' && (!t.value || validDate(t.value))) {
    const st = jnState(id);
    // A new day for an Umrah already done is a new Umrah.
    jnSave(id, {
      at: t.value,
      ...(id === 'umrah' && t.value !== st.at ? { done: {}, laps: {} } : {}),
    });
    jnRedraw('#jn-at');
  }
});
