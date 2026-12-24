// Browser checks for searching the map (src/app/08-map.js): the city itself leads, the map goes to
// it, typing stays quick, and street tiles are recoloured for the dark theme and asked for again
// after a failure.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, PHONE } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const DESK = { width: 1280, height: 860 };
// A 1 px map tile the colour of OpenStreetMap's land (#f2efe9).
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP49P4lAAWhAstl7N0JAAAAAElFTkSuQmCC',
  'base64',
);
const search = async (page, q) => {
  await page.fill('#map-search', q);
  await page.waitForFunction((q) => mapQuery === q && !mapTyping, q);
};
const rows = (page) => page.$$eval('#map-list .maplistitem h4', (h) => h.map((x) => x.textContent));
const near = (page, id) =>
  page.evaluate((id) => {
    const at = map.getCenter();
    return hav({ lat: at.lat, lon: at.lng }, C[id]) < 25 && map.getZoom() >= 10;
  }, id);

test('a map searched before the local names are here finds them once they come', async () => {
  const context = await browser.newContext({
    viewport: DESK,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  await context.route(
    (u) => u.origin !== origin,
    (r) => r.abort(),
  );
  const page = await context.newPage();
  let release;
  const held = new Promise((r) => (release = r));
  await context.route(/\/more\.[0-9a-f]+\.json/, (r) => held.then(() => r.continue()));
  await page.goto(origin + '/#/map');
  await page.waitForFunction(() => mapMarkers.kyoto && placesDone);
  await search(page, 'medina');
  assert.equal((await rows(page))[0], 'Medina');
  await search(page, 'المدينة المنورة');
  assert.equal(await page.evaluate(() => moreDone), false);
  release();
  // The words still in the box are looked for again by themselves, and the map goes there.
  await page.waitForFunction(
    () => document.querySelector('#map-list .maplistitem h4')?.textContent === 'Medina',
  );
  assert.ok(await near(page, 'medina'));
  await context.close();
});

test('searching a city shows the city first, its places next, and takes the map there', async () => {
  const page = await openApp(browser, origin, { hash: '#/map', viewport: DESK });
  await page.waitForFunction(() => mapMarkers.kyoto && moreDone);
  for (const q of ['medina', 'Madinah', 'المدينة المنورة']) {
    await search(page, '');
    await search(page, q);
    const list = await rows(page);
    assert.equal(list[0], 'Medina', q);
    assert.match(list[1], /^#1 Al-Masjid an-Nabawi/, q);
    assert.ok(await near(page, 'medina'), `the map did not go to Medina for ${q}`);
  }
  // Clearing the box puts the world back.
  await search(page, '');
  assert.equal(await page.evaluate(() => map.getZoom()), 2);
  // Typed a letter at a time it ends up as close in as typed at once.
  for (const q of ['med', 'medi', 'medin', 'medina']) await search(page, q);
  assert.ok(await near(page, 'medina'), 'typing letter by letter stopped short of Medina');
  await search(page, '');
  assert.equal(await page.evaluate(() => map.getZoom()), 2);
  // The start of a name offers cities only, by name on the map; a country offers its cities.
  await search(page, 'me');
  const short = await rows(page);
  assert.ok(short.includes('Mecca') && short.includes('Medina'));
  assert.match(await page.innerText('#map-count'), /^\d+ cities$/);
  assert.ok((await page.locator('.map-cityname').count()) > 2);
  await search(page, 'japan');
  assert.deepEqual((await rows(page)).slice(0, 3).sort(), ['Kyoto', 'Osaka', 'Tokyo']);
  // A slip still finds it, and says so.
  await search(page, 'marakech');
  assert.equal((await rows(page))[0], 'Marrakech');
  assert.match(await page.innerText('#map-list'), /Closest to/);
  // A word's start beats its middle: noodles, not Sacramento.
  await search(page, 'ramen');
  assert.ok(!(await rows(page)).slice(0, 5).some((x) => /Sacramento/.test(x)));
  // Enter opens the first answer; Back comes out to the world as it was before the search.
  await search(page, 'medina');
  await page.press('#map-search', 'Enter');
  await page.waitForFunction(() => location.hash === '#/map/medina' && mapCity === 'medina');
  assert.ok(await near(page, 'medina'));
  // Inside a city, another city you name is still offered.
  await search(page, 'cairo');
  assert.equal((await rows(page))[0], 'Cairo & Giza');
  await page.goBack();
  await page.waitForFunction(() => !mapCity);
  assert.equal(await page.evaluate(() => map.getZoom()), 2);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('typing stays light: long answers draw a screenful, the rest as you scroll', async () => {
  const page = await openApp(browser, origin, { hash: '#/map', viewport: DESK });
  await page.waitForFunction(() => mapMarkers.kyoto);
  await search(page, 'market');
  const total = await page.evaluate(() => mapShown.length);
  assert.ok(total > 100, `${total} places`);
  const first = await page.locator('#map-list .maplistitem').count();
  assert.ok(first <= 46, `${first} rows drawn at once`);
  await page.evaluate(() => {
    const el = document.querySelector('.mapaside');
    el.scrollTop = el.scrollHeight;
  });
  await page.waitForFunction(
    (n) => document.querySelectorAll('#map-list .maplistitem').length > n,
    first,
  );
  // The last place in the list still opens from its row's data.
  assert.ok(await page.evaluate(() => Boolean(mapMarkers[mapShown.at(-1).id])));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('phone: answers open in the list, a city tap goes there, no pin starts under the search', async () => {
  const page = await openApp(browser, origin, { hash: '#/map', viewport: PHONE });
  await page.waitForFunction(() => mapMarkers.kyoto);
  await search(page, 'medina');
  assert.ok(await page.locator('#map-list .maplistitem').first().isVisible());
  await page.locator('#map-list [data-action="map-city-open"]').first().click();
  await page.waitForFunction(() => mapCity === 'medina');
  assert.equal(await page.locator('#map-list .maplistitem').first().isVisible(), false);
  const top = await page.$$eval('.map-pin:not(.mini)', (p) =>
    Math.min(...p.map((x) => x.getBoundingClientRect().top)),
  );
  const bar = await page.$eval('#map-citybar', (b) => b.getBoundingClientRect().bottom);
  assert.ok(top >= bar, `a pin at ${top} is under the bar ending at ${bar}`);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('street tiles: dark theme recolours them, and a failed tile is asked for again', async () => {
  const page = await openApp(browser, origin, { hash: '#/', viewport: DESK });
  let fail = true;
  const asked = new Map();
  await page.context().route(/tile\.openstreetmap\.org/, (r) => {
    const url = r.request().url();
    asked.set(url, (asked.get(url) || 0) + 1);
    if (fail) return r.abort();
    return r.fulfill({
      body: TILE,
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  await page.evaluate(() => applyTheme('dark'));
  await page.evaluate(() => (location.hash = '#/map/medina'));
  await page.waitForFunction(() => map && streetLayer?.broken);
  fail = false;
  await page.waitForFunction(() => streetLayer.broken === false, null, { timeout: 8000 });
  assert.ok([...asked.values()].some((n) => n > 1));
  const land = () =>
    page.evaluate(() => {
      const c = [...document.querySelectorAll('#atlasmap canvas.leaflet-tile')].find(
        (x) => x.complete,
      );
      return c && [...c.getContext('2d').getImageData(9, 9, 1, 1).data];
    });
  await page.waitForFunction(() =>
    [...document.querySelectorAll('#atlasmap canvas.leaflet-tile')].some((x) => x.complete),
  );
  const [r, g, b, a] = await land();
  assert.equal(a, 255);
  // Dark, but clearly lighter than the page (#131313) around it.
  for (const v of [r, g, b]) assert.ok(v > 32 && v < 80, `land is ${[r, g, b]}`);
  // Light again: plain pictures.
  await page.evaluate(() => applyTheme('light'));
  await page.waitForFunction(
    () =>
      document.querySelector('#atlasmap img.leaflet-tile') &&
      !document.querySelector('#atlasmap canvas.leaflet-tile'),
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
