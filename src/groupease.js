// Easing a trip with friends, while it happens. Four small helps for the travellers of a shared
// trip, all inside the plan they already share (plan.js) and sent through the same queue, so
// they work with no signal too. The rules are in the database
// (supabase/migrations/20261206000100_group_ease.sql); the reasons are in docs/group-ease.md.
//   - Energy today: each of you taps gentle, usual or big day. Only you see your own answer; once
//     everyone has answered, the group sees the lowest, so nobody has to say they are tired.
//   - Split up for a bit: where and when to meet again, with "I'm here" and "Late +15".
//   - Even up: who paid for something shared. Each of you sees only your own lines ("You send
//     Sam ¥3,200"), never who paid most. "Sent it" adds a paid-back row, so it evens itself.
//   - Ask the group / Pick for us, in What now? (nownear.js): a 30-minute poll of the top three
//     places, or one picked at random when nobody minds.
// Plus a "New" mark on what friends added to the plan since you last looked.
const GE_WHAT = {
  food: ['Food', 'food'],
  ride: ['Ride', 'taxi'],
  ticket: ['Tickets', 'card'],
  stay: ['Stay', 'moon'],
  shop: ['Shops', 'bag'],
  other: ['Other', 'wallet'],
  back: ['Paid back', 'coin'],
};
const GE_LEVELS = { 1: 'Gentle', 2: 'Usual', 3: 'Big day' };
const GE_SEEN_KEY = 'tr-plan-seen',
  GE_DONE_KEY = 'tr-plan-done',
  GE_PREV_KEY = 'tr-plan-prev';
let geOpen = '', // which of our sheets is open: 'meet' or 'money'
  geMoney = { what: 'food', paid: '', for: null, cur: '' },
  geMeet = { where: '', when: 60, time: '', here: null },
  geTick = 0,
  geSeenAt = { trip: '', at: '', stamped: 0 };

// The shared trip on this phone, when two or more of you are on it.
function geTrip() {
  if (!plTabOn()) return '';
  const plan = plView(S.with);
  return plan && plActive(plan).length >= 2 ? S.with : '';
}
const gePad = (n) => String(n).padStart(2, '0');
function geClock(at) {
  const [h, m] = at.split(':').map(Number);
  return `${h % 12 || 12}${m ? ':' + gePad(m) : ''} ${h < 12 ? 'am' : 'pm'}`;
}
const geWhen = (m) => new Date(`${m.day}T${m.at}:00`).getTime();
function geIn(m) {
  const min = Math.round((geWhen(m) - Date.now()) / 60e3);
  if (min <= 0) return 'now';
  if (min < 60) return `in ${min} min`;
  return `in ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}`;
}
const geAmt = (cents, cur) => priceFmt(cents / 100, cur);
const geFace = (plan, id) => tgFace(plan, id);
const geFirst = (plan, id) => (id === plMe() ? 'You' : plName(plan, id).split(' ')[0]);

