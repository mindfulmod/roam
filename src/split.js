// Splitting up for a while, and finding each other again. A meeting point (src/groupease.js) says
// where and when; this adds who is doing what until then, so nobody has to scroll a chat to learn
// that Noor went to the museum and Sam is having a nap.
//
//   - Whoever sets the meeting point can name the ways to go, from today's places or typed.
//   - Each of you puts yourself in one, or "On my own", or "Resting". Nobody does it for you.
//     Saying nothing is only "Not said yet": no positions, no "seen", no arrival times.
//   - Your own Today then follows your half: Next up shows it, then when to leave to meet again.
//     Costs start from the people you are with, and a stop the others log is not put down as
//     yours. After dark, someone on their own is offered "Back by" (src/solo.js).
//   - If someone isn't there half an hour later there is already a plan: the stay, or a call.
//
// Travellers only (supabase/migrations/20261223000200_split_and_regroup.sql): the story and its
// viewers never show who was apart.
const SPL_LATE = 30; // minutes after the meeting time when the fallback starts
const SPL_LEAVE = 45; // minutes before leaving to meet, when Next up turns from your half to it
let splForm = { sides: new Set(), more: '', otherwise: '' };

function splClean(list) {
  return (Array.isArray(list) ? list : [])
    .filter((s) => tsId(s?.id) && tsId(s.meet) && validDate(s.day))
    .map((s) => ({
      id: s.id,
      meet: s.meet,
      by: tsId(s.by),
      day: s.day,
      from: tlTime(s.from),
      otherwise: s.otherwise === 'stay' ? 'stay' : 'call',
      ended: s.ended === true,
      sides: (Array.isArray(s.sides) ? s.sides : [])
        .filter((x) => tsId(x?.id))
        .map((x) => ({
          id: x.id,
          label: tsText(x.label, 120) || '…',
          place: typeof x.place === 'string' ? x.place : '',
        })),
      picks: (Array.isArray(s.picks) ? s.picks : [])
        .filter((k) => tsId(k?.who) && ['side', 'own', 'rest'].includes(k.state))
        .map((k) => ({ who: k.who, state: k.state, side: tsId(k.side) })),
    }));
}
function splApply(plan, op, me) {
  const s = plan.splits.find((x) => x.id === (op.split || op.row?.split_id));
  if (op.k === 'p:gsplit' && !plan.splits.some((x) => x.id === op.row.id))
    plan.splits.push({
      id: op.row.id,
      meet: op.row.meet_id,
      by: me,
      day: op.row.day,
      from: op.row.starts_at,
      otherwise: op.row.otherwise,
      ended: false,
      sides: [],
      picks: [],
    });
  else if (op.k === 'p:gside' && s && !s.sides.some((x) => x.id === op.row.id))
    s.sides.push({ id: op.row.id, label: op.row.label, place: op.row.place_id || '' });
  else if (op.k === 'p:gpick' && s) {
    s.picks = s.picks.filter((k) => k.who !== me);
    if (op.state) s.picks.push({ who: me, state: op.state, side: op.side || '' });
  } else if (op.k === 'p:gregroup' && s) s.ended = true;
}
async function splSend(op, me) {
  const t = op.trip;
  if (op.k === 'p:gsplit') return tsIns('trip_splits', { ...op.row, trip_id: t, added_by: me });
  if (op.k === 'p:gside') return tsIns('trip_split_sides', { ...op.row, trip_id: t, added_by: me });
  if (op.k === 'p:gregroup')
    return bkChange('trip_splits', `id=eq.${op.split}`, { ended_at: new Date().toISOString() });
  const mine = `split_id=eq.${op.split}&account_id=eq.${me}`;
  if (!op.state) return bkRemove('trip_split_picks', mine);
  const say = { state: op.state, side_id: op.side || null },
    r = await bkChange('trip_split_picks', mine, say);
  if (!r.ok || (Array.isArray(r.data) && r.data.length)) return r.ok ? { ok: true } : r;
  return tsIns(
    'trip_split_picks',
    { trip_id: t, split_id: op.split, account_id: me, ...say },
    'split_id,account_id',
  );
}

// ---------------------------------------------------------------- where everyone is
// The split under way, with its meeting point, until it is over or an hour past the time.
function splNow(plan) {
  if (!plan) return null;
  for (const s of [...plan.splits].reverse()) {
    const m = plan.meets.find((x) => x.id === s.meet);
    if (s.ended || !m) continue;
    if (geWhen(m) > Date.now() - 60 * 60e3 && geWhen(m) < Date.now() + 36 * 3600e3)
      return { ...s, m };
  }
  return null;
}
// Apart today: a split set the evening before for tomorrow doesn't start until the morning.
function splToday(plan) {
  const s = splNow(plan);
  return s && geToday(s.m) ? s : null;
}
const splPick = (s, who = plMe()) => s?.picks.find((k) => k.who === who) || null;
// The people in your half, you included; null when you haven't said or are on your own.
function splWith(plan) {
  const s = splToday(plan),
    mine = splPick(s);
  if (mine?.state !== 'side') return null;
  const ids = s.picks.filter((k) => k.side === mine.side).map((k) => k.who);
  return ids.length > 1 ? ids : null;
}
const splAlone = () => splPick(splToday(gePlan()))?.state === 'own';

