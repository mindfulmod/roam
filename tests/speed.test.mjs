// Guards for how quick the app feels: a tap shows at once and its heavy drawing follows
// (afterPaint in src/app/01-core.js), and the hosted files stay small. For real timings on a slow
// phone, see tests/perf.mjs.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import zlib from 'node:zlib';
import { readFile, readdir } from 'node:fs/promises';
import { chromium, serveDist, openApp, go, root } from './helpers.mjs';
import { sizes } from '../scripts/sizes.mjs';
import { fakeBackend, useBackend } from './fake-backend.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('a map filter lights up at once, and its pins follow', async () => {
  const page = await openApp(browser, origin, { hash: '#/map' });
  await page.waitForFunction(() => mapOrder.length > 100);
  const tapped = await page.evaluate(() => {
    const n = mapOrder.length;
    document.querySelector('[data-action="map-kind"][data-id="see"]').click();
    return {
      lit: document.querySelector('[data-action="map-kind"].active').dataset.id,
      waited: mapOrder.length === n,
    };
  });
  assert.deepEqual(tapped, { lit: 'see', waited: true });
  const seeing = () => mapOrder.length > 1000 && mapOrder.every((id) => P[id]?.kind === 'see');
  await page.waitForFunction(seeing);
  // Best known first, as before: the kept order matches sorting them afresh.
  assert.ok(
    await page.evaluate(() => {
      const fresh = PLACES.filter((p) => p.kind === 'see').sort((a, b) =>
        comparePlaces(a, b, 'popularity'),
      );
      return fresh.every((p, i) => p.id === mapOrder[i]);
    }),
  );
  // Gone from the map before the pins were drawn: they are right when it comes back.
  await page.evaluate(() => {
    document.querySelector('[data-action="map-kind"][data-id="shop"]').click();
    location.hash = '#/feed';
    route();
  });
  await page.waitForTimeout(300);
  await go(page, '#/map');
  await page.waitForFunction(
    () => mapOrder.length > 0 && mapOrder.every((id) => P[id]?.kind === 'shop'),
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('trip tabs light up at once, and what they hold follows', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: { trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 2 } },
  });
  const tapped = await page.evaluate(() => {
    const was = document.querySelector('.triptab');
    document.querySelector('.triptabs [data-id="cost"]').click();
    return {
      lit: document.querySelector('.triptabs [aria-selected="true"]').dataset.id,
      waited: was.isConnected,
    };
  });
  assert.deepEqual(tapped, { lit: 'cost', waited: true });
  await page.waitForSelector('.triptab .receipt, .triptab [class*="receipt"]');
  // Two quick taps: the last one wins.
  await page.evaluate(() => {
    document.querySelector('.triptabs [data-id="share"]').click();
    document.querySelector('.triptabs [data-id="plan"]').click();
  });
  await page.waitForSelector('.triptab #trip-map');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.triptabs .active').getAttribute('data-id'), 'plan');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a place opens before its little map is built', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
  const tapped = await page.evaluate(() => {
    openPlace('tokyo-sensoji');
    return {
      open: !!document.querySelector('.modal [data-place="tokyo-sensoji"]'),
      map: !!document.querySelector('#place-minimap.leaflet-container'),
    };
  });
  assert.deepEqual(tapped, { open: true, map: false });
  // Attached, not visible: with no street tiles in the tests, the map tucks itself away.
  await page.waitForSelector('#place-minimap.leaflet-container .trip-pin', { state: 'attached' });
  // Closed at once: no map is built for a sheet that is gone.
  await page.evaluate(() => {
    openPlace('tokyo-meiji');
    closeModal();
  });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => placeMap), null);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the hosted files are squeezed, and the page is not held up by its own downloads', async () => {
  const dist = path.join(root, 'dist'),
    names = await readdir(dist),
    file = (start) =>
      readFile(
        path.join(
          dist,
          names.find((n) => n.startsWith(start)),
        ),
        'utf8',
      );
  const html = await file('index.html');
  for (const name of ['app', 'late', 'town', 'city', 'trip', 'act', 'own', 'tap'])
    assert.ok(!/^\s*\/\/ /m.test(await file(name + '.')), `${name}.js still has its comments`);
  // What each kind of page waits for on a first visit (scripts/sizes.mjs). Growing past these is a
  // choice to make on purpose. The build already sends each piece of code as late as it can
  // (scripts/code-place.mjs), so first see whether a new sheet can wait (TAP_FILES), or its styles
  // (CSS_FILES), and whether merging main in changes the answer.
  assert.deepEqual(
    (await sizes())
      .filter((x) => !x.fits)
      .map((x) => `${x.what}: ${x.kB} kB, at most ${x.may} (${x.parts.join(' + ')})`),
    [],
  );
  const styles = html.indexOf('.topbar'),
    asks = html.indexOf('rel="preload"');
  assert.ok(
    styles > 0 && asks > styles,
    'the styles come before the other downloads are asked for',
  );
});

