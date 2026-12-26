// The pages of the long walks (#/journey/camino, /kumano, /shikoku, /tmb, /av1), with the sheet for each day.
// What a walk is, and what the trip needs from it, is src/walks.js. Few open them, so they come with
// the last script (scripts/app-files.mjs).

// ---------------------------------------------------------------- one day, or one thing to do there
let cmnOpen = '';
// The walk whose page is open.
const cmnHere = () => location.hash.split(/[/?]/)[2];
const cmnSave = (id, x) => lvSet('tr-' + id, JSON.stringify({ ...cmnAll(id), ...x }));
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
// ---------------------------------------------------------------- hut to hut
const cmnM = (n) => `${n.toLocaleString('en-CA')} m`;
// The whole way as one road by height: a hut where you sleep, a peak where you cross.
function cmnRiseHtml(st) {
  const { alt } = st.d;
  if (!alt) return '';
  const S1 = st.way.stages,
    W = 360,
    x = (i) => 14 + (i * (W - 28)) / (S1.length * 2),
    y = (m) => 104 - ((m - 900) / 1700) * 72,
    pts = [[x(0), y(alt[S1[0].a])]],
    top = Math.max(...S1.map((s) => s.high[1]));
  S1.forEach((s, i) => {
    // A day that only climbs or only falls has its high point at one end.
    const flat = [alt[s.a], alt[s.b]].includes(s.high[1]);
    pts.push(
      [x(i * 2 + 1), y(flat ? (alt[s.a] + alt[s.b]) / 2 : s.high[1])],
      [x(i * 2 + 2), y(alt[s.b])],
    );
  });
  const f = (n) => n.toFixed(1),
    path = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${f(a)} ${f(b)}`).join(' '),
    nights = cmnNights(st).length,
    marks = S1.map((s, i) => {
      const [a, b] = pts[i * 2 + 2],
        [p, q] = pts[i * 2 + 1],
        bed = i < nights,
        // The top may be a hut you walk up to or set off from: its height is written there, once.
        peak = s.high[1] === top && !(i && S1[i - 1].high[1] === top),
        [u, v] = alt[s.b] === top ? [a, b] : alt[s.a] === top ? pts[i * 2] : [p, q];
      return `<g class="hi-dot${bed ? ' up' : ''}">${peak ? `<text x="${f(u)}" y="${f(v - 11)}" text-anchor="middle">${cmnM(top)}</text>` : ''}${bed ? `<path class="cmn-hut" d="M${f(a - 7)} ${f(b)}l7-7 7 7v7h-14z"/>` : `<circle cx="${f(a)}" cy="${f(b)}" r="5"/>`}<text class="hi-name" x="${f(p)}" y="128" text-anchor="middle">${i + 1}</text></g>`;
    }).join(''),
    up = S1.reduce((n, s) => n + s.up, 0);
  return `<figure class="cmn-rise"><svg class="hi-road" viewBox="0 0 ${W} 134" role="img" aria-label="${esc(`${S1.length} days by height. ${S1.map((s, i) => `Day ${i + 1}: up ${s.up} metres, down ${s.down}`).join('. ')}`)}"><path class="hi-ridge" d="${path} L${W - 14} 112 L14 112Z"/><path class="hi-lane" d="${path}"/><path class="hi-mid" d="${path}"/>${marks}</svg><figcaption>${icon('peak')}<span>${esc(`${cmnM(up)} up in ${S1.length} days. The highest point is ${S1.find((s) => s.high[1] === top).high[0]}.`)}</span></figcaption></figure>`;
}
// Is this hut shut that night? Only where the hut has said its dates for that year.
const cmnShut = (h, day) =>
  Boolean(h.open && day && day.slice(0, 4) === h.open[0].slice(0, 4)) &&
  (day < h.open[0] || day > h.open[1]);
const cmnShort = (day) => jnDay(day, { day: 'numeric', month: 'short' });
function cmnBedsHtml(st, i) {
  const night = cmnNights(st)[i];
  if (!night) return '';
  const { s, bed, day } = night,
    list = st.d.beds[s.beds],
    own = bed && !night.hut,
    facts = (h) =>
      [
        h.m && !h.town ? cmnM(h.m) : '',
        h.eur ? `€${h.eur} with dinner` : h.chf ? `CHF ${h.chf} with dinner` : '',
        h.cash ? 'bring cash' : '',
      ]
        .filter(Boolean)
        .join(' · ');
  return `<section id="cmn-beds"><h3>Your bed ${day ? `on ${esc(jnDay(day))}` : 'that night'}</h3><div class="cmn-ways" role="group" aria-label="Your bed">${list
    .map((h) => {
      const shut = cmnShut(h, day);
      return `<button type="button" class="cmn-way" data-action="cmn-bed" data-key="${esc(h.n)}" aria-pressed="${bed?.n === h.n}"><b>${esc(h.n)}</b>${facts(h) ? `<span>${esc(facts(h))}</span>` : ''}<small>${shut ? `Shut that night. Open ${esc(cmnShort(h.open[0]))} to ${esc(cmnShort(h.open[1]))}` : esc(h.s)}</small></button>`;
    })
    .join(
      '',
    )}</div><label class="cmn-own"><span>Somewhere else</span><input type="text" id="cmn-own" maxlength="60" placeholder="Name of the hut or hotel" value="${own ? esc(bed.n) : ''}"></label>${
    bed
      ? `<label class="cmn-ok"><input type="checkbox" id="cmn-booked" ${bed.ok ? 'checked' : ''}><b>Booked</b>${bed.was ? `<small>It was for ${esc(jnDay(bed.was))}</small>` : ''}</label>`
      : ''
  }<div class="cmn-book">${external(
    night.hut?.url || st.d.huts.site[1],
    `${night.hut?.own ? 'Books on its own site' : 'See free beds'} ↗`,
    'btn light small',
  )}<small>${esc(st.d.huts.say)}. Prices seen ${esc(jnDay(st.d.checked, { month: 'long', year: 'numeric' }))}.</small></div></section>`;
}
// The plan in words, for the friends walking too and for someone at home.
function cmnSendText(st) {
  const beds = new Map(cmnNights(st).map((x) => [x.i, x.bed])),
    mute = st.way.stages.map((s, i) => [s, cmnDay(st, i)]).filter(([s]) => s.mute),
    back = cmnBack(st);
  return [
    `${st.d.name}${st.from ? `, ${tpRange(st.from, st.end)}` : ''}`,
    ...st.way.stages.map((s, i) => {
      const day = cmnDay(st, i),
        bed = beds.get(i);
      return `${day ? jnDay(day) : `Day ${i + 1}`}: ${cmnTitle(s)}, ${cmnKm(s.km)}.${beds.has(i) ? ` Sleeping: ${bed ? `${bed.n}${bed.ok ? '' : ` (${cmnNot(bed).replace(/^./, (x) => x.toLowerCase())})`}` : 'not picked yet'}` : ''}`;
    }),
    back && `${st.end ? jnDay(tpShift(st.end, 1)) : 'Then'}: ${back.t}`,
    mute.length &&
      `Often no phone signal${
        mute[0][1]
          ? ` on ${listNames(mute.map((x) => cmnShort(x[1])))}`
          : ` on days ${st.way.stages
              .map((s, i) => (s.mute ? i + 1 : 0))
              .filter(Boolean)
              .join(' and ')}`
      }, so don’t worry if we are quiet.`,
    st.d.patchy && 'Phone signal comes and goes up there, so don’t worry if we are quiet.',
    'If you need to reach help there: 112.',
  ]
    .filter(Boolean)
    .join('\n');
}
const cmnSendHtml = (st) =>
  st.d.huts
    ? `<button type="button" class="btn light small cmn-send" data-action="cmn-send">${icon('share')} Send it to friends and home</button>`
    : '';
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
    `<div class="modalcontent jn-sheet"><h2 id="modal-heading" tabindex="-1">${esc(title)}</h2><p class="jn-sub">${esc(i < 0 ? s.s : `Day ${i + 1} of ${st.way.stages.length} · ${cmnKm(s.km)} · ${cmnHours(s)} of walking`)}</p>${s?.up ? `<ul class="cmn-facts"><li>${icon('up')}<b>${cmnM(s.up)}</b> up</li><li>${icon('down')}<b>${cmnM(s.down)}</b> down</li><li>${icon('peak')}<b>${cmnM(s.high[1])}</b> ${esc(s.high[0])}</li></ul>` : ''}${day ? `<p class="jn-when">${icon('calendar')}<span>${esc(jnDay(day, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></p>` : ''}${
      i < 0
        ? s.p.map((p) => `<p>${esc(p)}</p>`).join('')
        : `${(s.do || []).map((t) => `<p class="jn-all">${icon('info')}<span>${esc(t)}</span></p>`).join('')}${cmnStampsHtml(st, s)}${s.out ? `<h3>Tired, or a storm coming?</h3><p>${esc(s.out)}</p><p class="jn-calm">Buses and lifts as they ran in summer 2026. Check this year’s times.</p>` : ''}${st.d.huts ? cmnBedsHtml(st, i) : ''}<h3>On the way</h3>${list(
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
      `<b>Your trip is shorter than this walk.</b> Give ${esc(cmnTown(st))} at least ${st.gap + st.way.stages.length + (cmnBack(st) ? 1 : 0)} days.`,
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
  const land = st.on && st.d.huts && st.from && S.trip[0] === st.city && feLanding();
  if (land && st.gap <= land.off)
    note(
      'plane',
      `<b>You land ${st.gap < land.off ? 'after' : 'on'} your first day of walking.</b> Sleep a night in ${esc(cmnTown(st))} first.`,
      true,
    );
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
function cmnRow({ id, act = 'cmn-open', ico, t, s, right, done, now, bed }) {
  return `<li class="${done ? 'done' : ''}${now ? ' now' : ''}"><button type="button" data-action="${act}" data-id="${id}"><i>${icon(done ? 'check' : ico)}</i><span><b>${esc(t)}</b><small>${esc(s)}</small>${bed ? `<small class="cmn-bed${bed.ok ? ' ok' : ''}">${icon(bed.ok ? 'check' : 'home')}${esc(bed.n || 'Pick a bed')}${bed.was ? ` · ${esc(cmnNot(bed).replace('B', 'b'))}` : ''}</small>` : ''}</span><time>${esc(now ? 'Today' : right)}</time>${done ? '<span class="sr-only">Done</span>' : ''}</button></li>`;
}
function cmnPackHtml(st) {
  const { pack, kit } = st.d;
  return `<details class="jn-fold" data-keep="cmn-pack"><summary>${icon('bag')}<b>Pack light</b><small>${pack.filter((k) => st.pack[k]).length} of ${pack.length}</small>${icon('down')}</summary><ul class="jn-pack">${pack.map((k) => `<li><label><input type="checkbox" data-cmn-pack="${k}" ${st.pack[k] ? 'checked' : ''}>${icon(kit[k][0])}<span>${esc(kit[k][1])}</span></label></li>`).join('')}</ul></details>`;
}
const cmnDays = (st, gap = st.gap) => gap + st.way.stages.length + st.d.rest;
const cmnMany = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function cmnPlanHtml(st) {
  const joins = cmnJoins(st),
    days = `${cmnMany(st.way.stages.length, 'day')} of walking and ${st.d.rest} ${st.d.id === 'camino' ? 'in Santiago' : st.way.out ? 'to get back and fly home' : 'to rest and look around'}`;
  if (st.on && cmnFits(st))
    return `<a class="btn light" href="#/trip">${icon('check')} On your trip. Open it</a>`;
  if (!st.from && !joins)
    return '<p class="jn-calm">Pick your first day above, and this becomes your trip.</p>';
  const after = joins && !S.trip.includes(st.city) && C[S.trip[cmnAfter(st)]].name;
  return `<button type="button" class="btn" data-action="cmn-plan">${icon('calendar')} ${st.on ? 'Update my trip' : joins ? 'Add it to my trip' : 'Put it on my trip'}</button><small>${esc(after ? `After ${after}: a day to travel, then ${days}` : st.d.huts && !st.on ? `A night in ${cmnTown(st)} first, then ${days}` : days)}</small>`;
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
    arrive = cmnMine(st, d.arrive).filter((x) => !x.year || !st.end || st.end.startsWith(x.year)),
    nights = cmnNights(st);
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
    )}${(st.on || joins) && !(st.on && d.huts) ? '' : jnField('First day of walking', `<input type="date" id="cmn-from" aria-label="First day of walking" value="${st.from}">`)}</details><div class="jn-plan">${cmnPlanHtml(st)}</div>${cmnRiseHtml(st)}${d.rulesIn ? '' : `<h2>${esc(d.rulesT)}</h2>${cmnRulesHtml(st)}`}<h2>Before you go</h2><div class="rd-rows jn-before">${jnRowsHtml(cmnBefore(st), st.tick, 'cmn', d.src)}</div>${cmnPackHtml(st)}<h2>Day by day</h2><section class="jn-day"><header><h3>${esc(st.way.name)}</h3><span>${st.way.km} km${nights.length ? ` · ${nights.filter((x) => x.bed?.ok).length} of ${nights.length} beds booked` : ''}</span></header><ol>${st.way.stages
      .map((s, i) => {
        const day = cmnDay(st, i);
        return cmnRow({
          id: s.id,
          ico: 'walk',
          t: cmnTitle(s),
          s: `${cmnKm(s.km)} · ${cmnHours(s)}${cmnUp(s)}`,
          bed: nights[i] && (nights[i].bed || {}),
          right: day ? jnDay(day) : `Day ${i + 1}`,
          done: cmnDone(st, s.id, day),
          now: day === today,
        });
      })
      .join(
        '',
      )}</ol>${cmnSendHtml(st)}</section>${d.rulesIn ? `<h2>${esc(d.rulesT)}</h2>${cmnRulesHtml(st)}` : ''}<section class="jn-day"><header><h3>${esc(d.arriveT)}</h3></header><ol>${arrive.map((x) => cmnRow({ ...x, right: '', done: st.done[x.id] })).join('')}</ol></section><p class="jn-calm">${esc(d.calm)} Checked ${esc(jnDay(d.checked, { day: 'numeric', month: 'long', year: 'numeric' }))}; what you tick stays on this phone.</p><details class="soft-fold"><summary>All sources</summary>${cmnLinks(st, Object.keys(d.src))}</details>${footer()}</div>`;
  keep?.forEach((k) => $(`.jn-page details[data-keep="${k}"]`)?.setAttribute('open', ''));
  const step = !keep && params?.get('step');
  if (step) cmnSheet(step);
}
function cmnPlan(id) {
  const st = cmnState(id),
    was = asSnap(),
    { on } = cmnAll(id),
    joins = cmnJoins(st),
    here = S.trip.includes(st.city),
    waits = joins ? '' : jnMakeRoom(),
    at = joins && !here ? cmnAfter(st) : -1;
  let days = { ...S.days, [st.city]: cmnDays(st, st.gap) },
    { gap } = st;
  // Joining a trip, only the days grow and the other cities stay.
  if (here) S.days = days;
  else if (joins) Object.assign(S, { days, trip: S.trip.toSpliced(at + 1, 0, st.city) });
  else {
    Object.assign(S, { days, trip: [st.city], startDate: st.from, with: '' });
    if (st.d.huts) {
      // Land, sleep, then walk: from far away the trip starts the day before you land.
      gap = 1 + (feLanding()?.off || 0);
      days = { ...days, [st.city]: cmnDays(st, gap) };
      Object.assign(S, { days, startDate: tpShift(st.from, -gap) });
    }
  }
  wkSet(id, true);
  persist();
  cmnSave(id, { on: true, gap });
  closeModal();
  jnRedraw();
  const say =
    at >= 0
      ? `comes after ${C[S.trip[at]].name} now.`
      : joins
        ? 'is on your trip now.'
        : 'is your trip now.';
  toast(`${st.d.short} ${say}${waits}`, {
    label: 'Undo',
    run() {
      asBack(was);
      cmnSave(id, { on, gap: st.gap });
      jnRedraw();
    },
  });
}
const cmnIdx = (at) => cmnState(at).way.stages.findIndex((s) => s.id === cmnOpen);
// The bed for the night of the open sheet. The sheet and the page under it say it at once.
function cmnBedSet(at, bed, from) {
  const beds = { ...cmnAll(at).beds },
    focus = from.id ? '#' + from.id : `#cmn-beds [data-key="${CSS.escape(from.dataset.key)}"]`;
  if (bed) beds[cmnOpen] = bed.ok ? { ...bed, day: cmnDay(cmnState(at), cmnIdx(at)) } : bed;
  else delete beds[cmnOpen];
  cmnSave(at, { beds });
  $('#cmn-beds').outerHTML = cmnBedsHtml(cmnState(at), cmnIdx(at));
  $(focus)?.focus({ preventScroll: true });
  jnRedraw();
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
  if (action === 'cmn-send')
    return sfSend(cmnSendText(cmnState(at)), 'Copied. Paste it to anyone.');
  if (action === 'cmn-bed') {
    const was = a.beds[cmnOpen];
    return cmnBedSet(at, was?.n === b.dataset.key ? null : { n: b.dataset.key, ok: false }, b);
  }
  if (action === 'cmn-plan') {
    if (!S.trip.length || cmnJoins(cmnState(at))) return cmnPlan(at);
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
  if (t.id === 'cmn-own' || t.id === 'cmn-booked') {
    const was = cmnAll(cmnHere()).beds[cmnOpen],
      n = t.id === 'cmn-own' ? t.value.trim().slice(0, 60) : was?.n;
    if (n === was?.n && t.id === 'cmn-own') return;
    return cmnBedSet(cmnHere(), n ? { n, ok: t.id === 'cmn-booked' && t.checked } : null, t);
  }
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
    const st = cmnState(at);
    if (st.on && st.d.huts) {
      // On the trip the walk moves within the stay, which grows if it has to.
      const gap = t.value ? tpDays(tlToday(cityArrivalDate(st.city)), t.value) : -1;
      if (gap < 0 || gap > 29) {
        toast('That day is before your trip gets there.');
        return jnRedraw('#cmn-from');
      }
      S.days = { ...S.days, [st.city]: Math.max(S.days[st.city] || 0, cmnDays(st, gap)) };
      persist();
      cmnSave(at, { gap });
    } else cmnSave(at, { from: t.value });
    jnRedraw('#cmn-from');
  }
});