// ---------------------------------------------------------------- changes, as plan.js lays them
function geApply(plan, op, me) {
  const now = new Date().toISOString();
  if (op.k === 'p:genergy') {
    plan.energyMine = plan.energyMine.filter((e) => e.day !== op.day);
    plan.energyMine.push({ day: op.day, level: op.level });
    let e = plan.energy.find((x) => x.day === op.day);
    if (!e) plan.energy.push((e = { day: op.day, answered: [], lowest: 0 }));
    if (!e.answered.includes(me)) e.answered.push(me);
  } else if (op.k === 'p:gmeet' && !plan.meets.some((m) => m.id === op.row.id))
    plan.meets.push({
      id: op.row.id,
      by: me,
      day: op.row.day,
      at: op.row.at,
      place: op.row.place_id || '',
      label: op.row.label,
      lat: op.row.lat ?? null,
      lng: op.row.lng ?? null,
      made: now,
    });
  else if (op.k === 'p:gunmeet') {
    plan.meets = plan.meets.filter((m) => m.id !== op.meet);
    plan.marks = plan.marks.filter((k) => k.meet !== op.meet);
  } else if (op.k === 'p:gmark') {
    plan.marks = plan.marks.filter((k) => !(k.meet === op.meet && k.who === me));
    if (op.state)
      plan.marks.push({ meet: op.meet, who: me, state: op.state, late: op.late || 0, at: now });
  } else if (op.k === 'p:gspend' && !plan.spends.some((x) => x.id === op.row.id))
    plan.spends.push({
      id: op.row.id,
      by: me,
      paid: op.row.paid_by,
      for: op.row.shared_by,
      shares: op.row.shares || null,
      amount: op.row.amount,
      currency: op.row.currency,
      what: op.row.what,
      note: op.row.note || '',
      day: op.row.day,
      at: now,
    });
  else if (op.k === 'p:gparty') cgApply(plan, op, me);
  else if (op.k === 'p:gtell') gkApply(plan, op, me);
  else if (op.k === 'p:gunspend') plan.spends = plan.spends.filter((x) => x.id !== op.spend);
  else splApply(plan, op, me);
}
// One change to the database, for plSend. A change to a row of your own (energy, a mark) is
// tried first, and the row is added when there was none.
async function geSend(op, me) {
  const t = op.trip;
  const own = async (table, query, patch, row, conflict) => {
    const r = await bkChange(table, query, patch);
    if (r.ok && Array.isArray(r.data) && r.data.length) return { ok: true };
    if (!r.ok) return r;
    return tsIns(table, row, conflict);
  };
  if (op.k === 'p:genergy')
    return own(
      'trip_energy',
      `trip_id=eq.${t}&account_id=eq.${me}&day=eq.${op.day}`,
      { level: op.level },
      { trip_id: t, account_id: me, day: op.day, level: op.level },
      'trip_id,account_id,day',
    );
  if (op.k === 'p:gmeet') return tsIns('trip_meets', { ...op.row, trip_id: t, added_by: me });
  if (op.k === 'p:gunmeet') return bkRemove('trip_meets', `id=eq.${op.meet}`);
  if (op.k === 'p:gmark') {
    const mine = `meet_id=eq.${op.meet}&account_id=eq.${me}`;
    if (!op.state) return bkRemove('trip_meet_marks', mine);
    return own(
      'trip_meet_marks',
      mine,
      { state: op.state, late_min: op.late || null },
      { trip_id: t, meet_id: op.meet, account_id: me, state: op.state, late_min: op.late || null },
      'meet_id,account_id',
    );
  }
  if (op.k === 'p:gspend') return tsIns('trip_spends', { ...op.row, trip_id: t, added_by: me });
  if (op.k === 'p:gparty') return cgSend(op, me);
  if (op.k === 'p:gtell') return gkSend(op, me);
  if (op.k === 'p:gunspend') return bkRemove('trip_spends', `id=eq.${op.spend}`);
  if (['p:gsplit', 'p:gside', 'p:gpick', 'p:gregroup'].includes(op.k)) return splSend(op, me);
  return { ok: false, status: 400, data: { message: 'This change is from a newer version.' } };
}
function geQueue(ops) {
  const trip = geTrip();
  if (!trip || !plQueue(trip, ops)) return false;
  geRefresh();
  return true;
}

// ---------------------------------------------------------------- even up
// One share each, or a number for each: null when every share is the same.
const geShares = (list, n) =>
  Array.isArray(list) && list.length === n && list.every((x) => x >= 1 && x <= 99)
    ? list.map(Number)
    : null;
