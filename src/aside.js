// More than one trip planned at once. The app works on one plan at a time (S.trip and what goes
// with it): Today, tickets, the calendar and the cost all read that one. Planning a weekend must
// not cost you the big trip, so a plan that makes room for another is set aside whole in S.aside
// and comes back whole.
//
//   - It waits in the row of Your trips and on the calendar; a tap opens it (#/trip?plan=<id>) and
//     the plan that was open waits instead.
//   - On its first day it comes to the front by itself, so Today is about the trip you are on.
//   - A plan that is over is not kept: what was logged on it stays under Your trips.
const AS_FIELDS = Object.keys(PLAN_FIELDS);

const asId = () => 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
const asEnd = (p) =>
  p.startDate
    ? tpShift(
        p.startDate,
        p.trip.reduce((n, id) => n + (p.days[id] || C[id].days), 0) +
          p.trip.length -
          2 +
          (backOf(p) ? 2 : 0),
      )
    : '';
// Everything a change of plan touches, for Undo.
const asSnap = () =>
  JSON.parse(JSON.stringify({ ...S, old: undefined, saved: undefined, past: undefined }));
function asBack(was) {
  for (const k of [...AS_FIELDS, 'aside']) S[k] = was[k];
  persist();
}
function asUndo(was) {
  asBack(was);
  route();
}
// The open plan steps aside. True when there was one worth keeping.
function asPut() {
  const p = planOf(S),
    over = p.trip.length && asEnd(p) && asEnd(p) < tlToday();
  Object.assign(S, planEmpty(S));
  if (!p.trip.length || over) return false;
  // The same trip with friends is one plan, wherever it waited before.
  S.aside = [...S.aside.filter((x) => !p.with || x.with !== p.with), { id: asId(), ...p }].slice(
    -ASIDE_MAX,
  );
  return true;
}
// A waiting plan comes back, and the open one waits.
function asTake(id) {
  const p = S.aside.find((x) => x.id === id);
  if (!p) return false;
  S.aside = S.aside.filter((x) => x.id !== id);
  asPut();
  const { lost, ...plan } = p;
  delete plan.id;
  Object.assign(S, plan, {
    days: { ...S.days, ...plan.days },
    lodging: { ...S.lodging, ...plan.lodging },
    extra: { ...S.extra, ...plan.extra },
    stays: { ...S.stays, ...plan.stays },
  });
  // Cities this version does not know wait with the rest of what it does not know.
  if (lost?.length) S.old = { ...S.old, trip: [...(S.old.trip || []), ...lost] };
  persist();
  // Friends may have changed the route while it waited.
  if (S.with && bkSignedIn()) plCameBack(S.with, null);
  return true;
}
// Starts a new plan. The one that was open waits, and the toast says so.
function asStart(plan, said) {
  const was = asSnap(),
    waits = S.trip.length ? clNames(S.trip) : '',
    kept = asPut();
  Object.assign(S, plan, { days: { ...S.days, ...plan.days } });
  persist();
  tripTab = 'plan';
  if (location.hash === '#/trip') route();
  else location.hash = '#/trip';
  toast(kept ? `${said} ${waits} waits in Your trips.` : said, {
    label: 'Undo',
    run: () => asUndo(was),
  });
}
// The waiting plans as trips, for the row, the calendar and home. A trip with friends that waits is
// already in the list by itself.
function asTrips() {
  const shared = bkSignedIn() ? tsTrips().map((t) => t.id) : [];
  return S.aside
    .filter((p) => p.trip.length && !shared.includes(p.with))
    .map((p) =>
      tpMake({
        key: 'aside:' + p.id,
        aside: p,
        hold: p.hold,
        title: tpCities(p.trip),
        named: true,
        cover: p.trip[0],
        starts: p.startDate,
        ends: asEnd(p),
        days: [],
        plan: '#/trip?plan=' + p.id,
        log: '',
        story: '',
      }),
    );
}
// Each day of a waiting plan with its city: [[day, city]].
function asDays(p) {
  const out = [];
  let d = p.startDate;
  p.trip.forEach((id, i) => {
    for (let n = (p.days[id] || C[id].days) + (i ? 1 : 0); d && n > 0; n--, d = tpShift(d, 1))
      out.push([d, id]);
  });
  for (let n = backOf(p) ? 2 : 0; d && n > 0; n--, d = tpShift(d, 1)) out.push([d, p.back]);
  return out;
}

// ---------------------------------------------------------------- its first day
// Checked as a page opens. Opening another plan by hand on such a day is taken at its word until
// tomorrow, so the two do not wrestle.
const AS_HAND = 'tr-aside-hand';
function asDue() {
  const today = tlToday(),
    on = (p) => p.trip.length && p.startDate && p.startDate <= today && asEnd(p) >= today;
  if (!S.aside.length || on(S) || lvGet(AS_HAND) === today) return;
  const p = S.aside.find(on);
  if (!p || !asTake(p.id)) return;
  tripTab = 'plan';
  toast(`Today: ${clNames(S.trip)}.`);
}
// #/trip?plan=<id>: the address of a waiting plan.
function asOpen() {
  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('plan');
  if (!id) return false;
  if (asTake(id)) {
    lvSet(AS_HAND, tlToday());
    tripTab = 'plan';
  }
  location.replace('#/trip');
  return true;
}
// After a trip is over: the one that waits, first in time.
const asNext = () =>
  [...asTrips()]
    .sort((a, b) => (a.from || '9').localeCompare(b.from || '9'))
    .find((t) => t.now !== 'story');
