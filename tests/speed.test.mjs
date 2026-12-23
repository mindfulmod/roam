// Guards for how quick the app feels: a tap shows at once and its heavy drawing follows
// (afterPaint in src/app/01-core.js), and the hosted files stay small. For real timings on a slow
// phone, see tests/perf.mjs.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import zlib from 'node:zlib';
import { readFile, readdir } from 'node:fs/promises';
import { chromium, serveDist, openApp, go, root } from './helpers.mjs';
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
      ),
    kB = (t) => Math.round(zlib.gzipSync(t).length / 1024);
  const [html, app, late] = await Promise.all(['index.html', 'app.', 'late.'].map(file));
  for (const [name, text] of [
    ['app', app],
    ['late', late],
  ])
    assert.ok(!/^\s*\/\/ /m.test(text), `${name}.js still has its comments`);
  // Everything a first visit needs before it shows. Growing past these is a choice to make on
  // purpose: first see whether the new code or styles can wait (LATE_FILES, CSS_FILES).
  assert.ok(kB(html) < 60, `index.html is ${kB(html)} kB`);
  assert.ok(kB(app) < 150, `app.js is ${kB(app)} kB`);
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
