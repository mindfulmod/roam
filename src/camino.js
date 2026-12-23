// The Camino de Santiago (#/journey/camino): the last hundred kilometres, day by day. A cousin of
// Hajj and Umrah (src/journey.js), which draws its rows and shares its styles, but a walk has
// stages, not rites:
//
//   - Four ways to walk it, each long enough for the Compostela, with the stages of Spain's own
//     pilgrim site. Facts and their sources sit in data/camino.json, in Santiago's city file, so
//     a planned trip keeps them for no signal.
//   - On the trip, Santiago's first days are the stages: the day's walk leads Next up with what to
//     carry, and two stamps a day are ticked off, because the Compostela asks for them.
//   - 2027 is a Holy Year. The page says what that adds, and what it does not ask of anyone.
//
// Kept on this phone only (tr-camino).

const CMN_KEY = 'tr-camino';
const CMN_CITY = 'santiago-de-compostela';
const CMN_REST = 2; // days in Santiago after the walk
const cmnData = () => C[CMN_CITY]?.camino || null;

let cmnMemo = ['', null];
function cmnAll() {
  const text = lvGet(CMN_KEY);
  if (cmnMemo[1] && cmnMemo[0] === text) return cmnMemo[1];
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
      way: ['sarria5', 'sarria6', 'tui', 'ferrol'].includes(a.way) ? a.way : 'sarria5',
      from: validDate(a.from) ? a.from : '',
      done: map(a.done, yes),
      stamps: map(a.stamps, (v) => v === 1 || v === 2),
      tick: map(a.tick, yes),
      pack: map(a.pack, yes),
    };
  cmnMemo = [text, out];
  return out;
}
const cmnSave = (x) => lvSet(CMN_KEY, JSON.stringify({ ...cmnAll(), ...x }));
function cmnState() {
  const a = cmnAll(),
    on = a.on && S.trip.includes(CMN_CITY) && Boolean(S.startDate),
    way = cmnData().ways[a.way],
    // On the trip, the trip's own dates count: they can be moved anywhere in the app.
    from = on ? tlToday(cityArrivalDate(CMN_CITY)) : a.from;
  return { ...a, wayId: a.way, way, on, from, end: from && tpShift(from, way.stages.length - 1) };
}
const cmnLive = () => (cmnAll().on && cmnData() && cmnState().on ? cmnState() : null);
const cmnDay = (st, i) => st.from && tpShift(st.from, i);
const cmnDone = (st, id, day) =>
  Boolean(st.done[id] || (st.on && day && nuDone(day).includes('walk-' + id)));
const cmnKm = (n) => `${String(n)} km`;
const cmnHours = (h) => `about ${h % 1 ? `${Math.floor(h)}½` : h} h`;
const cmnTitle = (s) => `${s.a} to ${s.b}`;

// ---------------------------------------------------------------- the trip
const cmnNeeds = (s) =>
  [...cmnData().day, ...(s.bring || [])].map((k) => ({
    id: 'ck-' + k,
    ico: cmnData().kit[k][0],
    t: cmnData().kit[k][1],
  }));
