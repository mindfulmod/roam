'use strict';
const CITIES = DATA.cities,
  C = Object.fromEntries(CITIES.map((c) => [c.id, c]));
// The hosted build sends the cities first and their places in a file of their own (DATA.placesFile,
// scripts/build.mjs). A device with anything kept on it gets both before the app starts. On a first
// visit the app starts without the places (placesDone is false): each city's own come with its
// details (mergeCity), and all of them soon after the first page (loadPlaces). PLACES is the
// whole list in city order, or empty until then.
let placesDone = !DATA.placesFile || !!DATA.places;
const PLACES = [],
  P = {},
  SHOPS = Object.fromEntries(
    CITIES.flatMap((c) => (c.shopping?.spots || []).map((x) => [x.id, { ...x, cityId: c.id }])),
  );
// The hosted build keeps each city's long text (practical notes, why-go reasons, sources and
// extra photos) in its own file, fetched the first time that city or one of its places opens.
// The merged fields land on the same objects (C, P, the city's items), so code that runs after
// a load sees one complete city. The single-file build has no DATA.detail: everything is inline.
const DETAIL = DATA.detail || {},
  GALLERY_N = DATA.galleryN || {},
  cityLoads = {};
function addPlaces(c, items) {
  for (const p of items) P[p.id] = { ...p, cityId: c.id, cityName: c.name, currency: c.currency };
}
function allPlaces() {
  for (const c of CITIES) {
    c.items ??= [];
    const items = DATA.places?.i[c.id];
    // A city already opened keeps its own, with the details that came along.
    if (items && !c.items.length) c.items.push(...items);
    if (!P[c.items[0]?.id]) addPlaces(c, c.items);
    for (const p of c.items) PLACES.push(P[p.id]);
  }
}
if (placesDone) allPlaces();
else for (const c of CITIES) c.items = [];
const cityReady = (id) => pageCodeDone() && (!DETAIL[id] || cityLoads[id]?.done === true);
function mergeCity(id, d) {
  const c = C[id];
  if (d.b && !c.items.length) {
    c.items.push(...d.b.i);
    addPlaces(c, d.b.i);
    addPhotos(d.b.p);
    for (const [pid, list] of Object.entries(d.b.g)) GALLERY[pid] = list.map(galleryEntry);
  }
  const own = Object.fromEntries(c.items.map((x) => [x.id, x]));
  Object.assign(c, d.c);
  for (const [pid, x] of Object.entries(d.i || {}))
    for (const t of [own[pid], P[pid]]) {
      if (!t) continue;
      const { signals, ...rest } = x;
      Object.assign(t, rest);
      if (signals) t.signals = signals;
    }
  for (const [gid, list] of Object.entries(d.g || {})) GALLERY[gid] = list.map(galleryEntry);
  for (const [pid, x] of Object.entries(d.p || {})) if (PHOTO[pid]) Object.assign(PHOTO[pid], x);
  // Its own share of the words in DATA.moreFile, for when that has not come yet.
  if (!moreDone && d.w) mergeWords(d.w, [c]);
}
function loadCity(id) {
  if (cityReady(id)) return Promise.resolve();
  let job = cityLoads[id];
  if (!job || job.failed) {
    job = cityLoads[id] = { done: false };
    const detail = DETAIL[id]
      ? fetch(DETAIL[id]).then((r) => {
          appGone(r);
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
      : null;
    job.p = Promise.all([detail, loadPageCode()]).then(
      ([d]) => {
        if (d && !job.done) mergeCity(id, d);
        job.done = true;
      },
      (e) => {
        job.failed = true;
        throw e;
      },
    );
  }
  return job.p;
}
// The hosted build sends the words the home page never shows (place summaries, dishes, diet
// notes, areas, local names, links between cities, photo descriptions) in a second file, fetched
// as soon as the app starts (scripts/build.mjs, DATA.moreFile), with the map library and the
// rest of the app's code beside it.
// The words land on the same objects. Most pages wait for both (route() in 10-router.js). A page
// about a city or two waits only for the code: each city's details bring its own words along, so a
// link a friend sends opens long before the words of all the others are here.
let moreDone = !DATA.moreFile,
  codeDone = moreDone,
  moreJob = null,
  wordsCame;
const wordsHere = new Promise((r) => (wordsCame = r));
if (moreDone) wordsCame();
// The rest of the code comes as a few scripts (scripts/app-files.mjs): what most pages share
// (coreDone), what home, cities and trips share (townDone), what only a city or only the trip page is
// drawn with, and what those use after a tap: with all of them here, codeDone. Then your own
// pages (ownDone), and sheets only a tap opens and a few rarer pages (tapDone).
let coreDone = moreDone,
  townDone = moreDone,
  cityCodeDone = moreDone,
  tripCodeDone = moreDone,
  ownDone = moreDone,
  tapDone = moreDone;
const codeJobs = {};
function codeJob(name, done, ...parts) {
  if (!codeJobs[name] || codeJobs[name].failed) {
    const job = (codeJobs[name] = {});
    job.p = Promise.all(parts.map((f) => f())).then(done, (e) => {
      job.failed = true;
      throw e;
    });
  }
  return codeJobs[name].p;
}
// Asked for together, and run in the order they were asked for, whichever comes first: the other
// ones may use the shared one as they start.
const loadCore = () =>
  coreDone
    ? Promise.resolve()
    : codeJob(
        'core',
        () => {
          coreDone = true;
          // The header's counts, sign-in face and Trip link use code that has just arrived.
          updateCounts();
        },
        () => scriptLoad(LATE_FILE, true),
      );
const loadTown = () =>
  townDone
    ? Promise.resolve()
    : codeJob(
        'town',
        () => {
          townDone = true;
        },
        loadCore,
        () => scriptLoad(TOWN_FILE, true),
      );
const loadCityCode = () =>
  cityCodeDone
    ? Promise.resolve()
    : codeJob(
        'city',
        () => {
          cityCodeDone = true;
        },
        loadTown,
        () => scriptLoad(CITY_FILE, true),
      );
const loadTripCode = () =>
  tripCodeDone
    ? Promise.resolve()
    : codeJob(
        'trip',
        () => {
          tripCodeDone = true;
        },
        loadTown,
        () => scriptLoad(TRIP_FILE, true),
      );
// All of it but your own pages and the last script: what any tap may use.
const loadCode = () =>
  codeDone
    ? Promise.resolve()
    : codeJob(
        'code',
        () => {
          codeDone = true;
        },
        loadCityCode,
        loadTripCode,
        () => scriptLoad(ACT_FILE, true),
      );
const loadOwn = () =>
  ownDone
    ? Promise.resolve()
    : codeJob(
        'own',
        () => {
          ownDone = true;
        },
        loadCore,
        () => scriptLoad(OWN_FILE, true),
      );
const loadTap = () =>
  tapDone
    ? Promise.resolve()
    : codeJob(
        'tap',
        () => {
          tapDone = true;
        },
        loadCore,
        () => scriptLoad(TAP_FILE, true),
      );
// A tap on something in the last script: at once when it is here, else as soon as it is.
const withTap = (run) =>
  tapDone
    ? run()
    : void loadTap()
        .then(run)
        .catch(() => loadToast());
// Feed, profiles, stories and signing in draw without the code of cities and trips. Signed in, the
// first four hold only what friends wrote and place names; signed out, the sample carries its own words.
const OWN_PAGES = ['feed', 'me', 'people', 'account', 'passport'];
const onPage = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
const ownPage = () => [...OWN_PAGES, 'story', 'join', 'welcome', 'signin'].includes(onPage());
// Of the light pages, those whose own code is in the last script (they use the town's too).
const TAP_PAGES = [
  'guide',
  'choose',
  'budget',
  'duel',
  'whereto',
  'note',
  'open',
  'calendar',
  'compare',
  'now',
  'weekend',
  'kinds',
  'journey',
];
// The calendar shows friends' trips and the passport's tiles as well, from your own pages' script,
// where the saved places are too.
const ownDue = () => ownPage() || ['calendar', 'saved'].includes(onPage());
// Pages whose maps are small, or further down: they draw before the map library is here, and the
// maps follow (withMap).
const LATE_MAP_PAGES = [
  '',
  'city',
  'trip',
  't',
  'feed',
  'passport',
  'join',
  'welcome',
  'signin',
  'budget',
  'guide',
  'saved',
  'note',
  'open',
];
// Drawn with less than all of the town's code (scripts/code-place.mjs reads the same three kinds
// from the drawing itself). Any other page waits for all of it.
const TOWN_PAGES = ['', 'map', 't'];
const drawCodeDone = () =>
  TOWN_PAGES.includes(onPage())
    ? townDone
    : onPage() === 'city'
      ? cityCodeDone
      : onPage() === 'trip'
        ? tripCodeDone
        : codeDone;
const loadDrawCode = () =>
  TOWN_PAGES.includes(onPage())
    ? loadTown()
    : onPage() === 'city'
      ? loadCityCode()
      : onPage() === 'trip'
        ? loadTripCode()
        : loadCode();
const pageCodeDone = () =>
  (mapHere() || LATE_MAP_PAGES.includes(onPage())) &&
  (ownDone || !ownDue()) &&
  (ownPage() || (drawCodeDone() && (tapDone || !TAP_PAGES.includes(onPage()))));
const loadPageCode = () =>
  Promise.all([
    ownPage() ? null : loadDrawCode(),
    ownDue() ? loadOwn() : null,
    TAP_PAGES.includes(onPage()) ? loadTap() : null,
    LATE_MAP_PAGES.includes(onPage()) ? null : leafletLoad(),
  ]);
// A tap may use code no page is drawn with, so one made in the moment before that is here waits
// for it, and then happens. Plain links go at once (the page they open waits for what it needs), and so do
// boxes and folds, which the browser works by itself.
// What your own pages do by themselves (loves, votes, editing a profile) goes at once too.
const OWN_TAP = /^(soc|story|acct|vw|fc|ed|close)-/;
// The taps people make first answer as soon as the page is drawn. scripts/code-place.mjs reads this
// list and sends what they use along with every page's code, so any action listened for by its name
// (a === 'save') can be added; node scripts/sizes.mjs tells what that costs.
const FIRST_TAPS = [
  'save',
  'trip-toggle',
  'trip-out',
  'place',
  'place-step',
  'place-view',
  'place-filters',
  'place-art',
  'place-photo',
  'clear-place-filters',
  'clear-place-search',
  'city',
  'city-tab',
  'city-filter',
  'city-photos',
  'hero-more',
  'gal-open',
  'gal-step',
  'gal-go',
  'gal-thumb',
  'trip-tab',
  'days',
  'move',
  'month',
  'region',
  'grid-more',
  'browse-sort',
  'browse-scroll',
  'home-mood',
  'nh-city',
  'map-kind',
  'map-focus',
  'map-reset',
  'map-list',
  'map-place',
  'map-card-close',
  'map-card-step',
  'map-city-open',
  'map-fold-all',
  'tiles',
  'locate',
  'theme',
  'share',
  'retry',
  'skip-main',
  'close-modal',
  'modal-down',
];
const heldTaps = new Map();
for (const type of ['click', 'submit', 'change'])
  window.addEventListener(
    type,
    (e) => {
      if (!coreDone || codeDone || !(e.target instanceof Element)) return;
      const t = e.target,
        action = t.closest('[data-action]')?.dataset.action;
      if (action && ownPage() && OWN_TAP.test(action)) return;
      if (type === 'click' && townDone && FIRST_TAPS.includes(action)) return;
      // Turning a page of the passport needs nothing more.
      if (t.closest('[data-psp]')) return;
      if (
        type === 'click' &&
        !action &&
        t.closest('a[href], summary, label, input, select, textarea')
      )
        return;
      e.stopImmediatePropagation();
      if (type !== 'change') e.preventDefault();
      const first = !heldTaps.size;
      // It opens a sheet of the last script: asked for beside the rest, not after it.
      if (t.closest(TAP_OPENS)) loadTap().catch(() => {});
      heldTaps.set(type, () => {
        if (type === 'click') {
          const on = t.closest('[data-action]');
          return (t.isConnected ? t : on && tapAgain(on))?.dispatchEvent(
            new MouseEvent('click', e),
          );
        }
        if (!t.isConnected) return;
        if (type === 'submit') t.requestSubmit(e.submitter);
        else t.dispatchEvent(new Event('change', { bubbles: true }));
      });
      if (first)
        loadCode()
          .then(null, () => {})
          .then(() => {
            const taps = [...heldTaps.values()];
            heldTaps.clear();
            if (codeDone) taps.forEach((tap) => tap());
            else loadToast();
          });
    },
    true,
  );
// What opens something in the last script, by its action: a tap made before that script is here waits
// for it, and then happens.
const TAP_OPENS = [
  'dl-open', // flight late, bag lost
  'pb-paper',
  'print',
  'menu',
  'ca-open',
  'cl-hand',
  'cf-open', // paste a booking
  'wr-shut',
  'wx-open',
  'say',
  'say-show',
  'say-here',
  'say-here-play',
  'food',
  'fd-edit',
  'pk-open', // what to pack
  'su-edit', // what is put aside
  'rs-open',
  'md-open',
  'pt-add',
  'pt-word', // a word, a place or a photo on a trip you took
  'pt-place',
  'pt-photo-off',
  'fc-open',
  'fl-open', // the airport, step by step
  'by-open', // with a baby
  'bz-open', // work hours
  'sw-open', // who skis, which days
  'fw-open', // a day at a theme park
  'wg-open', // the wedding
  'wg-fix',
  'dy-open', // stops and times
  'dy-idea',
  'nn-open', // what now?
  'cz-open', // the cruise
  'vn-open', // the camper van
  'vn-fix',
  'cz-fix',
  'cz-late', // missed the ship
  'gk-open', // what you tell the group
  'ge-money', // even up
  'ge-meet', // meet again
  'trip-pick', // the quick list of a stop's places
  'qp-back',
  'qt-open', // a surprise
  'qt-find',
  'chg-open', // change the trip
  'chg-did', // a booking on an old day, settled
  'chg-drop',
  'chg-keep',
  'chg-read',
  'chg-delete',
  'cg-open', // the days you are there
  'sl-open', // sleep well
  'uv-open', // sun, air, pollen, northern lights
  'aq-open',
  'po-open',
  'ln-open',
  'mu-open', // how you all meet on the first day, and part on the last
]
  .map((a) => `[data-action="${a}"]`)
  .join();
// Its part of the page was drawn again while the tap waited: the same button, as it is now.
const tapAgain = (b) => {
  const key = (x) => JSON.stringify({ ...x.dataset });
  return $$(`[data-action="${b.dataset.action}"]`).find((x) => key(x) === key(b));
};
window.addEventListener(
  'click',
  (e) => {
    const b = coreDone && !tapDone && e.target.closest?.(TAP_OPENS);
    if (!b) return;
    e.stopImmediatePropagation();
    withTap(() => (b.isConnected ? b : tapAgain(b))?.click());
  },
  true,
);
// The rest of the words, once the page someone came for is drawn and nothing more is due for it.
function loadMoreSoon() {
  // First what a tap on this page may use: it was drawn before that came.
  if (townDone && !codeDone) loadCode().catch(() => {});
  if (moreDone || moreJob) return;
  Promise.allSettled(Object.values(cityLoads).map((j) => j.p)).then(() =>
    setTimeout(() => loadMore().catch(() => {}), 300),
  );
}
// Every city's places. What was read from the cities alone is worked out again.
let placesJob = null;
function loadPlaces() {
  if (placesDone) return Promise.resolve();
  return (placesJob ??= scriptLoad(DATA.placesFile).then(
    () => {
      allPlaces();
      addPhotos(DATA.places.p, DATA.places.f);
      for (const [id, list] of Object.entries(DATA.places.g)) GALLERY[id] = list.map(galleryEntry);
      placesDone = true;
      // Kept ids that could not be checked before (cleanState).
      Object.assign(S, cleanState(S));
      searchIndex = null;
      forgiveWords.clear();
      nearTopFill();
      typedAgain();
    },
    (e) => {
      placesJob = null;
      throw e;
    },
  ));
}
function loadMore() {
  if (moreDone) return Promise.resolve();
  if (!moreJob || moreJob.failed) {
    const job = (moreJob = {});
    // A page drawn already lets the places go ahead of the rest: they are what its search needs,
    // then the code its links need, then the words.
    // Any page that needs the code sooner asks for it itself (loadCode).
    const places =
        townDone && !codeDone
          ? loadCode()
              .catch(() => {})
              .then(loadPlaces)
          : loadPlaces(),
      drawn = lightPage(),
      rest = () => Promise.all([loadCode(), loadOwn(), loadTap()]),
      code = drawn ? places.catch(() => {}).then(rest) : rest(),
      maps = drawn ? code.then(leafletLoad) : leafletLoad();
    job.p = Promise.all([
      // High priority: every page but home waits on these, so they go ahead of the home photos.
      (drawn ? code : Promise.resolve())
        .then(() => fetch(DATA.moreFile, { priority: 'high' }))
        .then((r) => (appGone(r).ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))),
      places,
      code,
      maps,
    ]).then(
      ([m]) => {
        mergeMore(m);
        worldReady();
      },
      (e) => {
        job.failed = true;
        throw e;
      },
    );
  }
  return moreJob.p;
}
// A script file of the hosted build, added once (again after a failure). The single file has
// everything inline, so its names are '' and there is nothing to fetch.
const scriptJobs = {};
function scriptLoad(src, inTurn = false) {
  if (!src) return Promise.resolve();
  return (scriptJobs[src] ??= new Promise((done, fail) => {
    const s = document.createElement('script');
    s.fetchPriority = 'high';
    // Added by code, a script runs as soon as it is here unless told to keep its turn.
    s.async = !inTurn;
    s.src = src;
    s.onload = done;
    s.onerror = async () => {
      s.remove();
      delete scriptJobs[src];
      // An error here does not say which kind it was, so ask.
      if (navigator.onLine !== false) await fetch(src, { method: 'HEAD' }).then(appGone, () => {});
      fail(new Error(src + ' did not load'));
    };
    document.head.append(s);
  }));
}
// The map library (LEAFLET_FILE) and the feature code the home page does not use (LATE_FILE,
// see scripts/app-files.mjs) are files of their own in the hosted build.
const mapHere = () => typeof L !== 'undefined' && LaneDots !== null;
const leafletLoad = () =>
  mapHere() ? Promise.resolve() : scriptLoad(LEAFLET_FILE).then(leafletSetup);
// Draws a map now, or as soon as the library is here; without it the page simply has no map.
const withMap = (draw) => (mapHere() ? draw() : void leafletLoad().then(draw, () => {}));
function mergeWords(m, cities) {
  const own = {};
  for (const c of cities) for (const x of c.items) own[x.id] = x;
  for (const [id, x] of Object.entries(m.c || {})) if (C[id]) Object.assign(C[id], x);
  for (const [id, x] of Object.entries(m.i || {}))
    for (const t of [own[id], P[id]]) if (t) Object.assign(t, x);
  for (const [id, x] of Object.entries(m.p || {})) if (PHOTO[id]) Object.assign(PHOTO[id], x);
  // Shopping notes and spot details, in the same order as the ids and names kept up front.
  for (const [id, { spots = [], ...x }] of Object.entries(m.s || {})) {
    const g = C[id]?.shopping;
    if (!g) continue;
    Object.assign(g, x);
    spots.forEach((d, i) => {
      const s = g.spots[i];
      if (!s) return;
      Object.assign(s, d);
      if (SHOPS[s.id]) Object.assign(SHOPS[s.id], d);
    });
  }
  Object.assign(GALLERY_N, m.g || {});
}
function mergeMore(m) {
  if (moreDone) return;
  mergeWords(m, CITIES);
  moreDone = true;
  wordsCame();
  // Search reads the new words too: build its list again, and redo what is already typed.
  searchIndex = null;
  forgiveWords.clear();
  typedAgain();
}
// Places or words have arrived: whatever is already typed looks again.
function typedAgain() {
  // The names people use for a city ("المدينة المنورة") come with the words: read them again.
  cityCalls = null;
  // A map already being searched looks through the new words too.
  if (map && (mapQuery || mapDiet !== 'all')) renderMapPins(false);
  // Adding a city, typed by its own name ("Roma"): look again.
  const adding = $('#choose-city-search, #cl-q');
  if (adding?.value) adding.dispatchEvent(new Event('input', { bubbles: true }));
  const q = $('#browse-search')?.value;
  if (q && document.activeElement?.id === 'browse-search') renderSuggest(q);
}
// Typed at home while a city is still on its way: look again once its own places are here, not only
// when everyone's are.
function typedEarly() {
  const due = Object.values(cityLoads).filter((j) => !j.done);
  if (placesDone || !due.length) return;
  Promise.allSettled(due.map((j) => j.p)).then(() => {
    if (placesDone || !townDone) return;
    searchIndex = null;
    typedAgain();
  });
}
const loadCities = (ids) => Promise.all([...new Set(ids)].filter(validCity).map(loadCity));
// Runs `then` at once when the cities are here (returns true). Otherwise fetches them, shows
// `wait` meanwhile, and runs `then` once they arrive if the person is still on the same screen.
function withCities(ids, then, wait) {
  const miss = [...new Set(ids)].filter((id) => validCity(id) && !cityReady(id));
  if (!miss.length) return true;
  const at = location.hash;
  wait?.();
  loadCities(miss).then(
    () => location.hash === at && then(),
    () => {
      if (location.hash !== at) return;
      if (/^#\/(trip|now)\b/.test(at) && portsSkip()) return then();
      if (wait) $('#app').innerHTML = loadFailed();
      else loadToast('That city’s details didn’t load. Check your connection and try again.');
    },
  );
  return false;
}
// While a city's details download, show the shape of the page (grey blocks with a road rolling by) rather
// than an empty screen, so it feels like it is arriving, not stuck. Screen readers hear "Loading".
const skel = (cls) => `<div class="skel ${cls}"></div>`;
const skelCards = (n = 3) =>
  `<div class="skel-cards">${Array.from({ length: n }, () => `<div class="skel-card">${skel('skel-photo')}${skel('skel-line w70')}${skel('skel-line w40')}</div>`).join('')}</div>`;
// Still waiting after a few seconds: the two riders come by, with a word, on the picture's shape (so
// nothing moves down). Counted from the first shape shown, not from each new one.
let slowAt = 0,
  slowTimer = 0;
const SLOW_MS = 4000;
function slowLook() {
  const page = $('#app .skel-page');
  if (!page) return void (slowAt = 0);
  if (page.querySelector('.still-note')) return;
  (page.querySelector('.skel-hero, .skel-photo') || page).insertAdjacentHTML(
    'beforeend',
    `<div class="skel-slow" role="status">${stillNote('ride', 'Still on its way')}</div>`,
  );
}
function slowSoon() {
  const now = Date.now();
  // A new wait, unless the last one is still on screen.
  if (!slowAt || !$('#app .skel-page')) slowAt = now;
  clearTimeout(slowTimer);
  slowTimer = setTimeout(slowLook, Math.max(0, slowAt + SLOW_MS - now));
}
const loadingPage = (head = '') => (
  slowSoon(),
  `<div class="wrap skel-page" aria-busy="true"><span class="sr-only">Loading</span>${head || skel('skel-hero')}${skel('skel-line skel-title w50')}${skelCards()}${skel('skel-line w90')}${skel('skel-line w70')}</div>`
);
// The app was updated while this page stood open (a phone keeps it for days), and what it asks for
// is no longer there. Opening the page again brings the new version. Once a minute at most, so a
// site that is half way through an update can't go round in circles.
let appOld = false;
// A file's name carries its version, so "not there" can only mean that.
const appGone = (r) => ((appOld ||= r.status === 404), r);
function appRenew(asked = false) {
  if (!appOld || unsaved.size || (!asked && navigator.onLine === false)) return false;
  try {
    const last = Number(sessionStorage.getItem('tr-renewed'));
    if (!asked && Date.now() - last < 6e4) return false;
    sessionStorage.setItem('tr-renewed', String(Date.now()));
  } catch {
    if (!asked) return false;
  }
  location.reload();
  return true;
}
// The same, for something tapped on a page that stays: never by itself.
const loadToast = (t = 'That did not load. Check your connection and try again.') =>
  appOld
    ? toast('There is a newer version of the app.', { label: 'Open it', run: () => appRenew(true) })
    : toast(t);
const loadFailed = () => {
  if (appRenew()) return loadingPage();
  const off = navigator.onLine === false;
  if (appOld && !off)
    return stillPage(
      'ride',
      'There is a newer version.',
      'Open it to go on. Your trips stay as they are.',
      '<button class="btn" data-action="retry">Open it</button>',
      'h2',
    );
  return stillPage(
    off ? 'quiet' : 'flat',
    off ? 'No signal here.' : 'This page didn’t load.',
    off ? 'It opens by itself when you are back online.' : 'Check your connection, then try again.',
    '<button class="btn" data-action="retry">Try again</button>',
    'h2',
  );
};
// The world outline under every map (countries, from Natural Earth) is its own file in the hosted
// build. It is fetched once the rest of the app has arrived (loadMore), or by the first map,
// so it never competes with the first screen or the files every other page waits on. A map
// drawn before it arrives gets the outline a moment later.
let WORLD = DATA.world || null,
  worldJob = null;
const worldWait = [];
const worldReady = () =>
  WORLD
    ? Promise.resolve()
    : (worldJob ??= fetch(DATA.worldFile)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
        .then((w) => {
          WORLD = w;
          for (const f of worldWait.splice(0)) f(w);
        })
        .catch(() => {
          worldJob = null;
        }));
// Every outline on screen, with the function that says how it is painted, so a change of theme can
// paint all of them again and not only the main map's.
const outlinesLive = new Map();
function worldOutline(opts) {
  const layer = L.geoJSON(WORLD, opts);
  layer.on('add', () => outlinesLive.set(layer, opts.restyle || outlineStyle));
  layer.on('remove', () => outlinesLive.delete(layer));
  if (!WORLD) {
    worldWait.push((w) => layer.addData(w));
    worldReady();
  }
  return layer;
}
const PHOTO = DATA.photos,
  CHECKED = '4 November 2026';
// A Commons photo kept as "hash/file" (see scripts/build.mjs) at one of Wikimedia's standard widths.
const commonsThumb = (cm, w) =>
  `https://upload.wikimedia.org/wikipedia/commons/thumb/${cm[0]}/${cm}/${w}px-${cm.slice(cm.indexOf('/') + 1)}`;
// Focus points come packed in DATA.photoF (see scripts/build.mjs): four base-36 digits a photo.
function addPhotos(list, focus) {
  let at = 0;
  for (const [id, p] of Object.entries(list)) {
    const f = focus?.slice(at, (at += 4));
    // Here already: a city opened first, or a picture kept up front.
    if (PHOTO[id] && list !== PHOTO) continue;
    if (f && f[0] !== '.') p.f = [parseInt(f.slice(0, 2), 36), parseInt(f.slice(2), 36)];
    if (p.cm) p.data = commonsThumb(p.cm, 960);
    if (!p.alt && P[id]) p.alt = `${P[id].name}, ${P[id].cityName}`;
    PHOTO[id] = p;
  }
}
addPhotos(PHOTO, DATA.photoF);
if (DATA.places) addPhotos(DATA.places.p, DATA.places.f);
// The small version for a thumbnail strip.
const photoThumb = (id) => (PHOTO[id]?.cm ? commonsThumb(PHOTO[id].cm, 250) : PHOTO[id]?.data);
const validCity = (id) => typeof id === 'string' && Object.hasOwn(C, id),
  validPlace = (id) => typeof id === 'string' && Object.hasOwn(P, id),
  // Before the places are here an id can't be checked, so it is kept for now rather than lost;
  // loadPlaces cleans the state again.
  keepPlace = (id) =>
    validPlace(id) ||
    (!placesDone && typeof id === 'string' && /^[a-z0-9-]{3,120}$/.test(id) && !validCity(id));
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T12:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
// Scrolls glide unless the device asks for less motion.
const smoothly = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

// Big text and zoom (src/bigtext.css). A phone's large-text setting makes every letter bigger,
// and zooming in makes the page narrower; either way fewer letters fit across. `--ts` is how much
// bigger text is than the page asked for; html.tight / html.tighter mark a screen that fits
// fewer than about 340 / 240 page pixels of normal text across, so rows stack instead of
// squeezing words into slivers. html.big marks text scaled 1.3 times or more.
function fitText() {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:16px;line-height:1';
  probe.textContent = 'x';
  document.body.append(probe);
  const ts = Math.max(1, parseFloat(getComputedStyle(probe).fontSize) / 16 || 1);
  probe.remove();
  const room = innerWidth / ts,
    h = document.documentElement;
  h.style.setProperty('--ts', ts.toFixed(2));
  h.classList.toggle('big', ts >= 1.3);
  h.classList.toggle('tight', room < 340);
  h.classList.toggle('tighter', room < 240);
}
// Runs once the screen has shown what just changed. A tap answers at once (a lit button, an open
// sheet) and its heavier drawing follows, so nothing feels stuck on a slower phone.
const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn));
if (document.body) fitText();
else document.addEventListener('DOMContentLoaded', fitText);
addEventListener('resize', fitText);
addEventListener('pageshow', fitText);