// ---------------------------------------------------------------- Today
function splHtml(plan) {
  const s = splNow(plan);
  if (!s) return '';
  const me = plMe(),
    mine = splPick(s, me),
    until = geClock(s.m.at),
    on = (state, side = '') => mine?.state === state && (mine.side || '') === side,
    row = (state, side, pic, label, who) =>
      `<li class="spl-row${on(state, side) ? ' on' : ''}">${pic}<span class="spl-t"><b>${esc(label)}</b>${who.length ? `<span class="spl-who">${who.map((id) => geFace(plan, id)).join('')}<small>${esc(listNames(who.map((id) => geFirst(plan, id))))}</small></span>` : ''}</span><button type="button" class="btn light small" data-action="spl-pick" data-key="${state}" data-id="${side}" aria-pressed="${on(state, side)}">${on(state, side) ? `${icon('check')} Me` : 'Me too'}</button></li>`,
    of = (state, side = '') =>
      s.picks.filter((k) => k.state === state && (k.side || '') === side).map((k) => k.who),
    pic = (x) =>
      validPlace(x.place)
        ? `<span class="spl-pic">${visualTag(x.place, '', true, true)}</span>`
        : `<span class="spl-pic ic">${icon('route')}</span>`,
    quiet = cgHere(plan, s.day)
      .filter((t) => !splPick(s, t.id))
      .map((t) => t.id);
  return `<section class="spl" aria-label="Split up until ${esc(until)}"><h3>${icon('fork')} Split up until ${esc(until)}</h3><ul>${s.sides
    .map((x) => row('side', x.id, pic(x), x.label, of('side', x.id)))
    .join(
      '',
    )}${row('own', '', `<span class="spl-pic ic">${icon('solo')}</span>`, 'On my own', of('own'))}${row('rest', '', `<span class="spl-pic ic">${icon('cup')}</span>`, 'Resting', of('rest'))}</ul>${
    quiet.length
      ? `<p class="spl-quiet">${quiet.map((id) => geFace(plan, id)).join('')}<small>Not said yet: ${esc(listNames(quiet.map((id) => geFirst(plan, id))))}</small></p>`
      : ''
  }${geMeetHtml(plan, s.m)}<p class="spl-else">${icon(s.otherwise === 'stay' ? 'key' : 'phone')}<span>${esc(splElse(s))}</span></p><button type="button" class="btn light spl-end" data-action="spl-end" data-id="${s.id}">${icon('friends')} We’re back together</button></section>`;
}
function splElse(s) {
  const [h, m] = s.m.at.split(':').map(Number),
    late = lvClock(h * 60 + m + SPL_LATE);
  return s.otherwise === 'stay'
    ? `Someone missing at ${late}? Everyone goes back to the stay.`
    : `Someone missing at ${late}? Stay there and call them.`;
}

// ---------------------------------------------------------------- setting it, in the meet sheet
function splFields(plan) {
  const f = splForm,
    stops = geStopsToday(),
    stay = Boolean(S.stays[geCityToday()]);
  if (!f.otherwise) f.otherwise = stay ? 'stay' : 'call';
  const chip = (on, action, key, ico, label) =>
    `<button type="button" class="ge-chip${on ? ' on' : ''}" data-action="${action}" data-key="${esc(key)}" aria-pressed="${on}">${icon(ico)}<span>${esc(label)}</span></button>`;
  return {
    who: `<p class="ge-q">${icon('fork')} Where are people off to?</p>${stops.length ? `<div class="ge-chips spl-stops" role="group" aria-label="Ways to go">${stops.map((p) => chip(f.sides.has(p.id), 'spl-side', p.id, 'pin', p.name)).join('')}</div>` : ''}<input class="ge-note" id="spl-more" maxlength="120" placeholder="Something else, like shopping" aria-label="Something else" value="${esc(f.more)}">`,
    otherwise: `<p class="ge-q">${icon('info')} If someone isn’t there</p><div class="ge-chips" role="group" aria-label="If someone isn’t there">${chip(f.otherwise === 'stay', 'spl-else', 'stay', 'key', 'Back to the stay')}${chip(f.otherwise === 'call', 'spl-else', 'call', 'phone', 'Call them')}</div>`,
  };
}
// The split that goes with a meeting point just set, when a way to go was named.
function splOps(meet) {
  const more = tlStr($('#spl-more')?.value ?? splForm.more, 120),
    sides = [...splForm.sides]
      .filter(validPlace)
      .map((id) => ({ label: P[id].name, place_id: id }));
  if (more) sides.push({ label: more });
  if (!sides.length) return [];
  const id = tsUuid();
  return [
    {
      k: 'p:gsplit',
      row: {
        id,
        meet_id: meet.id,
        day: tlToday(),
        starts_at: tlNow(),
        otherwise: splForm.otherwise || 'call',
      },
    },
    ...sides.slice(0, 6).map((x, position) => ({
      k: 'p:gside',
      row: { id: tsUuid(), split_id: id, position, ...x },
    })),
  ];
}
const splReset = () => (splForm = { sides: new Set(), more: '', otherwise: '' });

