// The Buddhist circuit's own page (#/journey/buddha), with its sheet for each holy place. What it is
// made of, and what the trip needs from it, is src/circuit.js. Few open it, so it comes with the
// last script (scripts/app-files.mjs).
const crcFits = (st) => st.way.stops.every(([id, n]) => crcStay(id) >= n);

// ---------------------------------------------------------------- one holy place
const crcLinks = (keys) => jnLinks(keys, crcData().src);
const crcRules = (d) =>
  `<ol class="jn-do cmn-rules">${d.rules.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>${crcLinks(d.rulesSrc)}`;
function crcSheet(key) {
  const st = crcState(),
    id = st.cities.find((x) => st.d.stages[x].id === key);
  if (!id) return;
  const s = st.d.stages[id],
    day = st.starts[id],
    done = crcDone(st, id),
    list = (l) => `<ul class="jn-kit">${l.map((t) => `<li>${t}</li>`).join('')}</ul>`;
  showModal(
    `<div class="modalcontent jn-sheet"><h2 id="modal-heading" tabindex="-1">${esc(s.t)}</h2><p class="jn-sub">${esc(s.s)}</p>${day ? `<p class="jn-when">${icon('calendar')}<span>${esc(jnDay(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></p>` : ''}${s.p.map((p) => `<p>${esc(p)}</p>`).join('')}${s.do.map((t) => `<p class="jn-all">${icon('info')}<span>${esc(t)}</span></p>`).join('')}<h3>Also here</h3>${list(s.see.map((t) => `${icon('pin')}${esc(t)}`))}<h3>In your bag</h3>${list(crcNeeds(st).map((x) => `${icon(x.ico)}${esc(x.t)}`))}<details class="soft-fold"><summary>At a holy place</summary>${crcRules(st.d)}</details>${crcLinks(s.src)}<div class="jn-foot">${external(mapsDirections([P[s.at]], id === 'varanasi' ? 'driving' : 'walking'), `${icon('route')} Go`, 'btn light')}<button type="button" class="btn" data-action="crc-done" data-id="${id}" data-key="${done ? 0 : 1}">${done ? 'Not done yet' : `${icon('check')} Done`}</button></div></div>`,
    s.t,
  );
}

// ---------------------------------------------------------------- the page
const CRC_LANDS = ['India', 'Nepal'];
const crcJoins = () => S.trip.some((id) => CRC_LANDS.includes(C[id]?.country));
// The trip with this route in it. In India or Nepal already, the other cities stay: the route goes
// after the last of them. Anywhere else it is a trip of its own.
function crcTrip(st) {
  const joins = crcJoins(),
    days = { ...S.days, ...Object.fromEntries(st.way.stops) };
  if (!joins) return st.from && { trip: st.cities, days, startDate: st.from, with: '' };
  const rest = S.trip.filter((id) => !st.cities.includes(id)),
    at = rest.findLastIndex((id) => CRC_LANDS.includes(C[id]?.country));
  return { trip: rest.toSpliced(at < 0 ? rest.length : at + 1, 0, ...st.cities), days };
}
function crcNotes(st) {
  const out = [],
    note = (ico, b, t, bad) =>
      out.push(
        `<p class="jn-note${bad ? ' bad' : ''}">${icon(ico)}<span>${b ? `<b>${esc(b)}</b> ` : ''}${esc(t)}</span></p>`,
      ),
    day = st.from || (crcJoins() && S.startDate) || '',
    m = day && Number(day.slice(5, 7));
  for (const w of st.d.warn) if (w.m.includes(m)) note(w.ico, w.b, w.t, w.bad);
  for (const f of st.d.fest)
    if (st.from && f.on >= st.from && f.on <= st.end) note('calendar', '', f.t);
  return out.join('');
}
// Said right where the way was picked, not up under the cover.
const crcWarn = ({ way: { warn } }) =>
  warn
    ? `<p class="jn-note bad">${icon(warn[0])}<span><b>${esc(warn[1])}</b> ${esc(warn[2])}</span></p>`
    : '';
function crcPlanHtml(st) {
  if (st.on && crcFits(st))
    return `<a class="btn light" href="#/trip">${icon('check')} On your trip. Open it</a>`;
  const t = crcTrip(st),
    n = st.way.stops.reduce((a, [, k]) => a + k, 0) + st.way.stops.length - 1;
  if (!t) return '<p class="jn-calm">Pick your first day above, and this becomes your trip.</p>';
  return `<button type="button" class="btn" data-action="crc-plan">${icon('calendar')} ${st.on ? 'Update my trip' : crcJoins() ? 'Add it to my trip' : 'Put it on my trip'}</button><small>${n} days, with a day to travel between places</small>`;
}
function crcPackHtml(st) {
  const { kit } = st.d,
    pack = [...st.d.pack, ...(crcNepal(st) ? st.d.packNepal : [])];
  return `<details class="jn-fold" data-keep="crc-pack"><summary>${icon('bag')}<b>What to bring</b><small>${pack.filter((k) => st.pack[k]).length} of ${pack.length}</small>${icon('down')}</summary><ul class="jn-pack">${pack.map((k) => `<li><label><input type="checkbox" data-crc-pack="${k}" ${st.pack[k] ? 'checked' : ''}>${icon(kit[k][0])}<span>${esc(kit[k][1])}</span></label></li>`).join('')}</ul></details>`;
}
function renderCircuit(params, keep = null) {
  headerActive('trip');
  if (
    !withCities(
      [CRC_CITY, 'varanasi', 'kushinagar', 'lumbini'],
      () => renderCircuit(params),
      () => ($('#app').innerHTML = loadingPage()),
    )
  )
    return;
  const st = crcState(),
    d = st.d,
    today = tlToday(),
    dates = rdDates(),
    onTrip = st.on && dates && today >= dates.first && today <= dates.last,
    set = crcAll().from || st.on;
  document.title = `${d.name} · Tandem Roads`;
  $('#app').innerHTML =
    `<div class="wrap jn-page">${jnBack()}<section class="cityhero jn-hero">${photoTag(CRC_CITY, '', false)}<span class="hero-credit">${photoCredit(CRC_CITY)}</span><div class="cityherotext"><h1>${esc(d.name)}</h1><p>${esc(st.from ? tpRange(st.from, st.end) : d.lede)}</p></div></section>${onTrip ? nuHtml() : ''}${crcNotes(st)}<details class="jn-fold jn-set" data-keep="crc-set"${keep ? (keep.has('crc-set') ? ' open' : '') : set ? '' : ' open'}><summary>${icon('sliders')}<b>My route</b><small>${esc(st.way.name)}</small>${icon('down')}</summary>${jnField(
      'Which way',
      `<div class="cmn-ways" role="group" aria-label="Which way">${Object.entries(d.ways)
        .map(
          ([k, w]) =>
            `<button type="button" class="cmn-way" aria-pressed="${k === st.wayId}" data-action="crc-way" data-id="${k}"><b>${esc(w.name)}</b><span>${esc(w.stops.map(([id]) => (id === 'varanasi' ? 'Sarnath' : C[id].name)).join(', '))}</span><small>${esc(w.note)}</small></button>`,
        )
        .join('')}</div>`,
    )}${st.on || crcJoins() ? '' : jnField('First day', `<input type="date" id="crc-from" aria-label="First day" value="${st.from}">`)}</details>${crcWarn(st)}<div class="jn-plan">${crcPlanHtml(st)}</div><h2>The holy places</h2><section class="jn-day"><ol>${st.cities
      .map((id, i) => {
        const s = d.stages[id],
          day = st.starts[id];
        return cmnRow({
          id: s.id,
          act: 'crc-open',
          ico: s.ico,
          t: s.t,
          s: s.s,
          right: day ? jnDay(day) : String(i + 1),
          done: crcDone(st, id),
          now: day === today,
        });
      })
      .join(
        '',
      )}</ol></section><h2>Before you go</h2><div class="rd-rows jn-before">${jnRowsHtml(crcBefore(st), st.tick, 'crc', d.src)}</div>${crcPackHtml(st)}<h2>At a holy place</h2>${crcRules(d)}<p class="jn-calm">${esc(d.calm)} Checked ${esc(jnDay(d.checked, { day: 'numeric', month: 'long', year: 'numeric' }))}; what you tick stays on this phone.</p><details class="soft-fold"><summary>All sources</summary>${crcLinks(Object.keys(d.src))}</details>${footer()}</div>`;
  keep?.forEach((k) => $(`.jn-page details[data-keep="${k}"]`)?.setAttribute('open', ''));
  const step = !keep && params?.get('step');
  if (step) crcSheet(step);
}
const crcSave = (x) => lvSet(CRC_KEY, JSON.stringify({ ...crcAll(), ...x }));
function crcPlan() {
  const st = crcState(),
    t = crcTrip(st),
    joins = crcJoins(),
    was = asSnap(),
    { on } = crcAll();
  if (!t) return;
  const waits = st.on || joins ? '' : jnMakeRoom();
  // Already on the trip: only the days grow, and the order you made stays.
  Object.assign(S, st.on ? { days: t.days } : t);
  wkSet('buddha', true);
  persist();
  crcSave({ on: true });
  closeModal();
  jnRedraw();
  toast(`${crcData().short} is ${joins ? 'on your trip' : 'your trip'} now.${waits}`, {
    label: 'Undo',
    run() {
      asBack(was);
      crcSave({ on });
      jnRedraw();
    },
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="crc-"]');
  if (!b) return;
  const { action, id } = b.dataset;
  if (action === 'crc-open') return crcSheet(id);
  if (action === 'crc-way') {
    crcSave({ way: id });
    return jnRedraw(`[data-action="crc-way"][data-id="${id}"]`);
  }
  if (action === 'crc-plan') {
    if (!S.trip.length || crcState().on || crcJoins()) return crcPlan();
    return showModal(jnReplaceHtml('crc-plan-yes', crcData().the), 'Your trip');
  }
  if (action === 'crc-plan-yes') return crcPlan();
  if (action === 'crc-done') {
    const st = crcState(),
      s = st.d.stages[id],
      done = { ...st.done },
      day = st.starts[id];
    if (b.dataset.key === '1') done[s.id] = true;
    else {
      delete done[s.id];
      if (day) {
        const left = nuDone(day).filter((x) => x !== 'holy-' + s.id);
        lvSet(nuDoneKey(day), left.join(','));
      }
    }
    crcSave({ done });
    closeModal('user');
    jnRedraw(`[data-action="crc-open"][data-id="${s.id}"]`);
    brDraw();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t.closest?.('.jn-page')) return;
  const { crcTick, crcPack } = t.dataset;
  if (crcTick || crcPack) {
    const [k, key] = crcTick ? ['tick', crcTick] : ['pack', crcPack],
      x = { ...crcAll()[k] };
    if (t.checked) x[key] = true;
    else delete x[key];
    crcSave({ [k]: x });
    jnRedraw(`[data-crc-${k}="${key}"]`);
  } else if (t.id === 'crc-from' && (!t.value || validDate(t.value))) {
    crcSave({ from: t.value });
    jnRedraw('#crc-from');
  }
});