// A photo inside a link or button that has its own words is decoration to a screen reader:
// "Street food", not "Delicious tacos al pastor with pineapple… Street food". The photo's
// words stay wherever it stands alone (galleries, the photo viewer, a picture-only link).
function quietPhotos(root) {
  for (const img of root.querySelectorAll?.(
    'a img[alt]:not([alt=""]), button img[alt]:not([alt=""])',
  ) || []) {
    const box = img.closest('a, button');
    if (box && !box.hasAttribute('aria-label') && box.textContent.trim()) img.alt = '';
  }
}
let quietSoon = false;
new MutationObserver(() => {
  if (quietSoon) return;
  quietSoon = true;
  requestAnimationFrame(() => {
    quietSoon = false;
    quietPhotos(document.body);
  });
}).observe(document.documentElement, { childList: true, subtree: true });
const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s));
// A sideways row of chips rests with the picked one in view and the one before it whole beside it,
// so the pick reads as one of a row and nothing is left half hidden. `first` is the row's first
// choice, when something else (the story's Play) stays put at the start.
function rowPickIntoView(chip, first = chip?.parentElement.firstElementChild) {
  if (!chip || !first) return;
  const row = chip.parentElement,
    lead = chip === first ? chip : chip.previousElementSibling,
    most = row.scrollWidth - row.clientWidth;
  let left = lead.offsetLeft - first.offsetLeft;
  // A short row cannot scroll that far: rest on the last choice it can start with, unless that
  // would put the pick past the end.
  if (left > most) {
    const starts = [...row.children].map((c) => c.offsetLeft - first.offsetLeft),
      fits = Math.max(0, ...starts.filter((x) => x <= most)),
      end = chip.offsetLeft + chip.offsetWidth - row.offsetLeft;
    left = end - fits <= row.clientWidth ? fits : most;
  }
  row.scrollLeft = left;
}
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
// A city or place's name in its own language, shown under the English one so it can be
// matched to a sign or shown to a driver (`local`, from scripts/refresh-identity.mjs).
const localName = (x, cls = '') =>
  x?.local
    ? `<p class="local-name ${cls}"${x.local.lang ? ` lang="${esc(x.local.lang)}"` : ''}>${esc(x.local.name)}</p>`
    : '';