const cmnShop = (id) => (id.startsWith('ck-') ? cmnData()?.kit[id.slice(3)]?.[2] || '' : '');
// Today's walk for Next up; once it is done, or in the evening, tomorrow's.
function cmnNext(today, mins) {
  const st = cmnLive();
  if (!st) return null;
  const n = tpDays(st.from, today),
    s = st.way.stages[n],
    line = (x, far) => ({
      id: 'walk-' + x.id,
      rite: `#/journey/camino?step=${x.id}`,
      title: cmnTitle(x),
      ico: 'walk',
      way: `${far ? 'Tomorrow · ' : ''}${cmnKm(x.km)} · ${cmnHours(x.h)}`,
      needs: cmnNeeds(x),
      far,
    });
  if (n >= 0 && s && mins < 20 * 60 && !cmnDone(st, s.id, today)) return line(s, false);
  const next = n >= -1 && st.way.stages[n + 1];
  return next && (mins >= 15 * 60 || (s && cmnDone(st, s.id, today))) ? line(next, true) : null;
}
// Santiago's first days are the walk; its sights share the days after it.
function cmnSchedule(c, sch) {
  const st = c.id === CMN_CITY && cmnLive();
  if (!st) return null;
  const n = st.way.stages.length,
    free = Math.max(0, sch.bins.length - n),
    // A day someone set by hand keeps its stops.
    kept = new Set(sch.bins.filter((b) => b.agreed).flatMap((b) => b.items.map((p) => p.id))),
    sights = sch.bins.flatMap((b) => b.items).filter((p) => !kept.has(p.id)),
    per = Math.ceil(sights.length / (free || 1));
  return {
    ...sch,
    unplaced: free ? sch.unplaced : [...sch.unplaced, ...sights],
    bins: sch.bins.map((bin, i) => {
      const s = st.way.stages[i];
      if (s) {
        const label = `Camino: ${cmnTitle(s)}`;
        if (bin.agreed) return { ...bin, label };
        const sub = `${cmnKm(s.km)} · ${cmnHours(s.h)}`,
          href = `#/journey/camino?step=${s.id}`;
        return { items: [], hours: s.h, excursion: true, label, note: '', rite: label, sub, href };
      }
      if (bin.agreed) return bin;
      const items = sights.slice((i - n) * per, (i - n + 1) * per);
      const hours = plannedHours(items);
      return { ...bin, items, hours, extras: [], label: '', note: '', excursion: false };
    }),
  };
}
const cmnFits = (st) => (S.days[CMN_CITY] || C[CMN_CITY].days) >= st.way.stages.length;
function cmnReadyRow() {
  const st = cmnLive();
  if (!st) return null;
  const list = cmnBefore(st),
    left = list.filter((x) => !st.tick[x.id]),
    late = left.find((x) => x.late),
    first = late || left[0],
    fits = cmnFits(st);
  return {
    id: 'rite',
    ico: 'walk',
    title: 'The Camino: before you walk',
    short: !fits
      ? 'Santiago needs more days for this walk'
      : first
        ? `Next: ${first.t}${first.when ? ` · ${first.when}` : ''}`
        : 'All ticked',
    due: 200,
    warn: !fits || Boolean(late),
    auto: fits && !left.length,
    more: `<p>${left.length ? `${left.length} of ${list.length} still to do.` : 'Everything is ticked.'}</p><a class="btn light small" href="#/journey/camino">${icon('walk')} Open the Camino plan</a>`,
  };
}
const cmnBefore = (st) =>
  jnDated(
    cmnData().before.map((x) => [x, st.from && tpShift(st.from, -x.by)]),
    st.from,
  );

