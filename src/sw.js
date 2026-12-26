// Tandem Roads offline helper (service worker). It lets the app open with no signal, which a
// trip in Japan will have plenty of: in the metro, on a mountain, on a plane.
//   - the page shell and the app's code are kept when they first arrive (named by version)
//   - city details and photos are kept the first time they load, so a city you looked at once
//     opens again offline; the log page fetches your trip's cities ahead of time
//   - pages are asked of the network first, so a new version arrives as soon as there is signal;
//     after three seconds of silence the kept page opens instead
//   - when a trip is set, the page asks for its cities and their photos to be kept ahead of time
//     (src/offline.js); those photos live on Wikimedia Commons, so they get a cache of their own
// Map tiles are never kept or fetched ahead: OpenStreetMap's tile policy forbids offline copies.
// With no signal the maps fall back to the app's own outline, names and pins.
const VERSION = '__VERSION__';
const CORE = __CORE__;
const SHELL = 'tr-shell-' + VERSION;
const KEEP = 'tr-files';
const PHOTOS = 'tr-photos';
const COMMONS = 'upload.wikimedia.org';

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('tr-shell-') && k !== SHELL) await caches.delete(k);
      // Older versions of the app code are never asked for again.
      const keep = await caches.open(KEEP);
      for (const r of await keep.keys())
        if (
          /\/((app|data|places|sky|keepsake|leaflet|late|town|city|trip|act|own|tap)\.[0-9a-f]+\.js|(world|more|marks)\.[0-9a-f]+\.json|patterns\/[0-9a-f]+\/[^/]+\.svg)$/.test(
            r.url,
          )
        )
          await keep.delete(r);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request,
    url = new URL(r.url);
  if (r.method !== 'GET') return;
  if (url.hostname === COMMONS) {
    e.respondWith(photo(r, url));
    return;
  }
  if (url.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    e.respondWith(page(r));
    return;
  }
  e.respondWith(
    (async () => {
      const hit = await caches.match(r, { ignoreSearch: true });
      if (hit) return hit;
      let res;
      try {
        res = await fetch(r);
      } catch (e) {
        // Handed over as it is, never kept under the name that was asked for.
        const kept = await standIn(url);
        if (kept) return kept;
        throw e;
      }
      if (
        res.ok &&
        /\/(city|images|fonts|patterns)\/|\.(js|json|webp|jpe?g|png|svg|webmanifest|woff2)$/.test(
          url.pathname,
        )
      )
        keepFile(await caches.open(KEEP), r.url, res.clone()).catch(() => {});
      return res;
    })(),
  );
});

// A city's details and a country's pattern carry their version in the name, so an update of the app
// asks for new ones. This is what two versions of the same file share.
const sameFile = (u) =>
  new URL(u).pathname
    .replace(/(\/city\/[^/]+)\.[0-9a-f]+\.json$/, '$1')
    .replace(/(\/patterns)\/[0-9a-f]+\//, '$1/');
const versioned = (u) =>
  /\/(city\/[^/]+\.[0-9a-f]+\.json|patterns\/[0-9a-f]+\/[^/]+)$/.test(new URL(u).pathname);
// Kept, and only then its earlier version let go.
async function keepFile(cache, url, res) {
  await cache.put(url, res);
  if (!versioned(url)) return;
  for (const k of await cache.keys())
    if (k.url !== url && versioned(k.url) && sameFile(k.url) === sameFile(url))
      await cache.delete(k);
}
// With no signal, what does as well as the file asked for: for a card's small copy of a photo
// (images/photos/s/) the full one kept for the trip, and for a trip's city the details kept before
// the app was last updated.
async function standIn(url) {
  const full = url.pathname.replace('/images/photos/s/', '/images/photos/');
  if (full !== url.pathname) return caches.match(full);
  if (!versioned(url.href)) return null;
  const keep = await caches.open(KEEP);
  for (const k of await keep.keys())
    if (versioned(k.url) && sameFile(k.url) === sameFile(url.href)) return keep.match(k);
  return null;
}

// The page: the newest one when the network answers, else the kept one. One bar of signal in a
// station can leave a request hanging for a minute, so after a few seconds the kept one opens.
const PATIENCE = 3000;
async function page(r) {
  const net = fetch(r).catch(() => null),
    first = await Promise.race([net, new Promise((ok) => setTimeout(ok, PATIENCE))]);
  // The small pages links go by (/trip/japan/, /join/): with no signal, straight on to the app. The
  // part after the # comes along by itself.
  const home = self.registration.scope;
  if (!first && !['', 'index.html'].includes(r.url.split(/[?#]/)[0].slice(home.length)))
    return Response.redirect(home);
  return (
    first ||
    (await caches.match('index.html', { cacheName: SHELL })) ||
    (await net) ||
    Response.error()
  );
}

// A trip photo: the kept copy if there is one, else the network; with no signal, the same photo
// kept at another width does (an image asks for the width that suits the screen).
async function photo(r, url) {
  const pics = await caches.open(PHOTOS),
    hit = await pics.match(r.url);
  if (hit) return hit;
  try {
    return await fetch(r);
  } catch {
    const file = url.pathname.match(/\/thumb\/(.+)\/\d+px-[^/]+$/)?.[1];
    if (file)
      for (const k of await pics.keys())
        if (k.url.includes('/thumb/' + file + '/'))
          return (await pics.match(k)) || Response.error();
    return Response.error();
  }
}

// The page asks for a trip to be kept: its city files (this site) and its photos (Commons).
// A few at a time, skipping what is kept already. Photos of an earlier trip are let go.
self.addEventListener('message', (e) => {
  const m = e.data,
    port = e.ports[0];
  if (m?.type !== 'keep-trip') return;
  e.waitUntil(
    keepTrip(m).then(
      (r) => port?.postMessage(r),
      () => port?.postMessage({ ok: false }),
    ),
  );
});
async function keepTrip({ files = [], photos = [] }) {
  const keep = await caches.open(KEEP),
    pics = await caches.open(PHOTOS),
    abs = (u) => new URL(u, self.registration.scope).href;
  const one = async (url, cache, cors) => {
    if (await cache.match(url, { ignoreSearch: !cors })) return true;
    try {
      const res = await fetch(url, cors ? { mode: 'cors', credentials: 'omit' } : undefined);
      if (!res.ok) return false;
      await (cors ? cache.put(url, res) : keepFile(cache, url, res));
      return true;
    } catch {
      return false;
    }
  };
  const pool = async (list, cache, cors) => {
    let n = 0,
      i = 0;
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        while (i < list.length) if (await one(list[i++], cache, cors)) n++;
      }),
    );
    return n;
  };
  const fileUrls = files.map(abs),
    photoUrls = photos.map(abs),
    kept = await pool(fileUrls, keep, false),
    shown = await pool(photoUrls, pics, true);
  const want = new Set(photoUrls);
  for (const k of await pics.keys()) if (!want.has(k.url)) await pics.delete(k);
  return { ok: true, files: kept, of: fileUrls.length, photos: shown, ofPhotos: photoUrls.length };
}
