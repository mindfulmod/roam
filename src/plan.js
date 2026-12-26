// Planning a trip together, for the travellers of a shared trip: the group's route, ideas for
// places with who would go, polls (open, or secret for budgets), bookings with what they cost,
// to-dos, the packing list, notes and questions with replies. The rules are in the database
// (supabase/migrations/20261128000400_trip_plan.sql); the reasons are in docs/trip-plan.md.
//   - The plan of each trip is kept on the phone with the trip's log (tlsync.js), and every change
//     goes through the same send queue, so planning works with no signal too. What is shown is the
//     last copy fetched with the changes not yet in it laid on top.
//   - The route is the group's: a change to the plan on this phone (S.trip, days, start date)
//     goes to the trip it is for, and a newer route from a friend comes back into it.
//   - Shown at #/plan/<trip>, and as the "Together" tab of the plan page when the plan on this
//     phone is for a shared trip. Everything other people wrote is escaped before it is shown.
const PL_KINDS = {
  poll: ['Polls', 'list'],
  idea: ['Ideas', 'heart'],
  booking: ['Bookings and costs', 'wallet'],
  todo: ['To-dos', 'check'],
  pack: ['Packing', 'bag'],
  note: ['Notes and questions', 'book'],
};
const PL_TYPES = {
  stay: 'Stay',
  flight: 'Flight',
  train: 'Train',
  ticket: 'Tickets',
  food: 'Food',
  other: 'Other',
};
// The plan's fields as the database names them, and as the phone keeps them.
const PL_COL = {
  title: 'title',
  body: 'body',
  place_id: 'place',
  city_id: 'city',
  due_on: 'due',
  starts_on: 'from',
  ends_on: 'to',
  booking_type: 'type',
  owner_id: 'owner',
  starts_at: 'time',
  who: 'who',
  done: 'done',
  amount: 'amount',
  currency: 'currency',
  per_person: 'per_person',
  everyone: 'everyone',
  secret: 'secret',
  closes_at: 'closes',
  decided: 'decided',
};
const PL_EVERY = 30e3;
let PL = null, // the plan page that is open: { trip, tab }
  plTick = 0;

// ---------------------------------------------------------------- what the database sent
function plClean(j) {
  const arr = (v) => (Array.isArray(v) ? v : []),
    day = (v) => (validDate(v) ? v : ''),
    num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
  const booked = new Map(arr(j.booked).map((b) => [b?.item, b])),
    shares = new Map(arr(j.shares).map((x) => [x?.spend, x.shares]));
  const route = j.route && typeof j.route === 'object' ? j.route : null;
  return {
    version: Number(j.version) || 0,
    trip: {
      id: tsId(j.trip?.id),
      title: tsText(j.trip?.title, 80),
      starts: day(j.trip?.starts_on),
      ends: day(j.trip?.ends_on),
    },
    travellers: arr(j.travellers)
      .filter((t) => tsId(t?.id))
      .map((t) => ({
        id: t.id,
        name: tsText(t.name, 40) || 'Someone',
        status: t.status === 'active' ? 'active' : 'invited',
      })),
    route: route
      ? {
          cities: arr(route.cities)
            .filter((c) => typeof c?.city === 'string' && Number.isInteger(c.days))
            .map((c) => ({ city: c.city, days: Math.min(60, Math.max(1, c.days)) })),
          starts: day(route.starts_on),
          rev: Number(route.rev) || 0,
          by: tsId(route.by),
          at: tsText(route.at, 40),
          ways: plWaysClean(j.ways),
        }
      : null,
    items: arr(j.items)
      .filter((i) => tsId(i?.id) && PL_KINDS[i.kind === 'question' ? 'note' : i.kind])
      .map((i) => ({
        id: i.id,
        kind: i.kind,
        by: tsId(i.by),
        title: tsText(i.title, 200) || '…',
        body: tsText(i.body, 2000),
        place: typeof i.place === 'string' ? i.place : '',
        city: typeof i.city === 'string' ? i.city : '',
        due: day(i.due),
        from: day(i.from),
        to: day(i.to),
        type: PL_TYPES[i.type] ? i.type : '',
        owner: tsId(i.owner),
        time: tlTime(booked.get(i.id)?.time),
        // Who is coming to a booking; nobody named is everyone.
        who: Array.isArray(booked.get(i.id)?.who) ? booked.get(i.id).who.filter(tsId) : null,
        done: i.done === true,
        done_by: tsId(i.done_by),
        amount: Number.isFinite(num(i.amount)) ? num(i.amount) : null,
        currency: /^[A-Z]{3}$/.test(i.currency || '') ? i.currency : '',
        per_person: i.per_person !== false,
        everyone: i.everyone === true,
        secret: i.secret === true,
        closes: tsText(i.closes, 40),
        decided: tsId(i.decided),
        at: tsText(i.at, 40),
      })),
    options: arr(j.options)
      .filter((o) => tsId(o?.id) && tsId(o.item))
      .map((o) => ({
        id: o.id,
        item: o.item,
        label: tsText(o.label, 120) || '…',
        pos: Number(o.pos) || 0,
      })),
    votes: arr(j.votes)
      .filter((v) => tsId(v?.item) && tsId(v.who))
      .map((v) => ({ item: v.item, who: v.who, option: tsId(v.option) })),
    secret: arr(j.secret)
      .filter((s) => tsId(s?.item))
      .map((s) => ({
        item: s.item,
        answered: arr(s.answered).filter(tsId),
        lowest: tsId(s.lowest),
      })),
    ticks: arr(j.ticks).filter(tsId),
    replies: arr(j.replies)
      .filter((r) => tsId(r?.id) && tsId(r.item))
      .map((r) => ({
        id: r.id,
        item: r.item,
        by: tsId(r.by),
        body: tsText(r.body, 1000),
        at: tsText(r.at, 40),
      })),
    // One shared day (src/dayplan.js): each day's stops, and the stays someone chose to share.
    days: arr(j.days)
      .filter((d) => typeof d?.city === 'string' && Number.isInteger(d.n))
      .map((d) => ({
        city: d.city,
        n: d.n,
        stops: arr(d.stops)
          .filter((s) => typeof s?.p === 'string')
          .map((s) => [s.p, tlTime(s.at)]),
        by: tsId(d.by),
        at: tsText(d.at, 40),
      })),
    stays: arr(j.stays)
      .filter((s) => typeof s?.city === 'string')
      .map((s) => ({
        city: s.city,
        label: tsText(s.label, 160),
        address: tsText(s.address, 300),
        lat: num(s.lat),
        lon: num(s.lng),
        by: tsId(s.by),
      })),
    // Easing the trip together (src/groupease.js): your own energy answers, what the group may
    // know of each day's, meeting points with who is there or late, and who paid what.
    energyMine: arr(j.energy_mine)
      .filter((e) => validDate(e?.day) && [1, 2, 3].includes(Number(e.level)))
      .map((e) => ({ day: e.day, level: Number(e.level) })),
    energy: arr(j.energy)
      .filter((e) => validDate(e?.day))
      .map((e) => ({
        day: e.day,
        answered: arr(e.answered).filter(tsId),
        lowest: [1, 2, 3].includes(Number(e.lowest)) ? Number(e.lowest) : 0,
      })),
    meets: arr(j.meets)
      .filter((m) => tsId(m?.id) && validDate(m.day) && /^\d\d:\d\d/.test(m.at || ''))
      .map((m) => ({
        id: m.id,
        by: tsId(m.by),
        day: m.day,
        at: m.at.slice(0, 5),
        place: typeof m.place === 'string' ? m.place : '',
        label: tsText(m.label, 120) || '…',
        lat: Number.isFinite(num(m.lat)) ? num(m.lat) : null,
        lng: Number.isFinite(num(m.lng)) ? num(m.lng) : null,
        made: tsText(m.made, 40),
      })),
    marks: arr(j.marks)
      .filter((k) => tsId(k?.meet) && tsId(k.who) && ['here', 'late'].includes(k.state))
      .map((k) => ({
        meet: k.meet,
        who: k.who,
        state: k.state,
        late: Number(k.late) || 0,
        at: tsText(k.at, 40),
      })),
    splits: splClean(j.splits),
    parties: cgClean(j.parties),
    tells: gkClean(j.tells),
    spends: arr(j.spends)
      .filter(
        (x) =>
          tsId(x?.id) &&
          tsId(x.paid) &&
          Number(x.amount) > 0 &&
          /^[A-Z]{3}$/.test(x.currency || '') &&
          arr(x.for).filter(tsId).length,
      )
      .map((x) => ({
        id: x.id,
        by: tsId(x.by),
        paid: x.paid,
        for: arr(x.for).filter(tsId),
        amount: Number(x.amount),
        currency: x.currency,
        what: GE_WHAT[x.what] ? x.what : 'other',
        note: tsText(x.note, 80),
        shares: geShares(shares.get(x.id), arr(x.for).filter(tsId).length),
        day: validDate(x.day) ? x.day : '',
        at: tsText(x.at, 40),
      })),
  };
}

// The trip's plan as fetched, or null when it never was.
const plStored = (trip) => tsStore()?.trips[trip]?.plan || null;
async function plPull(trip) {
  if (!bkSignedIn() || !navigator.onLine) return false;
  const have = plStored(trip),
    t0 = Date.now(),
    ask = ++tsAsks,
    r = await bkRpc('trip_plan', { p_trip: trip, p_version: have ? have.version : null });
  if (!r.ok) return false;
  if (!tsInOrder('plan:' + trip, ask)) return true;
  const j = r.data,
    was = tsStore()?.trips[trip];
  let before = null;
  tsEdit((d) => {
    if (j === null) {
      // Not (or no longer) on the trip: its plan is for its travellers.
      if (d.trips[trip]) delete d.trips[trip].plan;
      (d.trips[trip] ||= { sent: [] }).planGone = true;
      return;
    }
    const t = (d.trips[trip] ||= { sent: [] });
    t.planAt = t0;
    delete t.planGone;
    gkForget(t);
    if (j.same) return;
    before = t.plan || null;
    t.plan = plClean(j);
  });
  if (j === null) tsOffTrip(trip, was);
  else {
    plAdopt(trip);
    chLeft(trip, before, plStored(trip));
  }
  plCameBack(trip, before);
  dyCameBack(trip, before);
  splAway(trip);
  // A trip with no route yet gets the plan this phone has for it.
  if (j && S.with === trip && !plStored(trip)?.route) plPhoneChanged(true);
  // Everyone on the trip counts as a traveller in the plan (cover, costs): redraw once they do.
  if (j && S.with === trip && plGroupSize() > S.people && location.hash.startsWith('#/trip'))
    if (!$('.modal-backdrop')) rerenderTrip();
  return j !== null;
}

