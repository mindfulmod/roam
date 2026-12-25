// The day you all land, and the day you fly home. Four friends rarely sit on one plane: one lands at
// ten, two at three, one at night. Your own flight shapes your own first and last day, on your phone
// (src/edges.js). For the group:
//
//   - Nobody's flight is known until they say so: "Tell the group" beside the flight time, or "Your
//     days" on Together. Off again, it is gone from the others' phones. The time and the airport,
//     never the airline or the flight number.
//   - From what was told: from when you are together, who could share a ride, who comes later. One
//     line on the day, on Together and in Today (muLine); a tap opens the drawing
//     (src/meetupsheet.js, part of the last script).
//   - The group's own first and last day hold what fits when you are together (muHours), once everyone
//     has said. Until then nobody's flight moves them.
//
// Someone who lands too late to join that day, or leaves too early, does not hold up the rest: the
// day is made for the others, and the drawing says who comes later.
// Rules and reasons: docs/group-ease.md, "Landing and leaving".
const MU_JOIN = 18.5 * 60, // in town by then, you are part of the first day
  MU_STAY = 12 * 60, // leaving after noon, you are part of the last one
  MU_WAIT = 45; // minutes one of you might wait to ride in together

// The group's plan as this phone has it, read only. The days ask for it many times in one drawing.
let muKept = { sig: [], plan: null };
function muPlan() {
  const t = plTabOn() && tsStore()?.trips[S.with];
  if (!t?.plan) return null;
  const out = tsStore().outbox || [],
    sig = [t.plan, t.sent?.length, t.sent?.at(-1), out.length, out.at(-1)];
  if (sig.some((x, i) => x !== muKept.sig[i])) muKept = { sig, plan: plView(S.with) };
  return muKept.plan;
}
// The city the group comes to on a day, or leaves from.
function muCity(plan, day, side) {
  const list = (plan.route?.cities || []).filter((x) => C[x.city]);
  let at = plan.route?.starts || plan.trip.starts;
  if (!list.length || !at) return null;
  for (const [i, x] of list.entries()) {
    const end = tpShift(at, x.days - 1),
      next = tpShift(end, 1);
    if (day <= end) return C[x.city];
    if (day === next) return C[((side === 'in' && list[i + 1]) || x).city];
    at = tpShift(next, 1);
  }
  return C[list[plan.route.ways?.back ? 0 : list.length - 1].city];
}
const muHubs = (c) => (c.arrive?.hubs || []).filter((h) => h.kind === 'air' && h.code);
// A flight booked for the group says it too: [minutes, a guess?], or null. Two that day are a change
// on the way.
function muBooked(plan, id, c, day, side) {
  const eve = tpShift(day, -1),
    list = plan.items.filter(
      (b) =>
        b.kind === 'booking' &&
        b.type === 'flight' &&
        b.time &&
        (b.from === day || (side === 'in' && b.from === eve)) &&
        dyComing(plan, b).includes(id),
    );
  if (list.length !== 1) return null;
  const b = list[0];
  if (side === 'out') return [nuMins(b.time), false];
  const h = feLandsAt(c, budgetOrigin(), b.from, b.time),
    on = h === null ? -1 : h - (b.from === eve ? 24 : 0);
  return on >= 0 && on < 24 ? [Math.round(on * 2) * 30, true] : null;
}
// Everyone on a day: who lands (`side` 'in') or leaves ('out') and when, who has not said, and who is
// there already, or stays on. `ready` is when they are in town without their bags, or have to go.
// Your own time, not told, is only for your own eyes (`own`), and never part of the group's hours.
function muDay(plan, day, side, mine = true) {
  const span = cgSpan(plan),
    c = span && day && muCity(plan, day, side);
  if (!c) return null;
  const inn = side === 'in',
    hubs = muHubs(c),
    me = plMe(),
    out = { day, side, c, list: [], unsaid: [], here: [] };
  for (const { id } of plActive(plan)) {
    const x = cgOf(plan, id),
      on = (inn ? x?.from : x?.to) || (inn ? span.first : span.last);
    if (on !== day) {
      if (inn ? on < day : on > day) out.here.push(id);
      continue;
    }
    const told = inn ? x?.fromAt : x?.toAt,
      via = (inn ? x?.fromVia : x?.toVia) || (hubs.length === 1 ? hubs[0].code : '');
    let [at, guess] = told ? [nuMins(told), false] : muBooked(plan, id, c, day, side) || [null],
      own = false;
    if (at === null && mine && id === me && plan.trip.id === S.with) {
      const l = inn ? feLanding() : null,
        fly = inn ? '' : day === rdDates()?.last && lvFlyAt(day);
      if (l && tpShift(S.startDate, l.off) === day) [at, guess] = [Math.round(l.h * 60), l.guess];
      else if (fly) at = nuMins(fly);
      own = at !== null;
    }
    if (at === null) {
      out.unsaid.push(id);
      continue;
    }
    const p = inn ? null : lvPlanFor(c, tlTime(lvHm(at)), via);
    out.list.push({
      id,
      at,
      via,
      guess: Boolean(guess),
      own,
      ready: inn ? Math.round(feInTown(c, at / 60, via) * 60) : p.by - (p.ride ? 0 : 60),
      // Out of the airport, or setting off: when a ride could be shared.
      ride: inn ? at + (lvAbroad(c) ? 60 : 30) : p.by,
    });
  }
  out.list.sort((a, b) => a.ready - b.ready);
  return out;
}
const lvHm = (m) => `${gePad(Math.floor(m / 60) % 24)}:${gePad(m % 60)}`;
// From when, or until when, you are together, in minutes; null when no two of you are.
function muAt(d) {
  const inn = d.side === 'in',
    ok = d.list.filter((x) => !x.own && (inn ? x.ready <= MU_JOIN : x.ready >= MU_STAY));
  if (!ok.length || ok.length + d.here.length < 2) return null;
  return inn ? Math.ceil(ok.at(-1).ready / 30) * 30 : Math.floor(ok[0].ready / 30) * 30;
}
// Who comes from, or goes to, the same airport within three quarters of an hour: [[row, row], ...].
function muRides(d) {
  const out = [];
  for (const x of [...d.list].sort((a, b) => a.ride - b.ride)) {
    if (!x.via || x.via === 'land') continue;
    const with_ = out.find((g) => g[0].via === x.via && x.ride - g[0].ride <= MU_WAIT);
    if (with_) with_.push(x);
    else out.push([x]);
  }
  return out.filter((g) => g.length > 1);
}
// The hours the group has on a day, in the shape feHours gives, from what was told; null when nobody's
// flight touches it, or while someone has not said (unless `some`).
function muHours(plan, day, some = false) {
  const win = { from: FE_MORNING, to: FE_LATE },
    start = muDay(plan, day, 'in', false),
    end = muDay(plan, day, 'out', false),
    asks = (d) => d && !d.here.length && (some ? d.list.length : !d.unsaid.length);
  if (asks(start)) {
    if (!start.list.length) return { ...win, to: 0, air: true };
    win.land = true;
    win.from = Math.max(win.from, (muAt(start) ?? start.list[0].ready) / 60);
    win.ease = jlEase();
    if (win.ease) win.to = 20;
  }
  if (asks(end) && end.list.length) {
    win.leave = true;
    win.to = Math.min(win.to, (muAt(end) ?? end.list.at(-1).ready) / 60 - FE_BAGS);
  }
  return win.land || win.leave ? win : null;
}
// The group's day still holds what you'd do before you are all there, or after the first have gone.
function muOver(plan, date, day) {
  const win = day?.agreed && plan.days.length ? muHours(plan, date, true) : null;
  return Boolean(win && !win.air && feMissed(day, win, win).length);
}