// The offline world outline, painted in the current theme's land and border colours.
function outlineStyle() {
  return {
    color: themeColor('--map-border', '#bbccc1'),
    weight: 1,
    fillColor: themeColor('--map-land', '#eef0df'),
    fillOpacity: 1,
  };
}
function repaintMapTheme() {
  for (const [layer, restyle] of outlinesLive) {
    // Kept on the layer too: the countries may still be on their way.
    layer.options.style = restyle();
    layer.setStyle(layer.options.style);
  }
  // Street tiles are recoloured as they load (08-map.js), so a new theme asks for them again.
  for (const l of streetLive) l.redraw();
  if (map) {
    dotInk = null;
    for (const id in mapMarkers) if (mapMarkers[id].setStyle) markPin(id, 'selected', saved(id));
  }
}
const defaultState = () => ({
  saved: [],
  shops: [],
  moods: [],
  trip: [],
  days: {},
  visited: [],
  notes: {},
  startDate: '',
  // Older trips put on by hand (pasttrips.js): { id, cities, from, to, rough, places, word, photos }.
  past: [],
  // The trip with friends this plan is for, once one is started from it (trips.js).
  with: '',
  pace: 'balanced',
  people: 1,
  // Kids along (src/kids.js): '' none, 'baby' under 2, 'small' 2 to 5, 'big' 6 to 12, 'teen' 13 to 17. Lighter days
  // for them. A baby is not one of `people`: no seat, no bed of its own.
  kids: '',
  // Older parents or slower walkers along (src/gentle.js): two things a day and a rest.
  gentle: false,
  // Someone uses a wheelchair (src/chair.js): days keep to step-free ways in.
  chair: false,
  // Here for work (src/busy.js): hours by date, none yet = weekdays 9 to 5, and what work pays for.
  work: { on: false, days: {}, pays: [] },
  // Here to ski (src/ski.js): how many ski for the first time, how many don't, and the ski days of a
  // city (day numbers) once changed by hand.
  ski: { on: false, first: 0, none: 0, days: {} },
  // A wedding on the trip (src/bigday.js): a date that never moves with the trip's.
  wed: { on: false },
  cruise: { on: false },
  // A camper van (src/van.js).
  van: { on: false },
  // A surprise for someone (src/app/09-hush.js): who for, and what is kept with it while put away.
  hush: { on: false },
  lodging: {},
  extra: {},
  street: true,
  checklist: [],
  stays: {},
  // On hold or called off, and bookings still on old days (src/changed.js).
  hold: '',
  loose: {},
  // Which long walks and pilgrimages this plan is for (wkOn in src/journey.js).
  walks: [],
  // Moves made by night instead of by day (nightRide in 06-trip.js): 'bangkok>chiang-mai'.
  nights: [],
  // The city the trip ends in again, for the flight home (tripBack): the first one's id, or ''.
  back: '',
  // Cities where you rent a car though the app would not assume one (src/winter.js).
  wheels: [],
  // Days set by hand or shared with the group (src/dayplan.js): city -> n -> [[place, 'HH:MM']].
  agreed: {},
  // Small things spotted (src/spots.js): spot id -> the day it was found.
  spots: {},
  budget: defaultBudget(),
  saveup: defaultSaveup(),
  // Other plans, waiting while this one is open (src/aside.js): { id, ...a plan's fields }.
  aside: [],
  // What this version of the app does not know: kept as it came (00-keep.js).
  old: {},
});
// The longest stay in one city; the database takes the same (docs/data-model.md).
const DAYS_MAX = 60;
const PAST_ROUGH = ['year', 'month', 'spring', 'summer', 'autumn', 'winter'];
const STATE_KEY = 'roam-atlas-v1';
let S = defaultState(),
  storageOK = true,
  stateRaw = null, // the text this tab last read or wrote, to tell when another tab has written
  stateBad = false; // there was a plan, but its text could not be read