// ---------------------------------------------------------------- the route, both ways
// How the route is travelled, not only where to: a last night back in the first city, moves by
// night, a car rented, and how far a long trip is fixed. Without these a friend's phone would have
// other days and another date home. Null means nobody has said yet, so each phone keeps its own.
// The ski days of the trip's own cities, and how many learn or don't ski (src/ski.js).
function plSki(k) {
  const { first, none, days } = cleanSki(k);
  return { first, none, days: Object.fromEntries(Object.entries(days).sort()) };
}
// The wedding the trip is around (src/bigday.js), without what is only this phone's: that it is on.
function plWed(w) {
  const wed = cleanWed({ ...w, on: true });
  delete wed.on;
  return wed;
}
// The cruise (src/cruise.js), without what it cost: that is yours.
function plCruise(z) {
  const cruise = cleanCruise({ ...z, on: true });
  delete cruise.on;
  delete cruise.fare;
  return cruise;
}
// The camper van (src/van.js): which nights are in a bed.
const plVan = (v) => {
  const { bed, last } = cleanVan({ ...v, on: true });
  return { bed, last };
};
function plWaysClean(w) {
  if (!w || typeof w !== 'object') return null;
  const list = (v, re) =>
      (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && re.test(x)).sort(),
    nights = list(w.nights, /^[a-z0-9-]+>[a-z0-9-]+$/),
    wheels = list(w.wheels, /^[a-z0-9-]+$/);
  return {
    ...(w.back === true && { back: true }),
    ...(nights.length && { nights }),
    ...(wheels.length && { wheels }),
    ...(validCity(w.firm) && { firm: w.firm }),
    ...(w.ski && typeof w.ski === 'object' && { ski: plSki(w.ski) }),
    ...(w.wed && typeof w.wed === 'object' && { wed: plWed(w.wed) }),
    ...(w.cruise && typeof w.cruise === 'object' && { cruise: plCruise(w.cruise) }),
    ...(w.van && typeof w.van === 'object' && { van: plVan(w.van) }),
    // Waiting, or called off (src/changed.js).
    ...(/^(hold|off):(\d{4}-\d\d-\d\d)?$/.test(w.hold || '') && { hold: w.hold }),
  };
}
const plLegs = () =>
  [...S.trip, ...(backOf(S) ? [S.back] : [])].slice(1).map((id, i) => `${S.trip[i]}>${id}`);
const plWaysOfPhone = () =>
  plWaysClean({
    back: Boolean(backOf(S)),
    nights: S.nights.filter((k) => plLegs().includes(k)),
    wheels: S.wheels.filter((id) => S.trip.includes(id)),
    firm: S.trip.includes(S.firm) ? S.firm : '',
    ski: S.ski.on && {
      ...S.ski,
      days: Object.fromEntries(Object.entries(S.ski.days).filter(([id]) => S.trip.includes(id))),
    },
    wed: S.wed.on && S.wed,
    cruise: S.cruise.on && S.cruise,
    van: S.van.on && S.van,
    hold: S.hold,
  });
// Theirs onto this phone, once S.trip is theirs. What is kept for other cities stays.
function plWaysTake(w) {
  if (!w) return;
  S.back = w.back ? S.trip[0] : '';
  const legs = plLegs();
  S.nights = [...S.nights.filter((k) => !legs.includes(k)), ...(w.nights || [])];
  S.wheels = [...S.wheels.filter((id) => !S.trip.includes(id)), ...(w.wheels || [])];
  S.firm = w.firm && S.trip.includes(w.firm) ? w.firm : '';
  S.ski = cleanSki({ ...w.ski, on: Boolean(w.ski) });
  S.wed = cleanWed({ ...w.wed, on: Boolean(w.wed) });
  S.cruise = cleanCruise({ ...w.cruise, fare: S.cruise.fare, on: Boolean(w.cruise) });
  S.van = cleanVan({ ...w.van, on: Boolean(w.van) });
  S.hold = S.startDate ? '' : w.hold || '';
}
const plStartOf = (r) => r.starts || (r.ways?.hold ? '' : S.startDate);
// The trip's days in all, with the days between cities and the way back to the first one.
const plRouteDays = (r) =>
  r.cities.reduce((n, c) => n + c.days, r.cities.length - 1) +
  (r.ways?.back && r.cities.length > 1 ? 2 : 0);
const plRouteOfPhone = () => ({
  cities: S.trip
    .filter(validCity)
    .slice(0, 40)
    .map((id) => ({ city: id, days: Math.min(60, Math.max(1, S.days[id] || C[id].days || 1)) })),
  starts: validDate(S.startDate) ? S.startDate : '',
  ways: plWaysOfPhone(),
});
const plRouteSig = (r) =>
  r
    ? JSON.stringify([
        r.cities.map((c) => [c.city, c.days]),
        r.starts || '',
        ...(Object.keys(r.ways || {}).length ? [r.ways] : []),
      ])
    : '';
// The plan on this phone changed. When it is the plan of a shared trip, the trip gets the route.
function plPhoneChanged(first = false) {
  const trip = S.with;
  if (!trip || !bkSignedIn() || !(tsTrip(trip) || plStored(trip)) || !S.trip.length) return;
  const mine = plRouteOfPhone(),
    sig = plRouteSig(mine),
    t = tsStore()?.trips[trip];
  if (t?.routeSig === sig && !first) return;
  tsEdit((d) => {
    (d.trips[trip] ||= { sent: [] }).routeSig = sig;
  });
  if (plRouteSig(plView(trip)?.route) === sig) return;
  // A trip that waited may start on any day again, whatever its old dates were.
  const again = Boolean(plView(trip)?.route?.ways?.hold && !mine.ways?.hold);
  tsQueue(trip, [{ k: 'p:route', ...mine, ...(again && { again }) }]);
  dyFill(trip);
}
// A newer route from a friend comes into the plan on this phone, unless a change of yours is
// still on its way (then yours, sent last, stands).
function plCameBack(trip, before) {
  const plan = plStored(trip),
    r = plan?.route;
  if (!r || S.with !== trip || r.by === tsMe()) return;
  if ((tsStore()?.outbox || []).some((o) => o.trip === trip && o.k === 'p:route')) return;
  if (before?.route && before.route.rev >= r.rev) return;
  const cities = r.cities.filter((c) => validCity(c.city)),
    sig = plRouteSig({ cities, starts: r.starts, ways: r.ways || plWaysOfPhone() });
  if (!cities.length || sig === plRouteSig(plRouteOfPhone())) return;
  tsEdit((d) => {
    d.trips[trip].routeSig = sig;
  });
  const who = plan.travellers.find((x) => x.id === r.by)?.name || 'Someone',
    said = chTake(who, planOf(S), () => {
      S.trip = cities.map((c) => c.city);
      for (const c of cities) S.days[c.city] = c.days;
      S.startDate = plStartOf(r);
      plWaysTake(r.ways);
      persist();
    });
  if (before) toast(said);
  if (location.hash.startsWith('#/trip') && !$('.modal-backdrop')) rerenderTrip();
}
// A phone with no plan of its own takes the plan of the trip its owner joined, so Today, tickets
// and when to leave work there without being set up. A phone with a plan is asked (plHereHtml).
function plAdopt(trip) {
  const p = plStored(trip),
    cities = (p?.route?.cities || []).filter((c) => validCity(c.city)),
    { ends } = p?.trip || {};
  // Once only: a plan somebody cleared from their phone does not come back by itself.
  if (tsStore().trips[trip]?.adopted) return;
  if (S.with || S.trip.length || !cities.length || (ends && ends < tlToday())) return;
  S.trip = cities.map((c) => c.city);
  for (const c of cities) S.days[c.city] = c.days;
  S.startDate = p.route.ways?.hold ? '' : p.route.starts || p.trip.starts || S.startDate;
  plWaysTake(p.route.ways);
  S.with = trip;
  // The group settled how long already: the one who joins is not asked again.
  if (!S.checklist.includes('pl-days')) S.checklist.push('pl-days');
  tsEdit((d) => {
    d.trips[trip].routeSig = plRouteSig(plRouteOfPhone());
    d.trips[trip].adopted = true;
  });
  persist();
  if (location.hash === `#/plan/${trip}`) {
    tripTab = 'together';
    location.replace('#/trip');
  }
}
// "Plan the route here": the group's route becomes the plan on this phone, for this trip.
function plTakeRoute(trip) {
  const r = plView(trip)?.route,
    was = asSnap(),
    had = S.with !== trip && S.trip.length > 0,
    goes = asWaits(),
    waits = S.aside.find((x) => x.with === trip);
  // This phone's own plan steps aside; this trip's, if it waited, comes back with its stays and ticks.
  if (waits) asTake(waits.id);
  else if (had) asPut();
  if (r?.cities.some((c) => validCity(c.city))) {
    S.trip = r.cities.filter((c) => validCity(c.city)).map((c) => c.city);
    for (const c of r.cities) if (validCity(c.city)) S.days[c.city] = c.days;
    S.startDate = plStartOf(r);
    plWaysTake(r.ways);
  } else if (S.with !== trip) {
    S.trip = [];
    S.startDate = plView(trip)?.trip.starts || '';
  }
  S.with = trip;
  tsEdit((d) => {
    (d.trips[trip] ||= { sent: [] }).routeSig = plRouteSig(plRouteOfPhone());
  });
  persist();
  location.hash = '#/trip';
  if (had)
    toast(`The plan on this phone is now this trip’s. ${goes}`, {
      label: 'Undo',
      run: () => asUndo(was),
    });
}