// ---------------------------------------------------------------- the line
// Two lanes that become one, or one that parts.
const muMark = (side) =>
  `<svg class="mu-mark${side === 'out' ? ' out' : ''}" viewBox="0 0 44 36" aria-hidden="true"><g class="mu-bed"><path d="M2 7c14 0 13 11 24 11h16"/><path d="M2 29c14 0 13-11 24-11"/></g><g class="mu-lane"><path d="M2 7c14 0 13 11 24 11h16"/><path d="M2 29c14 0 13-11 24-11"/></g></svg>`;
const muNames = (plan, ids) => listNames(plMeFirst(ids).map((id) => geFirst(plan, id)));
// What the line says: [the main thing, one more]. Null while nobody has told anything.
function muWords(plan, d, over = false) {
  const inn = d.side === 'in',
    told = d.list.filter((x) => !x.own);
  if (!told.length || d.list.length + d.here.length + d.unsaid.length < 2) return null;
  const at = muAt(d),
    meet = inn && plan.meets.find((m) => m.day === d.day),
    me = plMe(),
    ride = muRides(d).find((g) => g.some((x) => x.id === me)),
    apart = told.filter((x) => (inn ? x.ready > MU_JOIN : x.ready < MU_STAY)).map((x) => x.id);
  return [
    meet
      ? `Meet at ${geClock(meet.at)}`
      : at !== null
        ? `Together ${inn ? 'from' : 'until'} about ${lvClock(at)}`
        : inn
          ? 'Who lands when'
          : 'Who leaves when',
    over
      ? inn
        ? 'This day starts before that'
        : 'This day goes on after that'
      : ride
        ? `You could ride ${inn ? 'in' : 'out'} with ${muNames(
            plan,
            ride.filter((x) => x.id !== me).map((x) => x.id),
          )}`
        : d.unsaid.length
          ? `${muNames(plan, d.unsaid)} ${d.unsaid.length > 1 || d.unsaid[0] === me ? 'haven’t' : 'hasn’t'} said yet`
          : apart.length
            ? `${muNames(plan, apart)} ${apart.length > 1 || apart[0] === me ? (inn ? 'land' : 'leave') : inn ? 'lands' : 'leaves'} ${inn ? 'later' : 'earlier'}`
            : inn
              ? 'Who lands when'
              : 'Who leaves when',
  ];
}
// On the day's card, in Today and on Together. `day` is the day's plan, where there is one.
function muLine(date, day = null, plan = muPlan()) {
  if (!date || !plan || plActive(plan).length < 2) return '';
  return ['in', 'out']
    .map((side) => {
      const d = muDay(plan, date, side),
        // Only a day you all begin or end; in the middle, "Elena joins today" says it (cgTodayHtml).
        words = d && !d.here.length && muWords(plan, d, Boolean(day) && muOver(plan, date, day));
      return words
        ? `<button type="button" class="mu-line" data-action="mu-open" data-id="${date}" data-key="${side}">${muMark(side)}<span><b>${esc(words[0])}</b><small>${esc(words[1])}</small></span>${icon('arrow')}</button>`
        : '';
    })
    .join('');
}
const muTodayHtml = (plan) => (plOnTrip(plan) ? muLine(tlToday(), null, plan) : '');
const muMissPill = (day) =>
  `<span class="pill">${icon('friends')}${day.edge.land ? 'Before you’re there' : 'After you leave'}</span>`;