// What each person in the form counts for: a family by its heads, unless you split it yourself.
const geShareOf = (plan, id) => geMoney.own?.[id] || cgHeads(plan, id);
// The fewest payments that even up what was shared, in each currency, worked out the same way
// on every phone (largest first, then by id). Amounts in cents.
function geEven(plan) {
  const nets = {};
  for (const x of plan.spends) {
    const n = (nets[x.currency] ||= new Map()),
      cents = Math.round(x.amount * 100),
      all = x.shares ? x.shares.reduce((a, b) => a + b, 0) : x.for.length;
    n.set(x.paid, (n.get(x.paid) || 0) + cents);
    x.for.forEach((id, i) => n.set(id, (n.get(id) || 0) - (cents * (x.shares?.[i] || 1)) / all));
  }
  const out = [],
    order = (a, b) => b.v - a.v || (a.id < b.id ? -1 : 1);
  for (const [cur, n] of Object.entries(nets).sort()) {
    const owed = [...n].filter(([, v]) => v > 0.5).map(([id, v]) => ({ id, v })),
      owes = [...n].filter(([, v]) => v < -0.5).map(([id, v]) => ({ id, v: -v }));
    owed.sort(order);
    owes.sort(order);
    for (let i = 0, j = 0; i < owes.length && j < owed.length; ) {
      const amt = Math.min(owes[i].v, owed[j].v);
      if (Math.round(amt) >= 1)
        out.push({ from: owes[i].id, to: owed[j].id, cents: Math.round(amt), cur });
      owes[i].v -= amt;
      owed[j].v -= amt;
      if (owes[i].v < 0.5) i++;
      if (owed[j].v < 0.5) j++;
    }
  }
  return out;
}
const geMine = (plan) => geEven(plan).filter((l) => l.from === plMe() || l.to === plMe());
function geEvenLine(plan) {
  const mine = geMine(plan);
  if (!plan.spends.length) return 'Who paid what';
  if (!mine.length) return 'You’re even';
  const l = mine[0],
    s =
      l.from === plMe()
        ? `You send ${geFirst(plan, l.to)} ${geAmt(l.cents, l.cur)}`
        : `${geFirst(plan, l.from)} sends you ${geAmt(l.cents, l.cur)}`;
  return mine.length > 1 ? `${s} · ${mine.length - 1} more` : s;
}
// Currencies to offer: where the trip goes, then home, then any already used.
function geCurrencies(plan) {
  const route = (plan.route?.cities || []).map((c) => C[c.city]?.currency),
    here = S.trip.map((t) => C[t.id]?.currency);
  return [
    ...new Set(
      [...here, ...route, budgetCurrency(), ...plan.spends.map((x) => x.currency)].filter((c) =>
        /^[A-Z]{3}$/.test(c || ''),
      ),
    ),
  ];
}

// ---------------------------------------------------------------- meet again
// The meeting point to show: today's or tomorrow's next one, kept an hour past its time.
function geMeetNow(plan) {
  return (
    plan.meets
      .filter((m) => geWhen(m) > Date.now() - 60 * 60e3 && geWhen(m) < Date.now() + 36 * 3600e3)
      // "We're back together" is the end of its meeting point too.
      .filter((m) => !plan.splits.some((s) => s.meet === m.id && s.ended))
      .sort((a, b) => geWhen(a) - geWhen(b))[0] || null
  );
}
// A meeting of today's, or one in the small hours of the same night out.
const geToday = (m) => m.day <= tlToday() || geWhen(m) < Date.now() + 6 * 3600e3;
function geMeetHtml(plan, m) {
  const me = plMe(),
    mine = plan.marks.find((k) => k.meet === m.id && k.who === me),
    here = plan.marks.filter((k) => k.meet === m.id && k.state === 'here'),
    late = plan.marks.filter((k) => k.meet === m.id && k.state === 'late'),
    p = validPlace(m.place) ? P[m.place] : null,
    pt = p ? { lat: p.lat, lon: p.lon } : m.lat !== null ? { lat: m.lat, lon: m.lng } : null;
  return `<div class="ge-meet" data-id="${m.id}"><div class="ge-meet-top"><span class="ge-meet-time"><b>${esc(geClock(m.at))}</b><small>${esc(geIn(m))}</small></span><span class="ge-meet-where">${icon('pin')}<span>${esc(m.label)}</span></span>${m.by === me || !m.by ? `<button type="button" class="pl-x" data-action="ge-unmeet" data-id="${m.id}" aria-label="Remove this meeting point">${icon('close')}</button>` : ''}</div>${
    here.length || late.length
      ? `<p class="ge-meet-who">${here.map((k) => `<span class="ge-tag here">${geFace(plan, k.who)}${icon('check')}</span>`).join('')}${late.map((k) => `<span class="ge-tag late">${geFace(plan, k.who)}+${k.late}</span>`).join('')}</p>`
      : ''
  }<div class="ge-meet-acts">${pt ? external(mapsDirections([pt], 'walking'), `${icon('route')} Go`, 'btn light small') : ''}<button type="button" class="btn light small${mine?.state === 'here' ? ' on' : ''}" data-action="ge-here" data-id="${m.id}" aria-pressed="${mine?.state === 'here'}">${icon('check')} I’m here</button><button type="button" class="btn light small${mine?.state === 'late' ? ' on' : ''}" data-action="ge-late" data-id="${m.id}">${icon('clock')} Late${mine?.state === 'late' ? ` +${mine.late}` : ' +15'}</button></div></div>`;
}
// Where you could meet: your stay, today's stops, or where you are now.
function geCityToday() {
  const dates = rdDates();
  if (!dates) return S.trip[0]?.id || '';
  const d = rdDayList()[tpDays(dates.first, dates.today)];
  return (d?.to || d?.city)?.id || S.trip[0]?.id || '';
}
function geStopsToday() {
  const dates = rdDates(),
    d = dates && rdDayList()[tpDays(dates.first, dates.today)];
  const off = swMeetSpot()?.off;
  return [...(d && !d.to ? d.items || [] : []), ...(off ? [off] : [])]
    .filter((p) => validPlace(p.id))
    .slice(0, 6);
}

