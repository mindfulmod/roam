// Browser checks for "Pack for this trip" (src/pack.js): the Ready to go row opens a list made
// from the trip's usual weather and places, clothes are counted for a week at most, ticks are
// kept, and Today shows the usual weather. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, openReady } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const STATE = {
  trip: ['sapporo', 'tokyo', 'kyoto'],
  days: { sapporo: 3, tokyo: 4, kyoto: 4 },
  startDate: '2027-01-20',
};
async function open(state, clock) {
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  return page;
}

test('pack: a list for this trip, from its weather and places', async () => {
  const page = await open(STATE, '2026-12-20T10:00:00');
  await page.waitForSelector('.rd-ready');
  await page.click('.rd-ready > summary');
  await openReady(page);
  const row = page.locator('[data-keep="rd-pack"]');
  assert.match(await row.locator('.rd-short').textContent(), /°.*0 of \d+ packed/);
  await row.locator('summary').click();
  assert.equal(await row.locator('.pk-tile').count(), 3, 'one weather tag per city');
  await row.locator('[data-action="pk-open"]').click();
  await page.waitForSelector('.pk-sheet');
  const tags = await page.$$eval('.pk-sheet .pk-tile .pk-city', (x) => x.map((e) => e.textContent));
  assert.deepEqual(tags, ['Sapporo', 'Tokyo', 'Kyoto']);
  // Sapporo in January is snowy and freezing; the list says so, and names where.
  const rows = await page.$$eval('.pk-sheet .pk-row .pk-what', (x) => x.map((e) => e.textContent));
  assert.ok(
    rows.some((r) => /^A warm coat/.test(r)),
    rows.join(' | '),
  );
  assert.ok(rows.some((r) => /^Hat, gloves and scarf/.test(r)));
  assert.ok(!rows.some((r) => /^Sunscreen|^Light, airy/.test(r)), 'no summer things in winter');
  // Eleven days: clothes for a week, washed once on the day the trip picks (src/wash.js).
  const head = await page.textContent('.pk-sheet .pk-group h3');
  assert.match(head, /Clothes for 7 days.*then wash on day \d+/);
  assert.equal(await page.textContent('.pk-clothes li:first-child b'), '7');
  // Ticks are kept with the plan.
  await page.click('.pk-clothes li:first-child label');
  await page.click('.pk-sheet .pk-row label');
  assert.equal(await page.locator('.pk-sheet .done').count(), 2);
  const kept = await page.evaluate(() => S.checklist.filter((x) => x.startsWith('pk-')).length);
  assert.equal(kept, 2);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('pack: summer trip and no dates yet', async () => {
  const page = await open(
    { trip: ['bangkok', 'chiang-mai'], days: { bangkok: 3, 'chiang-mai': 2 } },
    '2026-12-20T10:00:00',
  );
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => withTap(() => pkOpen()));
  await page.waitForSelector('.pk-sheet .pk-months');
  await page.click('.pk-months [data-id="7"]');
  await page.waitForSelector('.pk-months [data-id="7"].on');
  const rows = await page.$$eval('.pk-sheet .pk-row .pk-what', (x) => x.map((e) => e.textContent));
  assert.ok(
    rows.some((r) => /^Light, airy clothes/.test(r)),
    rows.join(' | '),
  );
  assert.ok(
    rows.some((r) => /umbrella|Rain jacket/.test(r)),
    'July is rainy in Thailand',
  );
  assert.ok(!rows.some((r) => /coat|gloves/.test(r)));
  assert.match(await page.textContent('.pk-sheet .pk-group h3'), /Clothes for 5 days/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('pack: Today shows the usual weather', async () => {
  const page = await open(STATE, '2027-01-21T09:00:00');
  await page.waitForSelector('.rd-today');
  assert.match(await page.textContent('.rd-today .pk-today'), /Usually -?\d+° \/ -?\d+°/);
  assert.deepEqual(page.errors, []);
  await page.close();
});
