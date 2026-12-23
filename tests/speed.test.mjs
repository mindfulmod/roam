// Guards for how quick the app feels: a tap shows at once and its heavy drawing follows
// (afterPaint in src/app/01-core.js), and the hosted files stay small. For real timings on a slow
// phone, see tests/perf.mjs.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import zlib from 'node:zlib';
import { readFile, readdir } from 'node:fs/promises';
import { chromium, serveDist, openApp, go, root } from './helpers.mjs';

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
