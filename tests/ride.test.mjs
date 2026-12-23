// Browser checks for Ride easy (src/ride.js, data/ride.json): the place sheet line for a rough boat
// and a calm one, Ready to go's "Queasy rides" row, the pack list row, Today's line on a rough
// ride day, and the sheet's two tabs (also from the Airport sheet). Run `npm run build` first.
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

test('place sheet: whale watching can be rough, Lake Ashi is calm', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kaikoura' });
  await page.evaluate(() => openPlace('kaikoura-kai-whales'));
  await page.waitForSelector('.rs-place');
  const t = await page.textContent('.rs-place');
  assert.match(t, /Often rough · 2\.5 h/);
  assert.match(t, /Sit low, in the middle/);
  // Pressed in the page: photos are blocked in tests, and the sheet moving as they give up can
  // carry the button out from under a mouse press on a slow machine.
  await page.$eval('.rs-place', (b) => b.click());
  await page.waitForSelector('.rs-sheet');
  assert.match(await page.textContent('.rs-sheet .rs-rows'), /Whale watching/);
  assert.match(await page.textContent('.rs-sheet'), /Pills: 30–60 min before/);
  await page.evaluate(() => openPlace('hakone-hakone-ashi'));
  await page.waitForFunction(() =>
    /Calm water/.test(document.querySelector('.rs-place')?.textContent),
  );
  assert.match(await page.textContent('.rs-place'), /Most feel fine/);
  await page.evaluate(() => openPlace('kaikoura-kai-albatross'));
  await page.waitForFunction(() =>
    /near the back/.test(document.querySelector('.rs-place')?.textContent),
  );
  await page.evaluate(() => openPlace('kyoto-kiyomizu'));
  await page.waitForFunction(() => !document.querySelector('.rs-place'));
  assert.deepEqual(page.errors, []);
});

const NZ = {
  trip: ['christchurch', 'kaikoura'],
  days: { christchurch: 2, kaikoura: 2 },
  startDate: '2027-02-10',
};
test('Ready to go: queasy rides on the trip, pills in the pack list', async () => {
  const page = await openApp(browser, origin, { state: NZ, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-01-20T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  const row = page.locator('details[data-keep="rd-ride"]');
  assert.match(await row.locator('.rd-short').textContent(), /2 rides that can rock/);
  assert.match(await row.textContent(), /Whale watching.*Often rough/);
  assert.match(
    JSON.stringify(await page.evaluate(() => pkList().groups)),
    /Travel sickness pills or ginger/,
  );
  await row.locator('[data-action="rs-open"]').click();
  await page.waitForSelector('.rs-sheet');
  assert.deepEqual(page.errors, []);
});

test('Ready to go: the rides row keeps every row inside a 320 px phone', async () => {
  const page = await openApp(browser, origin, {
    state: NZ,
    hash: '#/trip',
    viewport: { width: 320, height: 568 },
  });
  await page.clock.install({ time: new Date('2027-01-20T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  const wide = await page.evaluate(() => {
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true));
    return [...document.querySelectorAll('.rd-ready details.rd-row')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.dataset.keep);
  });
  assert.deepEqual(wide, []);
  assert.deepEqual(page.errors, []);
});

test('Today: a whale watch day leads with the seat and the pills', async () => {
  const page = await openApp(browser, origin, { state: NZ, hash: '#/trip' });
  // Christchurch days 1-2, travel day 3, Kaikoura days 4-5; the boats fall on day 5.
  await page.clock.install({ time: new Date('2027-02-14T08:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  const has = await page.evaluate(() => rdDayList()[4].items.some((p) => p.ride?.r >= 2));
  assert.ok(has, 'the second Kaikoura day has the boats');
  assert.match(await page.textContent('.rd-today .rd-now'), /often rough.*Pills 30–60 min before/s);
  assert.deepEqual(page.errors, []);
});

test('Nervous flyer: from the Airport sheet, every noise named, no page wider than the phone', async () => {
  const page = await openApp(browser, origin, { state: NZ, hash: '#/trip' });
  await page.waitForFunction(() => typeof flOpen === 'function' && typeof rsOpen === 'function');
  await page.evaluate(() => flOpen('out', 'christchurch'));
  await page.click('.rs-nervous');
  await page.waitForSelector('.rs-sheet .rs-flight');
  const t = await page.textContent('.rs-sheet');
  assert.match(t, /Engines go quieter/);
  assert.match(t, /Belt on whenever you sit/);
  assert.match(t, /FAA/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});
