// One shared day: which places are on which day, in what order and at what time, the same on
// every phone on the trip.
//
// The app fills the days by itself from what each phone has saved (citySchedule in 06-trip.js),
// so two friends on one trip could open two different Tuesdays. Here a day can be set: by hand
// in "Stops and times", and, on a trip with friends, for everyone with one tap.
//
//   - Set days live in S.agreed: city -> nth day there -> [[place, "HH:MM" or ""]]. They count
//     from the city's own first day, so moving the start date moves nothing inside them.
//   - The first change to a day sets the whole city as it stands, so the other days stay put.
//   - Shared, each day is one row in the group's plan (trip_days). The last change to a day
//     stands and the others hear who made it. It goes through the same send queue as the route
//     (src/plan.js), so it works with no signal.
//   - Where you stay is shared only by its own tap, a city at a time.

let dyAt = null; // the day open in the sheet: { city, n }

// A set day keeps its own order; the others put the busiest early one first (src/crowd.js).
// Stops of the group's day that go on before you land or after you leave are the others' (feMissed).
const dyOrder = (d, date) =>
  d.day?.miss?.length
    ? d.items.filter((p) => !d.day.miss.includes(p.id))
    : d.day?.agreed
      ? d.items
      : crTodayOrder(d.items, date);
// Today, as it will go: a place booked for 1 pm by any of you shows its hour and stands where 1 pm
// falls in the day, not first because it gets busy.
function dyToday(d, date) {
  if (!d.items) return d;
  const booked = tkTimes(date),
    at = { ...booked, ...d.day?.at };
  let stops = dyOrder(d, date).map((p) => [p.id, at[p.id] || '']);
  for (const id of Object.keys(booked)) stops = dyPlace(stops, id);
  return { ...d, at, items: dySort(stops).map(([id]) => P[id]) };
}
// Today's date and the day's words: "Tue 13 Jul · Kyoto".
function dyDate(city, n) {
  const from = cityArrivalDate(city);
  if (!from) return '';
  from.setDate(from.getDate() + n - 1);
  return tlToday(from);
}
const dyWords = (city, n) => {
  const iso = dyDate(city, n);
  return iso
    ? stDate(iso, { weekday: 'short', day: 'numeric', month: 'short' })
    : `Day ${n} in ${shortName(C[city])}`;
};
const dyStops = (bin) => bin.items.map((p) => [p.id, bin.at?.[p.id] || '']);

// ---------------------------------------------------------------- changing a day
// Every day of a city as it stands now, set. Returns the days that were not set before.
// On a trip with friends, as the days are without your work hours and your flights: those are yours
// to tell (src/tells.js, src/meetup.js), and a friend's days don't stop at your meetings. The first
// and last day go by the times all of you told.
function dyFreeze(city) {
  const work = S.work;
  const plan = dyTrip() && plView(S.with);
  if (plan) S.work = { ...work, on: false };
  const bins = feAll(plan, () => citySchedule(C[city]).bins);
  S.work = work;
  const set = (S.agreed[city] ??= {}),
    fresh = [];
  bins.forEach((b, i) => {
    if (set[i + 1]) return;
    set[i + 1] = dyStops(b);
    fresh.push(i + 1);
  });
  return fresh;
}
// Stops with a time go in the order of their times; the ones without keep their places.
function dySort(stops) {
  const timed = stops.filter((s) => s[1]).sort((a, b) => a[1].localeCompare(b[1]));
  return stops.map((s) => (s[1] ? timed.shift() : s));
}
// A stop just given a time goes after the ones that belong earlier in the day (a breakfast, a
// morning temple), so 1 pm set on the first stop doesn't leave breakfast for after it.
const DY_ABOUT = { '-1': 480, 0: 540, 1: 600, 2: 750, 3: 870, 4: 1020, 5: 1140 };
function dyPlace(stops, id) {
  const me = stops.find((s) => s[0] === id);
  if (!me?.[1]) return stops;
  const rest = stops.filter((s) => s !== me),
    at = nuMins(me[1]),
    i = rest.findIndex((s) => (s[1] ? nuMins(s[1]) : DY_ABOUT[timeRank(P[s[0]])]) > at);
  rest.splice(i < 0 ? rest.length : i, 0, me);
  return rest;
}
function dySet(city, n, stops) {
  const before = JSON.stringify(S.agreed[city] || {}),
    changed = new Set(dyFreeze(city)),
    set = S.agreed[city],
    // Skiing is on every ski day.
    ids = new Set(stops.map((s) => s[0]).filter((id) => id !== swOf(C[city])?.p));
  set[n] = dySort(stops);
  changed.add(n);
  // A place is on one day of its city: putting it here takes it off the other.
  for (const k of Object.keys(set))
    if (Number(k) !== n && set[k].some((s) => ids.has(s[0]))) {
      set[k] = set[k].filter((s) => !ids.has(s[0]));
      changed.add(Number(k));
    }
  if (JSON.stringify(set) === before) return;
  persist();
  const trip = dyShared();
  if (trip) dyQueue(trip, city, changed);
  dyRedraw();
}
function dyRedraw() {
  if (location.hash.startsWith('#/trip')) rerenderTrip();
}