try {
  stateRaw = localStorage.getItem(STATE_KEY);
} catch (e) {
  storageOK = false;
}
const stateOpen = stateRaw; // as it was when the app opened, for the earlier copies (src/keep.js)
// What belongs to one plan and goes with it when another takes its place, with what a new plan starts
// from. Fields kept by city go along for its own cities only.
const PLAN_FIELDS = {
    trip: [],
    days: {},
    startDate: '',
    with: '',
    // Waiting or called off, with the first day it had, and bookings still on old days (src/changed.js).
    hold: '',
    loose: {},
    // The last stop that is fixed, on a trip of months left open after it (src/longtrip.js); '' for all.
    firm: '',
    checklist: [],
    stays: {},
    nights: [],
    walks: [],
    back: '',
    wheels: [],
    agreed: {},
    lodging: {},
    extra: {},
    people: 1,
    pace: 'balanced',
    kids: '',
    gentle: false,
    chair: false,
    work: { on: false, days: {}, pays: [] },
    ski: { on: false, first: 0, none: 0, days: {} },
    wed: { on: false },
    cruise: { on: false },
    van: { on: false },
    hush: { on: false },
    saveup: defaultSaveup(),
  },
  BY_CITY = ['days', 'stays', 'agreed', 'lodging', 'extra'],
  ASIDE_MAX = 12;