// ---------------------------------------------------------------- changes
const plNow = () => new Date().toISOString();
function plQueue(trip, ops) {
  if (!tsQueue(trip, ops)) return false;
  plChanged(trip);
  geRefresh();
  return true;
}
function plFromRow(row) {
  const it = {};
  for (const [k, v] of Object.entries(row))
    if (PL_COL[k]) it[PL_COL[k]] = v ?? (k === 'done' ? false : k === 'who' ? null : '');
  return it;
}
// One change laid on the plan as it was fetched.
function plApply(plan, op, me) {
  const item = (id) => plan.items.find((i) => i.id === id),
    drop = (list, f) => list.filter((x) => !f(x));
  if (op.k === 'p:route')
    plan.route = {
      cities: op.cities,
      starts: op.starts,
      ways: op.ways || plan.route?.ways || null,
      rev: (plan.route?.rev || 0) + 1,
      by: me,
      at: plNow(),
    };
  else if (op.k === 'p:add' && !item(op.row.id))
    plan.items.push({
      place: '',
      city: '',
      due: '',
      from: '',
      to: '',
      type: '',
      owner: '',
      time: '',
      who: null,
      done: false,
      done_by: '',
      amount: null,
      currency: '',
      per_person: true,
      everyone: false,
      secret: false,
      closes: '',
      decided: '',
      body: '',
      ...plFromRow(op.row),
      id: op.row.id,
      kind: op.row.kind,
      by: me,
      at: plNow(),
    });
  else if (op.k === 'p:edit' && item(op.item)) {
    const it = item(op.item);
    Object.assign(it, plFromRow(op.patch));
    if ('done' in op.patch) it.done_by = op.patch.done ? me : '';
  } else if (op.k === 'p:del') {
    plan.items = drop(plan.items, (i) => i.id === op.item);
    plan.votes = drop(plan.votes, (v) => v.item === op.item);
    plan.replies = drop(plan.replies, (r) => r.item === op.item);
  } else if (op.k === 'p:opt' && !plan.options.some((o) => o.id === op.row.id))
    plan.options.push({
      id: op.row.id,
      item: op.row.item_id,
      label: op.row.label,
      pos: op.row.position,
    });
  else if (op.k === 'p:vote') {
    plan.votes = drop(plan.votes, (v) => v.item === op.item && v.who === me);
    plan.votes.push({ item: op.item, who: me, option: op.option || '' });
    const s = plan.secret.find((x) => x.item === op.item);
    if (s && !s.answered.includes(me)) s.answered.push(me);
  } else if (op.k === 'p:unvote') {
    plan.votes = drop(plan.votes, (v) => v.item === op.item && v.who === me);
    const s = plan.secret.find((x) => x.item === op.item);
    if (s) s.answered = s.answered.filter((x) => x !== me);
  } else if (op.k === 'p:tick' && !plan.ticks.includes(op.item)) plan.ticks.push(op.item);
  else if (op.k === 'p:untick') plan.ticks = plan.ticks.filter((x) => x !== op.item);
  else if (op.k === 'p:reply' && !plan.replies.some((r) => r.id === op.row.id))
    plan.replies.push({
      id: op.row.id,
      item: op.row.item_id,
      by: me,
      body: op.row.body,
      at: plNow(),
    });
  else if (op.k === 'p:unreply') plan.replies = drop(plan.replies, (r) => r.id === op.reply);
  else if (op.k === 'p:day' || op.k === 'p:stay') dyApply(plan, op, me);
  else geApply(plan, op, me);
}
// What the plan page shows: the plan as fetched, with what was sent since and what still waits.
function plView(trip) {
  const t = tsStore()?.trips[trip],
    base = t?.plan;
  if (!base) return null;
  const plan = structuredClone(base),
    me = tsMe(),
    ops = [
      ...(t.sent || []).filter((o) => o.k?.startsWith('p:') && o.sentAt >= (t.planAt || 0)),
      ...(tsStore().outbox || []).filter((o) => o.trip === trip && o.k.startsWith('p:')),
    ];
  // A copy kept by an older version of the app has none of these yet.
  for (const k of [
    'energyMine',
    'energy',
    'meets',
    'marks',
    'spends',
    'days',
    'stays',
    'splits',
    'parties',
    'tells',
  ])
    plan[k] ||= [];
  for (const op of ops) plApply(plan, op, me);
  return plan;
}
// The trip carries its own dates (its log, its story, "trips on these days"). They follow the plan
// when it moves, until the trip begins; after that they stay as they are.
async function plMoveTrip(op) {
  const was = tsTrip(op.trip),
    today = tlToday();
  if (!was || !op.starts || op.starts < today) return;
  if (was.starts && was.starts <= today && !op.again) return;
  const ends = tpShift(op.starts, plRouteDays(op) - 1);
  if (was.starts === op.starts && was.ends === ends) return;
  const r = await bkChange('trips', `id=eq.${op.trip}`, { starts_on: op.starts, ends_on: ends });
  if (!r.ok) return;
  tsEdit((d) => {
    for (const x of d.list || [])
      if (x.id === op.trip) Object.assign(x, { starts: op.starts, ends });
  });
}
// One change to the database, for tsSend.
async function plSend(op, me) {
  const t = op.trip;
  let r;
  if (op.k === 'p:route') {
    r = await bkRpc('set_trip_route', {
      p_trip: t,
      p_cities: op.cities,
      p_starts_on: op.starts || null,
      // A change made in an older version of the app says nothing about them: they stay.
      p_ways: op.ways || null,
    });
    if (r.ok) await plMoveTrip(op).catch(() => {});
  } else if (op.k === 'p:add')
    r = await tsIns('trip_plan_items', { ...op.row, trip_id: t, added_by: me });
  else if (op.k === 'p:edit') r = await bkChange('trip_plan_items', `id=eq.${op.item}`, op.patch);
  else if (op.k === 'p:del') r = await bkRemove('trip_plan_items', `id=eq.${op.item}`);
  else if (op.k === 'p:opt') r = await tsIns('trip_plan_options', { ...op.row, trip_id: t });
  else if (op.k === 'p:vote') {
    const mine = `item_id=eq.${op.item}&account_id=eq.${me}`;
    // A changed answer is a change to the row; a first one adds it.
    if (op.option) {
      r = await bkChange('trip_plan_votes', mine, { option_id: op.option });
      if (r.ok && Array.isArray(r.data) && r.data.length) return { ok: true };
      if (!r.ok) return tsOutcome(r, op);
    }
    r = await tsIns(
      'trip_plan_votes',
      { trip_id: t, item_id: op.item, account_id: me, option_id: op.option || null },
      'item_id,account_id',
    );
  } else if (op.k === 'p:unvote')
    r = await bkRemove('trip_plan_votes', `item_id=eq.${op.item}&account_id=eq.${me}`);
  else if (op.k === 'p:tick')
    r = await tsIns(
      'trip_plan_ticks',
      { trip_id: t, item_id: op.item, account_id: me },
      'item_id,account_id',
    );
  else if (op.k === 'p:untick')
    r = await bkRemove('trip_plan_ticks', `item_id=eq.${op.item}&account_id=eq.${me}`);
  else if (op.k === 'p:reply')
    r = await tsIns('trip_plan_replies', { ...op.row, trip_id: t, author_id: me });
  else if (op.k === 'p:unreply') r = await bkRemove('trip_plan_replies', `id=eq.${op.reply}`);
  else if (op.k === 'p:day' || op.k === 'p:stay') r = await dySend(op);
  else if (op.k.startsWith('p:g')) {
    r = await geSend(op, me);
    if (r.ok === true && !('status' in r)) return r;
  } else return { why: 'This change is from a newer version of the app.' };
  // Something removed while a change to it waited has nothing left to change.
  if (!r.ok && r.data?.code === '23503' && op.k !== 'p:add') return { ok: true };
  return tsOutcome(r, op);
}
const PL_WHAT = {
  'p:route': 'the route',
  'p:add': 'something you added to the plan',
  'p:edit': 'a change to the plan',
  'p:del': 'removing something from the plan',
  'p:opt': 'a poll option',
  'p:vote': 'your vote',
  'p:unvote': 'taking back your vote',
  'p:tick': 'ticking something packed',
  'p:untick': 'unticking something packed',
  'p:reply': 'your reply',
  'p:unreply': 'removing your reply',
  'p:genergy': 'how much energy you have today',
  'p:gmeet': 'a place to meet',
  'p:gunmeet': 'removing a place to meet',
  'p:gmark': 'saying you are there or late',
  'p:gsplit': 'splitting up for a while',
  'p:gside': 'a way to go',
  'p:gpick': 'where you are off to',
  'p:gregroup': 'being back together',
  'p:gspend': 'something someone paid',
  'p:gunspend': 'removing something paid',
  'p:gparty': 'when you come and go',
  'p:gtell': 'what you tell the group',
};

// ---------------------------------------------------------------- small pieces
const plMe = () => tsMe();
const plName = (plan, id) =>
  id === plMe() ? 'You' : plan.travellers.find((t) => t.id === id)?.name || 'Someone who left';
// “Your idea”, “Sam’s idea”.
const plWhose = (plan, id) => (id === plMe() ? 'Your' : `${plName(plan, id)}’s`);
const plActive = (plan) => plan.travellers.filter((t) => t.status === 'active');
const plFaces = (plan, list, ids = plMeFirst(list)) =>
  ids.length
    ? `<span class="pl-faces">${ids.map((id) => tgFace(plan, id)).join('')}<small>${esc(listNames(ids.map((id) => plName(plan, id))))}</small></span>`
    : '';
// Everyone on the trip: from five on, the names would push the rest away, so the faces speak.
const plCrowd = (plan, t) =>
  t.length < 5
    ? plFaces(
        plan,
        t.map((x) => x.id),
      )
    : `<span class="pl-faces crowd">${plMeFirst(t.map((x) => x.id))
        .map((id) => tgFace(plan, id))
        .join(
          '',
        )}<span class="sr-only">${esc(listNames(t.map((x) => plName(plan, x.id))))}</span></span>`;
// You first, then the others.
const plMeFirst = (ids) => [...ids].sort((a, b) => (b === plMe()) - (a === plMe()));
function plAgo(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const m = Math.round((Date.now() - t) / 60e3);
  if (m < 2) return 'just now';
  if (m < 60) return `${m} minutes ago`;
  if (m < 90) return 'an hour ago';
  if (m < 60 * 20) return `${Math.round(m / 60)} hours ago`;
  if (m < 60 * 44) return 'yesterday';
  return `${Math.round(m / 1440)} days ago`;
}
function plLeft(iso) {
  const m = Math.round((Date.parse(iso) - Date.now()) / 60e3);
  if (!(m > 0)) return 'Closed';
  if (m < 90) return `Closes in ${m} minutes`;
  if (m < 60 * 36) return `Closes in ${Math.round(m / 60)} hours`;
  return `Closes in ${Math.round(m / 1440)} days`;
}
const plOpen = (it) => Date.parse(it.closes) > Date.now();
const plShort = (d) => (d ? stDate(d, { day: 'numeric', month: 'short' }) : '');
const plMoney = (n, cur) =>
  `${cur} ${Number(n).toLocaleString('en', { maximumFractionDigits: n % 1 ? 2 : 0 })}`;