// ---------------------------------------------------------------- the group's days
const dyTrip = () => (plTabOn() && plView(S.with) ? S.with : '');
// The trip whose days are shared, when the plan on this phone is its plan.
function dyShared() {
  const trip = dyTrip();
  return trip && plView(trip).days.length ? trip : '';
}
const dyOp = (city, n) => ({ k: 'p:day', city, n, stops: S.agreed[city]?.[n] || [] });
const dyQueue = (trip, city, days) =>
  plQueue(
    trip,
    [...days].map((n) => dyOp(city, n)),
  );
function dyApply(plan, op, me) {
  if (op.k === 'p:day') {
    plan.days = plan.days.filter((d) => d.city !== op.city || d.n !== op.n);
    plan.days.push({ city: op.city, n: op.n, stops: op.stops, by: me, at: plNow() });
  } else {
    plan.stays = plan.stays.filter((s) => s.city !== op.city);
    if (op.stay) plan.stays.push({ city: op.city, ...op.stay, by: me });
  }
}
const dySend = (op) =>
  op.k === 'p:day'
    ? bkRpc('set_trip_day', {
        p_trip: op.trip,
        p_city: op.city,
        p_n: op.n,
        p_stops: op.stops.map(([p, at]) => ({ p, at: at || null })),
      })
    : bkRpc('set_trip_stay', {
        p_trip: op.trip,
        p_city: op.city,
        p_label: op.stay?.label || null,
        p_address: op.stay?.address || null,
        p_lat: op.stay?.lat ?? null,
        p_lng: op.stay?.lon ?? null,
      });