// ---------------------------------------------------------------- one day, or one thing to do there
let cmnOpen = '';
const cmnLinks = (keys) => jnLinks(keys, cmnData().src);
const cmnStampsHtml = (st, s) => {
  const n = st.stamps[s.id] || 0;
  return `<div class="cmn-stamps" id="cmn-stamps" role="group" aria-label="Stamps today">${[1, 2]
    .map(
      (k) =>
        `<button type="button" class="cmn-stamp" data-action="cmn-stamp" data-n="${k}" aria-pressed="${n >= k}" aria-label="Stamp ${k} of 2">${icon(n >= k ? 'check' : 'plus')}</button>`,
    )
    .join(
      '',
    )}<p aria-live="polite">${n > 1 ? 'Both stamps in' : `${n} of 2 stamps today`}<small>Churches, cafés, hostels and town halls have one</small></p></div>`;
};
function cmnSheet(id) {
  const st = cmnState(),
    d = cmnData(),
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
    `<div class="modalcontent jn-sheet"><h2 id="modal-heading" tabindex="-1">${esc(title)}</h2><p class="jn-sub">${esc(i < 0 ? s.s : `Day ${i + 1} of ${st.way.stages.length} · ${cmnKm(s.km)} · ${cmnHours(s.h)} of walking`)}</p>${day ? `<p class="jn-when">${icon('calendar')}<span>${esc(jnDay(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></p>` : ''}${
      i < 0
        ? s.p.map((p) => `<p>${esc(p)}</p>`).join('')
        : `${(s.do || []).map((t) => `<p class="jn-all">${icon('info')}<span>${esc(t)}</span></p>`).join('')}${cmnStampsHtml(st, s)}<h3>On the way</h3>${list(
            s.see.map((t) => `${icon('pin')}${esc(t)}`),
            'jn-kit',
          )}<h3>In your bag</h3>${list(
            cmnNeeds(s).map((x) => `${icon(x.ico)}${esc(x.t)}`),
            'jn-kit',
          )}<p class="jn-calm">Follow the yellow arrows. Emergency: 112.</p>`
    }${cmnLinks(s.src)}<div class="jn-foot">${external(where, `${icon('route')} ${i < 0 ? 'Go' : 'Map'}`, 'btn light')}<button type="button" class="btn" data-action="cmn-done" data-id="${id}" data-key="${done ? 0 : 1}">${done ? 'Not done yet' : `${icon('check')} Done`}</button></div></div>`,
    title,
  );
}

// ---------------------------------------------------------------- the page
function cmnNotes(st) {
  const h = cmnData().holy,
    out = [],
    note = (ico, html, bad) =>
      out.push(`<p class="jn-note${bad ? ' bad' : ''}">${icon(ico)}<span>${html}</span></p>`);
  if (st.on && !cmnFits(st))
    note(
      'info',
      `<b>Your trip is shorter than this walk.</b> Give Santiago at least ${st.way.stages.length} days.`,
      true,
    );
  if (!st.end || (st.end >= h.opens && st.end <= h.closes))
    note(
      'key',
      '<b>2027 is a Holy Year.</b> The cathedral’s Holy Door is open from 31 December 2026 to the end of 2027. Expect more walkers, and book beds early.',
    );
  if (st.end && h.busy.some(([a, b]) => st.end >= a && st.end <= b))
    note('friends', '<b>You arrive in one of the busiest weeks.</b> Queues are longest then.');
  const m = st.from && Number(st.from.slice(5, 7)),
    wet = m && C[CMN_CITY].climate?.wet?.[m - 1];
  if (wet >= 12)
    note('umbrella', `Rain on about ${wet} days in ${MONTHS_LONG[m - 1]}. Pack for wet feet.`);
  if (m && (m >= 11 || m <= 3))
    note('home', 'Many hostels close for the winter. Check each night before you set off.');
  return out.join('');
}
function cmnRow({ id, ico, t, s, right, done, now }) {
  return `<li class="${done ? 'done' : ''}${now ? ' now' : ''}"><button type="button" data-action="cmn-open" data-id="${id}"><i>${icon(done ? 'check' : ico)}</i><span><b>${esc(t)}</b><small>${esc(s)}</small></span><time>${esc(now ? 'Today' : right)}</time>${done ? '<span class="sr-only">Done</span>' : ''}</button></li>`;
}
function cmnPackHtml(st) {
  const { pack, kit } = cmnData();
  return `<details class="jn-fold" data-keep="cmn-pack"><summary>${icon('bag')}<b>Pack light</b><small>${pack.filter((k) => st.pack[k]).length} of ${pack.length}</small>${icon('down')}</summary><ul class="jn-pack">${pack.map((k) => `<li><label><input type="checkbox" data-cmn-pack="${k}" ${st.pack[k] ? 'checked' : ''}>${icon(kit[k][0])}<span>${esc(kit[k][1])}</span></label></li>`).join('')}</ul></details>`;
}
function cmnTrip(st) {
  return (
    st.from && {
      trip: [CMN_CITY],
      days: { [CMN_CITY]: st.way.stages.length + CMN_REST },
      startDate: st.on ? S.startDate : st.from,
    }
  );
}
function renderCamino(params, keep = null) {
  headerActive('trip');
  if (
    !withCities(
      [CMN_CITY],
      () => renderCamino(params),
      () => ($('#app').innerHTML = loadingPage()),
    )
  )
    return;
  const d = cmnData(),
    st = cmnState(),
    today = tlToday(),
    dates = rdDates(),
    onTrip = st.on && dates && today >= dates.first && today <= dates.last,
    trip = cmnTrip(st),
    set = cmnAll().from,
    arrive = d.arrive.filter((x) => !x.year || !st.end || st.end.startsWith(x.year));
  document.title = 'Camino de Santiago · Tandem Roads';
  $('#app').innerHTML =
    `<div class="wrap jn-page"><section class="cityhero jn-hero">${photoTag(CMN_CITY, '', false)}<span class="hero-credit">${photoCredit(CMN_CITY)}</span><div class="cityherotext"><h1>Camino de Santiago</h1><p>${esc(st.from ? `${st.way.start} to Santiago, ${tpRange(st.from, st.end)}` : 'The last 100 km, on foot')}</p></div></section>${onTrip ? nuHtml() : ''}${cmnNotes(st)}<details class="jn-fold jn-set" data-keep="cmn-set"${keep ? (keep.has('cmn-set') ? ' open' : '') : set ? '' : ' open'}><summary>${icon('sliders')}<b>My walk</b><small>${esc(`${st.way.start} · ${st.way.stages.length} days`)}</small>${icon('down')}</summary>${jnField(
      'Which way',
      `<div class="cmn-ways" role="group" aria-label="Which way">${Object.entries(d.ways)
        .map(
          ([k, w]) =>
            `<button type="button" class="cmn-way" aria-pressed="${k === st.wayId}" data-action="cmn-way" data-id="${k}"><b>${esc(w.name)}</b><span>From ${esc(w.start)} · ${w.km} km · ${w.stages.length} days</span><small>${esc(w.note)}</small></button>`,
        )
        .join('')}</div>`,
    )}${st.on ? '' : jnField('First day of walking', `<input type="date" id="cmn-from" aria-label="First day of walking" value="${st.from}">`)}</details><div class="jn-plan">${
      !trip
        ? '<p class="jn-calm">Pick your first day above, and this becomes your trip.</p>'
        : st.on && cmnFits(st)
          ? `<a class="btn light" href="#/trip">${icon('check')} On your trip. Open it</a>`
          : `<button type="button" class="btn" data-action="cmn-plan">${icon('calendar')} ${st.on ? 'Update my trip' : 'Put it on my trip'}</button><small>${st.way.stages.length} days of walking and ${CMN_REST} in Santiago</small>`
    }</div><h2>What the Compostela asks</h2><ol class="jn-do cmn-rules">${d.rules.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>${cmnLinks(['office', 'faq'])}<h2>Before you go</h2><div class="rd-rows jn-before">${jnRowsHtml(cmnBefore(st), st.tick, 'cmn', d.src)}</div>${cmnPackHtml(st)}<h2>Day by day</h2><section class="jn-day"><header><h3>${esc(st.way.name)}</h3><span>${st.way.km} km</span></header><ol>${st.way.stages
      .map((s, i) => {
        const day = cmnDay(st, i);
        return cmnRow({
          id: s.id,
          ico: 'walk',
          t: cmnTitle(s),
          s: `${cmnKm(s.km)} · ${cmnHours(s.h)}`,
          right: day ? jnDay(day) : `Day ${i + 1}`,
          done: cmnDone(st, s.id, day),
          now: day === today,
        });
      })
      .join(
        '',
      )}</ol></section><section class="jn-day"><header><h3>In Santiago</h3></header><ol>${arrive.map((x) => cmnRow({ ...x, right: '', done: st.done[x.id] })).join('')}</ol></section><p class="jn-calm">Pilgrims have walked here for more than a thousand years, for faith and for many other reasons. All are welcome on the road. Checked ${esc(jnDay(d.checked, { day: 'numeric', month: 'long', year: 'numeric' }))}; what you tick stays on this phone.</p><details class="soft-fold"><summary>All sources</summary>${cmnLinks(Object.keys(d.src))}</details>${footer()}</div>`;
  keep?.forEach((k) => $(`.jn-page details[data-keep="${k}"]`)?.setAttribute('open', ''));
  const step = !keep && params?.get('step');
  if (step) cmnSheet(step);
}
function cmnPlan() {
  const st = cmnState(),
    t = cmnTrip(st),
    was = { trip: S.trip, days: { ...S.days }, startDate: S.startDate, with: S.with },
    a = cmnAll();
  // Already on the trip: only the days grow, the other cities stay.
  Object.assign(
    S,
    st.on ? { days: { ...S.days, ...t.days } } : { ...t, days: { ...S.days, ...t.days }, with: '' },
  );
  persist();
  cmnSave({ on: true });
  closeModal();
  jnRedraw();
  toast('The Camino is your trip now.', {
    label: 'Undo',
    run() {
      Object.assign(S, was);
      persist();
      cmnSave({ on: a.on });
      jnRedraw();
    },
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="cmn-"]');
  if (!b) return;
  const { action, id } = b.dataset,
    a = cmnAll();
  if (action === 'cmn-open') return cmnSheet(id);
  if (action === 'cmn-way') {
    // Another way is another walk: its days and stamps start fresh.
    if (id !== a.way) cmnSave({ way: id, done: {}, stamps: {} });
    return jnRedraw(`[data-action="cmn-way"][data-id="${id}"]`);
  }
  if (action === 'cmn-plan') {
    if (!S.trip.length || a.on) return cmnPlan();
    return showModal(jnReplaceHtml('cmn-plan-yes', 'the Camino'), 'Your trip');
  }
  if (action === 'cmn-plan-yes') return cmnPlan();
  if (action === 'cmn-stamp') {
    const st = cmnState(),
      n = Number(b.dataset.n),
      stamps = { ...st.stamps },
      // The same stamp again takes it back.
      to = stamps[cmnOpen] === n ? n - 1 : n;
    if (to) stamps[cmnOpen] = to;
    else delete stamps[cmnOpen];
    cmnSave({ stamps });
    $('#cmn-stamps').outerHTML = cmnStampsHtml(
      cmnState(),
      st.way.stages.find((s) => s.id === cmnOpen),
    );
    $(`#cmn-stamps [data-n="${n}"]`)?.focus({ preventScroll: true });
  } else if (action === 'cmn-done') {
    const st = cmnState(),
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
    cmnSave({ done });
    closeModal('user');
    jnRedraw(`[data-action="cmn-open"][data-id="${id}"]`);
    brDraw();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t.closest?.('.jn-page')) return;
  const { cmnTick, cmnPack } = t.dataset;
  if (cmnTick || cmnPack) {
    const [k, key, attr] = cmnTick ? ['tick', cmnTick, 'tick'] : ['pack', cmnPack, 'pack'],
      x = { ...cmnAll()[k] };
    if (t.checked) x[key] = true;
    else delete x[key];
    cmnSave({ [k]: x });
    jnRedraw(`[data-cmn-${attr}="${key}"]`);
  } else if (t.id === 'cmn-from' && (!t.value || validDate(t.value))) {
    cmnSave({ from: t.value });
    jnRedraw('#cmn-from');
  }
});