// "Book by 1 Mar", marked when it is soon or past.
function plDue(it, word) {
  if (!it.due || it.done) return '';
  const days = tpDays(tlToday(), it.due),
    cls = days < 0 ? ' late' : days <= 7 ? ' soon' : '';
  return `<span class="pl-due${cls}">${esc(word)} ${esc(plShort(it.due))}${days < 0 ? ' · overdue' : ''}</span>`;
}
function plOwnerSelect(plan, it) {
  return `<label class="pl-owner"><span class="sr-only">Who is doing “${esc(it.title)}”</span><select data-pl="owner" data-id="${it.id}"><option value="">Nobody yet</option>${plActive(
    plan,
  )
    .map(
      (t) =>
        `<option value="${t.id}"${t.id === it.owner ? ' selected' : ''}>${t.id === plMe() ? 'Me' : esc(t.name)}</option>`,
    )
    .join('')}</select></label>`;
}
const plMine = (it) => !it.by || it.by === plMe();
const plRemove = (it) =>
  plMine(it)
    ? `<button class="pl-x" data-action="pl-del" data-id="${it.id}" aria-label="Remove “${esc(it.title)}”">${icon('close')}</button>`
    : '';
function plReplies(plan, it) {
  const list = plan.replies.filter((r) => r.item === it.id);
  // With no replies yet, a quiet speech mark in the item's corner, not a line of its own.
  return `<details class="pl-replies${list.length ? '' : ' none'}"${list.length && it.kind === 'question' ? ' open' : ''}><summary${list.length ? '' : ` aria-label="Reply to “${esc(it.title)}”"`}>${icon('chat')}${list.length ? ` ${list.length} ${list.length === 1 ? 'reply' : 'replies'}` : ''}</summary>${list
    .map(
      (r) =>
        `<p class="pl-reply">${tgFace(plan, r.by)}<span><strong>${esc(plName(plan, r.by))}</strong> ${esc(r.body)} <small>${esc(plAgo(r.at))}</small></span>${r.by === plMe() ? `<button class="pl-x" data-action="pl-unreply" data-id="${r.id}" aria-label="Remove your reply">${icon('close')}</button>` : ''}</p>`,
    )
    .join(
      '',
    )}<form class="pl-replyform" data-item="${it.id}"><label class="sr-only" for="pl-r-${it.id}">Your reply</label><input id="pl-r-${it.id}" name="body" maxlength="1000" autocomplete="off" placeholder="Write a reply" required><button class="btn small" type="submit">Send</button></form></details>`;
}

// ---------------------------------------------------------------- each kind of item
function plRouteHtml(plan, trip) {
  const r = plan.route,
    here = S.with === trip,
    cities = (r?.cities || []).filter((c) => validCity(c.city)),
    by = r
      ? `changed by ${r.by === plMe() ? 'you' : esc(plName(plan, r.by))} ${esc(plAgo(r.at))}`
      : '';
  // On your own trip the cover and the Route tab already show the cities: one line leads there.
  if (here && cities.length)
    return `<button type="button" class="ge-row pl-routebox" data-action="trip-tab" data-id="plan">${icon('route')}<span><b>Change the route</b><small>${cities.map((c) => `${esc(C[c.city].name)} ${c.days} day${c.days > 1 ? 's' : ''}`).join(' · ')}</small>${r.by === plMe() ? '' : `<small>${by}</small>`}</span>${icon('arrow')}</button>`;
  const line = cities.length
    ? `<ol class="pl-route">${cities.map((c) => `<li><a href="#/city/${c.city}">${photoTag(c.city, '', true, true)}<strong>${esc(C[c.city].name)}</strong><small>${c.days} day${c.days > 1 ? 's' : ''}</small></a></li>`).join('')}</ol><p class="pl-meta pl-routemeta">${r.starts ? `<span>${icon('calendar')} ${esc(stDate(r.starts, { day: 'numeric', month: 'short' }))}</span>` : ''}<span>${icon('clock')} ${plRouteDays({ ...r, cities })} days</span><small>${by}</small></p>`
    : `<p class="pl-meta">No route yet.</p>`;
  return `<section class="pl-sec pl-routebox" aria-labelledby="pl-h-route"><h2 id="pl-h-route">${icon('route')} Route</h2>${line}<div class="actions">${here ? `<button type="button" class="btn small" data-action="trip-tab" data-id="plan">${icon('pencil')} Start the route</button>` : `<button type="button" class="btn small${cities.length ? ' light' : ''}" data-action="pl-take" data-id="${trip}">${icon('pencil')} ${cities.length ? 'Change the route' : 'Start the route'}</button>`}</div></section>`;
}
function plPollHtml(plan, it) {
  const opts = plan.options.filter((o) => o.item === it.id).sort((a, b) => a.pos - b.pos),
    open = plOpen(it),
    mine = plan.votes.find((v) => v.item === it.id && v.who === plMe())?.option,
    s = it.secret ? plan.secret.find((x) => x.item === it.id) : null,
    counts = Object.fromEntries(
      opts.map((o) => [
        o.id,
        plan.votes.filter((v) => v.item === it.id && v.option === o.id).map((v) => v.who),
      ]),
    ),
    top = Math.max(0, ...Object.values(counts).map((l) => l.length)),
    leaders = opts.filter((o) => top && counts[o.id].length === top),
    decided = it.decided
      ? opts.find((o) => o.id === it.decided)
      : !open && leaders.length === 1
        ? leaders[0]
        : null,
    lowest = s?.lowest ? opts.find((o) => o.id === s.lowest) : null;
  let result = '';
  if (it.secret)
    result = `<p class="pl-meta">${icon('eyeoff')} Secret · ${s?.answered.length || 0} of ${plActive(plan).length} answered${lowest ? `. <strong>Everyone is comfortable with ${esc(lowest.label)}</strong>` : ''}</p>${s?.answered.length ? plFaces(plan, s.answered) : ''}`;
  else if (decided)
    result = `<p class="pl-decided">${icon('check')} Decided: <strong>${esc(decided.label)}</strong></p>`;
  else if (!open && leaders.length > 1)
    result = `<p class="pl-meta">A tie between ${esc(listNames(leaders.map((o) => o.label)))}.${plMine(it) ? ' Pick one to settle it.' : ''}</p>`;
  return `<article class="pl-item pl-poll${open ? '' : ' closed'}" data-id="${it.id}"><header><h3>${esc(it.title)}</h3>${plRemove(it)}</header><p class="pl-meta">${esc(plName(plan, it.by))} · ${open ? `<span class="pl-left">${icon('clock')}${esc(plLeft(it.closes).replace(/^Closes in /, ''))}</span>` : esc(plLeft(it.closes))}</p><ul class="pl-opts">${opts
    .map((o) => {
      const on = mine === o.id,
        settle =
          !open &&
          !it.secret &&
          plMine(it) &&
          leaders.length > 1 &&
          leaders.includes(o) &&
          !it.decided;
      return `<li><button class="pl-opt${on ? ' on' : ''}${decided?.id === o.id ? ' won' : ''}" data-action="${settle ? 'pl-decide' : 'pl-vote'}" data-id="${it.id}" data-opt="${o.id}" aria-pressed="${on}" ${open || settle ? '' : 'disabled'}><span>${esc(o.label)}</span>${on ? `<small>${it.secret ? 'Your answer, seen only by you' : 'Your answer'}</small>` : ''}</button>${it.secret ? '' : plFaces(plan, counts[o.id])}</li>`;
    })
    .join(
      '',
    )}</ul>${result}${open && plMine(it) ? `<button class="btn text small" data-action="pl-close" data-id="${it.id}">Close the poll now</button>` : ''}${plReplies(plan, it)}</article>`;
}
function plIdeaHtml(plan, it) {
  const who = plan.votes.filter((v) => v.item === it.id).map((v) => v.who),
    mine = who.includes(plMe()),
    p = validPlace(it.place) ? P[it.place] : null;
  return `<article class="pl-item pl-idea" data-id="${it.id}">${p ? `<button class="pl-ph" data-action="place" data-id="${p.id}" aria-label="${esc(p.name)}">${visualTag(p.id)}</button>` : ''}<div><header><h3>${esc(it.title)}</h3>${plRemove(it)}</header><p class="pl-meta">${p ? `${p.name === it.title ? '' : `${esc(p.name)} · `}${esc(p.cityName)} · ` : it.city && validCity(it.city) ? `${esc(C[it.city].name)} · ` : ''}${esc(plWhose(plan, it.by))} idea</p>${it.body ? `<p class="pl-body">${esc(it.body)}</p>` : ''}<div class="pl-acts"><button class="pl-go${mine ? ' on' : ''}" data-action="pl-go" data-id="${it.id}" aria-pressed="${mine}">${icon('heart')} I’d go</button>${plFaces(plan, who)}${dyIdeaHtml(it)}</div>${plReplies(plan, it)}</div></article>`;
}
function plBookingHtml(plan, it) {
  // Heads, not phones: small children and grandparents take a bed and a seat too (src/comego.js).
  const n = cgAll(plan, plComing(plan, it)) || 1,
    each = it.amount === null ? null : it.per_person ? it.amount : it.amount / n;
  return `<article class="pl-item pl-booking${it.done ? ' done' : ''}" data-id="${it.id}"><header><label class="pl-check"><input type="checkbox" data-pl="done" data-id="${it.id}"${it.done ? ' checked' : ''}><span class="sr-only">Booked</span></label><h3>${esc(it.title)}</h3>${plRemove(it)}</header><p class="pl-meta">${esc(PL_TYPES[it.type] || 'Booking')}${it.city && validCity(it.city) ? ` · ${esc(C[it.city].name)}` : ''}${it.from ? ` · ${esc(plShort(it.from))}${it.time ? ` ${tpClock(it.time)}` : ''}${it.to && it.to !== it.from ? ` to ${esc(plShort(it.to))}` : ''}` : ''}${each !== null ? ` · ${esc(plMoney(each, it.currency))}${it.per_person && n < 2 ? '' : ' each'}${it.per_person ? '' : ` (${esc(plMoney(it.amount, it.currency))} in all)`}` : ''}</p><div class="pl-acts">${it.done ? `<span class="pl-did">${icon('check')} Booked${it.done_by ? ` by ${esc(plName(plan, it.done_by))}` : ''}</span>` : (it.from && it.from < tlToday() ? '' : plDue(it, 'Book by')) + plOwnerSelect(plan, it)}</div>${dyWhoHtml(plan, it)}${it.body ? `<p class="pl-body">${esc(it.body)}</p>` : ''}${plReplies(plan, it)}</article>`;
}
function plTodoHtml(plan, it) {
  return `<article class="pl-item pl-todo${it.done ? ' done' : ''}" data-id="${it.id}"><header><label class="pl-check"><input type="checkbox" data-pl="done" data-id="${it.id}"${it.done ? ' checked' : ''}><span class="sr-only">Done</span></label><h3>${esc(it.title)}</h3>${plRemove(it)}</header><div class="pl-acts">${it.done ? `<span class="pl-did">${icon('check')} Done${it.done_by ? ` by ${esc(plName(plan, it.done_by))}` : ''}</span>` : plDue(it, 'Due') + plOwnerSelect(plan, it)}</div>${plReplies(plan, it)}</article>`;
}
function plPackHtml(plan, it) {
  if (it.everyone) {
    const on = plan.ticks.includes(it.id);
    return `<article class="pl-item pl-pack${on ? ' done' : ''}" data-id="${it.id}"><header><label class="pl-check"><input type="checkbox" data-pl="tick" data-id="${it.id}"${on ? ' checked' : ''}><span class="sr-only">Packed</span></label><h3>${esc(it.title)}</h3>${plRemove(it)}</header><p class="pl-meta">Everyone brings one · your tick is private</p></article>`;
  }
  return `<article class="pl-item pl-pack${it.done ? ' done' : ''}" data-id="${it.id}"><header><label class="pl-check"><input type="checkbox" data-pl="done" data-id="${it.id}"${it.done ? ' checked' : ''}><span class="sr-only">Packed</span></label><h3>${esc(it.title)}</h3>${plRemove(it)}</header><div class="pl-acts"><span class="pl-meta">One for the group</span>${plOwnerSelect(plan, it)}</div></article>`;
}
function plNoteHtml(plan, it) {
  const q = it.kind === 'question';
  return `<article class="pl-item pl-${it.kind}${q && it.done ? ' done' : ''}" data-id="${it.id}"><header><h3>${q ? `${icon('chat')} ` : ''}${esc(it.title)}</h3>${plRemove(it)}</header><p class="pl-meta">${esc(plName(plan, it.by))} ${q ? 'asked' : 'wrote'} ${esc(plAgo(it.at))}${q && it.done ? ' · answered' : ''}</p>${it.body ? `<p class="pl-body">${esc(it.body)}</p>` : ''}${q ? `<button class="btn text small" data-action="pl-answered" data-id="${it.id}">${it.done ? 'Not answered after all' : 'Mark answered'}</button>` : ''}${plReplies(plan, it)}</article>`;
}
// Who a booking is for, without anyone who has since left the trip.
const plComing = (plan, it) =>
  dyComing(plan, it).filter((id) => plActive(plan).some((t) => t.id === id));
