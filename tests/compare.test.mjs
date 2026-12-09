// Browser checks for Side by side (src/compare.js): pick cities with Compare on home, open the
// page from the pick bar, see a column per city with rows and winner marks, change the month,
// take a city out. Run `npm run build` first.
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

test('compare: pick on Choose, open side by side, month, take one out', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/choose',
    state: { budget: { origin: 'toronto', month: 7 } },
  });
  await page.waitForSelector('[data-action="cmp"]');
  const ids = await page.$$eval('[data-action="cmp"]', (b) =>
    [...new Set(b.map((x) => x.dataset.id))].slice(0, 2),
  );
  for (const id of ids)
    await page.evaluate(
      (i) => document.querySelector(`[data-action="cmp"][data-id="${i}"]`).click(),
      id,
    );
  await page.evaluate(() => document.querySelector('[data-action="cmp-open"]').click());
  await page.waitForSelector('.cp-page .cp-row');
  assert.equal(await page.evaluate(() => location.hash), '#/compare/' + ids.join(','));
  assert.equal(await page.locator('.cp-head').count(), 2);
  assert.equal(await page.locator('.cp-add').count(), 1, 'room for a third city');
  const rows = await page.$$eval('.cp-row', (r) => r.map((x) => x.dataset.row));
  for (const k of ['feel', 'wx', 'months', 'day', 'fly', 'transit', 'crowd', 'night', 'english'])
    assert.ok(rows.includes(k), 'row ' + k);
  assert.match(await page.textContent('.cp-row[data-row="wx"] h3'), /July/);
  assert.equal(await page.locator('.cp-row[data-row="day"] .cp-cell').count(), 2);
  assert.equal(await page.locator('.cmpbar').isVisible(), false, 'pick bar hidden here');

  await page.evaluate(() =>
    document.querySelector('[data-action="cp-month"][data-id="1"]').click(),
  );
  await page.waitForFunction(() =>
    /January/.test(document.querySelector('.cp-row[data-row="wx"] h3').textContent),
  );

  await page.evaluate(() => document.querySelector('[data-action="cp-drop"]').click());
  await page.waitForFunction(() => location.hash.startsWith('#/city/'));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('compare: three cities, a winner per row, bad links go home', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/compare/kyoto,lisbon,bangkok',
    state: { budget: { origin: 'toronto' } },
  });
  await page.waitForSelector('.cp-page .cp-row');
  assert.equal(await page.locator('.cp-head').count(), 3);
  assert.equal(await page.locator('.cp-add').count(), 0);
  // Lisbon is the shortest flight from Toronto.
  const fly = await page.$$eval('.cp-row[data-row="fly"] .cp-cell', (c) =>
    c.map((x) => x.classList.contains('win')),
  );
  assert.deepEqual(fly, [false, true, false]);
  assert.ok((await page.locator('.cp-wins em').count()) >= 3, 'wins shown as stamps');
  // Each city reads as itself (its own three feel tags, data/moods.json), not "Food / Big city".
  const feel = await page.$$eval('.cp-row[data-row="feel"] .cp-cell', (c) =>
    c.map((x) => [...x.querySelectorAll('.cp-mood small')].map((s) => s.textContent).join(' / ')),
  );
  assert.deepEqual(feel, [
    'Temples / Gardens / Crafts',
    'Viewpoints / Cafés / Trams',
    'Street food / Temples / Nightlife',
  ]);
  // Day costs follow one price model (data/day-costs.json): Kyoto costs more a day than Bangkok.
  const day = await page.$$eval('.cp-row[data-row="day"] .cp-cell', (c) =>
    c.map((x) => Number(x.textContent.replace(/[^\d]/g, ''))),
  );
  assert.ok(day[0] > day[2], `Kyoto ${day[0]} above Bangkok ${day[2]}`);
  await page.evaluate(() => (location.hash = '#/compare/kyoto,nowhere'));
  await page.waitForFunction(() => location.hash === '#/');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('compare: Torn between? on a city page opens side by side', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.cp-torn a');
  const names = await page.$$eval('.cp-torn a', (a) => a.map((x) => x.getAttribute('href')));
  assert.ok(names.length >= 2);
  assert.ok(names.every((h) => h.startsWith('#/compare/kyoto,')));
  await page.evaluate(() => document.querySelector('.cp-torn a').click());
  await page.waitForSelector('.cp-page .cp-row');
  assert.equal(await page.locator('.cp-head').count(), 2);
  // Back goes to the city you came from, also after changing the month.
  await page.evaluate(() =>
    document.querySelector('[data-action="cp-month"][data-id="3"]').click(),
  );
  await page.waitForFunction(() =>
    /March/.test(document.querySelector('.cp-row[data-row="wx"] h3').textContent),
  );
  assert.equal(await page.getAttribute('.cp-page .backline a', 'href'), '#/city/kyoto');
  assert.match(await page.textContent('.cp-page .backline a'), /Kyoto/);
  await page.goBack();
  await page.waitForSelector('.cp-torn a');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('compare: long names fit three narrow columns whole', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/compare/sequoia,gatlinburg,san-miguel-de-allende',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.cp-page .cp-row');
  const heads = await page.$$eval('.cp-head strong', (s) =>
    s.map((x) => ({ t: x.textContent, over: x.scrollWidth > x.clientWidth + 1 })),
  );
  assert.deepEqual(
    heads.map((h) => h.t),
    ['Sequoia and Kings Canyon', 'Great Smoky Mountains', 'San Miguel de Allende'],
  );
  assert.ok(heads.every((h) => !h.over));
  // Add to trip shows its whole label (wraps, not cut off), and the back link says Explore.
  const cut = await page.$$eval('.cp-picks .btn', (b) =>
    b.some((x) => x.scrollWidth > x.clientWidth + 1),
  );
  assert.equal(cut, false);
  assert.equal(await page.getAttribute('.cp-page .backline a', 'href'), '#/');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('compare: a feel tag pictures a place that fits it from the start of a word', async () => {
  const page = await openApp(browser, origin, { hash: '#/compare/rome,anchorage' });
  await page.waitForSelector('.cp-row[data-row="feel"], .cp-mood');
  const got = await page.evaluate(() => [
    P[feelPhoto(C.rome, 'art')]?.name,
    feelPhoto(C.anchorage, 'wildlife'),
    feelIcon('wildlife'),
  ]);
  // "Art" was the Colosseum (a summary saying "part"), Wildlife a reindeer sausage ("Reindeer").
  assert.equal(got[0], 'Vatican Museums');
  assert.equal(got[1], null);
  assert.equal(got[2], 'paw');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
