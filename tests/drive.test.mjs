// Browser checks for Driving here (src/drive.js, data/drive.json): the card on the Practical tab
// (whether a car helps, the drawn road, licence / speed / drinks tiles, rules, habits for the other
// side), the Ready to go row, the pack list row and Today's crossing chip. Run `npm run build` first.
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

const card = (id) => `#/city/${id}?tab=arrival&card=all`;

test('Tokyo: keep left, opposite to home, IDP needed, no car needed', async () => {
  const page = await openApp(browser, origin, { state: {}, hash: card('tokyo') });
  await page.waitForSelector('.drivecard');
  const t = await page.textContent('.drivecard');
  assert.match(t, /Keep left/);
  assert.match(t, /Opposite to home/);
  assert.match(t, /Skip the car/);
  assert.match(t, /rail crossing/);
  const tiles = await page.$$eval('.dv-tile b', (b) => b.map((x) => x.textContent));
  assert.deepEqual(tiles, ['IDP needed', '40 · 100 km/h', 'Not one drink']);
  assert.ok(await page.$('.dv-swap'));
  assert.match(await page.textContent('.dv-habits'), /look right first/);
  assert.match(t, /CAA, about \$32/);
  // The side of the road is said once: not again in the quick guide's tags.
  assert.ok(
    !(await page.$$eval('.qg-tag small', (s) => s.some((x) => x.textContent === 'Driving'))),
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('London in mph, Moab: a car helps and the same side as home', async () => {
  const page = await openApp(browser, origin, { state: {}, hash: card('london') });
  await page.waitForSelector('.drivecard');
  const tiles = await page.$$eval('.dv-tile b', (b) => b.map((x) => x.textContent));
  assert.deepEqual(tiles, ['Your licence works', '30 · 70 mph', 'Best none']);
  assert.match(await page.textContent('.drivecard'), /passing places/);
  assert.ok(!(await page.$('.dv-idp')));
  await page.goto(`${origin}/${card('moab')}`);
  await page.waitForSelector('.drivecard');
  const m = await page.textContent('.drivecard');
  assert.match(m, /A car helps here/);
  assert.match(m, /Same as home/);
  assert.match(m, /Right on red/);
  assert.ok(!(await page.$('.dv-swap')));
  assert.deepEqual(page.errors, []);
});

test('Hanoi: local licence only, hire a driver; Montreal: no card at home', async () => {
  const page = await openApp(browser, origin, { state: {}, hash: card('hanoi') });
  await page.waitForSelector('.drivecard');
  const t = await page.textContent('.drivecard');
  assert.match(t, /Local licence/);
  assert.match(t, /aren’t valid/);
  await page.goto(`${origin}/${card('montreal')}`);
  await page.waitForSelector('.pr-tile');
  assert.ok(!(await page.$('.drivecard')));
  assert.deepEqual(page.errors, []);
});

test('Ready to go: Driving row and the licence in the pack list', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['rome', 'sardinia'], days: { rome: 3, sardinia: 4 }, startDate: '2027-07-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-05-01T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.click('.rd-ready > summary');
  await page.waitForSelector('[data-keep="rd-drive"]', { state: 'attached' });
  const row = await page.textContent('[data-keep="rd-drive"]');
  assert.match(row, /Bring an IDP/);
  assert.match(row, /Sardinia/);
  assert.ok(!/Rome/.test(row));
  assert.ok(
    await page.evaluate(() =>
      pkList()
        .groups.flat(2)
        .some((r) => r?.id === 'licence-idp'),
    ),
  );
  assert.deepEqual(page.errors, []);
});

test('Today in London: look right first, up front on arrival day', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['london'], days: { london: 3 }, startDate: '2027-07-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-10T12:30:00') });
  await page.reload();
  await page.waitForSelector('.rd-today .dv-today');
  assert.ok(!(await page.$('.rd-more .dv-today')));
  assert.match(await page.textContent('.dv-today'), /Look right first/);
  await page.click('.dv-today');
  await page.waitForSelector('#qg-drive', { state: 'visible' });
  assert.deepEqual(page.errors, []);
});
