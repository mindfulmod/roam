// What stands on the maps (src/mapmade.js): stones shaped by kind, cities as their landmarks, trips
// as roads whose stops never cover each other, and your stay always in reach. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, serveDist, openApp, root } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const TRIP = {
  trip: ['tokyo', 'kyoto', 'nara', 'osaka', 'hiroshima'],
  days: { tokyo: 3, kyoto: 2, nara: 1, osaka: 2, hiroshima: 2 },
};

test('every city has a landmark to stand on the map', () => {
  const dist = path.join(root, 'dist'),
    file = readdirSync(dist).find((f) => /^marks\.[0-9a-f]+\.json$/.test(f)),
    marks = JSON.parse(readFileSync(path.join(dist, file), 'utf8')),
    without = readdirSync(path.join(root, 'data/cities'))
      .map((f) => f.replace('.json', ''))
      .filter((id) => !marks[id]);
  assert.deepEqual(without, []);
});

test('zoomed in on part of the world, cities stand as their landmarks and open their card', async () => {
  const page = await openApp(browser, origin, { hash: '#/map' });
  assert.equal(await page.locator('.map-pin.sight').count(), 0, 'the world view stays calm');
  await page.evaluate(() => void map.setView([46, 8], 5, { animate: false }));
  await page.waitForSelector('.map-pin.sight[data-city="paris"] svg path');
  const boxes = await page.$$eval('.map-pin.sight', (l) =>
    l.map((x) => {
      const r = x.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    }),
  );
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1))
      assert.ok(
        a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3],
        'two landmarks overlap',
      );
  await page.click('.map-pin.sight[data-city="milan"]');
  assert.match(await page.textContent('#map-card h3'), /Milan/);
  assert.equal(await page.locator('.map-pin.sight.focused[data-city="milan"]').count(), 1);
  // Places take over as soon as a filter asks for them.
  await page.click('[data-action="map-kind"][data-id="eat"]');
  await page.waitForFunction(() => !document.querySelector('.map-pin.sight'));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('trip stops too close to tell apart share a stone, and open out closer in', async () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    const page = await openApp(browser, origin, { hash: '#/trip', state: TRIP, viewport });
    await page.locator('#trip-map').scrollIntoViewIfNeeded();
    await page.waitForSelector('#trip-map .trip-pin', { state: 'attached' });
    await page.waitForTimeout(300);
    const look = () =>
      page.evaluate(() => {
        const at = (el) => el.getBoundingClientRect(),
          hit = (a, b) =>
            a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
          pins = [...document.querySelectorAll('#trip-map .trip-pin')],
          names = pins.filter((p) => !p.matches('.mute')).map((p) => at(p.lastElementChild));
        return {
          nums: pins.map((p) => p.firstElementChild.textContent),
          clash: names.some((a, i) => names.some((b, k) => k > i && hit(a, b))),
        };
      });
    const far = await look();
    assert.ok(
      far.nums.some((n) => /^2.4$/.test(n)),
      `Kyoto, Nara and Osaka together: ${far.nums}`,
    );
    assert.equal(far.clash, false, 'a name covers another');
    await page.evaluate(() => void tripMap.setView([34.8, 135.65], 10, { animate: false }));
    assert.deepEqual((await look()).nums, ['1', '2', '3', '4', '5']);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('a road over the Pacific goes the short way', async () => {
  const page = await openApp(browser, origin, { hash: '#/map' });
  const lons = await page.evaluate(() =>
    mmNear([
      [35, 139],
      [49, -123],
    ]).map((p) => p[1]),
  );
  assert.deepEqual(lons, [139, 237]);
  await page.context().close();
});

test('your stay is a map button in full view on a phone', async () => {
  for (const width of [320, 390]) {
    const page = await openApp(browser, origin, {
      hash: '#/map/kyoto',
      viewport: { width, height: 740 },
    });
    const btn = page.locator('.map-top [data-action="edit-stay"]');
    const r = await btn.boundingBox();
    assert.ok(r.x >= 0 && r.x + r.width <= width && r.height >= 44);
    // The way back to the world is at the top, so it is not here twice.
    assert.equal(await page.locator('.map-top [data-action="map-reset"]').isVisible(), false);
    await btn.click();
    await page.waitForSelector('.stay-modal');
    await page.context().close();
  }
});
