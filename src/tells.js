// Good to know: what you choose to tell the people you travel with about yourself. Food you can't
// have, the hours you work, and whether you need step-free ways in or gentle days. Then a friend's
// phone leaves out the places that don't work for you, and says when you are at work, without
// anyone having to bring it up at dinner.
//
//   - Nothing is told by itself. Each of the three has its own switch, off until you turn it on.
//     Turned off again, it is gone from everyone's phone.
//   - While it is on it follows your phone: change your food card and the others have the change.
//   - Travellers only, never viewers, and only until the trip is over (public.trip_tells,
//     supabase/migrations/20261225000200_shared_ways_and_tells.sql, docs/group-ease.md).
//   - Food is told as the food card's own words, work as hours: never what for, or where.
//
// The sheet with the switches is src/tellsheet.js.
const GK_KINDS = ['food', 'work', 'pace'];

function gkFood(f) {
  const ok = (xs, all) => (Array.isArray(xs) ? all.filter((k) => xs.includes(k)) : []),
    dont = ok(f?.dont, FD_DONT),
    allergic = ok(f?.allergic, FD_ALLERGY);
  return dont.length + allergic.length
    ? { dont, allergic, pen: f.pen === true && allergic.length > 0 }
    : null;
}
function gkWork(w) {
  const days = Object.entries(w && typeof w === 'object' ? w : {})
    .filter(([d, h]) => validDate(d) && Array.isArray(h) && h.length === 2 && h.every(tlTime))
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 120)
    .map(([d, h]) => [d, h.map(tlTime)]);
  return days.length ? Object.fromEntries(days) : null;
}
const gkRow = (x) => ({
  food: gkFood(x?.food),
  work: gkWork(x?.work),
  pace: ['chair', 'gentle'].includes(x?.pace) ? x.pace : null,
});
const gkClean = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((x) => tsId(x?.who))
    .map((x) => ({ who: x.who, ...gkRow(x) }));
function gkApply(plan, op, me) {
  plan.tells = [...plan.tells.filter((x) => x.who !== me), { who: me, ...gkRow(op.row) }];
}
async function gkSend(op, me) {
  const r = await bkChange('trip_tells', `trip_id=eq.${op.trip}&account_id=eq.${me}`, op.row);
  if (!r.ok || (Array.isArray(r.data) && r.data.length)) return r.ok ? { ok: true } : r;
  return tsIns('trip_tells', { trip_id: op.trip, account_id: me, ...op.row }, 'trip_id,account_id');
}
// Once a trip is over the database hands out nobody's but your own; the copy here goes too.
const gkOver = (plan) => Boolean(plan?.trip.ends && plan.trip.ends < tlToday());
function gkForget(t) {
  if (t.plan?.tells?.length && gkOver(t.plan))
    t.plan.tells = t.plan.tells.filter((x) => x.who === tsMe());
}

// ---------------------------------------------------------------- read without laying out the plan
// Your own, with what still waits to be sent; null until you have told anything.
function gkMine() {
  if (!plTabOn()) return null;
  const op = cgLast('p:gtell');
  return op
    ? gkRow(op.row)
    : tsStore()?.trips[S.with]?.plan?.tells?.find((x) => x.who === plMe()) || null;
}
// What the others told, while the trip is on: day plans ask for it at every place.
let gkKept = { from: null, day: '', list: [] };
function gkOthers() {
  if (!plTabOn()) return [];
  const plan = tsStore()?.trips[S.with]?.plan,
    day = tlToday();
  if (!plan?.tells?.length) return [];
  if (gkKept.from !== plan.tells || gkKept.day !== day)
    gkKept = {
      from: plan.tells,
      day,
      list: gkOver(plan)
        ? []
        : plan.tells.filter(
            (x) =>
              x.who !== plMe() &&
              plan.travellers.some((t) => t.id === x.who && t.status === 'active'),
          ),
    };
  return gkKept.list;
}
// Whether the plan should look for step-free ways in, or keep to gentle days: for you, or for a
// friend who said so.
const whAlong = () => Boolean(S.chair) || gkOthers().some((x) => x.pace === 'chair');
const gnAlong = () => Boolean(S.gentle) || gkOthers().some((x) => x.pace === 'gentle');

