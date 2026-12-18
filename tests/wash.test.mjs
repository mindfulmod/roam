// Browser checks for Clean clothes (src/wash.js, data/wash.json): the Practical card (the usual
// way and its price in local money, drying, time, a sink wash, a map search), and the wash day a
// longer trip picks, in Ready to go, Pack for this trip and Today. Run `npm run build` first.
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

// Ten days in cities and a travel day between: day 6 is the train, so the wash is day 7 in Kyoto.
const JAPAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 5, kyoto: 5 },
  startDate: '2027-07-10',
  stays: { kyoto: { lat: 35.0037, lon: 135.7681, label: 'Gion machiya', address: 'Gion, Kyoto' } },
};

test('Tokyo: laundrette in yen, dryers, sink wash, a search near the middle of town', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.cwcard');
  const tiles = await page.$$eval('.cwcard > ul.cw-tiles .cw-tile b', (b) =>
    b.map((x) => x.textContent),
  );
  assert.deepEqual(tiles, ['Laundrette', 'Dryers usual', 'About 2 hours']);
  assert.match(await page.textContent('.cwcard .cw-tile small'), /^¥[\d,]+–[\d,]+ a load$/);
  assert.equal(await page.locator('.cw-sink li').count(), 3);
  assert.match(await page.textContent('.cwcard'), /add the soap for you/);
  assert.match(
    await page.getAttribute('.cwcard .fd-actions a', 'href'),
    /search\/laundromat\/@35\./,
  );
  assert.ok(!(await page.$('.cw-mine')));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Marrakech: the riad washes a bag, hang to dry; Bangkok: by the kilo', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/marrakech?tab=arrival&card=all',
  });
  await page.waitForSelector('.cwcard');
  const tiles = await page.$$eval('.cwcard > ul.cw-tiles .cw-tile b', (b) =>
    b.map((x) => x.textContent),
  );
  assert.deepEqual(tiles, ['Ask your stay', 'Hang to dry', 'Ask in the morning']);
  assert.match(await page.textContent('.cwcard'), /a bag/);
  assert.match(await page.textContent('.cwcard'), /dry on the roof/);
  await page.goto(`${origin}/#/city/bangkok?tab=arrival&card=all`);
  await page.waitForSelector('.cwcard');
  assert.match(await page.textContent('.cwcard .cw-tile small'), /฿.* a kilo/);
  assert.match(await page.textContent('.cwcard'), /Self-service laundrettes too/);
  assert.deepEqual(page.errors, []);
});

test('A 10-day trip: wash day 7 in Kyoto in Ready to go, the pack list and the card', async () => {
  const page = await openApp(browser, origin, {
    state: JAPAN,
    hash: '#/trip',
    viewport: { width: 320, height: 568 },
  });
  await page.clock.install({ time: new Date('2027-07-06T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  const row = page.locator('details[data-keep="rd-wash"]');
  assert.match(await row.locator('.rd-short').textContent(), /Day 7 in Kyoto/);
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  assert.match(await row.locator('.cw-ready').textContent(), /Laundrette · ¥/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.cw-ready li')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.textContent),
  );
  assert.deepEqual(wide, []);
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  assert.match(await page.textContent('.pk-sheet h3'), /Clothes for 7 days\s*then wash on day 7/);
  assert.match(await page.textContent('.pk-sheet'), /Wash sheets and a laundry bag/);
  await page.goto(`${origin}/#/city/kyoto?tab=arrival&card=wash`);
  await page.waitForSelector('#qg-wash', { state: 'visible' });
  assert.match(await page.textContent('.cw-mine'), /Your wash day · day 7 here/);
  // Near the stay you saved.
  assert.match(await page.getAttribute('#qg-wash .fd-actions a', 'href'), /@35\.0037,135\.7681/);
  assert.deepEqual(page.errors, []);
});

test('Today on wash day: the line leads and opens the card; a short trip has no wash day', async () => {
  const page = await openApp(browser, origin, { state: JAPAN, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-16T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today .rd-now .cw-today');
  assert.match(await page.textContent('.cw-today'), /Wash day.*Laundrette · ¥/);
  await page.click('.cw-today');
  await page.waitForSelector('#qg-wash', { state: 'visible' });
  // The day before, nothing.
  await page.clock.setFixedTime(new Date('2027-07-15T10:00:00'));
  await page.goto(`${origin}/#/trip`);
  await page.waitForSelector('.rd-today');
  assert.ok(!(await page.$('.cw-today')));
  await page.evaluate(() => {
    S.days = { tokyo: 3, kyoto: 3 };
  });
  assert.equal(await page.evaluate(() => cwDays().length), 0);
  assert.deepEqual(page.errors, []);
});