// ---------------------------------------------------------------- telling
// Your own first or last day as you told it: { day, at, via } or null.
function muTold(side) {
  const x = cgMine();
  if (side === 'in') return x?.fromAt ? { day: x.from, at: x.fromAt, via: x.fromVia } : null;
  return x?.toAt ? { day: x.to, at: x.toAt, via: x.toVia } : null;
}
// What this phone knows and could tell: { day, at }.
function muKnow(side) {
  const dates = rdDates();
  if (!dates) return null;
  if (side === 'out') {
    const at = lvFlyAt(dates.last);
    return at ? { day: dates.last, at } : null;
  }
  const l = feLanding();
  return l && { day: tpShift(dates.first, l.off), at: lvHm(Math.round(l.h * 60)) };
}
// Says it (`v`: { day, at, via }) or takes it back (null). A day that isn't the trip's first or last
// stays: that is when you come, not when you fly.
function muSay(side, v) {
  const x = { ...cgMine() },
    dates = rdDates(),
    k = side === 'in' ? 'from' : 'to',
    edge = side === 'in' ? dates.first : dates.all;
  x[k] = v ? v.day : x[k] === edge ? '' : x[k];
  x[k + 'At'] = v?.at || '';
  x[k + 'Via'] = v?.via || '';
  return plQueue(S.with, [{ k: 'p:gparty', row: cgRowOf(x) }]);
}
// Under the flight time: one switch, off until you turn it on, then which airport it is. Once that
// is said, only the sheet still has it.
function muTellHtml(side, sheet = false) {
  if (!geTrip() || !muKnow(side)) return '';
  const told = muTold(side),
    c = told && muCity(muPlan(), told.day, side),
    hubs = c ? muHubs(c) : [];
  return `<button type="button" class="gk-tell" role="switch" aria-checked="${Boolean(told)}" data-action="mu-tell" data-key="${side}">${icon('friends')}<span><b>Tell the group</b><small>${told ? 'They see your time, not your flight' : 'Only you know this now'}</small></span><i class="gk-knob" aria-hidden="true"></i></button>${told && hubs.length > 1 && (sheet || !told.via) ? muViaHtml(hubs, told.via, side) : ''}`;
}
const muViaHtml = (hubs, on, side) =>
  `<div class="mu-via" role="group" aria-label="Which airport">${[...hubs.map((h) => [h.code, h.name]), ['land', 'Not flying']].map(([v, name]) => `<button type="button" class="ge-chip${on === v ? ' on' : ''}" data-action="mu-via" data-key="${side}" data-id="${v}" aria-pressed="${on === v}" aria-label="${esc(name)}">${icon(v === 'land' ? 'train' : 'plane')}<span>${v === 'land' ? 'Not flying' : esc(v)}</span></button>`).join('')}</div>`;
// A time you told and then changed: the others get the new one, or none.
let muWait = 0;
function muKeep(input) {
  const side = input.dataset.edge === 'land' || input.id === 'jl-land' ? 'in' : 'out',
    told = muTold(side);
  clearTimeout(muWait);
  if (!told || told.at === input.value) return;
  const at = tlTime(input.value);
  muWait = setTimeout(() => muSay(side, at ? { ...told, at } : null), 900);
}
document.addEventListener('change', (e) => {
  if (e.target.matches?.('#jl-land, #lv-fly')) muKeep(e.target);
});
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="mu-tell"], [data-action="mu-via"]');
  if (!b) return;
  const { key, id, action } = b.dataset,
    told = muTold(key);
  if (action === 'mu-via') {
    if (told) muSay(key, { ...told, via: told.via === id ? '' : id });
  } else {
    if (!muSay(key, told ? null : muKnow(key))) return;
    toast(told ? 'Taken back. Only you know it now.' : 'The others on this trip know now.');
  }
  // From the sheet, the sheet is drawn again (src/meetupsheet.js).
  if (b.closest('.modal')) return;
  const at = `[data-action="${action}"][data-key="${key}"]${id ? `[data-id="${id}"]` : ''}`;
  if (location.hash.startsWith('#/trip')) rerenderTrip();
  $(at)?.focus({ preventScroll: true });
});