// ---------------------------------------------------------------- telling
// What this phone has to tell.
const gkHave = () => ({
  food: gkFood(fdMine()),
  work: gkWork(bzHours()),
  pace: S.chair ? 'chair' : S.gentle ? 'gentle' : null,
});
function gkSay(kind, value) {
  return tsQueue(S.with, [
    { k: 'p:gtell', row: { ...gkRow(gkMine()), [kind]: gkRow({ [kind]: value })[kind] } },
  ]);
}
// Something you told has changed on this phone: the others get it as it is now. Emptied by hand
// (`empty`), it is taken back; on another phone of yours that never had it, it stays as told.
function gkKeep(kind, empty = false) {
  const told = gkMine()?.[kind];
  if (!told) return;
  const now = gkHave()[kind];
  if (JSON.stringify(now) !== JSON.stringify(told) && (now || empty)) gkSay(kind, now);
}
const GK_TELL = {
  food: ['food', 'What you can’t eat'],
  work: ['work', 'When you work'],
  pace: ['wheel', 'Step-free or gentle days'],
};
// One switch; on the food card and in work hours it says who it is for.
function gkSwitch(kind, sheet = false) {
  if (!geTrip() || !gkHave()[kind]) return '';
  const on = Boolean(gkMine()?.[kind]),
    [ico, name] = GK_TELL[kind];
  return `<button type="button" class="gk-tell" role="switch" aria-checked="${on}" data-action="gk-tell" data-key="${kind}">${icon(sheet ? ico : 'friends')}<span><b>${sheet ? name : 'Tell the group'}</b><small>${
    sheet
      ? esc(
          gkWords({ [kind]: gkHave()[kind] })
            .map(([, t]) => t)
            .join('. '),
        )
      : 'Only the people on this trip see it'
  }</small></span><i class="gk-knob" aria-hidden="true"></i></button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="gk-tell"]');
  if (!b) return;
  const { key } = b.dataset,
    on = b.getAttribute('aria-checked') !== 'true';
  if (!GK_KINDS.includes(key) || !gkSay(key, on ? gkHave()[key] : null)) return;
  b.setAttribute('aria-checked', String(on));
  plChanged(S.with);
  toast(on ? 'The others on this trip know now.' : 'Taken back. Nobody else sees it.');
});

// ---------------------------------------------------------------- how it reads
// One person's, a line each: [icon, words].
function gkWords(x) {
  const low = (ks) => listNames(ks.map((k) => FD_EN[k].replace(/^./, (c) => c.toLowerCase()))),
    dates = Object.keys(x.work || {}),
    dont = x.food?.dont.filter((k) => !x.food.allergic.includes(k)) || [];
  return [
    x.food?.allergic.length && [
      'health',
      `Allergic to ${low(x.food.allergic)}${x.food.pen ? '. Carries a pen' : ''}`,
    ],
    dont.length && ['food', `Doesn’t eat ${low(dont)}`],
    dates.length && [
      'work',
      `Works ${bzDaysWords(dates)}${new Set(Object.values(x.work).map(String)).size === 1 ? `, ${bzSpan(x.work[dates[0]].map(bzHour))}` : ''}`,
    ],
    x.pace && (x.pace === 'chair' ? ['wheel', 'Step-free ways in'] : ['walk', 'Gentle days']),
  ].filter(Boolean);
}
// On Together: who told what. Nothing at all while nobody has anything to tell.
function gkHtml(plan, trip) {
  if (plActive(plan).length < 2 || gkOver(plan)) return '';
  const here = S.with === trip,
    rows = plMeFirst(plActive(plan).map((t) => t.id))
      .map((id) => [id, gkWords(plan.tells.find((x) => x.who === id) || {})])
      .filter(([, w]) => w.length),
    have = here && Object.values(gkHave()).some(Boolean);
  if (!rows.length)
    return have
      ? `<button type="button" class="ge-row" data-action="gk-open">${icon('friends')}<span><b>Good for the others to know?</b><small>${esc(listNames(GK_KINDS.filter((k) => gkHave()[k]).map((k) => GK_TELL[k][1].replace(/^./, (c) => c.toLowerCase()))).replace(/^./, (c) => c.toUpperCase()))}</small></span>${icon('arrow')}</button>`
      : '';
  return `<section class="pl-sec gk-card" aria-labelledby="gk-h"><header><h2 id="gk-h">${icon('heart')} Good to know</h2>${here ? `<button type="button" class="btn light small" data-action="gk-open">${icon('pencil')} Mine</button>` : ''}</header><ul>${rows
    .map(
      ([id, words]) =>
        `<li>${geFace(plan, id)}<div><b>${esc(geFirst(plan, id))}</b>${words.map(([ico, t]) => `<span>${icon(ico)}${esc(t)}</span>`).join('')}</div></li>`,
    )
    .join('')}</ul></section>`;
}
// Today: a friend who is at work, until they are out.
function gkTodayRows(plan) {
  const day = tlToday(),
    now = new Date(),
    h = now.getHours() + now.getMinutes() / 60;
  return gkOthers().flatMap(({ who, work }) => {
    const b = cgThere(cgOf(plan, who), day) && work?.[day]?.map(bzHour);
    return b && h < b[1]
      ? `<li>${geFace(plan, who)}<span><b>${esc(geFirst(plan, who))}</b> works ${esc(h < b[0] ? bzSpan(b) : `until ${bzClock(b[1])}`)}</span></li>`
      : [];
  });
}
