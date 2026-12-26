let routePath = '',
  prevRoutePath = null;
// The pages walked through, so going back two steps (city -> feel path -> home) still lands
// where you were on each page, not only the one just left.
const routeTrail = [];
// Where the city tabs sit in the page when not stuck (their sticky offset taken off), and the
// current scroll. Used to keep your place when the tab changes.
function cityTabsSpot() {
  const t = $('.citytabs');
  let before = t?.previousElementSibling;
  // A holder that only groups for big screens (.city-mid, display: contents) has no box of its
  // own on phones: measure what it holds.
  while (before && getComputedStyle(before).display === 'contents')
    before = before.lastElementChild;
  if (!t || !before) return null;
  const css = getComputedStyle(t),
    stick = (parseFloat(css.top) || 0) - (parseFloat(css.marginTop) || 0);
  return { y: window.scrollY, top: before.getBoundingClientRect().bottom + window.scrollY - stick };
}
// Each page remembers how far down you were and where its sideways rows were scrolled.
// Coming back by a tab puts you where you left off; tapping the tab you are on goes to the top.
const scrollMemo = {};
let tabJump = false;
document.addEventListener(
  'click',
  (e) => {
    const a = e.target.closest?.('.nav a[data-nav]');
    if (!a) return;
    const here = location.hash.replace(/^#\/?/, ''),
      there = a.getAttribute('href').replace(/^#\/?/, '');
    if (here === there) {
      e.preventDefault();
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'instant' });
    } else tabJump = true;
  },
  true,
);
// A card or link you just tapped opens its page at the top, even one you came through earlier.
// Only the browser's Back (no tap in the page) and a page's own back link keep your place there.
let tapAt = -Infinity;
const noteTap = (e) => {
  if (e.type === 'keydown' && e.key !== 'Enter') return;
  tapAt = e.target.closest?.('.backline a') ? -Infinity : performance.now();
};
document.addEventListener('click', noteTap, true);
document.addEventListener('keydown', noteTap, true);
// Where each sideways row was scrolled, noted as it scrolls. Reading scrollLeft on leaving a page
// made the browser lay out every row the page had skipped (content-visibility), ~40-80 ms on a
// slow phone each time you left home or a city.
const rowLeft = new WeakMap();
document.addEventListener(
  'scroll',
  (e) => e.target.classList?.contains('hrow') && rowLeft.set(e.target, e.target.scrollLeft),
  { capture: true, passive: true },
);
function rememberScroll() {
  if (!$('#app')?.children.length) return;
  scrollMemo[routePath] = {
    y: window.scrollY,
    rows: $$('#app .hrow').map((r) => rowLeft.get(r) || 0),
  };
}
function restoreScroll(path, jump) {
  const m = scrollMemo[path];
  if (!m) return;
  $$('#app .hrow').forEach((r, i) => m.rows[i] && (r.scrollLeft = m.rows[i]));
  if (jump) window.scrollTo({ top: m.y, behavior: 'instant' });
}
// Nothing of this app kept on the device but the light or dark choice: a first visit.
const deviceBare = () => {
  // The iPhone app starts empty and offers to bring a trip over, which needs the late code.
  if (hsApp() && hsIos()) return false;
  try {
    for (let i = 0; i < localStorage.length; i++)
      if (localStorage.key(i) !== 'roam-atlas-theme') return false;
  } catch {}
  return true;
};
// Pages that read nothing from cities they are not about, so they need not wait for the rest of
// the words (loadMore): the ones people send each other, and those that show other cities by name
// and photo only. Before adding one, hold the words back (tests/speed.test.mjs) and use the page.
const LIGHT_PAGES = [
  'city',
  't',
  'compare',
  'journey',
  'join',
  'welcome',
  'signin',
  'story',
  'map',
  '', // home
  'trip',
  'now',
  'my-trips',
  'calendar',
  'choose',
  'budget',
  'duel',
  'whereto',
  'kinds',
  'note',
  'open',
  'guide',
  'saved',
];
// The light pages that need no places but those of their own cities either, so a first visit opens
// them before loadPlaces is done (keep in step with placesFirst in src/first-look.js).
const PLACELESS_PAGES = ['', 'city', 't', 'join', 'welcome', 'signin', 'note', 'open'];
const placesDue = () =>
  !placesDone &&
  (!PLACELESS_PAGES.includes(location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]) ||
    // Trips with friends name places anywhere, and so may what was just saved or brought over.
    bkSignedIn() ||
    ![...S.saved, ...S.visited].every(validPlace));
