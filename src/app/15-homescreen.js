// Opened from its icon on the home screen. Picking up the phone on a trip day lands on what is
// next: a launch that asks for no page in particular opens on Today, and so does coming back after
// a few hours away. Every other day, and in a browser tab, the app opens where it always has.
// The offer to add the icon, and carrying the trip over on an iPhone, are in src/homescreen.js.
const HS_AWAY = 3 * 60 * 60e3;
let hsAsk = null, // Chrome's own "install" question, kept until someone taps Add
  hsLeft = 0; // when the app was last put away

function hsApp() {
  return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
}
function hsIos() {
  // An iPad says it is a Mac, but no Mac has a touch screen.
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}
function hsDay() {
  const d = new Date(),
    two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
// Is today a day of the trip planned on this phone? (rdDates, before the trip's code is here.)
function hsTripDay() {
  if (!S.startDate || !S.trip.length) return false;
  const n = Math.round((Date.parse(hsDay()) - Date.parse(S.startDate)) / 864e5);
  return n >= 0 && n < totalDays() + transferDays();
}
// Before the first page is drawn.
function hsLaunch() {
  if (!hsApp()) return;
  if (S.trip.length) navigator.storage?.persist?.().catch(() => {});
  if (/^#?\/?$/.test(location.hash) && hsTripDay()) history.replaceState(null, '', '#/trip');
}
// Something half written stays where it is.
function hsBusy() {
  return (
    (!!document.activeElement?.matches('input, textarea') && !!document.activeElement.value) ||
    !!$('.modal-backdrop :is(input, textarea, select)')
  );
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hsLeft = Date.now();
    return;
  }
  const long = hsLeft && Date.now() - hsLeft >= HS_AWAY;
  hsLeft = 0;
  if (!long || !hsApp() || !hsTripDay() || hsBusy()) return;
  closeModal();
  tripTab = 'plan';
  if (location.hash === '#/trip') renderTrip();
  else location.hash = '#/trip';
  window.scrollTo({ top: 0, behavior: 'instant' });
});
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  hsAsk = e;
});
