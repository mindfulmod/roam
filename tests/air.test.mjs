// Browser checks for Hazy air (src/air.js, data/air.json): the Practical card (season tiles,
// month bars, steps, AQI bar), the trip's Ready to go row and mask pack row, and Today's live air
// chip from a stand-in Open-Meteo answer. Run `npm run build` first.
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

const AQ_API = 'https://air-quality-api.open-meteo.com';

test('Chiang Mai: burning season tile, March at its worst, four steps, fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/chiang-mai?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.aqcard');
  assert.deepEqual(await page.$$eval('.aqcard .aq-tile b', (b) => b.map((x) => x.textContent)), [
    'Burning season',
  ]);
  assert.match(await page.textContent('.aqcard .aq-tile small'), /Feb to Apr, worst Mar/);
  assert.equal(await page.locator('.aq-months .aq-m').count(), 12);
  assert.ok(await page.$('.aq-months .aq-m:nth-child(3).aq-m2'), 'March often unhealthy');
  assert.ok(await page.$('.aq-months .aq-m:nth-child(8).aq-m0'), 'August clear');
  assert.equal(await page.locator('.aqcard .aq-step').count(), 4);
  assert.match(await page.textContent('.aqcard .aq-warn'), /inhaler/);
  assert.match(await page.textContent('#pr-air .pr-fact'), /Smoky Feb to Apr/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.aqcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  // Indoor ideas open as a sheet with places here as pictures.
  await page.click('.aqcard [data-action="aq-open"]');
  await page.waitForSelector('.aq-sheet');
  assert.match(await page.textContent('.aq-sheet h2'), /Hazy air in Chiang Mai/);
  assert.ok((await page.locator('.aq-sheet .wx-cool li').count()) > 0);
  assert.deepEqual(page.errors, []);
});

test('Tokyo has no hazy air card; Vancouver says some summers only', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('#city-help', { state: 'visible' });
  assert.ok(!(await page.$('#pr-air')));
  await page.goto(`${origin}/#/city/vancouver?tab=arrival&card=all`);
  await page.waitForSelector('.aqcard');
  assert.match(await page.textContent('.aqcard'), /Only some years/);
  assert.ok(!(await page.$('.aqcard .aq-warn')), 'no inhaler line for a some-years haze');
  assert.deepEqual(page.errors, []);
});

test('Trips: masks for Chiang Mai in March; Vancouver in August gets a gentler row', async () => {
  const state = { trip: ['chiang-mai'], days: { 'chiang-mai': 4 }, startDate: '2027-03-10' };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-02-20T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  const row = page.locator('details[data-keep="rd-air"]');
  assert.match(await row.locator('.rd-short').textContent(), /N95 masks for smoky Chiang Mai/);
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  assert.match(await page.textContent('.pk-sheet'), /N95 or KN95 masks/);
  assert.deepEqual(page.errors, []);

  const summer = { trip: ['vancouver'], days: { vancouver: 4 }, startDate: '2027-08-10' };
  const v = await openApp(browser, origin, { state: summer, hash: '#/trip' });
  await v.clock.install({ time: new Date('2027-07-20T09:00:00') });
  await v.reload();
  await v.waitForSelector('.rd-ready');
  assert.equal(await v.evaluate(() => aqReadyRow()?.short), 'Hazy days can happen in Vancouver');
  assert.deepEqual(await v.evaluate(() => aqPackRows()), []);
  // Chiang Mai in August: nothing to say.
  await v.evaluate(() => {
    S.trip = ['chiang-mai'];
    S.days = { 'chiang-mai': 4 };
  });
  assert.equal(await v.evaluate(() => aqReadyRow()), null);
  assert.deepEqual(v.errors, []);
});

// The next days' hourly US AQI, as Open-Meteo would answer.
async function withAir(state, clock, perDay) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', allow: [AQ_API] });
  page.asked = [];
  await page.context().route(`${AQ_API}/**`, (r) => {
    page.asked.push(r.request().url());
    const time = [],
      us_aqi = [];
    for (const [day, n] of perDay)
      for (let h = 0; h < 24; h++) {
        time.push(`${day}T${String(h).padStart(2, '0')}:00`);
        us_aqi.push(h === 15 ? n : 30);
      }
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ hourly: { time, us_aqi } }),
    });
  });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  return page;
}

test('Today: unhealthy air tomorrow shows a chip in any city and opens the steps', async () => {
  const trip = { trip: ['paris'], days: { paris: 4 }, startDate: '2027-06-20' };
  const page = await withAir(trip, '2027-06-21T09:00:00', [
    ['2027-06-21', 60],
    ['2027-06-22', 172],
    ['2027-06-23', 90],
  ]);
  await page.waitForSelector('.rd-today .aq-fc.on');
  assert.match(
    await page.textContent('.rd-today .aq-fc.on'),
    /Unhealthy air tomorrow\s*AQI 172 · mask outside, indoor plans/,
  );
  assert.ok(page.asked[0].includes('latitude=48.8'), 'asks for the city, not the traveller');
  await page.click('.rd-today .aq-fc.on');
  await page.waitForSelector('.aq-sheet');
  assert.equal(await page.textContent('.aq-sheet .aq-pin'), '172');
  assert.match(await page.textContent('.aq-sheet .pk-foot'), /Open-Meteo/);
  // Kept for the day: a second look asks nothing new.
  const n = page.asked.length;
  await page.reload();
  await page.waitForSelector('.rd-today .aq-fc.on');
  assert.equal(page.asked.length, n);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('Today: clean air adds no chip; a burning-season day waits quietly in More', async () => {
  const trip = { trip: ['chiang-mai'], days: { 'chiang-mai': 4 }, startDate: '2027-03-10' };
  const page = await withAir(trip, '2027-03-11T09:00:00', [
    ['2027-03-11', 45],
    ['2027-03-12', 70],
    ['2027-03-13', 80],
  ]);
  await page.waitForSelector('.rd-today');
  await page.waitForFunction(() => localStorage.getItem('tr-air-fc'));
  assert.ok(!(await page.$('.aq-fc.on')));
  assert.match(await page.textContent('.rd-today .rd-more'), /Burning season/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
