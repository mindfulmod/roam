// A trip that is a surprise for someone (S.hush). One person plans it in secret, on a phone that
// gets handed over, left on a table and opened next to them. So the plan can be put away: it leaves
// S.trip and waits in S.aside where nothing on a page looks for it, with the places saved for it.
//
//   - Put away by hand, and by itself: whenever the app opens, and after QT_WAIT away from it, until
//     the first day.
//   - While it is open every page says so and has the way to put it away (.qt-pill). The app covers
//     itself as it goes to the background, for the phone's list of open apps.
//   - It comes back by its name: any of its cities (src/hushsheet.js). No code to forget.
//   - What would send the plan out asks first (QT_SENDS).
//
// This hides it from someone holding the phone, not from someone who searches the phone's storage.
// What the other person has to know in time, their note and the opening are in src/hushsheet.js and
// src/hushpage.js; the reasons are in docs/surprise.md.
const QT_WAIT = 2 * 60e3,
  QT_LEFT = 'qt-left'; // when the app was last left, in this tab
let qtMaySend = false; // said yes once, until it is put away

// The plans put away now.
const qtAway = () => S.aside.filter((p) => p.hush?.on);
const qtAwayCity = (id) => qtAway().some((p) => p.trip.includes(id));
const qtCityOf = (id) => P[id]?.cityId || SHOPS[id]?.cityId || '';
// The open surprise as it is put away: what was saved for it goes along, out of the Saved page.
function qtPack() {
  const own = (id) => S.trip.includes(qtCityOf(id)),
    kept = { saved: S.saved.filter(own), shops: S.shops.filter(own) },
    plan = planOf({ ...S, hush: { ...S.hush, was: '', kept } });
  S.saved = S.saved.filter((id) => !kept.saved.includes(id));
  S.shops = S.shops.filter((id) => !kept.shops.includes(id));
  return plan;
}
// Puts the open surprise away, and brings back the plan that was open before it.
function qtShut() {
  if (!S.hush.on || !S.trip.length) return false;
  const { was } = S.hush,
    plan = qtPack();
  Object.assign(S, planEmpty(S));
  const back = S.aside.find((p) => p.id === was);
  S.aside = [
    ...S.aside.filter((p) => p !== back),
    { id: 'p' + Date.now().toString(36) + 'q', ...plan },
  ];
  if (back) planTake(back);
  qtMaySend = false;
  return true;
}
function qtPill() {
  const at = $('.qt-pill');
  if (!S.hush.on || !S.trip.length) return at?.remove();
  if (at) return;
  $('.topend')?.insertAdjacentHTML(
    'afterbegin',
    `<button type="button" class="qt-pill" data-action="qt-away" aria-label="Put away">${icon('eyeoff')}<span>Put away</span></button>`,
  );
}

// ---------------------------------------------------------------- by itself
const qtNote = () => {
  try {
    sessionStorage.setItem(QT_LEFT, String(Date.now()));
  } catch {
    /* no storage: it is put away on every opening */
  }
};
// Once the trip has begun it stays open: nobody types a city's name in an airport queue.
const qtLong = () => {
  if (S.startDate && new Date(S.startDate + 'T00:00') <= new Date()) return false;
  try {
    return Date.now() - Number(sessionStorage.getItem(QT_LEFT)) > QT_WAIT;
  } catch {
    return true;
  }
};
document.addEventListener('visibilitychange', () => {
  const root = document.documentElement;
  if (document.hidden) {
    if (!S.hush.on) return;
    qtNote();
    root.classList.add('qt-veil');
    return;
  }
  if (S.hush.on && qtLong()) qtPutAway();
  root.classList.remove('qt-veil');
});
window.addEventListener('pagehide', () => S.hush.on && qtNote());
// As the app opens, before anything is drawn. A reload a moment later leaves it open.
if (S.hush.on && qtLong()) {
  const about = [...S.trip];
  if (qtShut()) {
    const text = JSON.stringify(S);
    if (keepWrite(STATE_KEY, text)) stateRaw = text;
    if (
      /^#\/?(trip|plan|now|calendar|saved|log)\b/.test(location.hash) ||
      about.some((id) => location.hash.includes('/' + id))
    )
      history.replaceState(null, '', '#/');
  }
}