const lightPage = () => {
  const [page, id] = location.hash.replace(/^#\/?/, '').split(/[/?]/);
  // A long trip's cities together are no lighter than everything.
  if (page === 'saved' && savedCities().length > 10) return false;
  if (S.trip.length > 10 && !(OWN_PAGES.includes(page) && bkSignedIn())) return false;
  return (LIGHT_PAGES.includes(page) || OWN_PAGES.includes(page)) && (page !== 'compare' || !!id);
};
// With a trip on this phone, parts of a page follow that trip's own cities, so they come first.
// Not on the signed-in pages: nothing on those reads the trip.
const tripDue = () => {
  const page = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  if (moreDone || (OWN_PAGES.includes(page) && bkSignedIn())) return [];
  return [...tripCities(), ...(page === 'saved' ? savedCities() : [])].filter(
    (id) => validCity(id) && !cityReady(id),
  );
};
// The cities the Saved page writes about: those of what you kept, or of the places it starts you with.
const savedCities = () => {
  const kept = [...S.saved.map((id) => P[id]), ...S.shops.map((id) => SHOPS[id])].filter(Boolean);
  return [...new Set((kept.length ? kept : starterPlaces(4)).map((x) => x.cityId))];
};
function route() {
  const jump = tabJump;
  tabJump = false;
  const tapped = performance.now() - tapAt < 1000;
  tapAt = -Infinity;
  rememberScroll();
  closeModal();
  storyLeave();
  socLeave();
  wsLeave();
  logLeave();
  tripLogLeave();
  plLeave();
  huLeave();
  if (tripMap) {
    tripMap.remove();
    tripMap = null;
  }
  if (chooseMap) {
    chooseMap.remove();
    chooseMap = null;
  }
  document.title = 'Tandem Roads — Your world, ready to explore';
  if (map) {
    if (!parkMap()) map.remove();
    map = null;
    streetLayer = null;
    labelLayer = null;
    markerLayer = null;
    routeLayer = null;
  }
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query] = raw.split('?'),
    parts = path.split('/'),
    params = new URLSearchParams(query || '');
  // Switching Sights, Food or Shopping on the same city keeps your place: the page stays where
  // it was, or, if you had scrolled into the list, the new list starts just under the tabs.
  const keep = parts[0] === 'city' && routePath === path ? cityTabsSpot() : null,
    // Going back to a page you came through (Back, or its own back link) also keeps your place.
    back = !tapped && path !== routePath && path === routeTrail.at(-2);
  if (path !== routePath) {
    prevRoutePath = routePath;
    if (back) routeTrail.pop();
    else {
      if (!routeTrail.length) routeTrail.push(routePath);
      routeTrail.push(path);
      if (routeTrail.length > 30) routeTrail.shift();
    }
  }
  // A page that first waits for its code comes through here twice: it is still a move the second
  // time, once there is a heading to read out.
  const moved = routedOnce && (path !== routePath || movingTo === path);
  movingTo = null;
  routedOnce = true;
  routePath = path;
  // At once: a smooth scroll up can be stopped partway by the page being drawn or by a hand still
  // on the trackpad.
  // What the page itself drew for this link before the app came (src/first-look.js).
  const first = $('#app > .first-look'),
    look = first?.dataset.at === location.hash && first;
  if (!keep && !look) window.scrollTo({ top: 0, behavior: 'instant' });
  // A page about a city or a few needs only the app's code and those cities' own details, which
  // are asked for together; everything else for every other city follows once it is drawn.
  const bare = !parts[0] && deviceBare(),
    due = lightPage() ? tripDue() : [];
  if (!moreDone && lightPage() && !bare && (!pageCodeDone() || due.length || placesDue())) {
    const at = location.hash;
    if (moved) movingTo = path;
    if (['city', 'map'].includes(parts[0]) && validCity(parts[1]))
      loadCity(parts[1]).catch(() => {});
    if (parts[0] === 'city') skylineLoad();
    if (!look) $('#app').innerHTML = loadingPage();
    // A trip city that will not come: the words of every city hold its own too.
    // What taps use is asked for as this page's own code lands, while the page is still being drawn.
    const code = loadPageCode();
    code.then(() => townDone && loadCode()).catch(() => {});
    Promise.all([code, placesDue() && loadPlaces(), ...due.map(loadCity)])
      .catch(() => loadMore())
      // Home leads with your next trip and the Trip tab lists them all, those with friends too.
      .then(() => ['', 'trip', 'my-trips'].includes(parts[0]) && tpFirst())
      .then(
        () => location.hash === at && route(),
        () => location.hash === at && ($('#app').innerHTML = loadFailed()),
      );
    return;
  }
  // On a device never used before, home draws at once, before the rest of the code. With trips,
  // saves or a sign-in to show it waits for that code, like the pages above. Any other page waits for the words
  // of every city too (loadMore in 01-core.js), and shows its loading shape for that moment.
  if (!moreDone && !lightPage() && !bare) {
    const at = location.hash;
    if (moved) movingTo = path;
    $('#app').innerHTML = loadingPage();
    loadMore().then(
      () => location.hash === at && route(),
      () => location.hash === at && ($('#app').innerHTML = loadFailed()),
    );
    return;
  }
  // A waiting plan comes to the front on its first day (src/aside.js).
  if (townDone && !params.get('plan')) asDue();
  if (parts[0] === 'city') {
    const tab = params.get('tab') || 'places';
    if (tab === 'places' || tab === 'food') {
      cityFilter = tab === 'food' ? 'restaurants' : 'see';
      experienceFilter = 'all';
      foodHalal = 'all';
      foodVeg = 'all';
      placeQuery = '';
    }
    renderCity(parts[1], tab);
    agSeen('city', parts[1], tab);
    const jumped = cityJump;
    cityJump = false;
    if (jumped && !keep) {
      const now = cityTabsSpot();
      if (now) window.scrollTo({ top: now.top, behavior: 'instant' });
    }
    if (keep) {
      const now = cityTabsSpot();
      window.scrollTo({
        top: now && (keep.y > keep.top || jumped) ? now.top : keep.y,
        behavior: 'instant',
      });
    }
  } else if (parts[0] === 'map') renderMap(parts[1] || '');
  else if (parts[0] === 'trip') renderTrip();
  else if (parts[0] === 'now') renderBigView();
  else if (parts[0] === 'plan') renderGroupPlan(parts[1] || '');
  else if (parts[0] === 'calendar') renderCalendar(parts[1] || '', params);
  else if (parts[0] === 'journey') renderJourney(parts[1] || 'hajj', params);
  else if (parts[0] === 'saved') renderSaved();
  else if (parts[0] === 'guide') renderGuide();
  else if (parts[0] === 'budget') renderBudget();
  else if (parts[0] === 'choose') renderChoose(params);
  else if (parts[0] === 'country') renderCountry(parts[1] || '', params);
  else if (parts[0] === 'weekend') renderWeekend(params);
  else if (parts[0] === 'whereto') renderWhereTo();
  else if (parts[0] === 'kinds') renderKinds(parts[1] || '');
  else if (parts[0] === 'note') renderNote(parts[1] || '');
  else if (parts[0] === 'open') renderOpen(parts[1] || '');
  else if (parts[0] === 'compare') renderCompare(parts[1] || '');
  else if (parts[0] === 'duel') renderDuel();
  else if (parts[0] === 'feel') renderFeel(parts[1] || '', params);
  else if (parts[0] === 't' && parts[1]) renderShared(parts[1]);
  else if (parts[0] === 'my-trips') return renderMyTrips();
  else if (parts[0] === 'log') renderTripLog(parts[1] || '', params);
  else if (parts[0] === 'story' && TL_STORY_ID.test(parts[1] || ''))
    renderMyStory(TL_STORY_ID.exec(parts[1])[1] || '');
  else if (parts[0] === 'story' && TG_STORY.test(parts[1] || ''))
    renderTripStory(TG_STORY.exec(parts[1])[1]);
  else if (parts[0] === 'story' && parts[2] === 'log') renderLog(parts[1] || '', parts[3] || '');
  else if (parts[0] === 'story') renderStory(parts[1] || '');
  else if (parts[0] === 'feed') renderFeed();
  else if (parts[0] === 'me') renderProfile(socMe());
  else if (parts[0] === 'passport') renderPassport(parts[1] || '', params);
  else if (parts[0] === 'people') renderProfile(parts[1] || '');
  else if (parts[0] === 'account') renderAccount();
  else if (parts[0] === 'signin') renderSignIn(params);
  else if (parts[0] === 'join') renderJoin(parts[1] || '', params);
  else if (parts[0] === 'welcome') renderWelcome();
  else renderExplore();
  // Pages that set no tab (a story that isn't there, sign-in...) would otherwise keep the trip
  // bar of the page before.
  updateMiniCart();
  if (!keep) restoreScroll(path, jump || back);
  pageSettled(moved, !parts[0]);
  loadMoreSoon();
}

// Screen readers (VoiceOver, TalkBack): a new page says its name. The tab title follows the
// page's heading, and after you go somewhere the heading takes focus without scrolling, so the
// reader starts at the top of the new page instead of somewhere in the old one.
let routedOnce = false,
  movingTo = null;
function pageSettled(moved, home, tries = 12) {
  const at = location.hash;
  requestAnimationFrame(() => {
    const h = $('#app h1');
    // A page still fetching its details (a city on a slow line) draws its heading a moment later.
    if (!h || $('#app .skel-page')) {
      if (tries > 0)
        setTimeout(() => location.hash === at && pageSettled(moved, home, tries - 1), 150);
      return;
    }
    const name = h.textContent.replace(/\s+/g, ' ').trim();
    if (name && !home && !S.hush.on && document.title.startsWith('Tandem Roads —'))
      document.title = `${name} · Tandem Roads`;
    if (!moved || $('.modal-backdrop')) return;
    const a = document.activeElement;
    // Typing somewhere already (a search box on the new page): leave it there.
    if (a && a !== document.body && a.matches('input, textarea, select')) return;
    if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    h.focus({ preventScroll: true });
  });
}