// A friend's link on a first visit. The words of every other city (more.*.json) never arrive
// here, so whatever shows did not wait for them.
const linkPage = async (hash, { holdApp = false } = {}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e.stack || e)));
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) page.errors.push(m.text());
  });
  let letApp;
  const wait = new Promise((r) => (letApp = r));
  await page.route(/\/more\.[0-9a-f]+\.json/, () => {});
  if (holdApp) await page.route(/\/app\.[0-9a-f]+\.js/, (r) => wait.then(() => r.continue()));
  await page.goto(origin + '/' + hash, { waitUntil: 'commit' });
  return { page, letApp };
};

test('a link to a city shows its name and photo before the app, and its page before every other city', async () => {
  const { page, letApp } = await linkPage('#/city/kyoto', { holdApp: true });
  await page.waitForSelector('.first-look h1');
  assert.equal(await page.innerText('.first-look h1'), 'Kyoto');
  assert.match(await page.getAttribute('.first-look img', 'src'), /kyoto/);
  letApp();
  await page.waitForSelector('.citypage:not(.first-look) .placecard');
  assert.equal(await page.locator('.first-look').count(), 0);
  assert.equal(await page.evaluate(() => moreDone), false, 'it waited for every city');
  assert.ok(await page.evaluate(() => C.kyoto.items.every((x) => P[x.id].summary)));
  assert.match(await page.innerText('.citypage'), /Osaka/);
  // A place opens too.
  await page.evaluate(() => openPlace(C.kyoto.items[0].id));
  await page.waitForSelector('.modal .lead');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a shared trip link shows where it goes before the app arrives', async () => {
  const code =
    'z' +
    zlib
      .deflateRawSync(JSON.stringify({ v: 1, t: ['tokyo', 'kyoto', 'osaka', 'paris'], d: {} }))
      .toString('base64url');
  const { page, letApp } = await linkPage('#/t/' + code, { holdApp: true });
  await page.waitForSelector('.first-look h1');
  const early = await page.innerText('.first-look h1');
  letApp();
  await page.waitForSelector('.shared-stops');
  assert.equal(await page.innerText('.shared-hero h1'), early);
  assert.equal(await page.evaluate(() => moreDone), false, 'it waited for every city');
  assert.deepEqual(page.errors, []);
  await page.close();
});