// "Same days for everyone": this phone's days become the group's.
function dyShare() {
  const trip = dyTrip();
  if (!trip) return;
  const ops = [];
  for (const city of S.trip) {
    dyFreeze(city);
    for (const n of Object.keys(S.agreed[city])) ops.push(dyOp(city, Number(n)));
  }
  persist();
  plQueue(trip, ops);
  toast('Everyone on the trip now has these days.');
  dyRedraw();
}
// Days added to a shared trip later (a longer stay, a new city) are filled once, by the phone
// that changed the route, so nobody's phone makes up its own.
function dyFill(trip) {
  if (dyShared() !== trip) return;
  const plan = plView(trip),
    ops = [];
  if (plan.route?.by !== plMe()) return;
  for (const city of S.trip) {
    const have = new Set(plan.days.filter((d) => d.city === city).map((d) => d.n)),
      total = S.days[city] || C[city].days;
    if (!Array.from({ length: total }, (_, i) => i + 1).some((n) => !have.has(n))) continue;
    dyFreeze(city);
    for (let n = 1; n <= total; n++) if (!have.has(n)) ops.push(dyOp(city, n));
  }
  if (!ops.length) return;
  persist();
  tsQueue(trip, ops);
}
// The group's days and stays come onto this phone.
const dyStayOf = (s) => normalStay({ label: s.label, address: s.address, lat: s.lat, lon: s.lon });
function dyCameBack(trip, before) {
  if (S.with !== trip) return;
  const plan = plView(trip);
  if (!plan) return;
  let news = false;
  if (plan.days.length) {
    const days = {};
    for (const d of plan.days) (days[d.city] ??= {})[d.n] = d.stops;
    const next = cleanAgreed(days, S.trip);
    if (JSON.stringify(next) !== JSON.stringify(cleanAgreed(S.agreed, S.trip))) {
      S.agreed = next;
      news = true;
      dyTell(plan, before);
    }
  }
  const t = tsStore().trips[trip],
    took = { ...t.stayTook };
  for (const s of plan.stays) {
    const theirs = dyStayOf(s),
      mine = S.stays[s.city];
    // Your own stay is never replaced; one that came from the group follows it.
    if (!theirs || !validCity(s.city)) continue;
    const sig = JSON.stringify(theirs);
    if (mine && JSON.stringify(mine) !== took[s.city]) continue;
    if (JSON.stringify(mine) !== sig) {
      S.stays[s.city] = theirs;
      news = true;
    }
    took[s.city] = sig;
  }
  if (JSON.stringify(took) !== JSON.stringify(t.stayTook || {}))
    tsEdit((d) => {
      d.trips[trip].stayTook = took;
    });
  if (news) {
    persist();
    if (location.hash.startsWith('#/trip') && !$('.modal-backdrop')) rerenderTrip();
  }
  dyFill(trip);
}
// A stay you shared and then moved goes to the group again.
function dyStayMoved(city) {
  const trip = dyShared(),
    s = trip && plView(trip).stays.find((x) => x.city === city);
  if (s?.by === plMe()) plQueue(trip, [{ k: 'p:stay', city, stay: { ...S.stays[city] } }]);
}
// "Sam changed Tue 13 Jul", for a friend's change to days you already had.
function dyTell(plan, before) {
  if (!before?.days?.length) return;
  const was = new Map(before.days.map((d) => [`${d.city}:${d.n}`, JSON.stringify(d.stops)])),
    list = plan.days.filter(
      (d) =>
        d.by &&
        d.by !== plMe() &&
        S.trip.includes(d.city) &&
        was.get(`${d.city}:${d.n}`) !== JSON.stringify(d.stops),
    );
  if (!list.length) return;
  const who = [...new Set(list.map((d) => plName(plan, d.by)))];
  toast(
    `${listNames(who)} changed ${list.length === 1 ? dyWords(list[0].city, list[0].n) : `${list.length} days`}.`,
  );
}