// Bookings with a cost, added up for you and whoever comes with you, in each currency used.
function plCostsHtml(plan) {
  const me = plMe(),
    heads = cgHeads(plan, me),
    sums = {};
  let some = heads > 1;
  for (const it of plan.items)
    if (it.kind === 'booking' && it.amount !== null) {
      const who = plComing(plan, it);
      if (who.length < plActive(plan).length) some = true;
      if (who.includes(me))
        sums[it.currency] =
          (sums[it.currency] || 0) +
          (it.per_person ? it.amount : it.amount / cgAll(plan, who)) * heads;
    }
  const list = Object.entries(sums);
  return list.length
    ? `<p class="pl-costs">${icon('wallet')} <span><strong>${list.map(([c, v]) => esc(plMoney(Math.round(v), c))).join(' + ')}</strong> ${heads > 1 ? `for the ${heads} of you` : some ? 'for you' : 'each'} so far</span></p>`
    : '';
}

// ---------------------------------------------------------------- adding
function plFormHtml(kind, plan, tile = '') {
  const cities = (plan.route?.cities || []).map((c) => c.city).filter(validCity),
    cityPick = (name = 'city') =>
      cities.length
        ? `<div class="field"><label for="pl-${kind}-city">City</label><select id="pl-${kind}-city" name="${name}"><option value="">Any</option>${cities.map((c) => `<option value="${c}">${esc(C[c].name)}</option>`).join('')}</select></div>`
        : '',
    title = (label, ph = '') =>
      `<div class="field"><label for="pl-${kind}-title">${label}</label><input id="pl-${kind}-title" name="title" maxlength="200" required autocomplete="off"${ph ? ` placeholder="${ph}"` : ''}></div>`;
  let body = '';
  if (kind === 'poll')
    body =
      title('Question', 'Two nights in Osaka, or a day trip?') +
      `<div class="field"><label for="pl-poll-opts">Options, one a line</label><textarea id="pl-poll-opts" name="options" rows="3" maxlength="1500" required></textarea><small>For a secret poll, put the lowest first, as in a budget from least to most.</small></div><div class="field"><label for="pl-poll-days">Closes in</label><select id="pl-poll-days" name="days"><option value="1">1 day</option><option value="3" selected>3 days</option><option value="7">A week</option><option value="14">Two weeks</option></select></div><label class="tg-bring"><input type="checkbox" name="secret"><span>Keep answers secret. The group sees who answered and only the lowest answer, never whose it was. Good for budgets.</span></label>`;
  else if (kind === 'idea') {
    const saved = S.saved
      .filter(validPlace)
      .filter((id) => !cities.length || cities.includes(P[id].cityId));
    body =
      `<div class="field"><label for="pl-idea-place">A place from the guide</label><select id="pl-idea-place" name="place"><option value="">None, I’ll describe it</option>${saved.map((id) => `<option value="${id}">${esc(P[id].name)} · ${esc(P[id].cityName)}</option>`).join('')}</select><small>Your saved places${cities.length ? ' in the route’s cities' : ''}. Save more from any city page.</small></div>` +
      `<div class="field"><label for="pl-idea-title">Idea</label><input id="pl-idea-title" name="title" maxlength="200" autocomplete="off" placeholder="Fushimi Inari at dawn, before the crowds"></div>` +
      cityPick();
  } else if (kind === 'booking')
    body =
      title('What to book', 'Ryokan in Kyoto') +
      `<div class="tg-dates"><div class="field"><label for="pl-b-type">Kind</label><select id="pl-b-type" name="type">${Object.entries(
        PL_TYPES,
      )
        .map(([k, v]) => `<option value="${k}">${v}</option>`)
        .join(
          '',
        )}</select></div>${cityPick()}</div><div class="tg-dates"><div class="field"><label for="pl-b-from">From</label><input id="pl-b-from" type="date" name="from"></div><div class="field"><label for="pl-b-to">To</label><input id="pl-b-to" type="date" name="to"></div></div><div class="tg-dates"><div class="field"><label for="pl-b-time">Time</label><input id="pl-b-time" type="time" name="time"></div><div class="field"><label for="pl-b-due">Book by</label><input id="pl-b-due" type="date" name="due"></div></div>${dyWhoPick(plan)}<div class="tg-dates"><div class="field"><label for="pl-b-amount">Cost</label><input id="pl-b-amount" type="number" min="0" step="0.01" name="amount" inputmode="decimal"></div><div class="field"><label for="pl-b-cur">Currency</label><input id="pl-b-cur" name="currency" maxlength="3" value="${esc(plCurrency(plan))}" autocapitalize="characters"></div></div><label class="tg-bring"><input type="radio" name="per" value="each" checked><span>For each person</span></label><label class="tg-bring"><input type="radio" name="per" value="all"><span>For all of us together</span></label>`;
  else if (kind === 'todo')
    body =
      title('To-do', 'Look into the JR pass') +
      `<div class="field"><label for="pl-t-due">Due</label><input id="pl-t-due" type="date" name="due"></div>`;
  else if (kind === 'pack')
    body =
      title('What to pack', 'Plug adapter') +
      `<label class="tg-bring"><input type="radio" name="who" value="each" checked><span>Each of us brings one (your tick is yours alone)</span></label><label class="tg-bring"><input type="radio" name="who" value="one"><span>One of us brings it for everyone</span></label>`;
  else if (kind === 'note')
    body =
      `<label class="tg-bring"><input type="radio" name="kind" value="note" checked><span>A note</span></label><label class="tg-bring"><input type="radio" name="kind" value="question"><span>A question for the group</span></label>` +
      title('Title', 'Suica on your phone') +
      `<div class="field"><label for="pl-note-body">More (optional)</label><textarea id="pl-note-body" name="body" rows="3" maxlength="2000"></textarea></div>`;
  const say = {
    poll: 'Ask a poll',
    idea: 'Add an idea',
    booking: 'Add a booking',
    todo: 'Add a to-do',
    pack: 'Add to the packing list',
    note: 'Add a note or a question',
  }[kind];
  const short = {
    poll: 'Poll',
    idea: 'Idea',
    booking: 'Booking',
    todo: 'To-do',
    pack: 'Packing',
    note: 'Note',
  }[kind];
  return `<details class="pl-add" data-kind="${kind}"><summary${tile ? ` aria-label="${say}"` : ''}>${tile ? `<span class="pl-tile-ic">${icon(tile)}<i>${icon('plus')}</i></span><span>${short}</span>` : `${icon('plus')} ${say}`}</summary><form class="pl-form acct-form" data-kind="${kind}">${body}<p class="acct-problem" role="alert" hidden></p><div class="actions"><button class="btn" type="submit">Add</button></div></form></details>`;
}
// The currency most bookings use, else the route's first city's.
function plCurrency(plan) {
  const used = plan.items.filter((i) => i.currency).map((i) => i.currency);
  if (used.length)
    return used.sort(
      (a, b) => used.filter((x) => x === b).length - used.filter((x) => x === a).length,
    )[0];
  const c = plan.route?.cities.find((x) => validCity(x.city));
  return (c && /^[A-Z]{3}$/.test(C[c.city].currency || '') && C[c.city].currency) || 'CAD';
}
function plAdd(f, trip) {
  const v = new FormData(f),
    kind = f.dataset.kind,
    plan = plView(trip),
    text = (k, n) => tlStr(v.get(k) || '', n),
    day = (k) => (validDate(v.get(k)) ? v.get(k) : null),
    problem = (t) => acctShowProblem(f, t),
    row = { id: tsUuid(), kind, title: text('title', 200) };
  if (!plan) return;
  const ops = [];
  if (kind === 'poll') {
    const opts = [
      ...new Set(
        String(v.get('options') || '')
          .split('\n')
          .map((x) => tlStr(x, 120))
          .filter(Boolean),
      ),
    ].slice(0, 12);
    if (!row.title) return problem('Write the question.');
    if (opts.length < 2) return problem('Give at least two options, one a line.');
    const days = [1, 3, 7, 14].includes(Number(v.get('days'))) ? Number(v.get('days')) : 3;
    Object.assign(row, {
      closes_at: new Date(Date.now() + days * 864e5).toISOString(),
      secret: v.get('secret') === 'on',
    });
    ops.push({ k: 'p:add', row });
    opts.forEach((label, position) =>
      ops.push({ k: 'p:opt', row: { id: tsUuid(), item_id: row.id, label, position } }),
    );
  } else if (kind === 'idea') {
    const place = validPlace(v.get('place')) ? v.get('place') : null;
    row.title = row.title || (place ? P[place].name : '');
    if (!row.title) return problem('Pick a place or describe the idea.');
    Object.assign(row, {
      place_id: place,
      city_id: place ? P[place].cityId : validCity(v.get('city')) ? v.get('city') : null,
    });
    ops.push({ k: 'p:add', row });
    // Whoever has an idea would go.
    ops.push({ k: 'p:vote', item: row.id, option: '' });
  } else if (kind === 'booking') {
    if (!row.title) return problem('Say what to book.');
    const amount = v.get('amount') === '' ? null : Number(v.get('amount')),
      cur = String(v.get('currency') || '')
        .trim()
        .toUpperCase();
    if (amount !== null && !(amount >= 0 && amount < 1e9))
      return problem('The cost has to be a number.');
    if (amount !== null && !/^[A-Z]{3}$/.test(cur))
      return problem('Give the currency as three letters, like CAD or JPY.');
    const from = day('from'),
      to = day('to');
    if (from && to && to < from) return problem('The booking has to end after it starts.');
    Object.assign(row, {
      booking_type: PL_TYPES[v.get('type')] ? v.get('type') : 'other',
      city_id: validCity(v.get('city')) ? v.get('city') : null,
      starts_on: from,
      ends_on: to,
      starts_at: tlTime(v.get('time')) || null,
      who: dyWhoPicked(v, plan),
      due_on: day('due'),
      amount: amount === null ? null : Math.round(amount * 100) / 100,
      currency: amount === null ? null : cur,
      per_person: v.get('per') !== 'all',
    });
    ops.push({ k: 'p:add', row });
  } else if (kind === 'todo') {
    if (!row.title) return problem('Write the to-do.');
    row.due_on = day('due');
    ops.push({ k: 'p:add', row });
  } else if (kind === 'pack') {
    if (!row.title) return problem('Say what to pack.');
    row.everyone = v.get('who') !== 'one';
    ops.push({ k: 'p:add', row });
  } else if (kind === 'note') {
    if (!row.title) return problem('Give it a title.');
    row.kind = v.get('kind') === 'question' ? 'question' : 'note';
    row.body = text('body', 2000) || null;
    ops.push({ k: 'p:add', row });
  } else return;
  f.reset();
  // Added: the form folds away, so the new item is what shows.
  f.closest('details')?.removeAttribute('open');
  plQueue(trip, ops);
}