// On a first visit every city's places are a file of their own, which home, a city link and a shared
// trip do not wait for. Each opens whole while it is held back, and takes it in afterwards.
test('a first visit opens before the places of every city, and nothing is lost when they come', async () => {
  const held = async (hash) => {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(String(e.stack || e)));
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) page.errors.push(m.text());
    });
    let letPlaces;
    const wait = new Promise((r) => (letPlaces = r));
    await page.route(/\/places\.[0-9a-f]+\.js/, (r) => wait.then(() => r.continue()));
    await page.goto(origin + '/' + hash, { waitUntil: 'commit' });
    return { page, letPlaces };
  };
  const nothingMissing = (page) =>
    page.evaluate(() => ({
      places: PLACES.length === CITIES.reduce((n, c) => n + c.items.length, 0) && PLACES.length,
      photos: PLACES.filter((p) => PHOTO[p.id]).length,
      order:
        CITIES.flatMap((c) => c.items.map((p) => p.id)).join() === PLACES.map((p) => p.id).join(),
    }));

  // Home, with its mood and feel pictures; a search typed early finds the place once it is here.
  const { page: home, letPlaces: go1 } = await held('#/');
  await home.waitForSelector('#browse-results .citycard');
  assert.equal(await home.evaluate(() => placesDone), false);
  assert.equal(await home.locator('.moodtile img, .moodtile .nophoto').count(), 6);
  await home.fill('#browse-search', 'gyeongbokgung');
  await home.waitForTimeout(400);
  go1();
  await home.waitForSelector('#search-suggest [data-id="seoul-gyeongbokgung-palace"]');
  const all = await nothingMissing(home);
  assert.ok(all.places > 5000 && all.photos > 4000 && all.order, JSON.stringify(all));
  assert.deepEqual(home.errors, []);
  await home.close();

  // A city: its own places are whole, one saved meanwhile stays, the nearby cities' sights follow.
  const { page, letPlaces } = await held('#/city/kyoto');
  await page.waitForSelector('.citypage .placecard');
  assert.equal(await page.evaluate(() => placesDone), false);
  await page.evaluate(() => {
    window.first = C.kyoto.items[0].id;
    S.saved = [first, 'seoul-gyeongbokgung-palace', 'no-such-place'];
    S.notes['seoul-gyeongbokgung-palace'] = 'early';
    Object.assign(S, cleanState(S));
  });
  assert.equal(await page.locator('.alsocard ul:not([hidden])').count(), 0);
  // A place in another city opens as soon as it can.
  await page.evaluate(() => openPlace('seoul-gyeongbokgung-palace'));
  letPlaces();
  await page.waitForSelector('.modal [data-id="seoul-gyeongbokgung-palace"]');
  assert.deepEqual(await page.evaluate(() => S.saved), [
    await page.evaluate(() => first),
    'seoul-gyeongbokgung-palace',
  ]);
  assert.equal(await page.evaluate(() => S.notes['seoul-gyeongbokgung-palace']), 'early');
  assert.ok((await page.locator('.alsocard ul:not([hidden]) li').count()) > 2);
  assert.ok(
    await page.evaluate(() => P[first].summary && P[first] === PLACES.find((p) => p.id === first)),
  );
  assert.deepEqual(await nothingMissing(page), all);
  assert.deepEqual(page.errors, []);
  await page.close();

  // A shared trip keeps the places picked in it.
  const code =
    'j' +
    Buffer.from(
      JSON.stringify({
        v: 1,
        t: ['seoul', 'kyoto'],
        d: {},
        s: ['seoul-gyeongbokgung-palace', 'x-y'],
      }),
    ).toString('base64url');
  const { page: trip } = await held('#/t/' + code);
  await trip.waitForSelector('.shared-picks');
  assert.equal(await trip.evaluate(() => placesDone), false);
  assert.deepEqual(await trip.evaluate(() => sharedTrip.saved), ['seoul-gyeongbokgung-palace']);
  assert.deepEqual(trip.errors, []);
  await trip.close();
});