// ---------------------------------------------------------------- Next up
// Your half, then the meeting. Null when nobody has split up or you haven't said.
function splNext(mins, been, from, here) {
  const plan = gePlan(),
    s = splToday(plan),
    mine = splPick(s);
  if (!mine) return null;
  const spot = validPlace(s.m.place)
      ? P[s.m.place]
      : s.m.lat !== null
        ? { lat: s.m.lat, lon: s.m.lng }
        : null,
    side = s.sides.find((x) => x.id === mine.side),
    p = side && validPlace(side.place) ? P[side.place] : null,
    at = Math.round((geWhen(s.m) - new Date().setHours(0, 0, 0, 0)) / 60e3),
    start = p || from,
    meet = {
      at,
      id: s.id,
      title: `Meet at ${s.m.label}`,
      ico: 'friends',
      go: nuPoint(spot),
      by:
        nuPoint(spot) && nuPoint(start) && hav(start, spot) > 0.05
          ? Math.floor((at - mvLeg(start, spot, here).min - NU_SPARE) / 5) * 5
          : null,
    };
  if (mine.state !== 'side' || !side || been.has(side.place) || (meet.by ?? at) - mins <= SPL_LEAVE)
    return meet;
  return {
    id: side.id,
    title: side.label,
    ico: 'route',
    place: p?.id,
    go: nuPoint(p),
    way: p && nuPoint(from) ? mvLegWords(mvLeg(from, p, here)) : '',
    later: { at, title: 'meet again' },
  };
}

// ---------------------------------------------------------------- the log
// A stop someone in another half logged while you were apart is not one you were at. Your own
// phone says so, once; "I was there" in the log puts you back and stays.
function splAway(trip) {
  const plan = plView(trip),
    log = tsLog(trip),
    me = plMe();
  if (!plan || !log) return;
  const seen = new Set(tsStore().trips[trip]?.splSeen || []),
    ops = [];
  // Days you weren't there at all (src/comego.js).
  for (const r of log.stops) {
    if (!r.by || r.by === me || seen.has(r.id) || !cgMissed(plan, me, r.day)) continue;
    seen.add(r.id);
    if (!log.absences.some((a) => a.stop === r.id && a.who === me))
      ops.push({ k: 'away', stop: r.id });
  }
  for (const s of plan.splits) {
    const m = plan.meets.find((x) => x.id === s.meet),
      mine = splPick(s, me);
    if (!mine || !m || !s.from || s.day !== m.day) continue;
    for (const r of log.stops) {
      if (!r.by || r.by === me || r.day !== s.day || seen.has(r.id)) continue;
      if (r.in < s.from || r.in >= m.at) continue;
      const theirs = splPick(s, r.by);
      if (!theirs) continue;
      if (theirs.state === 'side' && mine.state === 'side' && theirs.side === mine.side) continue;
      seen.add(r.id);
      if (!log.absences.some((a) => a.stop === r.id && a.who === me))
        ops.push({ k: 'away', stop: r.id });
    }
  }
  if (!ops.length) return;
  tsEdit((d) => {
    d.trips[trip].splSeen = [...seen].slice(-600);
  });
  tsQueue(trip, ops);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action^="spl-"]');
  if (!b) return;
  const { action, key, id } = b.dataset;
  if (action === 'spl-side') {
    if (splForm.sides.has(key)) splForm.sides.delete(key);
    else splForm.sides.add(key);
    geRedrawSheet();
  } else if (action === 'spl-else') {
    splForm.otherwise = key;
    geRedrawSheet();
  } else if (action === 'spl-end') {
    if (geQueue([{ k: 'p:gregroup', split: id }])) toast('Back together.');
  } else if (action === 'spl-pick') {
    const s = splNow(gePlan()),
      mine = splPick(s);
    if (!s) return;
    const same = mine?.state === key && (mine.side || '') === id;
    geQueue([{ k: 'p:gpick', split: s.id, state: same ? '' : key, side: same ? '' : id }]);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'spl-more') splForm.more = e.target.value;
});
