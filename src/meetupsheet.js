// The day you all land, or fly home, as a drawing: one road, and each of you joins it from the side
// where you get into town, or turns off where you leave. Then where to meet, who could ride in
// together, and one tap to fit the day the whole group has. What it knows is in src/meetup.js.
//
// And the sheet where you say your own days (src/comego.js): when you get there, when you go home,
// from which airport, and who comes with you.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).
let muAtDay = null; // the day in the sheet: { day, side }

// A side road into the main one, or off it. The main road runs down the whole list.
const muBranch = (side) =>
  `<svg class="mu-branch" viewBox="0 0 60 56" aria-hidden="true"><path class="mu-bed" d="${side === 'in' ? 'M0 14c30 0 50 10 50 42' : 'M50 0c0 32-20 42-50 42'}"/><path class="mu-lane" d="${side === 'in' ? 'M0 14c30 0 50 10 50 42' : 'M50 0c0 32-20 42-50 42'}"/></svg>`;
// "Skyliner, 36–45 min", and what a taxi would be each, for two to four of you.
function muRideWords(plan, d, group) {
  const r = lvRideTo(d.c, group[0].via),
    n = group.reduce((k, x) => k + cgHeads(plan, x.id), 0),
    taxi = r?.hub.ways?.find((w) => w.by === 'taxi' && w.cost?.[1]),
    each = (x) => Number((x / n).toPrecision(2));
  return [
    r && `${lvWay(r)}, ${arTime(r.way.min || r.min)}`,
    taxi && n > 1 && n <= 4 && `Taxi about ${mnRange(taxi.cost.map(each), d.c.currency)} each`,
  ].filter(Boolean);
}
function muRow(plan, d, group) {
  const inn = d.side === 'in',
    one = group.length === 1,
    own = group.find((x) => x.own),
    port = group[0].via && group[0].via !== 'land' ? group[0].via : '',
    time = (x) => `${x.guess ? 'about ' : ''}${lvClock(x.at)}`,
    by = lvClock(nuFive(Math.min(...group.map((x) => x.ride))));
  return `<li class="mu-row"><span class="mu-side">${muBranch(d.side)}<span class="mu-faces">${group.map((x) => geFace(plan, x.id)).join('')}</span></span><div>${group
    .map(
      (x) =>
        `<p class="mu-who"><b>${esc(geFirst(plan, x.id))}</b> ${x.via === 'land' ? (inn ? 'there' : 'off') : inn ? (x.id === plMe() ? 'land' : 'lands') : x.id === plMe() ? 'fly' : 'flies'} ${esc(time(x))}</p>`,
    )
    .join(
      '',
    )}<p class="mu-sub">${port ? `<span class="mu-port">${icon('plane')}${esc(port)}</span>` : ''}${inn ? `in town about ${esc(lvClock(Math.ceil(Math.max(...group.map((x) => x.ready)) / 15) * 15))}` : `leave by ${esc(by)}`}</p>${
    one
      ? ''
      : `<p class="mu-ride">${icon('friends')}<span><b>${inn ? 'Ride in together' : 'Ride out together'}</b>${muRideWords(
          plan,
          d,
          group,
        )
          .map((t) => `<small>${esc(t)}</small>`)
          .join('')}</span></p>`
  }${own ? `<p class="mu-own">${icon('eyeoff')} Only you see your time</p>` : ''}</div></li>`;
}
// Where you meet: a shared stay, else your own once you set it, else nowhere yet.
function muWhere(plan, c) {
  const s = plan.stays.find((x) => x.city === c.id),
    mine = plan.trip.id === S.with && S.stays[c.id];
  return s
    ? { label: s.label, lat: s.lat, lon: s.lng }
    : mine
      ? { label: mine.label || 'Our stay', lat: mine.lat, lon: mine.lon }
      : null;
}
function muStone(plan, d) {
  const at = muAt(d),
    inn = d.side === 'in',
    meet = inn && plan.meets.find((m) => m.day === d.day);
  if (at === null && !meet) return '';
  const where = meet || !inn ? null : muWhere(plan, d.c),
    left = tpDays(tlToday(), d.day),
    // A meeting point can be set from two days before.
    can = where && left >= 0 && left <= 2;
  return `<li class="mu-row mu-stone"><span class="mu-side">${icon(inn ? 'friends' : 'home')}</span><div><p class="mu-who"><b>${meet ? `Meet at ${esc(geClock(meet.at))}` : `Together ${inn ? 'from' : 'until'} about ${esc(lvClock(at))}`}</b></p>${meet || where ? `<p class="mu-sub">${esc((meet || where).label)}</p>` : ''}${can ? `<button type="button" class="btn small" data-action="mu-meet">${icon('check')} Meet here at ${esc(lvClock(at))}</button>` : ''}</div></li>`;
}
function muSheet() {
  const plan = muPlan(),
    d = plan && muDay(plan, muAtDay.day, muAtDay.side);
  if (!d) return '';
  const inn = d.side === 'in',
    rides = muRides(d),
    seen = new Set(),
    rows = [];
  for (const x of d.list) {
    if (seen.has(x)) continue;
    const group = rides.find((g) => g.includes(x)) || [x];
    for (const y of group) seen.add(y);
    rows.push([inn ? Math.max(...group.map((y) => y.ready)) : x.ready, muRow(plan, d, group)]);
  }
  // Together stands where it falls: after the last to join, before the first to go.
  const at = muAt(d),
    i = rows.findIndex(([t]) => (inn ? t > at : t >= at));
  rows.splice(at === null || i < 0 ? rows.length : i, 0, [at, muStone(plan, d)]);
  const n = tpDays(tkFirstDay(d.c.id), d.day),
    bin = S.trip.includes(d.c.id) && citySchedule(d.c).bins[n],
    over = bin && muOver(plan, d.day, bin),
    know = plan.trip.id === S.with && muTellHtml(d.side, true);
  return `<div class="ge-sheet mu-sheet"><h2 tabindex="-1">${muMark(d.side)} ${inn ? 'Landing day' : 'Going home'}</h2><p class="dy-sub">${esc(stDate(d.day, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${esc(d.c.name)}</p>${rows.some(([, h]) => h) ? `<ol class="mu-road ${d.side}">${rows.map(([, h]) => h).join('')}</ol>` : ''}${d.unsaid.length ? `<p class="mu-unsaid">${d.unsaid.map((id) => geFace(plan, id)).join('')}<span>${esc(muNames(plan, d.unsaid))} ${d.unsaid.length > 1 || d.unsaid[0] === plMe() ? 'haven’t' : 'hasn’t'} said yet</span></p>` : ''}${over ? `<section class="mu-fit"><p><b>${inn ? 'The day starts before that' : 'The day goes on after that'}</b></p><button type="button" class="btn light small" data-action="mu-fit">${icon('calendar')} Fit it for everyone</button></section>` : ''}${know || `<button type="button" class="ge-row" data-action="cg-open">${icon(inn ? 'plane' : 'home')}<span><b>${inn ? 'When do you land?' : 'When do you fly?'}</b><small>Then you see who to ride with</small></span>${icon('arrow')}</button>`}<p class="cg-note">${icon('eyeoff')} Only the people on this trip</p></div>`;
}
function muShow() {
  const html = muSheet();
  if (html) showModal(html, muAtDay.side === 'in' ? 'Landing day' : 'Going home');
}
function muDraw(focus) {
  const box = $('.mu-sheet');
  if (!box) return;
  box.outerHTML = muSheet();
  ((focus && $(`.mu-sheet ${focus}`)) || $('.mu-sheet h2'))?.focus({ preventScroll: true });
  if (location.hash.startsWith('#/trip')) rerenderTrip();
}
// The meeting point, for everyone, where you sleep and when the last of you is in.
function muMeet() {
  const plan = muPlan(),
    d = plan && muDay(plan, muAtDay.day, 'in'),
    where = d && muWhere(plan, d.c),
    at = d && muAt(d);
  if (!where || at === null) return;
  const row = {
    id: tsUuid(),
    day: d.day,
    at: lvHm(at),
    label: tlStr(where.label, 120) || 'Our stay',
  };
  if (Number.isFinite(where.lat) && Number.isFinite(where.lon))
    Object.assign(row, { lat: +where.lat.toFixed(6), lng: +where.lon.toFixed(6) });
  if (plQueue(S.with, [{ k: 'p:gmeet', row }]))
    toast(`Meet at ${geClock(row.at)}. Everyone sees it.`);
}
// The group's day made to fit the hours you are together. Stops with a time inside them stay; what does
// not fit moves to a fuller day of the city with room for it, else it waits in the list below the days.
function muFit() {
  const plan = muPlan(),
    { day, side } = muAtDay,
    c = plan && muCity(plan, day, side),
    trip = dyShared(),
    k = c ? tpDays(tkFirstDay(c.id), day) : -1,
    win = c && muHours(plan, day, true);
  if (!win || !trip || !S.agreed[c.id]?.[k + 1]) return;
  const was = structuredClone(S.agreed[c.id]),
    bins = citySchedule(c).bins,
    b = bins[k],
    held = b.items.filter((p) => {
      const at = b.at?.[p.id] && nuMins(b.at[p.id]) / 60;
      return at && at >= win.from && at + p.duration <= Math.max(win.to, at < win.to ? FE_LATE : 0);
    }),
    items = fePick(
      b.items.filter((p) => !b.at?.[p.id]),
      win,
      c,
      day,
      held,
    ),
    fell = b.items.filter((p) => !items.includes(p)),
    set = { [k + 1]: items.map((p) => [p.id, b.at?.[p.id] || '']) },
    left = [];
  for (const p of fell) {
    const to = bins.findIndex((x, i) => {
      const date = tpShift(tkFirstDay(c.id), i),
        now = (set[i + 1] || dyStops(x)).map(([id]) => P[id]);
      return (
        i !== k &&
        x.agreed &&
        !x.blockDays &&
        date > tlToday() &&
        !muHours(plan, date, true) &&
        !crShutOn(p, date) &&
        now.length < 4 &&
        plannedHours([...now, p]) <= 8
      );
    });
    if (to < 0) left.push(p);
    else set[to + 1] = [...(set[to + 1] || dyStops(bins[to])), [p.id, '']];
  }
  const put = (days) => {
    Object.assign(S.agreed[c.id], days);
    persist();
    dyQueue(trip, c.id, Object.keys(set).map(Number));
    muDraw();
    dyRedraw();
  };
  put(set);
  toast(
    left.length
      ? `Fitted for everyone. ${listNames(left.map((p) => p.name))} ${left.length > 1 ? 'wait' : 'waits'} below the days.`
      : 'Fitted for everyone.',
    { label: 'Undo', run: () => put(Object.fromEntries(Object.keys(set).map((n) => [n, was[n]]))) },
  );
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="mu-"]');
  if (!b) return;
  const { action, id, key } = b.dataset;
  if (action === 'mu-open') {
    muAtDay = { day: id, side: key };
    muShow();
  } else if (!b.closest('.mu-sheet')) return;
  else if (action === 'mu-fit') muFit();
  else if (action === 'mu-meet') {
    muMeet();
    muDraw();
  } else muDraw(`[data-action="${action}"]${id ? `[data-id="${id}"]` : ''}`);
});

