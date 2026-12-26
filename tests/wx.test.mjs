// Browser checks for "Hot or stormy days" (src/wx.js): the city's year on the Practical tab, the
// trip's own months in Ready to go, the sheet's steps and cool swaps, Today's chip, and no row
// for a calm trip. Run `npm run build` first.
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

const JPAUG = {
  trip: ['tokyo', 'kyoto', 'okinawa'],
  days: { tokyo: 3, kyoto: 3, okinawa: 3 },
  startDate: '2027-08-20',
};
async function open(state, clock, hash = '#/trip') {
  const page = await openApp(browser, origin, { state, hash });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  if (clock) {
    await page.clock.install({ time: new Date(clock) });
    await page.reload();
  }
  return page;
}

test('wx: the city year shows heat, tsuyu and typhoon months', async () => {
  const page = await open({}, null, '#/city/tokyo?tab=arrival&card=all');
  await page.waitForSelector('#qg-wx .wx-cell');
  assert.equal(await page.locator('#qg-wx .wx-cell').count(), 12);
  const cls = await page.$$eval('#qg-wx .wx-cell', (x) => x.map((e) => e.className));
  assert.match(cls[5], /\bwet\b/, 'June: rainy season');
  assert.match(cls[7], /storm peak/, 'August: typhoon peak');
  assert.match(cls[7], /\bheat\b/, 'August: hot too');
  assert.match(cls[6], /storm.*wet|wet.*storm/, 'July: tsuyu still shows beside typhoons');
  assert.doesNotMatch(cls[0], /heat|wet|storm/, 'January: calm');
  await page.click('#qg-wx [data-action="wx-open"]');
  await page.waitForSelector('.wx-sheet');
  const folds = await page.$$eval('.wx-sheet .wx-fold', (x) => x.map((e) => e.dataset.wx));
  assert.deepEqual(folds, ['heat', 'wet', 'typhoon']);
  assert.match(await page.textContent('.wx-sheet [data-wx="heat"]'), /call 119/);
  assert.ok((await page.locator('.wx-sheet .wx-cool li').count()) >= 3, 'cool places to swap in');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('wx: a late-August Japan trip gets a row, the sheet and a Today chip', async () => {
  const page = await open(JPAUG, '2027-07-25T10:00:00');
  await page.waitForSelector('.rd-ready');
  await page.click('.rd-ready > summary');
  await openReady(page);
  const row = page.locator('[data-keep="rd-weather"]');
  assert.match(await row.locator('.rd-short').textContent(), /^Hot · typhoon season$/);
  await row.locator('summary').click();
  // The same in every city: said once, and one month needs no strip.
  assert.equal(await row.locator('.wx-says li').count(), 1);
  assert.match(await row.locator('.wx-says').textContent(), /^Hot · typhoon peak$/);
  assert.equal(await row.locator('.wx-cell').count(), 0);
  await row.locator('[data-action="wx-open"]').click();
  await page.waitForSelector('.wx-sheet');
  const says = await page.$$eval('.wx-sheet .wx-city > b small', (x) =>
    x.map((e) => e.textContent),
  );
  assert.deepEqual(says, ['Hot · typhoon peak', 'Hot · typhoon peak', 'Hot · typhoon peak']);
  const folds = await page.$$eval('.wx-sheet .wx-fold', (x) => x.map((e) => e.dataset.wx));
  assert.deepEqual(folds, ['heat', 'typhoon'], 'no rainy season in late August');
  assert.match(await page.textContent('.wx-sheet [data-wx="typhoon"]'), /refunded/);
  await page.context().close();

  const day = await open(JPAUG, '2027-08-21T10:00:00');
  await day.waitForSelector('.rd-today .wx-today');
  assert.match(await day.textContent('.rd-today .wx-today'), /Hot · typhoon season/);
  await day.click('.rd-today .wx-today');
  await day.waitForSelector('.wx-sheet [data-wx="heat"][open]');
  assert.deepEqual(day.errors, []);
  await day.context().close();
});

test('wx: a calm trip has no weather row', async () => {
  const page = await open(
    { trip: ['paris'], days: { paris: 4 }, startDate: '2027-05-10' },
    '2027-04-20T10:00:00',
  );
  await page.waitForSelector('.rd-ready');
  assert.equal(await page.locator('[data-keep="rd-weather"]').count(), 0);
  await page.context().close();
});

test('wx: a freezing city shows frost caps, short light and a cold fold', async () => {
  const page = await open({}, null, '#/city/montreal?tab=arrival&card=all');
  await page.waitForSelector('#qg-wx .wx-cell');
  const cls = await page.$$eval('#qg-wx .wx-cell', (x) => x.map((e) => e.className));
  assert.match(cls[0], /\bcold c2\b/, 'January: very cold');
  assert.doesNotMatch(cls[6], /cold/, 'July: no frost');
  assert.match(await page.textContent('#qg-wx .wx-key'), /Freezing/);
  await page.click('#qg-wx [data-action="wx-open"]');
  await page.waitForSelector('.wx-sheet [data-wx="cold"][open]');
  const fold = await page.textContent('.wx-sheet [data-wx="cold"]');
  assert.match(fold, /A very cold day/);
  assert.match(fold, /About 9 h of daylight/);
  assert.match(fold, /call 911/);
  assert.match(fold, /wind chill of −28/);
  assert.ok((await page.locator('.wx-sheet .wx-cool li').count()) >= 3, 'warm places to swap in');
  assert.deepEqual(page.errors, []);
  await page.context().close();

  const far = await open({}, null, '#/city/tromso?tab=arrival&card=all');
  await far.waitForSelector('#qg-wx [data-action="wx-open"]');
  await far.click('#qg-wx [data-action="wx-open"]');
  await far.waitForSelector('.wx-sheet [data-wx="cold"]');
  assert.match(await far.textContent('.wx-sheet [data-wx="cold"]'), /No sunrise/);
  await far.context().close();
});

test('wx: a December Sapporo trip gets a freezing row and a Today chip', async () => {
  const trip = { trip: ['sapporo'], days: { sapporo: 4 }, startDate: '2027-01-10' };
  const page = await open(trip, '2026-12-28T10:00:00');
  await page.waitForSelector('.rd-ready');
  await page.click('.rd-ready > summary');
  await openReady(page);
  const row = page.locator('[data-keep="rd-weather"]');
  assert.match(await row.locator('.rd-short').textContent(), /^Freezing/);
  assert.match(await row.textContent(), /Cold or stormy days|Cold days/);
  await page.context().close();

  const day = await open(trip, '2027-01-11T09:00:00');
  await day.waitForSelector('.rd-today .wx-today');
  assert.match(await day.textContent('.rd-today .wx-today'), /Freezing · icy paths/);
  await day.click('.rd-today .wx-today');
  await day.waitForSelector('.wx-sheet [data-wx="cold"][open]');
  assert.match(await day.textContent('.wx-sheet [data-wx="cold"]'), /spikes/);
  assert.deepEqual(day.errors, []);
  await day.context().close();
});

// The next three days, as Open-Meteo would answer, for a test that stands in for it.
async function withForecast(state, clock, days) {
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    allow: ['https://api.open-meteo.com'],
  });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.asked = [];
  await page.context().route('https://api.open-meteo.com/**', (r) => {
    page.asked.push(r.request().url());
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        daily: {
          time: days.map((d) => d[0]),
          temperature_2m_max: days.map((d) => d[1]),
          temperature_2m_min: days.map((d) => d[2]),
        },
      }),
    });
  });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  return page;
}

