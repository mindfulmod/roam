// What a link shows before the app arrives. On a slow phone the app takes several seconds the
// first time; the city (or the trip) a friend sent shows its name and photo in the first one.
// Runs in the page's head (hosted build only, scripts/build.mjs) and asks for a small file per
// city, look/<city>.json. The app draws the real page over it (route() in app/10-router.js).
// On its own: nothing from the app exists yet. Words go in as text, never as HTML.
//
// It also decides whether every city's places come before the app (placesFirst). They must when
// anything is kept on this device, which may name any of them, and for a page that shows places
// from all over. On a first visit to the pages below the app starts without them (loadPlaces in
// app/01-core.js; keep the list in step with PLACELESS_PAGES in app/10-router.js).
window.placesFirst = (() => {
  if (!/^#?\/?(|(city|t|join|welcome|signin|note|open)([/?].*)?|\?.*)$/.test(location.hash))
    return true;
  try {
    for (let i = 0; i < localStorage.length; i++)
      if (localStorage.key(i) !== 'roam-atlas-theme') return true;
  } catch (e) {}
  return false;
})();
if (window.placesFirst) {
  const l = document.createElement('link');
  l.rel = 'preload';
  l.as = 'script';
  l.href = '__PLACES__';
  document.head.append(l);
}
window.firstLook = (() => {
  const [page, id] = location.hash.replace(/^#\/?/, '').split(/[/?]/);
  // Kept on this phone already (the offline helper runs): the app itself is just as quick.
  const kept = navigator.serviceWorker?.controller;
  const city = (x) =>
    /^[a-z0-9-]+$/.test(x)
      ? fetch('look/' + x + '.json', { priority: 'high' }).then((r) => (r.ok ? r.json() : null))
      : null;
  // A shared trip carries its cities in the link itself (unpackShare in share.js).
  const trip = async (code) => {
    const bytes = Uint8Array.from(
      atob(code.slice(1).replaceAll('-', '+').replaceAll('_', '/')),
      (c) => c.charCodeAt(0),
    );
    const body = new Response(bytes).body,
      raw = code[0] === 'z' ? body.pipeThrough(new DecompressionStream('deflate-raw')) : body,
      ids = (await new Response(raw).json()).t,
      n = ids.length;
    const all = await Promise.all(ids.slice(0, n > 3 ? 2 : 3).map(city)),
      names = all.map((c) => c.name);
    return {
      at: 'A trip shared with you',
      name:
        n > 3
          ? `${names.join(', ')} & ${n - 2} more`
          : n > 1
            ? `${names.slice(0, -1).join(', ')} & ${names[n - 1]}`
            : names[0],
      photo: all[0].photo,
      focus: all[0].focus,
      shared: true,
    };
  };
  let asked = null;
  try {
    if (!kept && page === 'city' && id) asked = city(id);
    if (!kept && page === 't' && id) asked = trip(id);
  } catch (e) {}
  asked = Promise.resolve(asked).catch(() => null);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const pageBox = (cls) => {
    const wrap = el('div', 'wrap skel-page first-look ' + cls);
    wrap.setAttribute('aria-busy', 'true');
    wrap.dataset.at = location.hash;
    return wrap;
  };
  // Until its words come, and for every other page, the shape of a page rather than a blank.
  const shape = () => {
    const wrap = pageBox('');
    for (const cls of ['skel-hero', 'skel-line skel-title w50', 'skel-line w90', 'skel-line w70'])
      wrap.append(el('div', 'skel ' + cls));
    document.getElementById('app').append(wrap);
  };
  const draw = (c) => {
    const app = document.getElementById('app');
    // The app got here first, or the person has gone somewhere else.
    if (!c || app.querySelector('.first-look')?.dataset.at !== location.hash) return;
    const wrap = pageBox(c.shared ? 'shared-page' : 'citypage'),
      hero = el('section', c.shared ? 'shared-hero' : 'cityhero'),
      words = el('div', c.shared ? 'shared-hero-copy' : 'cityherotext');
    if (c.photo) {
      const img = el('img', 'photo');
      img.alt = '';
      if (c.focus) img.style.objectPosition = c.focus[0] + '% ' + c.focus[1] + '%';
      img.src = c.photo;
      hero.append(img);
    }
    words.append(el('div', 'eyebrow', c.at), el('h1', '', c.name));
    if (c.local) {
      const l = el('p', 'local-name', c.local.name);
      if (c.local.lang) l.lang = c.local.lang;
      words.append(l);
    }
    if (c.text) {
      const p = el('p', '', c.text);
      p.id = 'city-intro';
      words.append(p);
    }
    hero.append(words);
    // The real page has its way back above the cover: leave its room, so the cover stays put.
    if (!c.shared) {
      const back = el('div', 'backline'),
        room = el('span', 'btn ghost small', '\u00a0');
      back.style.visibility = 'hidden';
      const right = el('div', 'actions');
      right.append(room);
      back.append(right);
      wrap.append(back);
    }
    wrap.append(hero, el('div', 'skel skel-line w90'), el('div', 'skel skel-line w70'));
    app.replaceChildren(wrap);
  };
  // Called from the body, once there is somewhere to draw.
  return () => {
    const boot = document.getElementById('boot'),
      img = boot.querySelector('img');
    if (!page) img.src = img.dataset.src;
    else {
      boot.remove();
      shape();
      asked.then(draw);
    }
  };
})();
if (/^#?\/?$/.test(location.hash)) {
  const l = document.createElement('link');
  l.rel = 'preload';
  l.as = 'image';
  l.href = '__COVER__';
  document.head.append(l);
}