test('with anything kept on the phone, every place is there before the app starts', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/',
    state: { saved: ['seoul-gyeongbokgung-palace'], notes: { 'seoul-gyeongbokgung-palace': 'hi' } },
  });
  assert.equal(await page.evaluate(() => placesFirst && placesDone), true);
  assert.equal(await page.evaluate(() => S.notes[S.saved[0]]), 'hi');
  // The page's early list and the app's agree on which pages may open without them.
  const src = await readFile(path.join(root, 'src/first-look.js'), 'utf8');
  for (const p of (await page.evaluate(() => PLACELESS_PAGES)).filter(Boolean))
    assert.match(src, new RegExp(`[(|]${p}[|)]`), p);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('odd links fall through to the app: no such city, a broken trip', async () => {
  for (const hash of ['#/city/atlantis', '#/city/<b>x', '#/t/zzz', '#/t/j']) {
    const { page } = await linkPage(hash);
    await page.waitForFunction(
      () => typeof route === 'function' && document.querySelector('#app h1, #app h2'),
    );
    assert.equal(await page.locator('.first-look').count(), 0);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});

test('story, feed and map links open before the words of every city, and take them in after', async () => {
  for (const [hash, ready] of [
    ['#/story/japan-sample', '.story-page'],
    ['#/feed', '.soc-feed, #app h1'],
    ['#/map/medina', '.map-layout'],
  ]) {
    const { page, letApp } = await linkPage(hash, { holdApp: true });
    await page.waitForSelector('.first-look .skel-hero');
    letApp();
    await page.waitForFunction(() => typeof codeDone !== 'undefined' && codeDone);
    await page.waitForSelector(ready);
    assert.equal(await page.locator('.skel-page').count(), 0);
    assert.equal(await page.evaluate(() => moreDone), false, hash + ' waited for every city');
    assert.doesNotMatch(await page.innerText('#app'), /undefined/);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
  // The world map: a card never says "undefined", and a search looks again once the words come.
  const page = await browser.newPage({ serviceWorkers: 'block' });
  let letWords;
  const words = new Promise((r) => (letWords = r));
  await page.route(/\/more\.[0-9a-f]+\.json/, (r) => words.then(() => r.continue()));
  await page.goto(origin + '/#/map', { waitUntil: 'commit' });
  await page.waitForFunction(() => typeof mapOrder !== 'undefined' && mapOrder.length > 100);
  const card = await page.evaluate(() => mapCardHtml(P[C.seoul.items[0].id], false, ''));
  assert.doesNotMatch(card, /undefined/);
  await page.evaluate(() => {
    mapQuery = 'jongno-gu';
    renderMapPins(false);
    window.before = mapShown.length;
  });
  letWords();
  await page.waitForFunction(() => moreDone);
  const [before, after, fresh] = await page.evaluate(() => {
    const after = mapShown.length;
    forgiveWords.clear();
    renderMapPins(false);
    return [window.before, after, mapShown.length];
  });
  assert.equal(after, fresh, 'the search still read the old words');
  assert.ok(after >= before);
  await page.close();
});

const soon = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
// Signed in, with a trip on the phone: the words of every city never arrive here either.
const signedIn = async (hash, { expired = false, trip = true, shared = false } = {}) => {
  const fake = fakeBackend(),
    me = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(me, sam);
  fake.share(fake.trip('Kyoto in July', '2026-07-10', '2026-07-16', [sam]), [me]);
  if (shared) fake.trip('Lisbon in spring', soon(30), soon(36), [me, sam]);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  });
  await useBackend(context, fake);
  await context.addInitScript(
    ([s, store, state]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('tandem-session-v1', JSON.stringify(s));
      if (state) localStorage.setItem('roam-atlas-v1', state);
      localStorage.setItem('tandem-trips-v1:' + s.user.id, store);
    },
    [
      {
        ...fake.sessionFor(me),
        expires_at: expired ? 1 : Math.floor(Date.now() / 1000) + 3600,
        ...(expired ? { refresh_token: 'spent' } : {}),
      },
      JSON.stringify({ v: 1, list: [], seen: [], outbox: [], stuck: [], trips: {} }),
      trip ? '{"trip":["tokyo","kyoto"],"days":{"tokyo":3},"startDate":"2099-07-10"}' : '',
    ],
  );
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e.stack || e)));
  await page.route(/\/more\.[0-9a-f]+\.json/, () => {});
  await page.goto(origin + '/' + hash.replace('SAM', sam), { waitUntil: 'commit' });
  return { page, fake, me };
};