try {
  if (stateRaw) S = cleanState(JSON.parse(stateRaw));
} catch (e) {
  stateBad = true;
  keepBad(STATE_KEY, stateRaw);
}
function cleanState(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return defaultState();
  s = stateWithOld(s);
  const d = defaultState();
  d.old = stateOld(s, d);
  d.saved = [...new Set(Array.isArray(s.saved) ? s.saved : [])].filter(keepPlace).slice(0, 1e4);
  d.shops = [...new Set(Array.isArray(s.shops) ? s.shops : [])].filter((id) =>
    Object.hasOwn(SHOPS, id),
  );
  d.moods = (Array.isArray(s.moods) ? s.moods : [])
    .filter((m) => ['food', 'nature', 'history', 'beach', 'bigcity', 'quiet'].includes(m))
    .slice(0, 2);
  d.trip = [...new Set(Array.isArray(s.trip) ? s.trip : [])]
    .filter(validCity)
    .slice(0, CITIES.length);
  d.visited = [...new Set(Array.isArray(s.visited) ? s.visited : [])].filter(keepPlace);
  for (const id of CITIES.map((c) => c.id)) {
    if (Number.isFinite(Number(s.days?.[id])))
      d.days[id] = Math.min(DAYS_MAX, Math.max(1, Math.round(Number(s.days[id]))));
    if (Number.isFinite(Number(s.lodging?.[id])))
      d.lodging[id] = Math.min(1e8, Math.max(0, Number(s.lodging[id])));
    if (Number.isFinite(Number(s.extra?.[id])))
      d.extra[id] = Math.min(1e9, Math.max(0, Number(s.extra[id])));
  }
  for (const id of Object.keys(s.notes || {})) {
    if ((validCity(id) || keepPlace(id)) && typeof s.notes[id] === 'string')
      d.notes[id] = s.notes[id].slice(0, NOTE_MAX);
  }
  for (const id of CITIES.map((c) => c.id)) {
    const stay = normalStay(s.stays?.[id]);
    if (stay) d.stays[id] = stay;
  }
  d.agreed = cleanAgreed(s.agreed, d.trip);
  // Ids are not checked against the list: it comes with each city's details.
  d.spots = Object.fromEntries(
    Object.entries(s.spots && typeof s.spots === 'object' ? s.spots : {})
      .filter(([id, day]) => /^[a-z][a-z0-9-]{2,59}$/.test(id) && validDate(day))
      .slice(0, 2000),
  );
  d.startDate = validDate(s.startDate) ? s.startDate : '';
  d.with =
    typeof s.with === 'string' && /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s.with)
      ? s.with
      : '';
  d.past = (Array.isArray(s.past) ? s.past : [])
    .filter((p) => validDate(p?.from) && validDate(p.to) && p.from <= p.to)
    .map((p) => ({
      id: /^[a-z0-9]{1,20}$/.test(p.id) ? p.id : p.from.replace(/-/g, ''),
      cities: [...new Set(Array.isArray(p.cities) ? p.cities : [])].filter(validCity).slice(0, 40),
      from: p.from,
      to: p.to,
      // What was put on later (pasttrips.js): how much of the time is known, the places loved, a
      // word, and photos in this phone's own store.
      rough: PAST_ROUGH.includes(p.rough) ? p.rough : '',
      places: [...new Set(Array.isArray(p.places) ? p.places : [])].filter(validPlace).slice(0, 12),
      word: typeof p.word === 'string' && /^[A-Z][a-z]{2,11}$/.test(p.word) ? p.word : '',
      photos: [...new Set(Array.isArray(p.photos) ? p.photos : [])]
        .filter((x) => /^u[a-z0-9]{6,30}$/.test(x))
        .slice(0, 6),
    }))
    .filter((p, i, l) => p.cities.length && l.findIndex((x) => x.id === p.id) === i)
    .slice(-200);
  d.pace = ['relaxed', 'balanced', 'full'].includes(s.pace) ? s.pace : 'balanced';
  d.people = Math.min(20, Math.max(1, Math.round(Number(s.people) || 1)));
  d.kids = ['baby', 'small', 'big', 'teen'].includes(s.kids) ? s.kids : '';
  d.gentle = s.gentle === true;
  d.chair = s.chair === true;
  d.work = cleanWork(s.work);
  d.ski = cleanSki(s.ski);
  d.wed = cleanWed(s.wed);
  // Checked in full by src/cruise.js, as soon as it is here.
  d.cruise = cleanCruise(s.cruise) || (s.cruise?.on === true ? s.cruise : { on: false });
  d.van = cleanVan(s.van);
  // null on a plan from before this was kept: the walk's own notes say then.
  d.walks = Array.isArray(s.walks)
    ? s.walks.filter((x) => /^[a-z][a-z0-9]{1,11}$/.test(x)).slice(0, 12)
    : d.trip.length
      ? null
      : [];
  d.hush = cleanHush(s.hush);
  d.back = d.trip.includes(s.back) ? s.back : '';
  d.firm = d.trip.includes(s.firm) ? s.firm : '';
  d.hold =
    d.trip.length && !d.startDate && /^(hold|off):(\d{4}-\d\d-\d\d)?$/.test(s.hold || '')
      ? s.hold
      : '';
  d.loose = cleanLoose(s.loose);
  d.nights = [...new Set(Array.isArray(s.nights) ? s.nights : [])]
    .filter((k) => typeof k === 'string' && /^[a-z0-9-]+>[a-z0-9-]+$/.test(k))
    .slice(0, 60);
  d.wheels = [...new Set(Array.isArray(s.wheels) ? s.wheels : [])].filter(validCity).slice(0, 60);
  d.street = s.street !== false;
  d.budget = cleanBudget(s.budget);
  d.saveup = cleanSaveup(s.saveup);
  d.aside = cleanAside(s.aside);
  d.checklist = Array.isArray(s.checklist)
    ? s.checklist.filter((x) => typeof x === 'string' && x.length < 80).slice(0, 120)
    : [];
  return d;
}
// Island trips that fly home from where they began: after the last stop a move back to the first city
// and the day you fly from there. The way back takes two days more. `backOf` is the city's id, or ''.
const backOf = (p) => (p.trip.length > 1 && p.back === p.trip[0] ? p.back : '');
const tripBack = () => C[backOf(S)] || null;
// Where the way home starts.
const tripEnd = () => tripBack() || C[S.trip.at(-1)];
function planOf(s) {
  const out = {};
  for (const k of Object.keys(PLAN_FIELDS))
    out[k] = BY_CITY.includes(k)
      ? Object.fromEntries(s.trip.filter((id) => s[k][id]).map((id) => [id, s[k][id]]))
      : Array.isArray(s[k])
        ? [...s[k]]
        : s[k];
  return out;
}
// An empty plan in the place of `s`: who travels and how carries over, since it is mostly the same
// people; what was kept for its cities leaves with it.
function planEmpty(s) {
  const out = {
    trip: [],
    startDate: '',
    with: '',
    checklist: [],
    nights: [],
    walks: [],
    back: '',
    firm: '',
    hold: '',
    loose: {},
    wheels: s.wheels.filter((id) => !s.trip.includes(id)),
    work: { on: false, days: {}, pays: [] },
    ski: { on: false, first: 0, none: 0, days: {} },
    wed: { on: false },
    cruise: { on: false },
    van: { on: false },
    hush: { on: false },
    saveup: defaultSaveup(),
  };
  for (const k of BY_CITY)
    out[k] = Object.fromEntries(Object.entries(s[k]).filter(([id]) => !s.trip.includes(id)));
  return out;
}
// A plan takes the place of an empty one.
function planTake({ id, lost, ...plan }) {
  Object.assign(S, plan);
  for (const k of BY_CITY) if (k !== 'agreed') S[k] = { ...S[k], ...plan[k] };
  // Cities this version does not know wait with the rest of what it does not know.
  if (lost?.length) S.old = { ...S.old, trip: [...(S.old.trip || []), ...lost] };
}
// A waiting plan is cleaned as the open one is. Cities this version does not know are kept by name.
function cleanAside(list) {
  return (Array.isArray(list) ? list : [])
    .filter((p) => /^p[a-z0-9]{4,20}$/.test(p?.id) && Array.isArray(p.trip))
    .map((p) => {
      const ids = [...new Set([...p.trip, ...(Array.isArray(p.lost) ? p.lost : [])])],
        lost = ids.filter((id) => !validCity(id) && /^[a-z0-9][a-z0-9-]{1,99}$/.test(id)),
        mine = Object.fromEntries(Object.keys(PLAN_FIELDS).map((k) => [k, p[k]]));
      return {
        id: p.id,
        ...planOf(cleanState({ ...mine, trip: ids })),
        ...(lost.length ? { lost } : {}),
      };
    })
    .filter((p, i, l) => (p.trip.length || p.lost) && l.findIndex((x) => x.id === p.id) === i)
    .slice(-ASIDE_MAX);
}
// Bookings that are still for the old days: { key: [day, its part in the trip, nights] }.
function cleanLoose(l) {
  return Object.fromEntries(
    Object.entries(l && typeof l === 'object' && !Array.isArray(l) ? l : {})
      .filter(
        ([k, v]) =>
          /^[a-z0-9-]{2,60}$/.test(k) &&
          Array.isArray(v) &&
          validDate(v[0]) &&
          /^(out|home|leg|stay|city):[a-z0-9>~:-]{1,170}$/.test(v[1]),
      )
      .slice(0, 100)
      .map(([k, v]) => [k, [v[0], v[1], Math.max(0, Math.round(Number(v[2])) || 0)]]),
  );
}
// Work hours by date, "HH:MM" from and to; nothing past midnight.
function cleanWork(w) {
  const time = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
    days = Object.entries(w?.days && typeof w.days === 'object' ? w.days : {}).filter(
      ([d, h]) => validDate(d) && Array.isArray(h) && time(h[0]) && time(h[1]) && h[0] < h[1],
    );
  return {
    on: w?.on === true,
    days: Object.fromEntries(days.slice(0, 120).map(([d, h]) => [d, [h[0], h[1]]])),
    pays: ['travel', 'stay'].filter((k) => Array.isArray(w?.pays) && w.pays.includes(k)),
  };
}
// Who skis, and on which days of a city's stay.
function cleanSki(k) {
  const n = (v) => Math.min(20, Math.max(0, Math.round(Number(v) || 0))),
    days = Object.entries(k?.days && typeof k.days === 'object' ? k.days : {}).filter(
      ([id, l]) => validCity(id) && Array.isArray(l),
    );
  return {
    on: k?.on === true,
    first: n(k?.first),
    none: n(k?.none),
    days: Object.fromEntries(
      days
        .slice(0, 20)
        .map(([id, l]) => [
          id,
          [...new Set(l)]
            .filter((x) => Number.isInteger(x) && x > 0 && x <= DAYS_MAX)
            .sort((a, b) => a - b),
        ]),
    ),
  };
}
// A camper van: the first and the last night in a bed or not.
// (A function, as the others: the plan is cleaned before the lines below it have run.)
function cleanVan(v) {
  return v?.on === true ? { on: true, bed: v.bed !== false, last: v.last === true } : { on: false };
}
// The wedding: its name, day and hours, the way back, and where it is.
function cleanWed(w) {
  if (w?.on !== true) return { on: false };
  const time = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : '');
  return {
    on: true,
    name: typeof w.name === 'string' ? w.name.trim().slice(0, 60) : '',
    day: validDate(w.day) ? w.day : '',
    at: time(w.at),
    to: time(w.to),
    eve: time(w.eve),
    next: time(w.next),
    ride: ['bus', 'taxi', 'own', 'sleep'].includes(w.ride) ? w.ride : '',
    spot: normalStay(w.spot),
  };
}
// The trip's cities, and those a ship on it calls at: what a page about the trip needs loaded.
const portCities = () =>
  (S.cruise.on && Array.isArray(S.cruise.ports) ? S.cruise.ports : [])
    .map((x) => x?.go || COSTS.ports?.[x?.p]?.c[0] || COSTS.ports?.[x?.p]?.like)
    .filter(validCity);