// ---------------------------------------------------------------- the sheet
function dyBin() {
  return citySchedule(C[dyAt.city]).bins[dyAt.n - 1];
}
function dySheetHtml() {
  const c = C[dyAt.city],
    bin = dyBin(),
    stops = dyStops(bin),
    here = new Set(stops.map((s) => s[0])),
    bins = citySchedule(c).bins,
    dayOf = (id) => bins.findIndex((b) => b.items.some((p) => p.id === id)) + 1,
    trip = dyShared(),
    // Saved first, then what else the city has; a place on another day says which.
    others = c.items.map((p) => P[p.id]).filter((p) => p && !here.has(p.id)),
    opt = (p) =>
      `<option value="${p.id}">${esc(p.name)}${dayOf(p.id) ? ` (on ${esc(dyWords(c.id, dayOf(p.id)))})` : ''}</option>`,
    mine = others.filter((p) => saved(p.id)),
    rest = others.filter((p) => !saved(p.id));
  return `<div class="dy-sheet"><h2 tabindex="-1">${esc(dyWords(c.id, dyAt.n))}</h2><p class="dy-sub">${esc(c.name)}${trip ? ` · ${icon('friends')} Everyone sees this` : ''}</p>${
    stops.length
      ? `<ol class="dy-list">${stops
          .map(([id, at], i) => {
            const n = esc(P[id].name);
            return `<li>${photoTag(id)}<b>${n}</b><span class="dy-ctl"><input type="time" class="dy-time" data-id="${id}" value="${esc(at)}" aria-label="Time for ${n}"><button type="button" class="iconbtn" data-action="dy-up" data-id="${id}" aria-label="Move ${n} earlier"${i ? '' : ' disabled'}>${icon('up')}</button><button type="button" class="iconbtn" data-action="dy-off" data-id="${id}" aria-label="Take ${n} off this day">${icon('close')}</button></span></li>`;
          })
          .join('')}</ol>`
      : stillNote('rest', 'Nothing planned. Keep it free, or add a place.')
  }<div class="field"><label for="dy-add">Add a place</label><select id="dy-add"><option value="">Pick one</option>${mine.length ? `<optgroup label="Saved">${mine.map(opt).join('')}</optgroup>` : ''}<optgroup label="More in ${esc(c.name)}">${rest.map(opt).join('')}</optgroup></select></div></div>`;
}
function dyOpen(city, n) {
  if (!validCity(city) || !S.trip.includes(city)) return;
  dyAt = { city, n };
  showModal(dySheetHtml(), 'Stops and times');
}
function dyChange(fn, focus) {
  if (!dyAt) return;
  dySet(dyAt.city, dyAt.n, fn(dyStops(dyBin())));
  const box = $('.dy-sheet');
  if (!box) return;
  box.outerHTML = dySheetHtml();
  (focus && $(focus) && !$(focus).disabled ? $(focus) : $('.dy-sheet h2'))?.focus({
    preventScroll: true,
  });
}

// ---------------------------------------------------------------- on the Trip page
// Today: the way into the day's stops and times.
function dyTodayHtml(d, list) {
  if (d.to || !d.day || d.day.blockDays || d.day.cz) return '';
  const n = list.filter((x) => x.day && x.city === d.city).findIndex((x) => x.day === d.day) + 1;
  return n
    ? `<button type="button" class="dy-today" data-action="dy-open" data-id="${d.city.id}" data-n="${n}">${icon('clock')} Stops and times</button>`
    : '';
}
// Above the days, on a trip with friends: one tap for the same days, then each stay by its own.
function dyCardHtml() {
  const trip = dyTrip();
  if (!trip) return '';
  const plan = plView(trip);
  if (plActive(plan).length < 2) return '';
  if (!plan.days.length)
    return `<section class="dy-card"><span class="dy-ico">${icon('friends')}</span><span><b>Same days for everyone?</b><small>Your friends get these places, in this order, at your times. Anyone can change them.</small></span><button type="button" class="btn" data-action="dy-share">Share our days</button></section>`;
  const last = [...plan.days].sort((a, b) => b.at.localeCompare(a.at))[0],
    stays = S.trip.filter((c) => S.stays[c] || plan.stays.some((s) => s.city === c));
  return `<section class="dy-card on"><span class="dy-ico">${icon('friends')}</span><span><b>Everyone has the same days</b><small>${last.by ? `${esc(last.by === plMe() ? 'You' : plName(plan, last.by))} changed them ${esc(plAgo(last.at))}` : 'Anyone can change them'}</small></span>${
    stays.length
      ? `<ul class="dy-stays">${stays
          .map((c) => {
            const s = plan.stays.find((x) => x.city === c),
              mine = S.stays[c];
            return `<li>${icon('key')}<span><b>${esc((s || mine).label)}</b><small>${esc(C[c].name)}</small></span>${
              s
                ? `<button type="button" class="btn light small" data-action="dy-unstay" data-id="${c}">Stop sharing</button>`
                : `<button type="button" class="btn light small" data-action="dy-stay" data-id="${c}">Share with the group</button>`
            }</li>`;
          })
          .join('')}</ul>`
      : ''
  }</section>`;
}