// ---------------------------------------------------------------- saving a place
// The shared trip a place just saved could go to as an idea: the one the plan on this phone is
// for, else, when this phone plans nothing of its own, the soonest trip with friends still to
// come or under way. Null with none: then saving offers the plan on this phone, as it always did.
function plIdeaTrip() {
  if (!bkSignedIn()) return null;
  const open = tsTrips()
    .filter((row) => !tsStore()?.trips[row.id]?.planGone)
    .map((row) => ({ row, now: tpShared(row).now }))
    .filter((t) => t.now !== 'story');
  const on = open.find((t) => t.row.id === S.with);
  if (on) return on.row;
  if (S.trip.length) return null;
  open.sort((a, b) => (a.row.starts || '9999').localeCompare(b.row.starts || '9999'));
  return open[0]?.row || null;
}
const plIdeaOf = (trip, place) =>
  plView(trip)?.items.find((i) => i.kind === 'idea' && i.place === place) || null;
// The place becomes an idea on the trip's plan, with you as one who would go.
function plSuggest(trip, place) {
  if (!validPlace(place) || plIdeaOf(trip, place)) return;
  const row = {
    id: tsUuid(),
    kind: 'idea',
    title: P[place].name,
    place_id: place,
    city_id: P[place].cityId,
  };
  if (
    !plQueue(trip, [
      { k: 'p:add', row },
      { k: 'p:vote', item: row.id, option: '' },
    ])
  )
    return;
  toast(`${P[place].name} is an idea for ${tsTrip(trip)?.title || 'the trip'}.`, {
    label: 'Undo',
    run: () => plQueue(trip, [{ k: 'p:del', item: row.id }]),
  });
}
// What saving a place offers when you are on a trip with friends, or null to offer the plan on
// this phone (03-saving.js).
function plSaveToast(place, undo) {
  const t = plIdeaTrip();
  if (!t || !validPlace(place) || (!S.with && inTrip(P[place].cityId))) return null;
  if (plIdeaOf(t.id, place))
    return [`Saved. It is already an idea for ${t.title}.`, { label: 'Undo', run: undo }];
  return [
    `Saved. Suggest it for ${t.title}?`,
    { label: 'Add as an idea', run: () => plSuggest(t.id, place) },
  ];
}

// ---------------------------------------------------------------- the page
function plSectionHtml(plan, kind) {
  const [label, ic] = PL_KINDS[kind],
    of = (k) => plan.items.filter((i) => i.kind === k),
    order = (list) => [...list].sort((a, b) => Number(a.done) - Number(b.done));
  let list = [],
    draw = null;
  if (kind === 'poll') {
    list = of('poll').sort(
      (a, b) => Number(plOpen(b)) - Number(plOpen(a)) || b.at.localeCompare(a.at),
    );
    draw = plPollHtml;
  } else if (kind === 'idea') {
    // Places are ranked by how many would go; people never are.
    const n = (it) => plan.votes.filter((v) => v.item === it.id).length;
    list = of('idea').sort((a, b) => n(b) - n(a) || a.at.localeCompare(b.at));
    draw = plIdeaHtml;
  } else if (kind === 'booking') {
    list = order(of('booking')).sort(
      (a, b) => Number(a.done) - Number(b.done) || (a.due || '9').localeCompare(b.due || '9'),
    );
    draw = plBookingHtml;
  } else if (kind === 'todo') {
    list = order(of('todo')).sort(
      (a, b) => Number(a.done) - Number(b.done) || (a.due || '9').localeCompare(b.due || '9'),
    );
    draw = plTodoHtml;
  } else if (kind === 'pack') {
    list = of('pack');
    draw = plPackHtml;
  } else {
    list = [...of('question'), ...of('note')].sort(
      (a, b) => Number(a.done) - Number(b.done) || b.at.localeCompare(a.at),
    );
    draw = plNoteHtml;
  }
  // Nothing yet: one picture tile in the "Add to the plan" card instead of a card of its own.
  // Tapping the tile opens its form across the card.
  if (!list.length)
    return `<div class="pl-row pl-tile" id="pl-${kind}" aria-labelledby="pl-h-${kind}"><h3 id="pl-h-${kind}" class="sr-only">${label}</h3>${plFormHtml(kind, plan, ic)}</div>`;
  // What is done folds away under one line, so the list shows what is left.
  const isDone = (it) =>
      ['booking', 'todo', 'pack'].includes(it.kind) &&
      (it.everyone ? plan.ticks.includes(it.id) : it.done),
    left = list.filter((it) => !isDone(it)),
    did = list.filter(isDone);
  return `<section class="pl-sec" id="pl-${kind}" aria-labelledby="pl-h-${kind}"><h2 id="pl-h-${kind}">${icon(ic)} ${label}</h2>${kind === 'booking' ? plCostsHtml(plan) : ''}${left.map((it) => draw(plan, it)).join('')}${
    did.length
      ? `<details class="pl-donefold" data-kind="done-${kind}"><summary>${icon('check')} ${kind === 'booking' ? 'Booked' : kind === 'pack' ? 'Packed' : 'Done'} <small>${did.length}</small></summary>${did.map((it) => draw(plan, it)).join('')}</details>`
      : ''
  }${plFormHtml(kind, plan)}</section>`;
}
function plSyncHtml(trip) {
  const stuck = tsStuck(trip).filter((s) => s.op.k.startsWith('p:')),
    waiting = (tsStore()?.outbox || []).filter(
      (o) => o.trip === trip && o.k.startsWith('p:'),
    ).length;
  return (
    `<p class="pl-sync${waiting || !navigator.onLine ? '' : ' ok'}" id="pl-sync">${waiting ? `${icon('clock')} ${waiting} ${waiting === 1 ? 'change' : 'changes'} saved on this phone, sent when there is signal` : navigator.onLine ? `${icon('check')}<span class="sr-only">Up to date</span>` : `${icon('check')} Up to date as of the last signal`}</p>` +
    (stuck.length
      ? `<section class="tg-stuck" role="alert"><h3>${stuck.length === 1 ? 'One change was not sent' : `${stuck.length} changes were not sent`}</h3><ul>${stuck
          .map(
            (s) =>
              `<li><span><strong>${esc(PL_WHAT[s.op.k] || 'A change')}</strong>: ${esc(s.why)}</span><span class="tg-stuck-acts"><button class="btn small" data-action="pl-retry" data-id="${s.at}">Try again</button><button class="btn small ghost" data-action="pl-drop" data-id="${s.at}">Remove it</button></span></li>`,
          )
          .join('')}</ul></section>`
      : '')
  );
}
// ---------------------------------------------------------------- checking in each day
// What a friend opening the plan wants first, as pictures: what friends did since they last
// looked, what needs them, and the next bookings. Each taps through to its item. When this phone
// last looked, and what was done then, is kept on this phone only (groupease.js geSeenStamp).
const PL_NEWS = {
  idea: 'New idea',
  poll: 'New poll',
  booking: 'To book',
  todo: 'To-do',
  pack: 'To pack',
  note: 'Note',
  question: 'Asked',
};
const PL_DID = { booking: 'Booked', todo: 'Done', pack: 'Packed', question: 'Answered' };
const PL_ICON = { question: 'chat', note: 'book' };
const PL_TYPE_ICON = { stay: 'key', flight: 'plane', train: 'train', ticket: 'card', food: 'food' };
const plIcon = (it) =>
  (it.kind === 'booking' && PL_TYPE_ICON[it.type]) ||
  PL_ICON[it.kind] ||
  PL_KINDS[it.kind]?.[1] ||
  'pin';