// ---------------------------------------------------------------- your days
let cgForm = null; // the answers while the sheet is open
const cgViaHtml = (f, key) =>
  `<div class="mu-via" role="group" aria-label="Which airport">${[...f.hubs[key].map((h) => [h.code, h.name]), ['land', 'Not flying']].map(([v, name]) => `<button type="button" class="ge-chip${f[key + 'Via'] === v ? ' on' : ''}" data-action="cg-via" data-key="${key}" data-id="${v}" aria-pressed="${f[key + 'Via'] === v}" aria-label="${esc(name)}">${icon(v === 'land' ? 'train' : 'plane')}<span>${v === 'land' ? 'Not flying' : esc(v)}</span></button>`).join('')}</div>`;
function cgSheet() {
  const f = cgForm,
    step = (key, label, sub) =>
      `<div class="cg-step"><span><b>${label}</b><small>${sub}</small></span><span class="stepper"><button type="button" data-action="cg-n" data-key="${key}" data-dir="-1" aria-label="Fewer: ${label}"${f[key] ? '' : ' disabled'}>${icon('minus')}</button><strong aria-live="polite">${f[key]}</strong><button type="button" data-action="cg-n" data-key="${key}" data-dir="1" aria-label="More: ${label}"${f[key] < CG_MAX ? '' : ' disabled'}>${icon('plus')}</button></span></div>`,
    when = (key, ico, label) =>
      `<fieldset class="cg-when"><legend>${icon(ico)} ${label}</legend><input type="date" id="cg-${key}" value="${esc(f[key])}" min="${f.min}" max="${f.max}" aria-label="${label}, day"><input type="time" id="cg-${key}At" value="${esc(f[key + 'At'])}" aria-label="${label}, time if you know it">${f[key + 'At'] && f.hubs[key].length > 1 ? cgViaHtml(f, key) : ''}</fieldset>`;
  return `<div class="ge-sheet cg-sheet"><h2 tabindex="-1">${icon('calendar')} Your days</h2>${when('from', 'plane', 'You get there')}${when('to', 'home', 'You go home')}<p class="ge-q">${icon('friends')} Coming with you, without the app</p>${step('adults', 'Grown-ups', 'A partner, a grandparent')}${step('kids', 'Children', 'Only how many, never names')}<p class="cg-note">${icon('eyeoff')} Only the people on this trip see this</p><button type="button" class="btn" data-action="cg-save">${icon('check')} Save</button></div>`;
}
// The airports of the cities you come to and leave from.
function cgHubs(plan) {
  const f = cgForm,
    of = (day, side) => {
      const c = day && muCity(plan, day, side);
      return c ? muHubs(c) : [];
    };
  f.hubs = { from: of(f.from, 'in'), to: of(f.to, 'out') };
}
function cgOpen(trip) {
  const plan = plView(trip),
    span = plan && cgSpan(plan);
  if (!span) return;
  const x = cgOf(plan, plMe());
  cgForm = {
    trip,
    first: span.first,
    last: span.last,
    // A few days either side: some come early and stay on.
    min: tpShift(span.first, -30),
    max: tpShift(span.last, 30),
    from: x?.from || span.first,
    fromAt: x?.fromAt || '',
    to: x?.to || span.last,
    toAt: x?.toAt || '',
    fromVia: x?.fromVia || '',
    toVia: x?.toVia || '',
    hubs: {},
    adults: x?.adults || 0,
    kids: x?.kids || 0,
  };
  cgHubs(plan);
  geOpen = '';
  showModal(cgSheet(), 'Your days');
}
function cgSave() {
  const f = cgForm;
  if (!f) return;
  if (f.from && f.to && f.from > f.to) return toast('You go home before you get there.');
  // The whole trip is no answer at all, so it still holds when the trip moves.
  const from = f.from && (f.from !== f.first || f.fromAt) ? f.from : null,
    to = f.to && (f.to !== f.last || f.toAt) ? f.to : null,
    plan = plView(f.trip),
    was = plan ? cgAll(plan) : 0,
    ok = plQueue(f.trip, [
      {
        k: 'p:gparty',
        row: cgRowOf({
          from,
          fromAt: f.fromAt,
          fromVia: f.fromVia,
          to,
          toAt: f.toAt,
          toVia: f.toVia,
          adults: f.adults,
          kids: f.kids,
        }),
      },
    ]);
  if (!ok) return;
  // Your own first and last day go by the same times.
  if (S.with === f.trip) {
    if (from && f.fromAt) lvSet(jlLandKey(), f.fromAt);
    if (to && f.toAt) lvSet(lvFlyKey(to), f.toAt);
  }
  // The number of travellers follows, unless it was set by hand to something else.
  if (S.with === f.trip && S.people === was) {
    S.people = cgAll(plView(f.trip));
    persist();
  }
  closeModal();
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  plChanged(f.trip);
  toast('Saved. The others see it too.');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="cg-"]');
  if (!b) return;
  const { action, key, dir } = b.dataset;
  if (action === 'cg-open') cgOpen(PL?.trip || S.with);
  else if (action === 'cg-save') cgSave();
  else if (action === 'cg-via' && cgForm) {
    const k = key + 'Via';
    cgForm[k] = cgForm[k] === b.dataset.id ? '' : b.dataset.id;
    cgDraw(`[data-key="${key}"][data-id="${b.dataset.id}"]`);
  } else if (action === 'cg-n' && cgForm) {
    cgForm[key] = Math.min(CG_MAX, Math.max(0, cgForm[key] + Number(dir)));
    const at = `.cg-sheet [data-key="${key}"][data-dir="${dir}"]`;
    $('.cg-sheet').outerHTML = cgSheet();
    ($(at)?.disabled ? $(`.cg-sheet [data-key="${key}"]:not(:disabled)`) : $(at))?.focus({
      preventScroll: true,
    });
  }
});
function cgDraw(focus) {
  $('.cg-sheet').outerHTML = cgSheet();
  $(`.cg-sheet ${focus}`)?.focus({ preventScroll: true });
}
document.addEventListener('change', (e) => {
  const m = e.target.id?.match(/^cg-(from|to)(At)?$/);
  if (!m || !cgForm) return;
  const v = e.target.value;
  cgForm[m[1] + (m[2] || '')] = m[2] ? tlTime(v) : validDate(v) ? v : '';
  // Which airport is asked once there is a time.
  const plan = plView(cgForm.trip),
    codes = () => ['from', 'to'].map((k) => cgForm.hubs[k].map((h) => h.code)).join('|'),
    was = codes(),
    asked = (k) => Boolean($(`.cg-sheet .mu-via [data-key="${k}"]`)),
    asks = (k) => Boolean(cgForm[k + 'At'] && cgForm.hubs[k].length > 1);
  if (plan) cgHubs(plan);
  if (codes() !== was || ['from', 'to'].some((k) => asks(k) !== asked(k)))
    cgDraw(`#${e.target.id}`);
});