// ---------------------------------------------------------------- energy
const geBars = (n) =>
  `<span class="ge-bars" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
function geEnergyHtml(plan, day) {
  const mine = plan.energyMine.find((e) => e.day === day)?.level || 0,
    e = plan.energy.find((x) => x.day === day),
    // Nobody waits for someone who isn't there yet, or has gone home (src/comego.js).
    all = plActive(plan).filter((t) => cgFull(cgOf(plan, t.id), day)),
    waiting = all.filter((t) => !e?.answered.includes(t.id));
  const btns = [1, 2, 3]
    .map(
      (n) =>
        `<button type="button" class="ge-level${mine === n ? ' on' : ''}" data-action="ge-energy" data-key="${n}" aria-pressed="${mine === n}">${geBars(n)}<span>${GE_LEVELS[n]}</span></button>`,
    )
    .join('');
  let result = '';
  if (mine && e?.lowest === 1)
    result = `<p class="ge-result gentle">${icon('cup')}<span><b>Gentle day for the group</b></span><button type="button" class="btn light small" data-action="nn-open" data-id="${esc(geCityToday())}" data-key="rest">Rest spots</button></p>`;
  else if (mine && e?.lowest === 2)
    result = `<p class="ge-result">${icon('walk')}<span><b>Usual pace for everyone</b></span></p>`;
  else if (mine && e?.lowest === 3)
    result = `<p class="ge-result big">${icon('sun')}<span><b>Everyone’s up for a big day</b></span></p>`;
  else if (mine && waiting.length)
    result = `<p class="ge-wait">${waiting.map((t) => geFace(plan, t.id)).join('')}<small>Waiting on ${esc(listNames(waiting.map((t) => geFirst(plan, t.id))))}</small></p>`;
  // A question for the morning: by the evening the day has been what it was.
  if (new Date().getHours() >= 18 || all.length < 2 || !all.some((t) => t.id === plMe())) return '';
  return `<div class="ge-energy"><p class="ge-q">Energy today?<small>${icon('eyeoff')}Only you see yours</small></p><div class="ge-levels" role="group" aria-label="Your energy today">${btns}</div>${result}</div>`;
}

// ---------------------------------------------------------------- where it shows
// Inside the Today card, on a shared trip: energy, meeting again, a quick poll that is open, and
// even up.
// Before the group's plan has come to this phone, the box waits empty and fills once it does.
function geTodayHtml() {
  if (!plTabOn()) return '';
  setTimeout(geWatch, 0);
  const trip = geTrip(),
    plan = trip && plView(trip);
  return `<div class="ge-box pl-body-wrap" id="ge-box" data-trip="${S.with}">${plan ? geBoxInner(plan) : ''}</div>`;
}
function geBoxInner(plan) {
  const m = geMeetNow(plan),
    quick = plan.items.filter(
      (i) =>
        i.kind === 'poll' &&
        plOpen(i) &&
        Date.parse(i.closes) - Date.now() < 3 * 3600e3 &&
        !i.secret,
    );
  const split = splHtml(plan);
  return `${cgTodayHtml(plan)}${muTodayHtml(plan)}${geEnergyHtml(plan, tlToday())}${quick.map((it) => plPollHtml(plan, it)).join('')}${
    split
      ? split
      : m
        ? geMeetHtml(plan, m)
        : `<button type="button" class="ge-row" data-action="ge-meet">${icon('friends')}<span><b>Split up for a bit?</b><small>Who goes where, and when you meet</small></span>${icon('arrow')}</button>`
  }<button type="button" class="ge-row" data-action="ge-money">${icon('wallet')}<span><b>Even up</b><small>${esc(geEvenLine(plan))}</small></span>${icon('arrow')}</button>`;
}
// At the top of the group's plan: even up, and a meeting point if there is one.
function geTogetherHtml(plan) {
  if (plActive(plan).length < 2) return '';
  const m = geMeetNow(plan);
  return `${splNow(plan) ? splHtml(plan) : m ? geMeetHtml(plan, m) : ''}<button type="button" class="ge-row" data-action="ge-money">${icon('wallet')}<span><b>Even up</b><small>${esc(geEvenLine(plan))}</small></span>${icon('arrow')}</button>`;
}
const gePlan = () => {
  const t = geTrip();
  return t ? plView(t) : null;
};
// Draw again what is on screen: the Today box, what is next, and an open sheet.
function geRefresh() {
  const plan = gePlan(),
    box = $('#ge-box');
  if (box && plan) box.innerHTML = geBoxInner(plan);
  // A meeting set, moved or done is what comes next too.
  nuRefresh();
  // An open sheet draws itself again (src/groupsheet.js, there once one was opened).
  document.dispatchEvent(new Event('ge-news'));
}
// While the Today box is on screen, fetch the group's changes now and then.
function geWatch() {
  const trip = plTabOn() ? S.with : '';
  if (!trip || geTick) return;
  const pull = () =>
    // The log too: a stop a friend logs is behind you as well, so Next up moves on.
    Promise.all([plPull(trip), tsPullLog(trip)]).then(
      () => {
        if ($('.modal-backdrop')) return;
        geRefresh();
      },
      () => {},
    );
  tsPush().then(pull, pull);
  // Signal back, or the phone out of a pocket: what friends did meanwhile, without the wait.
  const now = () => {
    if (document.visibilityState === 'visible' && navigator.onLine) tsPush().then(pull, pull);
  };
  addEventListener('online', now);
  document.addEventListener('visibilitychange', now);
  geTick = setInterval(() => {
    if (!$('#ge-box') || S.with !== trip) {
      clearInterval(geTick);
      geTick = 0;
      removeEventListener('online', now);
      document.removeEventListener('visibilitychange', now);
      return;
    }
    if (document.visibilityState === 'visible' && navigator.onLine) pull();
  }, PL_EVERY);
}

// ---------------------------------------------------------------- what is new in the plan
// When this phone last looked at a trip's plan, and what was done then. Read once a visit: a
// visit is the plan opened again (fresh) at least ten minutes after the last one, so the plan
// drawn again while someone reads it keeps its "New" marks. The look before this visit is kept
// too (GE_PREV_KEY), so a reload or a pull to refresh within ten minutes still shows the news.
function geSeenStamp(trip, fresh = false) {
  if (geSeenAt.trip === trip && !(fresh && Date.now() - geSeenAt.stamped >= 10 * 60e3))
    return geSeenAt.at;
  const read = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k) || '{}') || {};
    } catch (e) {
      return {};
    }
  };
  const all = read(GE_SEEN_KEY),
    prev = read(GE_PREV_KEY),
    last = all[trip] || '',
    again = last && Date.now() - Date.parse(last) < 10 * 60e3 && prev[trip];
  let at = last,
    done = read(GE_DONE_KEY)[trip] || null;
  if (again) ({ at, done } = prev[trip]);
  else prev[trip] = { at, done };
  geSeenAt = {
    trip,
    at: at || '',
    stamped: Date.now(),
    done: Array.isArray(done) ? new Set(done) : null,
  };
  all[trip] = new Date().toISOString();
  try {
    localStorage.setItem(GE_SEEN_KEY, JSON.stringify(all));
    localStorage.setItem(GE_PREV_KEY, JSON.stringify(prev));
  } catch (e) {
    /* private mode: no marks */
  }
  return geSeenAt.at;
}
const geIsNew = (it, since) => Boolean(since) && it.by && it.by !== plMe() && it.at > since;
function geNewCount(plan, trip) {
  let since = '';
  try {
    since = (JSON.parse(localStorage.getItem(GE_SEEN_KEY) || '{}') || {})[trip] || '';
  } catch (e) {
    since = '';
  }
  return plan.items.filter((i) => geIsNew(i, since)).length;
}
// Called after the plan is drawn: a small "New" on what friends added since you last looked.
function geNewDots(trip) {
  const plan = plView(trip);
  if (!plan) return;
  const since = geSeenStamp(trip);
  for (const it of plan.items) {
    if (!geIsNew(it, since)) continue;
    const h = $(`#pl-body article.pl-item[data-id="${it.id}"] h3`);
    if (h && !h.querySelector('.ge-new'))
      h.insertAdjacentHTML('beforeend', ' <span class="ge-new">New</span>');
  }
}