// An item's picture: the place, else its city, else its icon on a soft tile.
function plPic(it, routeCity = '') {
  const city = it.city && validCity(it.city) ? it.city : routeCity;
  return validPlace(it.place)
    ? visualTag(it.place, '', true, true)
    : city
      ? photoTag(city, '', true, true)
      : `<span class="pl-pic-ic">${icon(plIcon(it))}</span>`;
}
// What is done now, kept for the next visit's "Booked" and "Done".
function plSnapDone(trip, plan) {
  try {
    const all = JSON.parse(localStorage.getItem(GE_DONE_KEY) || '{}') || {};
    all[trip] = plan.items.filter((i) => i.done).map((i) => i.id);
    localStorage.setItem(GE_DONE_KEY, JSON.stringify(all));
  } catch (e) {
    /* private mode: no marks */
  }
}
// The plan's items that need you: polls to answer, what you took on that is due within a week,
// bookings due within two weeks that nobody took on, and friends' questions nobody answered.
function plNeeds(plan) {
  const me = plMe(),
    today = tlToday(),
    // Once its own day has passed, a booking nobody ticked off is history, not a worry.
    due = (it, n) =>
      it.due && !it.done && !(it.from && it.from < today) && tpDays(today, it.due) <= n,
    out = [];
  for (const it of plan.items) {
    if (
      it.kind === 'poll' &&
      plOpen(it) &&
      !plan.votes.some((v) => v.item === it.id && v.who === me)
    )
      out.push({
        it,
        chip: `${icon('clock')}${esc(plLeft(it.closes).replace(/^Closes in /, ''))} left`,
        rank: 0,
      });
    else if (it.owner === me && due(it, 7))
      out.push({ it, chip: plDue(it, it.kind === 'booking' ? 'Book by' : 'Due'), rank: 1 });
    else if (it.kind === 'booking' && !it.owner && due(it, 14))
      out.push({
        it,
        chip: `${plDue(it, 'Book by')} <span class="pl-chip">Nobody yet</span>`,
        rank: 2,
      });
    else if (
      it.kind === 'question' &&
      !it.done &&
      it.by &&
      it.by !== me &&
      !plan.replies.some((r) => r.item === it.id)
    )
      out.push({ it, chip: `${tgFace(plan, it.by)} ${esc(plName(plan, it.by))} asked`, rank: 3 });
  }
  return out.sort(
    (a, b) =>
      a.rank - b.rank ||
      (a.it.due || a.it.closes || '').localeCompare(b.it.due || b.it.closes || ''),
  );
}
// What friends did since this phone last looked, newest first: one picture each.
function plNews(plan, trip, skip) {
  const since = geSeenStamp(trip),
    before = geSeenAt.trip === trip ? geSeenAt.done : null,
    me = plMe(),
    out = [],
    seen = new Set();
  if (!since) return null;
  const r = plan.route;
  if (r?.by && r.by !== me && r.at > since)
    out.push({
      id: 'route',
      at: r.at,
      by: r.by,
      what: 'Route changed',
      title: (r.cities || [])
        .filter((c) => validCity(c.city))
        .map((c) => C[c.city].name)
        .join(', '),
      pic: validCity(r.cities?.[0]?.city)
        ? photoTag(r.cities[0].city, '', true, true)
        : `<span class="pl-pic-ic">${icon('route')}</span>`,
    });
  for (const it of plan.items) {
    if (skip.has(it.id)) continue;
    const did = before && it.done && !before.has(it.id) && it.done_by && it.done_by !== me;
    if (did || geIsNew(it, since)) {
      seen.add(it.id);
      out.push({
        id: it.id,
        at: it.at,
        by: did ? it.done_by : it.by,
        what: did ? PL_DID[it.kind] || 'Done' : PL_NEWS[it.kind] || 'New',
        title: it.title,
        pic: plPic(it),
        did,
      });
    }
  }
  // Replies, one picture per item, for items not already shown.
  const replied = new Map();
  for (const x of plan.replies)
    if (x.by && x.by !== me && x.at > since && !seen.has(x.item) && !skip.has(x.item))
      replied.set(x.item, x);
  for (const [id, x] of replied) {
    const it = plan.items.find((i) => i.id === id);
    if (it) out.push({ id, at: x.at, by: x.by, what: 'Replied', title: it.title, pic: plPic(it) });
  }
  // What friends booked or finished leads: it has no time of its own (only when it was added),
  // so by time it would sink to the end and fall off a long strip.
  return {
    since,
    list: out
      .sort((a, b) => Boolean(b.did) - Boolean(a.did) || String(b.at).localeCompare(String(a.at)))
      .slice(0, 12),
  };
}
// The group is away right now.
function plOnTrip(plan) {
  const { starts, ends } = plan.trip || {},
    today = tlToday();
  return Boolean(starts && starts <= today && (ends || starts) >= today);
}
function plDailyHtml(plan, trip) {
  const needs = plNeeds(plan),
    news = plNews(plan, trip, new Set(needs.map((n) => n.it.id))),
    today = tlToday(),
    route1 = plan.route?.cities?.find((c) => validCity(c.city))?.city || '',
    next = plan.items
      .filter((i) => i.kind === 'booking' && i.from && i.from >= today)
      .sort((a, b) => a.from.localeCompare(b.from))
      .slice(0, 4);
  plSnapDone(trip, plan);
  const since = news?.since,
    coming = () =>
      `<div class="pl-day-part"><h3>${icon('calendar')} Coming up</h3><ul class="pl-strip pl-next">${next
        .map(
          (it) =>
            `<li><button type="button" class="pl-tix${it.done ? ' did' : ''}" data-action="pl-to" data-id="${it.id}"><span class="pl-pic">${plPic(it, it.type === 'flight' || it.type === 'train' ? '' : route1)}<span class="pl-stamp"><b>${esc(stDate(it.from, { day: 'numeric' }))}</b>${esc(stDate(it.from, { month: 'short' }))}</span></span><b>${icon(plIcon(it))}<span>${esc(it.title)}</span></b><small>${it.done ? `${icon('check')} Booked` : 'Not booked yet'}</small></button></li>`,
        )
        .join('')}</ul></div>`,
    parts = [];
  if (news?.list.length)
    parts.push(
      `<div class="pl-day-part"><h3>${icon('ripple')} Since you looked <small>${esc(plAgo(since))}</small></h3><ul class="pl-strip">${news.list
        .map(
          (n) =>
            `<li><button type="button" class="pl-news${n.did ? ' did' : ''}" data-action="pl-to" data-id="${n.id}"><span class="pl-pic">${n.pic}${tgFace(plan, n.by)}${n.did ? `<span class="pl-pic-did">${icon('check')}</span>` : ''}</span><b>${esc(n.what)}</b><small>${esc(n.title)}</small></button></li>`,
        )
        .join('')}</ul></div>`,
    );
  // On the road what comes next leads; before that, what is waiting for you does.
  if (next.length && plOnTrip(plan)) parts.push(coming());
  if (needs.length) {
    const row = (n) =>
      `<button type="button" class="pl-need" data-action="pl-to" data-id="${n.it.id}"><span class="pl-pic">${plPic(n.it)}</span><span><b>${esc(n.it.title)}${geIsNew(n.it, since) ? ' <span class="ge-new">New</span>' : ''}</b><small>${n.chip}</small></span>${icon('arrow')}</button>`;
    parts.push(
      `<div class="pl-day-part pl-needs"><h3>${icon('list')} Needs you <small>${needs.length}</small></h3>${needs
        .slice(0, 3)
        .map(row)
        .join('')}${
        needs.length > 3
          ? `<details class="pl-needmore" data-kind="needmore"><summary>${needs.length - 3} more</summary>${needs.slice(3).map(row).join('')}</details>`
          : ''
      }</div>`,
    );
  }
  if (next.length && !plOnTrip(plan)) parts.push(coming());
  if (!parts.length)
    return since && plan.items.length
      ? `<p class="pl-calm">${icon('check')} Nothing new since you looked ${esc(plAgo(since))}.</p>`
      : '';
  return `<section class="pl-sec pl-daily" aria-label="Today in the plan">${parts.join('')}</section>`;
}
// This phone plans another trip: one tap brings this one's days, Next up and tickets here.
const plHereHtml = (plan, trip) =>
  S.with !== trip && S.trip.length && plan.route?.cities.length
    ? `<section class="pl-here">${icon('phone')}<span><b>Use this plan on your phone</b><small>Its days, tickets and when to leave. Your ${esc(tpCities(S.trip))} plan steps aside.</small></span><button type="button" class="btn small" data-action="pl-take" data-id="${trip}">Use it</button></section>`
    : '';