// ---------------------------------------------------------------- who is coming to a booking
// Nobody named means everyone.
const dyComing = (plan, it) => it.who || plActive(plan).map((t) => t.id);
function dyWhoHtml(plan, it) {
  const all = plActive(plan).map((t) => t.id);
  if (all.length < 2) return '';
  const who = dyComing(plan, it),
    me = plMe(),
    kind = { ticket: 'sight' }[it.type] || it.type;
  return `<div class="dy-who"><span class="dy-faces">${who.length === all.length ? '<small>All coming</small>' : who.length ? plFaces(plan, who) : '<small>Nobody is coming yet</small>'}</span><button type="button" class="btn light small" data-action="dy-in" data-id="${it.id}" aria-pressed="${who.includes(me)}">${who.includes(me) ? 'Not for me' : 'I’m in'}</button><button type="button" class="btn light small" data-action="dy-ticket" data-id="${it.id}" data-key="${esc(kind)}">${icon('ticket')} My ticket</button></div>`;
}
function dyWhoPick(plan) {
  const all = plActive(plan);
  return all.length < 2
    ? ''
    : `<fieldset class="dy-pick"><legend>Who’s coming</legend>${all.map((t) => `<label class="tg-bring"><input type="checkbox" name="who" value="${t.id}" checked><span>${esc(t.id === plMe() ? 'You' : t.name)}</span></label>`).join('')}</fieldset>`;
}
function dyWhoPicked(v, plan) {
  const all = plActive(plan).map((t) => t.id),
    who = v.getAll('who').filter((id) => all.includes(id));
  return all.length < 2 || who.length === all.length ? null : who;
}
// The group's bookings on a day, with a time, that you are coming to.
function dyBookings(day) {
  const trip = geTrip(),
    plan = trip && plView(trip);
  return plan
    ? plan.items.filter(
        (i) =>
          i.kind === 'booking' && i.from === day && i.time && dyComing(plan, i).includes(plMe()),
      )
    : [];
}

// When the group's train or flight goes on a day: "11:00", or '' with none that you are on.
const dyBookedAt = (type, day) => dyBookings(day).find((b) => b.type === type)?.time || '';
// The guide's place a booking is for, by its name: "teamLab Planets" is one of the trip's.
function dyBookingPlace(b) {
  const name = b.title.trim().toLowerCase();
  for (const city of b.city ? [b.city] : S.trip) {
    const p = C[city]?.items.find((x) => P[x.id] && x.name.toLowerCase() === name);
    if (p) return P[p.id];
  }
  return null;
}

// ---------------------------------------------------------------- an idea onto a day
// Everyone would go: which day? The day it is on already is marked; another tap moves it.
const dyIdeaDay = (id) =>
  citySchedule(C[P[id].cityId]).bins.findIndex((b) => b.items.some((p) => p.id === id)) + 1;