// A port's city that didn't load (no signal at sea) never keeps the trip itself shut: it is left out
// until there is signal again.
const portsLost = new Set();
const tripCities = () => [...S.trip, ...portCities().filter((id) => !portsLost.has(id))];
function portsSkip() {
  if (!S.trip.filter(validCity).every(cityReady)) return false;
  const lost = portCities().filter((id) => !cityReady(id) && !portsLost.has(id));
  lost.forEach((id) => portsLost.add(id));
  return lost.length > 0;
}
window.addEventListener('online', () => portsLost.clear());
// The surprise: who it is for and from, whose passport, what goes in the note, and what was saved
// for it while it is put away.
function cleanHush(h) {
  if (h?.on !== true) return { on: false };
  const name = (t) => (typeof t === 'string' ? t.trim().slice(0, 30) : ''),
    ids = (l, ok) => [...new Set(Array.isArray(l) ? l : [])].filter(ok).slice(0, 2000);
  return {
    on: true,
    who: name(h.who),
    from: name(h.from),
    pass: h.pass === 'other' ? 'other' : '',
    skip: ids(h.skip, (k) => /^[a-z]{2,12}$/.test(k)).slice(0, 40),
    told: ids(h.told, (k) => /^[a-z]{2,12}$/.test(k)).slice(0, 20),
    kept: {
      saved: ids(h.kept?.saved, keepPlace),
      shops: ids(h.kept?.shops, (id) => Object.hasOwn(SHOPS, id)),
    },
    // The next day to tell them something by: the way back shows a dot when it is near.
    due: validDate(h.due) ? h.due : '',
    was: /^p[a-z0-9]{4,20}$/.test(h.was) ? h.was : '',
  };
}
// Only this trip's cities, real places and real times; a place is on one day of its city, but for
// the skiing of a ski week.
function cleanAgreed(a, trip) {
  const out = {};
  for (const city of trip) {
    const days = a?.[city],
      seen = new Set();
    if (!days || typeof days !== 'object') continue;
    for (let n = 1; n <= 60; n++) {
      if (!Array.isArray(days[n])) continue;
      (out[city] ??= {})[n] = days[n]
        .filter(
          (x) =>
            Array.isArray(x) &&
            keepPlace(x[0]) &&
            (!seen.has(x[0]) || x[0] === COSTS.ski?.[city]?.p) &&
            seen.add(x[0]),
        )
        .slice(0, 20)
        .map((x) => [x[0], /^([01]\d|2[0-3]):[0-5]\d$/.test(x[1]) ? x[1] : '']);
    }
  }
  return out;
}
// One value as it was last saved, or ''.
function stateWas(k) {
  try {
    return JSON.parse(stateRaw || '{}')[k] || '';
  } catch {
    return '';
  }
}
function persist() {
  stateTake();
  if (typeof czSync === 'function') czSync();
  chMoved(stateRaw);
  if (typeof lmDated === 'function') lmDated(stateWas('startDate'));
  const text = JSON.stringify(S);
  if (keepWrite(STATE_KEY, text)) stateRaw = text;
  updateCounts();
  plPhoneChanged();
  // Work days follow the trip's dates, and so does what you told the group of them (src/tells.js).
  if (S.work.on) gkKeep('work');
  offSoon();
}
let browseQuery = '',
  browseRegion = 'All',
  cityFilter = 'see',
  placeSort = 'popularity',
  map = null,
  markerLayer = null,
  streetLayer = null,
  routeLayer = null,
  mapMarkers = {},
  mapCity = '',
  mapKind = 'all',
  mapQuery = '',
  mapDiet = 'all',
  modalFocus = null,
  toastTimer = null;
