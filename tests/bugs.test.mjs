// Browser checks for Bites and bugs (src/bugs.js, data/bugs.json): the Practical card (drawn
// tiles, mosquito months, malaria and where, repellent, the bite step), the trip's Ready to go
// row and pack rows, and Today's repellent line. Run `npm run build` first.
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

const tiles = (page) => page.$$eval('.bbcard .bb-tile b', (b) => b.map((x) => x.textContent));

test('Bangkok: dengue, no petting, the bed; mosquitoes at their worst in the rainy months', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/bangkok?tab=arrival&card=all',
  });
  await page.waitForSelector('.bbcard');
  assert.deepEqual(await tiles(page), ['Dengue: cover up', 'No petting', 'Check the bed']);
  assert.equal(await page.locator('.bb-months .bb-m').count(), 12);
  // Hot and wet in September.
  assert.ok(await page.$('.bb-months .bb-m:nth-child(9).bb-m2'));
  assert.match(await page.textContent('.bbcard .bb-warn'), /Forested borders only/);
  assert.match(await page.textContent('.bbcard'), /DEET 20–50%/);
  assert.match(await page.textContent('.bbcard'), /soap 15 minutes/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Stockholm: ticks and a quiet winter; Reykjavik: hardly any; Cairns: sea stingers', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/stockholm?tab=arrival&card=all',
  });
  await page.waitForSelector('.bbcard');
  assert.deepEqual(await tiles(page), ['Summer biters', 'Ticks in woods', 'Check the bed']);
  assert.ok(await page.$('.bb-months .bb-m:nth-child(1).bb-m0'), 'no mosquitoes in January');
  await page.goto(`${origin}/#/city/reykjavik?tab=arrival&card=all`);
  await page.waitForSelector('.bbcard');
  assert.deepEqual(await tiles(page), ['Hardly any', 'Check the bed']);
  assert.ok(!(await page.$('.bb-months')));
  await page.goto(`${origin}/#/city/cairns?tab=arrival&card=all`);
  await page.waitForSelector('.bbcard');
  assert.ok((await tiles(page)).includes('Sea stingers'));
  assert.match(await page.textContent('.bbcard'), /stinger nets/);
  assert.deepEqual(page.errors, []);
});

test('A Kenya and Bangkok trip: malaria said once, in the clinic row due six weeks ahead, pack rows, Today line', async () => {
  const state = {
    trip: ['bangkok', 'nairobi'],
    days: { bangkok: 3, nairobi: 3 },
    startDate: '2027-08-10',
  };
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    viewport: { width: 320, height: 568 },
  });
  await page.clock.install({ time: new Date('2027-06-20T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  const row = page.locator('details[data-keep="rd-bugs"]');
  assert.match(await row.locator('.rd-short').textContent(), /Repellent for Bangkok and Nairobi/);
  const clinic = page.locator('#rd-rows > [data-keep="rd-health"]');
  assert.match(await clinic.locator('.rd-short').textContent(), /malaria/);
  assert.match(await clinic.textContent(), /Kenya.*Malaria: take tablets/);
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  assert.equal(await row.locator('.bb-ready li').count(), 2);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.bb-ready li')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.textContent),
  );
  assert.deepEqual(wide, []);
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  const pack = await page.textContent('.pk-sheet');
  assert.match(pack, /Insect repellent/);
  assert.match(pack, /Light long sleeves for dusk/);
  assert.ok(!/tick remover/i.test(pack));
  // On the trip, a morning in Bangkok: repellent on, leading.
  assert.deepEqual(page.errors, []);
  const today = await openApp(browser, origin, { state, hash: '#/trip' });
  await today.clock.install({ time: new Date('2027-08-11T08:30:00') });
  await today.reload();
  await today.waitForSelector('.rd-today .rd-now .bb-today');
  assert.match(await today.textContent('.bb-today'), /dengue mosquitoes bite by day/);
  await today.click('.bb-today');
  await today.waitForSelector('#qg-bugs', { state: 'visible' });
  assert.deepEqual(today.errors, []);
});

test('Reykjavik in winter: no row, no Today line', async () => {
  const state = { trip: ['reykjavik'], days: { reykjavik: 3 }, startDate: '2027-01-10' };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-01-11T17:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.ok(!(await page.$('.bb-today')));
  assert.equal(await page.evaluate(() => bbReadyRow()), null);
  assert.deepEqual(page.errors, []);
});
