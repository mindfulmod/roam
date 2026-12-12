// Browser checks for Up high (src/high.js, data/height.json): the Practical card in a high city
// and in a low city with a high day trip, the place sheet line, Ready to go's trip by height with
// the "sleep lower first" hint, and Today's easy first days. Run `npm run build` first.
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

test('Cusco card: sleeps at 3,400 m, first days, go-down signs, Rainbow Mountain', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/cusco?tab=arrival&card=all' });
  await page.waitForSelector('#hi-card');
  assert.match(await page.textContent('#pr-high .pr-fact'), /3,400\s?m/);
  const tags = await page.textContent('#hi-card .hi-tags');
  assert.match(tags, /You sleep at\s*3,400\s?m/);
  assert.match(tags, /Many get a headache/);
  const card = await page.textContent('#hi-card');
  assert.match(card, /Sleep lower first: the Sacred Valley/);
  assert.match(card, /no alcohol the first night/);
  assert.match(await page.textContent('#hi-card .hi-now'), /Breathless sitting still/);
  assert.match(await page.textContent('#hi-card .ez-rows'), /Rainbow Mountain.*5,050\s?m/);
  assert.match(await page.textContent('#hi-card .mv-fine'), /NHS/);
  assert.ok(await page.$('#hi-card svg.hi-road'));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Interlaken: low town, a day up to Jungfraujoch; Lisbon has no card', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/interlaken?tab=arrival&card=all' });
  await page.waitForSelector('#hi-card');
  assert.match(await page.textContent('#hi-card'), /Going up for the day/);
  assert.match(await page.textContent('#pr-high .pr-fact'), /Jungfraujoch: 3,450\s?m/);
  assert.ok(!(await page.$('#hi-card .hi-feel')));
  await page.evaluate(() => (location.hash = '#/city/lisbon?tab=arrival&card=all'));
  await page.waitForFunction(() => document.querySelector('.pr-board')?.dataset.city === 'lisbon');
  assert.ok(!(await page.$('#hi-card')));
  assert.ok(!(await page.$('#pr-high')));
  assert.deepEqual(page.errors, []);
});

test('place sheet: Rainbow Mountain says how high; a low sight says nothing', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/cusco' });
  await page.evaluate(() => openPlace('cusco-rainbow-mountain-vinicunca'));
  await page.waitForSelector('.hi-place');
  assert.match(await page.textContent('.hi-place'), /5,050\s?m.*after 2–3 days/);
  await page.evaluate(() => openPlace('cusco-machu-picchu'));
  await page.waitForFunction(() =>
    /Machu Picchu/.test(document.querySelector('#modal-heading')?.textContent),
  );
  assert.ok(!(await page.$('.hi-place')));
  assert.deepEqual(page.errors, []);
});

const PERU = {
  trip: ['lima', 'cusco'],
  days: { lima: 2, cusco: 4 },
  startDate: '2027-07-10',
};
test('Ready to go: the trip by height, straight up from Lima, sleep lower first', async () => {
  const page = await openApp(browser, origin, { state: PERU, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-05-01T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  // Open Ready to go and whichever fold the row sits in.
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  const row = page.locator('details[data-keep="rd-high"]');
  assert.match(await row.locator('.rd-short').textContent(), /Cusco 3,400\s?m: go slow/);
  assert.match(
    await row.textContent(),
    /Straight up from Lima\. Sleep lower first: the Sacred Valley/,
  );
  assert.equal(await row.locator('.hi-dot').count(), 2);
  assert.deepEqual(page.errors, []);
});

test('Today: day 1 in Cusco leads with the easy start', async () => {
  const page = await openApp(browser, origin, { state: PERU, hash: '#/trip' });
  // Lima days 1-2, travel day 3, Cusco from day 4.
  await page.clock.install({ time: new Date('2027-07-13T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.match(await page.textContent('.rd-today'), /Day 1 at 3,400\s?m/);
  assert.deepEqual(page.errors, []);
});