// The plan's sections, for #/plan/<trip> and the plan page's "Together" tab.
function plBodyHtml(trip) {
  const plan = plView(trip);
  if (!plan && tsStore()?.trips[trip]?.planGone)
    return `<div class="pl-body-wrap" data-trip="${trip}"><p class="pl-meta">This trip’s plan is for the people travelling on it.</p></div>`;
  if (!plan)
    return `<div class="pl-body-wrap" data-trip="${trip}"><p class="pl-meta" role="status">${navigator.onLine ? 'Loading the group’s plan…' : 'The group’s plan comes in with the first signal.'}</p>${navigator.onLine ? '<div class="pl-secs" aria-hidden="true"><div class="skel pl-skel"></div><div class="skel pl-skel"></div><div class="skel pl-skel short"></div></div>' : ''}</div>`;
  const t = plActive(plan),
    kinds = Object.keys(PL_KINDS),
    has = (k) =>
      plan.items.some((i) =>
        k === 'note' ? i.kind === 'note' || i.kind === 'question' : i.kind === k,
      ),
    away = plOnTrip(plan),
    here = S.with === trip,
    // Bags are packed once you are away: that list goes last.
    full = kinds.filter(has).sort((a, b) => (away ? (a === 'pack') - (b === 'pack') : 0)),
    bare = kinds.filter((k) => !has(k)),
    route = plRouteHtml(plan, trip),
    tells = gkHtml(plan, trip),
    asks = (cgSaid(plan) ? '' : cgHtml(plan)) + (tells.startsWith('<section') ? '' : tells),
    even = plan.spends.length || geMeetNow(plan) ? '' : geTogetherHtml(plan),
    lists =
      full.map((k) => plSectionHtml(plan, k)).join('') +
      (bare.length
        ? `<section class="pl-sec pl-more" aria-label="Add to the plan"><h2>${icon('plus')} ${full.length ? 'More for the plan' : 'Start the plan'}</h2><div class="pl-tiles">${bare.map((k) => plSectionHtml(plan, k)).join('')}</div></section>`
        : '');
  return `<div class="pl-body-wrap" data-trip="${trip}"><div class="pl-top"><p class="pl-who">${plCrowd(plan, t)}<small>${icon('eyeoff')} ${t.length === 1 ? 'Only you' : `Only you ${['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][t.length - 2] || t.length}`}</small></p><button type="button" class="btn light small pl-invite" data-action="tg-people">${icon('plus')} ${t.length === 1 ? 'Invite friends' : 'Invite'}</button>${plSyncHtml(trip)}</div><div id="pl-asks">${tgAsksHtml(trip)}</div>${plHereHtml(plan, trip)}${plDailyHtml(plan, trip)}${cgSaid(plan) ? cgHtml(plan) : ''}${tells.startsWith('<section') ? tells : ''}${
    // Even up waits below the route until someone has paid for something (or set a meeting
    // point): a friend opening the plan for the first time sees where the trip goes first.
    plan.spends.length || geMeetNow(plan) ? geTogetherHtml(plan) : ''
  }${
    // Jumps only help once the plan is long.
    full.length >= 3
      ? `<nav class="pl-jump" aria-label="Parts of the plan">${full
          .map(
            (k) =>
              `<a href="#pl-${k}" data-action="pl-jump" data-id="pl-${k}">${PL_KINDS[k][0]}</a>`,
          )
          .join('')}</nav>`
      : ''
  }<div class="pl-secs">${here ? `${lists}${asks}${even}${route}` : `${route}${asks}${even}${lists}`}</div></div>`;
}
// #/plan/<trip>: the group's plan for a shared trip, for a phone whose own plan is another.
function renderGroupPlan(trip) {
  headerActive('trip');
  if (!bkSignedIn()) return void (location.hash = '#/signin?next=trip');
  if (!tsId(trip)) return renderTrip();
  if (S.with === trip && S.trip.length) {
    tripTab = 'together';
    return void location.replace('#/trip');
  }
  const t = tpSharedById(trip),
    known = plView(trip)?.trip;
  if (known?.title)
    Object.assign(t, { title: known.title, starts: known.starts, ends: known.ends });
  tpRemember(t, 'plan');
  geSeenStamp(trip, true);
  PL = { trip, page: true };
  $('#app').innerHTML =
    `<div class="wrap trippage plpage">${tpBarHtml(t, 'plan')}<div class="pagehead"><div><h1>${esc(t.title)}</h1><p>${t.starts ? esc(tpRange(t.starts, t.ends)) : 'Planning together'}</p></div></div><div id="pl-body">${plBodyHtml(trip)}</div>${footer()}</div>`;
  plWatch(trip);
}
// Draws the plan again in place, keeping open forms, replies and what is being typed.
function plDraw() {
  const box = $('#pl-body');
  if (!box || !PL) return;
  const open = $$('#pl-body details[open]').map((d) => plKey(d)),
    typed = $$(
      '#pl-body input:not([type=checkbox]):not([type=radio]), #pl-body textarea, #pl-body select',
    )
      .filter((e) => e.value && !e.dataset.pl)
      .map((e) => [plKey(e), e.value]),
    focus =
      document.activeElement && box.contains(document.activeElement)
        ? plKey(document.activeElement)
        : '';
  box.innerHTML = plBodyHtml(PL.trip);
  geNewDots(PL.trip);
  // The page's own heading follows the trip's name and dates, which come with the plan.
  const t = plView(PL.trip)?.trip;
  if (PL.page && t?.title) {
    $('.plpage .pagehead h1').textContent = t.title;
    if (t.starts) $('.plpage .pagehead p').textContent = tpRange(t.starts, t.ends);
  }
  for (const k of open) plFind(k)?.setAttribute('open', '');
  for (const [k, v] of typed) {
    const e = plFind(k);
    if (e) e.value = v;
  }
  if (focus) plFind(focus)?.focus({ preventScroll: true });
}
// Where an element sits in the plan, so it can be found again after the plan is drawn anew.
function plKey(e) {
  const holder = e.closest('[data-id], [data-kind], [data-item]');
  return [
    holder?.dataset.id || holder?.dataset.kind || holder?.dataset.item || '',
    e.tagName,
    e.name || e.id || '',
    e.className.split(' ')[0],
  ].join('|');
}
function plFind(key) {
  const [id, tag, name, cls] = key.split('|');
  return $$(`#pl-body ${tag.toLowerCase()}`).find(
    (e) =>
      plKey(e) === key || (!id && (e.name || e.id) === name && e.className.split(' ')[0] === cls),
  );
}
function plChanged(trip) {
  if (!PL || (trip && trip !== PL.trip) || $('.modal-backdrop')) return;
  plDraw();
}
function plWatch(trip) {
  clearInterval(plTick);
  if (!plView(trip)) $('#pl-body') && ($('#pl-body').innerHTML = plBodyHtml(trip));
  geNewDots(trip);
  tsPush()
    .then(() => plPull(trip))
    .then(() => plChanged(trip))
    .then(() => navigator.onLine && tsPullNeeds())
    .catch(() => {});
  plTick = setInterval(() => {
    if (!PL || PL.trip !== trip) return clearInterval(plTick);
    if (document.visibilityState === 'visible' && navigator.onLine)
      plPull(trip).then(
        () => plChanged(trip),
        () => {},
      );
  }, PL_EVERY);
}
function plLeave() {
  PL = null;
  clearInterval(plTick);
}
// How many are travelling on the shared trip this phone plans (0 until its plan has loaded).
let plSizeAsked = '';
function plGroupSize() {
  const plan = plView(S.with);
  if (plan) return cgAll(plan);
  // Not fetched on this phone yet: ask once, and plPull redraws the trip when it comes.
  if (plSizeAsked !== S.with) {
    plSizeAsked = S.with;
    setTimeout(() => plPull(S.with).catch(() => {}), 0);
  }
  return 0;
}
// The plan page's "Together" tab, for the plan of a shared trip.
const plTabOn = () => Boolean(bkSignedIn() && tsId(S.with));
function plTabHtml() {
  PL = { trip: S.with };
  geSeenStamp(S.with, true);
  setTimeout(() => PL?.trip === S.with && plWatch(S.with), 0);
  return `<div id="pl-body">${plBodyHtml(S.with)}</div>`;
}
function plWithHtml() {
  return `<button class="pl-card" data-action="tg-start">${icon('friends')}<span><strong>Going with friends?</strong><small>Plan it together: ideas, polls, bookings</small></span>${icon('arrow')}</button>`;
}
// A short line on the plan page: who is planning it with you, and a way to the group's plan.
function plTripCardHtml() {
  // Planned alone so far: the way to plan it with friends (accounts switched on only).
  if (!plTabOn() && BK.on && !S.with && !(tgPlanDates().ends && tgPlanDates().ends < tlToday()))
    return plWithHtml();
  if (!plTabOn() || tripTab === 'together') return '';
  const plan = plView(S.with),
    others = plan ? plActive(plan).filter((t) => t.id !== plMe()) : [],
    me = plMe(),
    waiting = plan
      ? plan.items.filter(
          (i) =>
            i.kind === 'poll' &&
            plOpen(i) &&
            !plan.votes.some((v) => v.item === i.id && v.who === me),
        ).length
      : 0,
    fresh = plan ? geNewCount(plan, S.with) : 0,
    // A friend stuck at the door until you say yes: named here, not only on the Feed.
    asking = (tsNeeds()?.approvals || []).filter((a) => a.trip === S.with).map((a) => a.name);
  return `<button class="pl-card" data-action="trip-tab" data-id="together">${icon('friends')}<span><strong>${others.length ? `Planning with ${esc(listNames(others.map((t) => t.name)))}` : 'Planning together'}</strong><small>${asking.length ? `<span class="ge-new">${esc(listNames(asking))} would like to join</span> · ` : ''}${fresh ? `<span class="ge-new">${fresh} new</span> · ` : ''}${waiting ? `${waiting} ${waiting === 1 ? 'poll' : 'polls'} for you · ` : ''}Ideas, polls, bookings, packing</small></span>${icon('arrow')}</button>`;
}

// ---------------------------------------------------------------- taps
// From the top of the plan to the item itself, opening a fold it sits in, with a short glow.
function plGoTo(id) {
  const el =
    id === 'route' ? $('#pl-body .pl-routebox') : $(`#pl-body article.pl-item[data-id="${id}"]`);
  if (!el) return;
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details'))
    d.setAttribute('open', '');
  el.scrollIntoView({
    block: 'center',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
  el.classList.remove('pl-glow');
  void el.offsetWidth;
  el.classList.add('pl-glow');
  setTimeout(() => el.classList.remove('pl-glow'), 1800);
}
function plTrip(el) {
  return el.closest('.pl-body-wrap')?.dataset.trip || PL?.trip || '';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="pl-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id,
    trip = plTrip(b),
    plan = trip && plView(trip);
  if (a === 'pl-take') return plTakeRoute(id);
  if (a === 'pl-jump') {
    e.preventDefault();
    return $('#' + id)?.scrollIntoView({ block: 'start' });
  }
  if (a === 'pl-to') return plGoTo(id);
  if (a === 'pl-retry' || a === 'pl-drop') {
    (a === 'pl-retry' ? tsRetry : tsDrop)(Number(id));
    return plChanged();
  }
  if (!plan) return;
  const it = plan.items.find((i) => i.id === id);
  if (a === 'pl-vote' && it) {
    const mine = plan.votes.find((v) => v.item === id && v.who === plMe());
    if (mine?.option === b.dataset.opt) return;
    plQueue(trip, [{ k: 'p:vote', item: id, option: b.dataset.opt }]);
  } else if (a === 'pl-go' && it) {
    const mine = plan.votes.some((v) => v.item === id && v.who === plMe());
    plQueue(trip, [{ k: mine ? 'p:unvote' : 'p:vote', item: id, option: '' }]);
  } else if (a === 'pl-close' && it)
    plQueue(trip, [
      { k: 'p:edit', item: id, patch: { closes_at: new Date(Date.now() - 1000).toISOString() } },
    ]);
  else if (a === 'pl-decide' && it)
    plQueue(trip, [{ k: 'p:edit', item: id, patch: { decided: b.dataset.opt } }]);
  else if (a === 'pl-answered' && it)
    plQueue(trip, [{ k: 'p:edit', item: id, patch: { done: !it.done } }]);
  else if (a === 'pl-del' && it) {
    plQueue(trip, [{ k: 'p:del', item: id }]);
    toast(`“${it.title}” is off the plan.`);
  } else if (a === 'pl-unreply') plQueue(trip, [{ k: 'p:unreply', reply: id }]);
});
document.addEventListener('change', (e) => {
  const el = e.target.closest?.('[data-pl]');
  if (!el) return;
  const trip = plTrip(el),
    id = el.dataset.id;
  if (!trip || !plView(trip)) return;
  if (el.dataset.pl === 'done')
    plQueue(trip, [{ k: 'p:edit', item: id, patch: { done: el.checked } }]);
  else if (el.dataset.pl === 'tick')
    plQueue(trip, [{ k: el.checked ? 'p:tick' : 'p:untick', item: id }]);
  else if (el.dataset.pl === 'owner')
    plQueue(trip, [{ k: 'p:edit', item: id, patch: { owner_id: tsId(el.value) || null } }]);
});
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (f.matches?.('.pl-form')) {
    e.preventDefault();
    plAdd(f, plTrip(f));
  } else if (f.matches?.('.pl-replyform')) {
    e.preventDefault();
    const body = tlStr(new FormData(f).get('body') || '', 1000),
      trip = plTrip(f);
    if (!body || !trip) return;
    f.reset();
    plQueue(trip, [{ k: 'p:reply', row: { id: tsUuid(), item_id: f.dataset.item, body } }]);
  }
});