test('wx: a forecast heatwave in a mild month shows in Today and opens the heat steps', async () => {
  const trip = { trip: ['paris'], days: { paris: 4 }, startDate: '2027-06-20' };
  const page = await withForecast(trip, '2027-06-21T09:00:00', [
    ['2027-06-21', 27, 16],
    ['2027-06-22', 37, 22],
    ['2027-06-23', 38, 23],
    ['2027-06-24', 30, 18],
  ]);
  await page.waitForSelector('.rd-today .wx-fc.on.heat');
  const chip = await page.textContent('.rd-today .wx-fc.on');
  assert.match(chip, /Heatwave tomorrow37° · usually \d+°/);
  assert.ok(page.asked[0].includes('latitude=48.8'), 'asks for the city, not the traveller');
  await page.click('.rd-today .wx-fc.on');
  await page.waitForSelector('.wx-sheet [data-wx="heat"][open]');
  assert.match(await page.textContent('.wx-sheet .wx-fcline'), /37° tomorrow in Paris/);
  assert.match(await page.textContent('.wx-sheet .pk-foot'), /Open-Meteo/);
  // Kept for the day: a second look asks nothing new.
  const n = page.asked.length;
  await page.reload();
  await page.waitForSelector('.rd-today .wx-fc.on.heat');
  assert.equal(page.asked.length, n);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('wx: an ordinary forecast adds nothing; a deep cold snap does', async () => {
  const trip = { trip: ['paris'], days: { paris: 4 }, startDate: '2027-01-20' };
  const calm = await withForecast(trip, '2027-01-21T09:00:00', [
    ['2027-01-21', 7, 2],
    ['2027-01-22', 5, -1],
    ['2027-01-23', 6, 0],
  ]);
  await calm.waitForSelector('.rd-today');
  await calm.waitForTimeout(300);
  assert.equal(await calm.locator('.rd-today .wx-fc.on').count(), 0);
  await calm.context().close();

  // A normal deep-winter night in Montreal or a normal 43° May in Agra is not a cold snap or a
  // heatwave: the usual-season chip covers those, so the forecast stays quiet.
  for (const [id, start, days] of [
    [
      'montreal',
      '2027-01-20',
      [
        ['2027-01-21', -8, -16],
        ['2027-01-22', -10, -19],
        ['2027-01-23', -7, -15],
      ],
    ],
    [
      'agra',
      '2027-05-20',
      [
        ['2027-05-21', 43, 29],
        ['2027-05-22', 44, 30],
        ['2027-05-23', 42, 28],
      ],
    ],
  ]) {
    const p = await withForecast(
      { trip: [id], days: { [id]: 4 }, startDate: start },
      `${days[0][0]}T09:00:00`,
      days,
    );
    await p.waitForSelector('.rd-today');
    await p.waitForTimeout(300);
    assert.equal(await p.locator('.rd-today .wx-fc.on').count(), 0, `${id} usual weather`);
    await p.context().close();
  }

  const snap = await withForecast(trip, '2027-01-21T09:00:00', [
    ['2027-01-21', 1, -6],
    ['2027-01-22', -4, -13],
    ['2027-01-23', 0, -9],
  ]);
  await snap.waitForSelector('.rd-today .wx-fc.on.cold');
  assert.match(
    await snap.textContent('.rd-today .wx-fc.on'),
    /Cold snap tomorrow−13° · usual low −?\d+°/,
  );
  await snap.click('.rd-today .wx-fc.on');
  await snap.waitForSelector('.wx-sheet [data-wx="cold"][open]');
  assert.match(await snap.textContent('.wx-sheet h2'), /old/);
  assert.match(await snap.textContent('.wx-sheet [data-wx="cold"]'), /Meteoalarm/);
  assert.deepEqual(snap.errors, []);
  await snap.context().close();
});

test('wx: a forecast that fails or a phone offline shows nothing and breaks nothing', async () => {
  const state = { trip: ['paris'], days: { paris: 4 }, startDate: '2027-01-20' };
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    allow: ['https://api.open-meteo.com'],
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let asked = 0;
  await page.context().route('https://api.open-meteo.com/**', (r) => {
    asked++;
    r.abort('failed');
  });
  await page.clock.install({ time: new Date('2027-01-21T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  await page.waitForTimeout(300);
  assert.ok(asked >= 1);
  assert.equal(await page.locator('.rd-today .wx-fc.on').count(), 0);
  assert.equal(await page.locator('.rd-today .wx-fc[hidden]').count(), 1);
  // Offline (the phone says so): no ask at all.
  asked = 0;
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
  await page.evaluate(() => localStorage.removeItem('tr-wx-fc'));
  await page.reload();
  await page.waitForSelector('.rd-today');
  await page.waitForTimeout(300);
  assert.equal(asked, 0);
  assert.deepEqual(errors, []);
  await page.context().close();
});