// ---------------------------------------------------------------- What now?: ask the group
function geAskHtml(rows) {
  if (!geTrip() || rows.length < 2) return '';
  return `<div class="ge-ask"><button type="button" class="btn light small" data-action="ge-ask">${icon('list')} Ask the group</button><button type="button" class="btn light small" data-action="ge-pick">${icon('shuffle')} Pick for us</button></div>`;
}
function geAsk() {
  const c = C[nnState.cid],
    plan = gePlan();
  if (!c || !plan) return;
  const froms = nnFroms(c),
    from = froms.find((f) => f.key === nnState.from) || froms[0],
    rows = nnList(c, nnState.mood, from, nnRain()).slice(0, 3);
  if (rows.length < 2) return;
  const title =
    { eat: 'Where shall we eat?', rest: 'Where shall we rest?', see: 'What next?' }[nnState.mood] ||
    'What next?';
  const row = {
    id: tsUuid(),
    kind: 'poll',
    title,
    closes_at: new Date(Date.now() + 30 * 60e3).toISOString(),
    secret: false,
  };
  const ops = [
    { k: 'p:add', row },
    ...rows.map(({ p }, position) => ({
      k: 'p:opt',
      row: { id: tsUuid(), item_id: row.id, label: tlStr(p.name, 120), position },
    })),
  ];
  if (geQueue(ops)) {
    closeModal();
    toast('Asked. It closes in 30 minutes.');
  }
}
function gePick(btn) {
  const items = $$('.nn-sheet .nn-item:not(.nn-home)');
  if (!items.length) return;
  for (const x of items) x.classList.remove('ge-picked');
  const one = items[Math.floor(Math.random() * items.length)];
  one.classList.add('ge-picked');
  one.scrollIntoView({ block: 'nearest' });
  btn.blur();
}

