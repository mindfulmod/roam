// Browsing like shopping: look at a city on the map, read its full guide, step back out to
// the whole world where you were, and take a city out of the trip in one tap.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const TRIP = { trip: ['tokyo', 'kyoto', 'paris'], days: { tokyo: 3, kyoto: 2, paris: 2 } };
const view = (page) =>
  page.evaluate(() => [
    location.hash,
    mapCity,
    map.getZoom(),
    Math.round(map.getCenter().lat),
    Math.round(map.getCenter().lng),
  ]);

test('a city on the map opens its guide, and World or Back returns to the world where you were', async () => {
  const page = await openApp(browser, origin, { hash: '#/map', state: TRIP });
  await page.waitForFunction(() => typeof map !== 'undefined' && map && mapMarkers.kyoto);
  await page.evaluate(() => {
    map.setView([35, 135], 4, { animate: false });
    showMapCard('kyoto');
  });
  // The card offers the full guide and a closer look on the map.
  await page.locator('#map-card a[href="#/city/kyoto"]').waitFor();
  await page.locator('#map-card [data-action="map-city-open"]').click();
  await page.waitForFunction(() => location.hash === '#/map/kyoto');
  assert.equal(await page.locator('.map-citybar .mcb-city b').textContent(), 'Kyoto');
  // Back (the phone's own) comes out to the same world view, without drawing the map again.
  const kept = await page.evaluate(() => Boolean((window.keepMe = map)));
  assert.ok(kept);
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#/map' && !mapCity);
  assert.deepEqual(await view(page), ['#/map', '', 4, 35, 135]);
  assert.ok(await page.evaluate(() => window.keepMe === map));
  assert.equal(await page.locator('.map-citybar .mcb-back').count(), 0);
  // The World button does the same.
  await page.evaluate(() => setMapCity('kyoto'));
  await page.locator('.map-citybar .mcb-back').click();
  await page.waitForFunction(() => location.hash === '#/map' && !mapCity);
  assert.deepEqual(await view(page), ['#/map', '', 4, 35, 135]);
  // The city guide from the bar is the same page as from home.
  await page.evaluate(() => setMapCity('kyoto'));
  await page.locator('.map-citybar .mcb-city').click();
  await page.waitForFunction(() => location.hash === '#/city/kyoto');
  await page.locator('.cityhero').waitFor();
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a city comes out of the trip in one tap, with Undo', async () => {
  const page = await openApp(browser, origin, { hash: '#/trip', state: TRIP });
  // From the Days step (open first) ...
  await page.locator('.ps-days .ps-out[data-id="kyoto"]').click();
  assert.deepEqual(await page.evaluate(() => S.trip), ['tokyo', 'paris']);
  await page.locator('.toast button', { hasText: 'Undo' }).click();
  assert.deepEqual(await page.evaluate(() => S.trip), ['tokyo', 'kyoto', 'paris']);
  // ... and from the Cities step, a list like a basket.
  await page.locator('[data-action="ps-step"][data-id="cities"]').click();
  assert.equal(await page.locator('.ps-cities li').count(), 3);
  await page.locator('.ps-cities .ps-out[data-id="paris"]').click();
  assert.deepEqual(await page.evaluate(() => S.trip), ['tokyo', 'kyoto']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
