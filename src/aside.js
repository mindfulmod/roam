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
  // A surprise that stepped aside took its saved places along.
  for (const p of S.aside)
    if (p.hush.on && !was.aside.some((x) => x.id === p.id)) qtUnpack(p.hush.kept);
  for (const k of [...AS_FIELDS, 'aside']) S[k] = was[k];
  persist();
}
function asUndo(was) {
  asBack(was);
  route();
}
// The open plan steps aside. True when there was one worth keeping.
function asPut() {
  const p = S.hush.on ? qtPack() : planOf(S),
    over = p.trip.length && asEnd(p) && asEnd(p) < tlToday();
  Object.assign(S, planEmpty(S));
  // Its page goes too: the next plan's cities may take a moment, and it must not stand in for them.
  $('.trippage')?.remove();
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
  planTake(p);
  persist();
  // Friends may have changed the route while it waited.
  if (S.with && bkSignedIn()) plCameBack(S.with, null);
  return true;
}
// Where the open plan goes when it steps aside. A surprise is not in Your trips, nor named here.
const asWaits = () =>
  S.hush.on ? 'Your other plan is put away.' : `${clNames(S.trip)} waits in Your trips.`;
// Starts a new plan. The one that was open waits, and the toast says so.
function asStart(plan, said) {
  const was = asSnap(),
    waits = asWaits(),
    kept = asPut();
  Object.assign(S, plan, { days: { ...S.days, ...plan.days } });
  persist();
  tripTab = 'plan';
  if (location.hash === '#/trip') route();
  else location.hash = '#/trip';
  toast(kept ? `${said} ${waits}` : said, {
    label: 'Undo',
    run: () => asUndo(was),
  });
}
// The waiting plans as trips, for the row, the calendar and home. A trip with friends that waits is
// already in the list by itself.
function asTrips() {
  const shared = bkSignedIn() ? tsTrips().map((t) => t.id) : [];
  return (
    S.aside
      // A surprise that is put away is nowhere (src/app/09-hush.js).
      .filter((p) => p.trip.length && !p.hush.on && !shared.includes(p.with))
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
      )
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
    on = (p) =>
      p.trip.length && !p.hush.on && p.startDate && p.startDate <= today && asEnd(p) >= today;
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
  if (!qtAway().some((p) => p.id === id) && asTake(id)) {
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

// ---------------------------------------------------------------- a surprise, put away
// The rest of src/app/09-hush.js: what nothing needs before the first page.
// Is a trip with friends one that is put away?
const qtAwayTrip = (id) => qtAway().some((p) => p.with && p.with === id);
// A ticket for one of them: on its days (or the evening before), or with no day and its city in the name.
function qtAwayTicket(t) {
  return qtAway().some((p) =>
    t.day && p.startDate
      ? t.day >= tpShift(p.startDate, -1) && t.day <= asEnd(p)
      : p.trip.some((id) => t.title.toLowerCase().includes(C[id].name.toLowerCase())),
  );
}

function qtUnpack({ saved = [], shops = [] } = {}) {
  S.saved = [...new Set([...S.saved, ...saved])];
  S.shops = [...new Set([...S.shops, ...shops])];
}
// Brings one back. The plan that was open waits, and is remembered.
function qtTake(p) {
  const open = S.trip.length ? new Set(S.aside.map((x) => x.id)) : null;
  if (!asTake(p.id)) return;
  qtUnpack(S.hush.kept);
  S.hush = {
    ...S.hush,
    kept: { saved: [], shops: [] },
    was: (open && S.aside.find((x) => !open.has(x.id))?.id) || '',
  };
  persist();
}
// Away from the page that shows it, to a home that says nothing of it.
function qtPutAway() {
  if (!qtShut()) return;
  tpLast = null;
  lvSet(CH_UNDO, ''); // changes to take back name its cities
  tripTab = 'plan';
  persist();
  closeModal();
  $('.toast')?.remove();
  for (const k of Object.keys(scrollMemo)) delete scrollMemo[k];
  routeTrail.length = 0;
  if (/^#?\/?$/.test(location.hash)) route();
  else location.replace('#/');
  qtPill();
}
// The way back, at the foot of the Trip page. It says nothing of what or for whom.
const qtFindHtml = () =>
  qtAway().length
    ? `<button type="button" class="inline-link qt-find" data-action="qt-find">${icon('eyeoff')} Put away · ${qtAway().length}${
        qtAway().some((p) => p.hush.due && p.hush.due <= tpShift(tlToday(), 14))
          ? ' · needs a look'
          : ''
      }</button>`
    : '';

// What would send it out asks first (qtAskSend in src/hushsheet.js).
const QT_SENDS =
  'share po-send po-save ks-send ks-save ca-open print csv hm-route tg-invite acct-make-invite acct-copy-invite acct-share-invite'
    .split(' ')
    .map((a) => `[data-action="${a}"]`)
    .join();
document.addEventListener('click', (e) => {
  if (e.target.closest?.('[data-action="qt-away"]')) qtPutAway();
});
window.addEventListener(
  'click',
  (e) => {
    const b = S.hush.on && !qtMaySend && e.target.closest?.(QT_SENDS);
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    withTap(() => qtAskSend(b));
  },
  true,
);