test('signed in, the feed, profiles and account open before the words of every city', async () => {
  for (const [hash, ready, words] of [
    ['#/feed', '.soc-feed .vw-trip', /Sam[\s\S]*Kyoto in July/],
    ['#/me', '.acct-profile', /Alex/],
    ['#/people/SAM', '.acct-profile', /Sam/],
    ['#/account', '.acct-account', /Sam/],
  ]) {
    const { page, fake } = await signedIn(hash);
    await page.waitForSelector(ready);
    assert.match(await page.innerText('#app'), words);
    assert.equal(await page.evaluate(() => moreDone), false, hash + ' waited for every city');
    // Who you are is asked for once, as the app opens, not again by the page.
    const asked = fake.calls.filter((c) => JSON.stringify(c).includes('finish_sign_in')).length;
    assert.equal(asked, 1, hash);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('a sign-in that ran out while away still clears friends’ trips off the phone', async () => {
  const { page, me } = await signedIn('#/city/kyoto', { expired: true });
  await page.waitForFunction(() => !localStorage.getItem('tandem-session-v1'));
  assert.equal(
    await page.evaluate((id) => localStorage.getItem('tandem-trips-v1:' + id), me),
    null,
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('Saved opens with the cities it shows, before the words of all the others', async () => {
  for (const [state, says] of [
    [{}, /Start with one of these/],
    [{ saved: ['tokyo-sensoji', 'paris-louvre'], trip: ['tokyo', 'rome'] }, /On your trip/],
  ]) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.addInitScript(
      (s) => localStorage.setItem('roam-atlas-v1', s),
      JSON.stringify(state),
    );
    const page = await context.newPage(),
      errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    let letWords;
    const words = new Promise((r) => (letWords = r));
    await page.route(/\/more\.[0-9a-f]+\.json/, (r) => words.then(() => r.continue()));
    await page.goto(origin + '/#/saved');
    await page.waitForSelector('.savedpage .placecard');
    const text = () => page.textContent('.savedpage'),
      early = await text();
    assert.equal(await page.evaluate(() => moreDone), false, 'it waited for every city');
    assert.match(early, says);
    assert.doesNotMatch(early, /undefined|NaN/);
    letWords();
    await page.waitForFunction(() => moreDone);
    await page.evaluate(() => renderSaved());
    assert.equal(await text(), early);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('signed in, home opens on your trip before the words of every city', async () => {
  // The trip on this phone: its own cities come first, the others after.
  const own = await signedIn('#/');
  await own.page.waitForSelector('.home .hn-ticket');
  assert.match(await own.page.innerText('.home-hero h1'), /^Tokyo in /);
  assert.deepEqual(
    await own.page.evaluate(() => [
      moreDone,
      S.trip.every(cityReady),
      !!P['tokyo-sensoji'].summary,
    ]),
    [false, true, true],
  );
  assert.deepEqual(own.page.errors, []);
  await own.page.context().close();
  // A new phone: the trip a friend shares is there from the first look.
  const friend = await signedIn('#/', { trip: false, shared: true });
  // Not the cover the page itself opens on (#boot in index.html).
  await friend.page.waitForSelector('.home #browse-results');
  assert.match(await friend.page.innerText('.home-hero h1'), /^Lisbon in spring in /);
  assert.equal(await friend.page.evaluate(() => moreDone), false);
  const asked = friend.fake.calls.filter((c) => JSON.stringify(c).includes('my_trips')).length;
  assert.equal(asked, 1, 'the trips were asked for twice');
  assert.deepEqual(friend.page.errors, []);
  await friend.page.context().close();
});

test('home still opens when one of the trip’s cities will not load', async () => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() =>
    localStorage.setItem('roam-atlas-v1', '{"trip":["tokyo","kyoto"],"days":{}}'),
  );
  const page = await context.newPage();
  await page.route(/\/city\/kyoto\./, (r) => r.abort());
  await page.goto(origin + '/#/');
  await page.waitForSelector('.home .hn-ticket');
  await context.close();
});

test('the Trip page opens with its own cities, and a city typed by its own name is found once the words come', async () => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() =>
    localStorage.setItem(
      'roam-atlas-v1',
      '{"trip":["tokyo","kyoto"],"days":{"tokyo":3,"kyoto":2}}',
    ),
  );
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  let letWords;
  const words = new Promise((r) => (letWords = r));
  await page.route(/\/more\.[0-9a-f]+\.json/, (r) => words.then(() => r.continue()));
  await page.goto(origin + '/#/trip');
  await page.waitForSelector('.trippage .tripcities');
  assert.equal(await page.evaluate(() => moreDone), false, 'it waited for every city');
  for (const tab of ['cost', 'share', 'plan']) {
    await page.click(`.triptabs [data-id="${tab}"]`);
    await page.waitForTimeout(100);
    assert.doesNotMatch(await page.innerText('.triptab'), /undefined|NaN/, tab);
  }
  // Seoul in its own letters: the picker looks again when the words of every city arrive.
  await page.click('.tripcities [data-action="choose-cities"]');
  const own = await page.evaluate(() =>
    fetch('look/seoul.json')
      .then((r) => r.json())
      .then((x) => x.local.name),
  );
  await page.fill('#choose-city-search', own);
  letWords();
  await page.waitForFunction(() =>
    /Seoul/.test(document.querySelector('#choose-city-list').innerText),
  );
  assert.deepEqual(errors, []);
  await context.close();
});

test('the calendar and planning pages open before the words of every city', async () => {
  for (const [hash, ready] of [
    ['#/calendar', '#app h1'],
    ['#/choose', '#app h1'],
    ['#/budget', '#app h1'],
    ['#/guide', '#app h1'],
  ]) {
    const { page } = await signedIn(hash);
    await page.waitForFunction(() => typeof codeDone !== 'undefined' && codeDone);
    await page.waitForFunction(
      (sel) => !document.querySelector('.skel-page') && document.querySelector(sel),
      ready,
    );
    assert.equal(await page.evaluate(() => moreDone), false, hash + ' waited for every city');
    assert.doesNotMatch(await page.innerText('#app'), /undefined|NaN/, hash);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

// One of the app's scripts held back until told, as on a slow line (scripts/app-files.mjs).
const heldPage = async (hash, script) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e.stack || e)));
  let letGo;
  const wait = new Promise((r) => (letGo = r));
  await page.route(
    (u) => u.origin !== origin,
    (r) => r.abort(),
  );
  await page.route(new RegExp(`/${script}\\.[0-9a-f]+\\.js`), (r) => wait.then(() => r.continue()));
  await page.goto(origin + '/' + hash, { waitUntil: 'commit' });
  return { page, letGo };
};

test('each page opens on its own share of the code', async () => {
  for (const [script, hashes] of [
    [
      'own',
      ['#/city/kyoto', '#/city/kyoto?tab=arrival', '#/trip', '#/map/kyoto', '#/journey/hajj'],
    ],
    // The city page's own code, the trip page's, and what waits for a tap (scripts/code-place.mjs).
    ['city', ['#/trip', '#/map', '#/guide', '#/feed']],
    ['trip', ['#/city/kyoto', '#/city/kyoto?tab=arrival', '#/map/kyoto', '#/guide', '#/feed']],
    ['act', ['#/city/kyoto', '#/city/kyoto?tab=arrival', '#/trip', '#/map', '#/guide', '#/feed']],
    ['town', ['#/feed', '#/me', '#/story/japan-sample', '#/account']],
    [
      'tap',
      ['#/city/kyoto', '#/city/kyoto?tab=arrival', '#/trip', '#/map/kyoto', '#/feed', '#/me', '#/'],
    ],
    ['leaflet', ['#/city/kyoto?tab=arrival', '#/trip', '#/feed']],
  ])
    for (const hash of hashes) {
      const { page, letGo } = await heldPage(hash, script);
      await page.waitForFunction(
        () =>
          typeof coreDone !== 'undefined' &&
          coreDone &&
          document.querySelector('#app h1') &&
          !document.querySelector('#app :is(.skel-page, .first-look, #boot)'),
      );
      assert.equal(
        await page.evaluate(
          (s) =>
            ({
              own: ownDone,
              tap: tapDone,
              town: townDone,
              city: cityCodeDone,
              trip: tripCodeDone,
              act: codeDone,
              leaflet: mapHere(),
            })[s],
          script,
        ),
        false,
        `${hash} waited for ${script}.js`,
      );
      assert.doesNotMatch(await page.innerText('#app'), /undefined/);
      // The rest arrives and changes nothing that went wrong before.
      letGo();
      await page.waitForFunction(() => codeDone && ownDone && tapDone && mapHere());
      assert.deepEqual(page.errors, [], hash);
      await page.close();
    }
});

test('a sheet tapped before the last script is here opens once it is', async () => {
  for (const [hash, action, sheet] of [
    ['#/city/tokyo?tab=arrival&card=all', 'say', '.say-sheet'],
    ['#/city/tokyo?tab=arrival&card=all', 'food', '.fd-card, .fd-pick'],
    ['#/account', 'fc-open', '.fc-pick'],
  ]) {
    const { page, letGo } = await heldPage(hash, 'tap');
    const button = `#app [data-action="${action}"]`;
    await page.waitForSelector(button, { state: 'attached' });
    await page.waitForFunction(() => codeDone);
    await page.$eval(button, (b) => b.click());
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.modal').count(), 0, action);
    letGo();
    await page.waitForSelector(`.modal :is(${sheet})`);
    assert.deepEqual(page.errors, [], action);
    await page.close();
  }
});

test('the first taps answer before the code of the rarer ones, which wait for it', async () => {
  const { page, letGo } = await heldPage('#/city/kyoto', 'act');
  await page.waitForSelector('.citypage:not(.first-look) .placecard');
  assert.equal(await page.evaluate(() => codeDone), false);
  const tap = (sel) => page.$eval(sel, (b) => b.click());
  await tap('#app [data-action="trip-toggle"]');
  assert.deepEqual(await page.evaluate(() => S.trip), ['kyoto']);
  await tap('#app .placecard [data-action="save"]');
  assert.equal(await page.evaluate(() => S.saved.length), 1);
  await tap('#app [data-action="place"]');
  await page.waitForSelector('.modal [data-place]');
  await tap('.modal [data-action="close-modal"]');
  await page.waitForSelector('.modal-backdrop', { state: 'detached' });
  // Any other action is kept.
  await page.evaluate(() => {
    window.heard = 0;
    document.addEventListener('click', () => window.heard++);
    document
      .querySelector('#app h1')
      .insertAdjacentHTML('afterend', '<button data-action="rarer">x</button>');
  });
  await tap('[data-action="rarer"]');
  assert.equal(await page.evaluate(() => heard), 0);
  letGo();
  await page.waitForFunction(() => heard === 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a tap made before all the code is here waits for it, and then happens once', async () => {
  const { page, letGo } = await heldPage('#/feed', 'town');
  await page.waitForSelector('.soc-feed [data-action="place"]', { state: 'attached' });
  await page.evaluate(() => {
    window.opened = 0;
    document.addEventListener('click', () => window.opened++);
    document.querySelector('.soc-feed [data-action="place"]').click();
  });
  assert.equal(await page.evaluate(() => window.opened), 0);
  letGo();
  await page.waitForFunction(() => window.opened === 1);
  // A plain link does not wait: the page it opens does.
  assert.deepEqual(page.errors, []);
  await page.close();
});