function dyIdeaHtml(it) {
  if (!validPlace(it.place) || S.with !== PL?.trip || !S.trip.includes(P[it.place].cityId))
    return '';
  const n = dyIdeaDay(it.place);
  return `<button type="button" class="btn light small" data-action="dy-idea" data-id="${it.place}">${icon('calendar')} ${n ? esc(dyWords(P[it.place].cityId, n)) : 'Pick a day'}</button>`;
}
function dyIdeaSheet(id) {
  const p = P[id],
    c = C[p.cityId],
    on = dyIdeaDay(id);
  showModal(
    `<div class="dy-sheet"><h2 tabindex="-1">${esc(p.name)}</h2><p class="dy-sub">${dyShared() ? `${icon('friends')} Everyone sees this` : 'Which day?'}</p><div class="dy-days">${citySchedule(
      c,
    )
      .bins.map(
        (b, i) =>
          `<button type="button" class="dy-dayb${on === i + 1 ? ' on' : ''}" data-action="dy-put" data-id="${id}" data-n="${i + 1}" aria-pressed="${on === i + 1}"><b>${esc(dyWords(c.id, i + 1))}</b><small>${esc(b.items.length ? listNames(b.items.map((x) => x.name)) : 'Free')}</small></button>`,
      )
      .join('')}</div></div>`,
    'Pick a day',
  );
}
function dyPut(id, n) {
  if (fwIs(P[id])) {
    closeModal();
    return fwPut(id, n);
  }
  const c = C[P[id].cityId];
  if (!saved(id)) {
    S.saved.push(id);
    persist();
  }
  const stops = dyStops(citySchedule(c).bins[n - 1]);
  if (!stops.some((s) => s[0] === id)) dySet(c.id, n, [...stops, [id, '']]);
  closeModal();
  toast(`${P[id].name} is on ${dyWords(c.id, n)}.`);
  plChanged(S.with);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="dy-"]');
  if (!b) return;
  const { action, id, n, key } = b.dataset;
  if (action === 'dy-open') dyOpen(id, Number(n));
  else if (action === 'dy-idea') dyIdeaSheet(id);
  else if (action === 'dy-put') dyPut(id, Number(n));
  else if (action === 'dy-up')
    dyChange((s) => {
      const i = s.findIndex((x) => x[0] === id);
      if (i < 1) return s;
      // Swapped by hand, a time on either would pull them straight back: the times swap too.
      const out = s.map((x) => [...x]);
      [out[i - 1], out[i]] = [
        [s[i][0], s[i - 1][1]],
        [s[i - 1][0], s[i][1]],
      ];
      return out;
    }, `[data-action="dy-up"][data-id="${id}"]`);
  else if (action === 'dy-off') dyChange((s) => s.filter((x) => x[0] !== id));
  else if (action === 'dy-share') dyShare();
  else if (action === 'dy-stay' || action === 'dy-unstay') {
    const trip = dyShared();
    if (!trip) return;
    const stay = action === 'dy-stay' ? S.stays[id] : null;
    plQueue(trip, [{ k: 'p:stay', city: id, stay: stay ? { ...stay } : null }]);
    dyRedraw();
  } else if (action === 'dy-in' || action === 'dy-ticket') {
    const trip = PL?.trip || geTrip(),
      plan = trip && plView(trip),
      it = plan?.items.find((i) => i.id === id);
    if (!it) return;
    if (action === 'dy-ticket')
      return tkForm('', { title: it.title, day: it.from, at: it.time, kind: key });
    const me = plMe(),
      all = plActive(plan).map((t) => t.id),
      was = dyComing(plan, it),
      who = was.includes(me) ? was.filter((x) => x !== me) : [...was, me];
    plQueue(trip, [
      {
        k: 'p:edit',
        item: id,
        patch: {
          who: all.every((x) => who.includes(x)) ? null : who.filter((x) => all.includes(x)),
        },
      },
    ]);
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches?.('.dy-time'))
    dyChange(
      (s) =>
        dyPlace(
          s.map((x) => (x[0] === t.dataset.id ? [x[0], tlTime(t.value)] : x)),
          t.dataset.id,
        ),
      `.dy-time[data-id="${t.dataset.id}"]`,
    );
  else if (t.id === 'dy-add' && validPlace(t.value)) {
    const id = t.value;
    // Without friends, the days come from what is saved, so adding a place saves it.
    if (!saved(id)) {
      S.saved.push(id);
      persist();
    }
    dyChange((s) => [...s, [id, '']]);
  }
});
