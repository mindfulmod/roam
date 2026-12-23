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

// ---------------------------------------------------------------- one day, or one thing to do there
let cmnOpen = '';
const cmnLinks = (st, keys) => jnLinks(keys, st.d.src);
// Two stamps a day on the Camino, or one at each temple on Shikoku.
function cmnStampsHtml(st, s) {
  const n = st.stamps[s.id] || 0,
    all = s.tem ? s.tem.length : st.d.stamps || 0;
  if (!all) return '';
  const words = s.tem
    ? n >= all
      ? ['Every stamp in', 'Well walked']
      : [`${n} of ${all} stamps`, `Next: Temple ${s.tem[n]}`]
    : [
        n >= all ? 'Both stamps in' : `${n} of ${all} stamps today`,
        'Churches, cafés, hostels and town halls have one',
      ];
  return `<div class="cmn-stamps${s.tem ? ' many' : ''}" id="cmn-stamps" role="group" aria-label="Stamps today">${Array.from(
    { length: all },
    (_, i) => {
      const k = i + 1,
        no = s.tem && parseInt(s.tem[i]);
      return `<button type="button" class="cmn-stamp" data-action="cmn-stamp" data-n="${k}" aria-pressed="${n >= k}" aria-label="${esc(s.tem ? `Stamp of Temple ${s.tem[i]}` : `Stamp ${k} of ${all}`)}">${no || icon(n >= k ? 'check' : 'plus')}</button>`;
    },
  ).join('')}<p aria-live="polite">${words[0]}<small>${esc(words[1])}</small></p></div>`;
}
function cmnSheet(id) {
  const st = cmnState(cmnHere()),
    d = st.d,
    i = st.way.stages.findIndex((s) => s.id === id),
    s = i < 0 ? d.arrive.find((x) => x.id === id) : st.way.stages[i];
  if (!s) return;
  const day = i < 0 ? '' : cmnDay(st, i),
    done = cmnDone(st, id, day),
    title = i < 0 ? s.t : cmnTitle(s),
    where = s.at
      ? mapsDirections([P[s.at]], 'walking')
      : `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${encodeURIComponent(s.q)}`,
    list = (l, cls) => `<ul class="${cls}">${l.map((t) => `<li>${t}</li>`).join('')}</ul>`;
  cmnOpen = id;
  showModal(
    `<div class="modalcontent jn-sheet"><h2 id="modal-heading" tabindex="-1">${esc(title)}</h2><p class="jn-sub">${esc(i < 0 ? s.s : `Day ${i + 1} of ${st.way.stages.length} · ${cmnKm(s.km)} · ${cmnHours(s)} of walking`)}</p>${day ? `<p class="jn-when">${icon('calendar')}<span>${esc(jnDay(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></p>` : ''}${
      i < 0
        ? s.p.map((p) => `<p>${esc(p)}</p>`).join('')
        : `${(s.do || []).map((t) => `<p class="jn-all">${icon('info')}<span>${esc(t)}</span></p>`).join('')}${cmnStampsHtml(st, s)}<h3>On the way</h3>${list(
            s.see.map((t) => `${icon('pin')}${esc(t)}`),
            'jn-kit',
          )}<h3>In your bag</h3>${list(
            cmnNeeds(st, s).map((x) => `${icon(x.ico)}${esc(x.t)}`),
            'jn-kit',
          )}${d.rulesIn ? `<details class="soft-fold"><summary>${esc(d.rulesT)}</summary>${cmnRulesHtml(st)}</details>` : ''}<p class="jn-calm">${esc(d.follow)}</p>`
    }${cmnLinks(st, s.src)}<div class="jn-foot">${external(where, `${icon('route')} ${i < 0 ? 'Go' : 'Map'}`, 'btn light')}<button type="button" class="btn" data-action="cmn-done" data-id="${id}" data-key="${done ? 0 : 1}">${done ? 'Not done yet' : `${icon('check')} Done`}</button></div></div>`,
    title,
  );
}

// ---------------------------------------------------------------- the page
const cmnRulesHtml = (st) =>
  `<ol class="jn-do cmn-rules">${st.d.rules.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>${cmnLinks(st, st.d.rulesSrc)}`;
// Is this walk in a country the trip already goes to? Then it can join the trip.
const cmnJoins = (st) =>
  S.trip.includes(st.city) || S.trip.some((id) => C[id]?.country === C[st.city].country);
// A side trip slots in after the nearest city of the trip that comes last.
function cmnAfter(st) {
  const at = Math.max(...(st.d.after || []).map((id) => S.trip.lastIndexOf(id)));
  return at >= 0 ? at : S.trip.length - 1;
}
function cmnNotes(st) {
  const h = st.d.holy,
    out = [],
    note = (ico, html, bad) =>
      out.push(`<p class="jn-note${bad ? ' bad' : ''}">${icon(ico)}<span>${html}</span></p>`);
  if (st.on && !cmnFits(st))
    note(
      'info',
      `<b>Your trip is shorter than this walk.</b> Give ${esc(C[st.city].name)} at least ${st.way.stages.length} days.`,
      true,
    );
  if (h && (!st.end || (st.end >= h.opens && st.end <= h.closes)))
    note(
      'key',
      '<b>2027 is a Holy Year.</b> The cathedral’s Holy Door is open from 31 December 2026 to the end of 2027. Expect more walkers, and book beds early.',
    );
  if (h && st.end && h.busy.some(([a, b]) => st.end >= a && st.end <= b))
    note('friends', '<b>You arrive in one of the busiest weeks.</b> Queues are longest then.');
  // With no day picked yet, the month of the trip it would join.
  const day = st.from || (cmnJoins(st) && S.startDate) || '',
    m = day && Number(day.slice(5, 7)),
    wet = m && C[st.city].climate?.wet?.[m - 1];
  for (const w of st.d.warn)
    if (w.m.includes(m)) note(w.ico, `${w.b ? `<b>${esc(w.b)}</b> ` : ''}${esc(w.t)}`, w.bad);
  if (wet >= 12)
    note('umbrella', `Rain on about ${wet} days in ${MONTHS_LONG[m - 1]}. Pack for wet feet.`);
  return out.join('');
}
// `act` is whose sheet the row opens (src/circuit.js draws with it too).
function cmnRow({ id, act = 'cmn-open', ico, t, s, right, done, now }) {
  return `<li class="${done ? 'done' : ''}${now ? ' now' : ''}"><button type="button" data-action="${act}" data-id="${id}"><i>${icon(done ? 'check' : ico)}</i><span><b>${esc(t)}</b><small>${esc(s)}</small></span><time>${esc(now ? 'Today' : right)}</time>${done ? '<span class="sr-only">Done</span>' : ''}</button></li>`;
}
function cmnPackHtml(st) {
  const { pack, kit } = st.d;
  return `<details class="jn-fold" data-keep="cmn-pack"><summary>${icon('bag')}<b>Pack light</b><small>${pack.filter((k) => st.pack[k]).length} of ${pack.length}</small>${icon('down')}</summary><ul class="jn-pack">${pack.map((k) => `<li><label><input type="checkbox" data-cmn-pack="${k}" ${st.pack[k] ? 'checked' : ''}>${icon(kit[k][0])}<span>${esc(kit[k][1])}</span></label></li>`).join('')}</ul></details>`;
}
const cmnDays = (st) => st.way.stages.length + st.d.rest;
const cmnMany = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function cmnPlanHtml(st) {
  const joins = cmnJoins(st),
    days = `${cmnMany(st.way.stages.length, 'day')} of walking and ${st.d.rest} ${st.d.id === 'camino' ? 'in Santiago' : 'to rest and look around'}`;
  if (st.on && cmnFits(st))
    return `<a class="btn light" href="#/trip">${icon('check')} On your trip. Open it</a>`;
  if (!st.from && !joins)
    return '<p class="jn-calm">Pick your first day above, and this becomes your trip.</p>';
  const after = joins && !S.trip.includes(st.city) && C[S.trip[cmnAfter(st)]].name;
  return `<button type="button" class="btn" data-action="cmn-plan">${icon('calendar')} ${st.on ? 'Update my trip' : joins ? 'Add it to my trip' : 'Put it on my trip'}</button><small>${esc(after ? `After ${after}: a day to travel, then ${days}` : days)}</small>`;
}
function renderWalk(id, params, keep = null) {
  headerActive('trip');
  const city = CMN_CITIES[id];
  if (
    !withCities(
      [city],
      () => renderWalk(id, params),
      () => ($('#app').innerHTML = loadingPage()),
    )
  )
    return;
  const st = cmnState(id),
    d = st.d,
    today = tlToday(),
    dates = rdDates(),
    onTrip = st.on && dates && today >= dates.first && today <= dates.last,
    set = cmnAll(id).from || st.on,
    joins = cmnJoins(st),
    n = st.way.stages.length,
    arrive = d.arrive.filter((x) => !x.year || !st.end || st.end.startsWith(x.year));
  document.title = `${d.name} · Tandem Roads`;
  $('#app').innerHTML =
    `<div class="wrap jn-page">${jnBack()}<section class="cityhero jn-hero">${photoTag(city, '', false)}<span class="hero-credit">${photoCredit(city)}</span><div class="cityherotext"><h1>${esc(d.name)}</h1><p>${esc(st.from ? `${st.way.start} to ${st.way.end || d.goal}, ${tpRange(st.from, st.end)}` : d.lede)}</p></div></section>${onTrip ? nuHtml() : ''}${cmnNotes(st)}<details class="jn-fold jn-set" data-keep="cmn-set"${keep ? (keep.has('cmn-set') ? ' open' : '') : set ? '' : ' open'}><summary>${icon('sliders')}<b>My walk</b><small>${esc(`${st.way.name} · ${cmnMany(n, 'day')}`)}</small>${icon('down')}</summary>${jnField(
      'Which way',
      `<div class="cmn-ways" role="group" aria-label="Which way">${Object.entries(d.ways)
        .map(
          ([k, w]) =>
            `<button type="button" class="cmn-way" aria-pressed="${k === st.wayId}" data-action="cmn-way" data-id="${k}"><b>${esc(w.name)}</b><span>From ${esc(w.start)} · ${w.km} km · ${cmnMany(w.stages.length, 'day')}</span><small>${esc(w.note)}</small></button>`,
        )
        .join('')}</div>`,
    )}${st.on || joins ? '' : jnField('First day of walking', `<input type="date" id="cmn-from" aria-label="First day of walking" value="${st.from}">`)}</details><div class="jn-plan">${cmnPlanHtml(st)}</div>${d.rulesIn ? '' : `<h2>${esc(d.rulesT)}</h2>${cmnRulesHtml(st)}`}<h2>Before you go</h2><div class="rd-rows jn-before">${jnRowsHtml(cmnBefore(st), st.tick, 'cmn', d.src)}</div>${cmnPackHtml(st)}<h2>Day by day</h2><section class="jn-day"><header><h3>${esc(st.way.name)}</h3><span>${st.way.km} km</span></header><ol>${st.way.stages
      .map((s, i) => {
        const day = cmnDay(st, i);
        return cmnRow({
          id: s.id,
          ico: 'walk',
          t: cmnTitle(s),
          s: `${cmnKm(s.km)} · ${cmnHours(s)}`,
          right: day ? jnDay(day) : `Day ${i + 1}`,
          done: cmnDone(st, s.id, day),
          now: day === today,
        });
      })
      .join(
        '',
      )}</ol></section>${d.rulesIn ? `<h2>${esc(d.rulesT)}</h2>${cmnRulesHtml(st)}` : ''}<section class="jn-day"><header><h3>${esc(d.arriveT)}</h3></header><ol>${arrive.map((x) => cmnRow({ ...x, right: '', done: st.done[x.id] })).join('')}</ol></section><p class="jn-calm">${esc(d.calm)} Checked ${esc(jnDay(d.checked, { day: 'numeric', month: 'long', year: 'numeric' }))}; what you tick stays on this phone.</p><details class="soft-fold"><summary>All sources</summary>${cmnLinks(st, Object.keys(d.src))}</details>${footer()}</div>`;
  keep?.forEach((k) => $(`.jn-page details[data-keep="${k}"]`)?.setAttribute('open', ''));
  const step = !keep && params?.get('step');
  if (step) cmnSheet(step);
}
function cmnPlan(id) {
  const st = cmnState(id),
    was = { trip: S.trip, days: { ...S.days }, startDate: S.startDate, with: S.with },
    days = { ...S.days, [st.city]: cmnDays(st) },
    joins = cmnJoins(st),
    here = S.trip.includes(st.city),
    at = joins && !here ? cmnAfter(st) : -1;
  // Joining a trip, only the days grow and the other cities stay.
  if (here) S.days = days;
  else if (joins) Object.assign(S, { days, trip: S.trip.toSpliced(at + 1, 0, st.city) });
  else Object.assign(S, { days, trip: [st.city], startDate: st.from, with: '' });
  persist();
  cmnSave(id, { on: true });
  closeModal();
  jnRedraw();
  const say =
    at >= 0
      ? `comes after ${C[S.trip[at]].name} now.`
      : joins
        ? 'is on your trip now.'
        : 'is your trip now.';
  toast(`${st.d.short} ${say}`, {
    label: 'Undo',
    run() {
      Object.assign(S, was);
      persist();
      cmnSave(id, { on: st.on });
      jnRedraw();
    },
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="cmn-"]');
  if (!b) return;
  const { action, id } = b.dataset,
    at = cmnHere(),
    a = cmnAll(at);
  if (action === 'cmn-open') return cmnSheet(id);
  if (action === 'cmn-way') {
    // Another way is another walk: its days and stamps start fresh.
    if (id !== cmnState(at).wayId) cmnSave(at, { way: id, done: {}, stamps: {} });
    return jnRedraw(`[data-action="cmn-way"][data-id="${id}"]`);
  }
  if (action === 'cmn-plan') {
    if (!S.trip.length || a.on || cmnJoins(cmnState(at))) return cmnPlan(at);
    return showModal(jnReplaceHtml('cmn-plan-yes', cmnData(at).the), 'Your trip');
  }
  if (action === 'cmn-plan-yes') return cmnPlan(at);
  if (action === 'cmn-stamp') {
    const st = cmnState(at),
      n = Number(b.dataset.n),
      stamps = { ...st.stamps },
      // The same stamp again takes it back.
      to = stamps[cmnOpen] === n ? n - 1 : n;
    if (to) stamps[cmnOpen] = to;
    else delete stamps[cmnOpen];
    cmnSave(at, { stamps });
    $('#cmn-stamps').outerHTML = cmnStampsHtml(
      cmnState(at),
      st.way.stages.find((s) => s.id === cmnOpen),
    );
    $(`#cmn-stamps [data-n="${n}"]`)?.focus({ preventScroll: true });
  } else if (action === 'cmn-done') {
    const st = cmnState(at),
      done = { ...st.done },
      i = st.way.stages.findIndex((s) => s.id === id),
      day = i < 0 ? '' : cmnDay(st, i);
    if (b.dataset.key === '1') done[id] = true;
    else {
      delete done[id];
      if (day) {
        const left = nuDone(day).filter((x) => x !== 'walk-' + id);
        lvSet(nuDoneKey(day), left.join(','));
      }
    }
    cmnSave(at, { done });
    closeModal('user');
    jnRedraw(`[data-action="cmn-open"][data-id="${id}"]`);
    brDraw();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t.closest?.('.jn-page')) return;
  const { cmnTick, cmnPack } = t.dataset,
    at = cmnHere();
  if (cmnTick || cmnPack) {
    const [k, key, attr] = cmnTick ? ['tick', cmnTick, 'tick'] : ['pack', cmnPack, 'pack'],
      x = { ...cmnAll(at)[k] };
    if (t.checked) x[key] = true;
    else delete x[key];
    cmnSave(at, { [k]: x });
    jnRedraw(`[data-cmn-${attr}="${key}"]`);
  } else if (t.id === 'cmn-from' && (!t.value || validDate(t.value))) {
    cmnSave(at, { from: t.value });
    jnRedraw('#cmn-from');
  }
});