// One formatter, made once: toLocaleString builds a new one on every call, which added up to
// ~50 ms on a slow phone for a city page full of prices.
const NUM_FMT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
// The same for every other Intl formatter: each one made is a few ms on a slow phone, and the
// Practical tab, Today and Ready to go format dozens of prices and dates. Kept by kind + options.
const INTL_FMTS = new Map();
function intlFmt(kind, locale, opts) {
  const k = kind + locale + JSON.stringify(opts);
  let f = INTL_FMTS.get(k);
  if (!f) INTL_FMTS.set(k, (f = new Intl[kind](locale, opts)));
  return f;
}
// Safari writes "Sat, 10 Jul" where others write "Sat 10 Jul": one way everywhere.
const dayPlain = (t) => t.replace(/^([A-Z][a-z]+),/, '$1');
// A date in British order ("12 Jun 2027") as toLocaleDateString('en-GB') gives it, on a kept formatter.
function dateGB(d, opts) {
  return isNaN(d) ? 'Invalid Date' : dayPlain(intlFmt('DateTimeFormat', 'en-GB', opts).format(d));
}
function num(n) {
  return NUM_FMT.format(Number(n));
}
function money(n, c) {
  return `${c} ${num(n)}`;
}
function priceLabel(p) {
  // Most notes are the editors' stock line ("Planning estimate ... what is included"); only a note
  // of its own says the place comes with a park or site ticket.
  // Dinner at a safari camp is not free: it comes with the bed.
  if (p.price[1] === 0 && p.kind === 'eat')
    return /^Included with/.test(p.priceNote || '') ? 'Part of your stay or tour' : 'Free';
  if (p.price[1] === 0)
    return !/^(Planning|Per-person)/.test(p.priceNote || '') &&
      /pass|admission|included|ticket/i.test(p.priceNote || '')
      ? 'Covered by entry / pass'
      : 'Free';
  return range(p.price, p.currency);
}
// How long a place takes, on a tag: "2 h", "45 min".
const hoursTag = (h) => (h < 1 ? `${Math.round(h * 60)} min` : `${h} h`);
// Prices the way tags show them there ("¥2,100–3,000", "€15"), like the Money card, not "JPY 2,100".
const PRICE_FMT = {};
function priceFmt(n, cur) {
  let f = PRICE_FMT[cur];
  if (f === undefined) {
    try {
      const make = (display) =>
        new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: cur,
          currencyDisplay: display,
          maximumFractionDigits: 0,
        });
      // CFP francs read "XPF" on price tags there; Intl's own sign is "CFPF".
      f = make(cur === 'XPF' ? 'code' : 'narrowSymbol');
      // A bare "$" away from the US could be anyone's dollar: say "MX$", "A$" instead.
      if (cur !== 'USD' && f.format(1).startsWith('$')) f = make('symbol');
    } catch (e) {
      f = null;
    }
    PRICE_FMT[cur] = f;
  }
  return f ? f.format(n) : money(n, cur);
}
function range(r, cur) {
  // Eight-digit amounts (Iranian rials) read as "IRR 61M–130M", like the Money card.
  const f =
    priceFmt(r[1], cur).length > 12 && typeof mnShort === 'function'
      ? (n) => mnShort(n, cur)
      : (n) => priceFmt(n, cur);
  const a = f(r[0]);
  return r[0] === r[1] ? a : `${a}–${f(r[1]).replace(/^[^\d]+/, '')}`;
}
// Commons photos come in three widths, so the browser can pick one that fits the spot: a small
// card on a phone no longer pulls the 960px file. Lazy photos let the browser measure the spot
// itself ("auto"); others go by the guess after it, which the watcher below swaps for the
// measured width in browsers without "auto" (Safari). `small` marks narrow cards and thumbnails
// (Top 5, home picks, feed pairs, log thumbnails).
function photoSrc(p, lazy, small) {
  // Narrow cards take about two pixels per screen dot even on sharper phone screens, plenty
  // for a card a third of the screen wide.
  // Place cards ('tile') are two to a row on phones: the 500px copy is sharp there even on 3x
  // screens, and decodes in a quarter of the time of the 960px one while the list scrolls.
  const sizes =
    small === 'tile'
      ? '(max-width: 600px) 40vw, (max-width: 760px) 100vw, 480px'
      : small
        ? '(max-width: 760px) 40vw, 240px'
        : (lazy ? 'auto, ' : '') + '(max-width: 760px) 100vw, 480px';
  // The app's own photos: cards and tiles may take the 480 px copy (p.s, the deploy makes it);
  // covers and sheets keep the full photo.
  if (!p.cm)
    return p.s && (lazy || small)
      ? `src="${p.data}" srcset="${p.data.replace('images/photos/', 'images/photos/s/')} 480w, ${p.data} ${p.s}w" sizes="${sizes}"`
      : `src="${p.data}"`;
  return `src="${p.data}" srcset="${commonsThumb(p.cm, 330)} 330w, ${commonsThumb(p.cm, 500)} 500w, ${p.data} 960w" sizes="${sizes}"`;
}
// Safari and other browsers without sizes="auto" take the guess after it, a full screen width,
// so on a phone a 76 px thumbnail asked for the 960 px photo. Before the browser fetches a lazy
// photo, give it the width it was actually laid out at ("auto, 76px"); browsers with "auto"
// ignore the fallback. Photos inside closed folds measure 0 and keep the guess.
// The width is read by a ResizeObserver, which the browser runs right after its own layout and
// before it decides which lazy photos to fetch: asking for it straight away (getBoundingClientRect
// as the page was put in) made the browser lay the whole new page out an extra time, 25-65 ms on
// the trip page on a mid phone.
(() => {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  const set = (i, w) => {
    if (w >= 1) i.sizes = `auto, ${Math.ceil(w)}px`;
  };
  const ro =
    typeof ResizeObserver !== 'undefined' &&
    new ResizeObserver((list) => {
      for (const e of list) {
        ro.unobserve(e.target);
        set(e.target, e.borderBoxSize?.[0]?.inlineSize ?? e.target.getBoundingClientRect().width);
      }
    });
  const fit = (imgs) => {
    if (ro) return imgs.forEach((i) => ro.observe(i));
    const w = imgs.map((i) => i.getBoundingClientRect().width);
    imgs.forEach((i, k) => set(i, w[k]));
  };
  const sel = 'img[loading="lazy"][sizes^="auto, ("]';
  new MutationObserver((list) => {
    const imgs = [];
    for (const m of list)
      for (const n of m.addedNodes)
        if (n.nodeType === 1) n.matches(sel) ? imgs.push(n) : imgs.push(...n.querySelectorAll(sel));
    if (imgs.length) fit(imgs);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
// A photo's own soft colour while it loads (img.photo in src/styles.css; deeper in dark mode), and its focus point (data/photo-look.json), so a crop
// keeps the subject.
function photoStyle(p) {
  const st = [];
  if (/^#[0-9a-f]{6}$/.test(p.tone || '')) st.push(`--tone:${p.tone}`);
  if (Array.isArray(p.f)) st.push(`object-position:${p.f[0]}% ${p.f[1]}%`);
  return st.length ? ` style="${st.join(';')}"` : '';
}
function photoTag(id, cls = '', lazy = true, small = false) {
  const p = PHOTO[id];
  if (p)
    return `<img ${photoSrc(p, lazy, small)} alt="${esc(p.alt || p.title)}" class="photo${cls ? ' ' + cls : ''}"${P[id] || (!placesDone && !C[id]) ? ` data-pa="${esc(id)}"` : ''} ${lazy ? 'loading="lazy"' : ''} decoding="async"${photoStyle(p)}>`;
  // A place with no free photo gets a drawing in the app's own style (02-placeart.js), never a
  // borrowed image and never an empty box.
  const x = P[id];
  return x ? placeArt(x, cls) : '';
}
// MICHELIN Guide recognition is an inspector award for cooking, kept apart from popularity.
const FOOD_FILTERS = ['restaurants', 'eat', 'michelin'];
function michelinShort(p) {
  const m = p.michelin;
  if (!m) return '';
  return m.stars ? `${m.stars} MICHELIN Star${m.stars > 1 ? 's' : ''}` : 'Bib Gourmand';
}
function michelinPill(p) {
  const m = p.michelin;
  if (!m) return '';
  // Plain words in our own style: no star symbols or guide colours, so it never looks like Michelin's mark.
  return `<span class="michelin-pill" title="${esc(m.label)} · MICHELIN Guide">${esc(michelinShort(p))}</span>`;
}
const MICHELIN_MEANING = {
  3: 'exceptional cuisine, worth a special journey',
  2: 'excellent cooking, worth a detour',
  1: 'high-quality cooking',
  0: 'good quality, good value cooking',
};
function michelinRow(p) {
  const m = p.michelin;
  if (!m) return '';
  return `<div class="recognition"><div class="signal-head"><strong>MICHELIN Guide</strong>${michelinPill(p)}</div><p>${esc(m.label)}: ${esc(MICHELIN_MEANING[m.stars] || '')}. Awarded by the guide’s anonymous inspectors for the cooking. It is a quality award, not a popularity count, so it is shown alongside the rank rather than mixed into it.</p><small>${external(m.url, 'See it in the MICHELIN Guide ↗')}${m.checked ? ' · checked ' + esc(m.checked) : ''}</small><small class="michelin-note">Tandem Roads is not affiliated with or endorsed by Michelin.</small></div>`;
}