// ---------------------------------------------------------------- taps
function geShow(which) {
  geOpen = which;
  // Skiing today: the hour everyone is down, and the lesson as one of the ways to go.
  const ski = which === 'meet' && (swMeetSpot() || fwMeetSpot());
  if (ski && !geMeet.time && tlNow() < ski.time) {
    geMeet.time = ski.time;
    if (ski.lesson) splForm.more ||= 'Ski lesson';
  }
  // A cost starts with the people you are with; one tap brings the others in.
  geMoney.own = null;
  if (which === 'money') geMoney.for = splWith(gePlan()) ? new Set(splWith(gePlan())) : null;
  showModal(
    which === 'money' ? geMoneySheet() : geMeetSheet(),
    which === 'money' ? 'Even up' : 'Meet again',
  );
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="ge-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id,
    plan = gePlan();
  if (a === 'ge-ask') return geAsk();
  if (a === 'ge-pick') return gePick(b);
  if (!plan) return;
  const me = plMe();
  if (a === 'ge-energy') {
    const level = Number(b.dataset.key);
    if (plan.energyMine.find((x) => x.day === tlToday())?.level === level) return;
    geQueue([{ k: 'p:genergy', day: tlToday(), level }]);
  } else if (a === 'ge-meet') geShow('meet');
  else if (a === 'ge-money') geShow('money');
  else if (a === 'ge-where') {
    geMeet.where = b.dataset.key;
    geRedrawSheet();
  } else if (a === 'ge-when') {
    geMeet.when = Number(b.dataset.key);
    geMeet.time = '';
    geRedrawSheet();
  } else if (a === 'ge-locate') geLocate();
  else if (a === 'ge-setmeet') geSetMeet();
  else if (a === 'ge-unmeet') geQueue([{ k: 'p:gunmeet', meet: id }]);
  else if (a === 'ge-here') {
    const on = plan.marks.some((k) => k.meet === id && k.who === me && k.state === 'here');
    geQueue([{ k: 'p:gmark', meet: id, state: on ? '' : 'here' }]);
  } else if (a === 'ge-late') {
    const k = plan.marks.find((x) => x.meet === id && x.who === me && x.state === 'late'),
      late = k ? k.late + 15 : 15;
    geQueue([{ k: 'p:gmark', meet: id, state: late > 60 ? '' : 'late', late }]);
  } else if (a === 'ge-what') {
    geMoney.what = b.dataset.key;
    geRedrawSheet();
  } else if (a === 'ge-paid') {
    geMoney.paid = id;
    geRedrawSheet();
  } else if (a === 'ge-for') {
    const s = geMoney.for;
    if (s.has(id) && s.size > 1) s.delete(id);
    else s.add(id);
    geRedrawSheet();
  } else if (a === 'ge-own') {
    geMoney.own = geMoney.own ? null : {};
    geRedrawSheet();
  } else if (a === 'ge-share') {
    geMoney.own[id] = Math.min(99, Math.max(1, geShareOf(plan, id) + Number(b.dataset.dir)));
    geRedrawSheet();
    const at = `.ge-share [data-id="${id}"]`;
    ($(`${at}[data-dir="${b.dataset.dir}"]:not(:disabled)`) || $(at))?.focus({
      preventScroll: true,
    });
  } else if (a === 'ge-sent') {
    const cents = Number(b.dataset.cents);
    geQueue([
      {
        k: 'p:gspend',
        row: {
          id: tsUuid(),
          paid_by: me,
          shared_by: [id],
          amount: cents / 100,
          currency: b.dataset.cur,
          what: 'back',
          note: null,
          day: tlToday(),
        },
      },
    ]);
    toast('Marked as sent.');
  } else if (a === 'ge-unspend') geQueue([{ k: 'p:gunspend', spend: id }]);
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches?.('.ge-add')) return;
  e.preventDefault();
  geAddSpend(e.target);
});
document.addEventListener('input', (e) => {
  const part = e.target.id === 'ge-amount' && $('.ge-part');
  if (part) part.innerHTML = gePartHtml(gePlan());
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'ge-cur') {
    geMoney.cur = e.target.value;
    $('.ge-part').innerHTML = gePartHtml(gePlan());
  }
  if (e.target.id !== 'ge-time') return;
  geMeet.time = /^\d\d:\d\d$/.test(e.target.value) ? e.target.value : '';
  geRedrawSheet();
});
