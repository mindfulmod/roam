// Browser checks for travel days (src/moveday.js, data/moves.json): Today on a travel day (the
// road from check-out to check-in, the train time filling in clock times, seats, big bags, the
// fare, the Fuji window, bags), the day before (send bags ahead), the day plan's travel day, and
// the "Train seats" row in Ready to go. Run `npm run build` first.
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

// Tokyo 4 (10-13 Jul), travel day 14 Jul, Kyoto 3 (15-17), travel day 18 Jul, Osaka 2.
const JAPAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function at(clock, state = JAPAN) {
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .rd-card');
  return page;
}

test('Today on the travel day: road, aim time, seats, big bags, fare, Fuji, bags', async () => {
  const page = await at('2027-07-14T08:00:00');
  const box = page.locator('.rd-today .tv-today');
  await box.waitFor();
  let text = await box.textContent();
  assert.match(await page.textContent('.rd-today h2'), /Tokyo to Kyoto/);
  assert.match(text, /Check out/);
  assert.match(text, /By 10 am/);
  assert.match(text, /Nozomi/);
  assert.match(text, /A train around/);
  assert.match(text, /From 3 pm/);
  assert.match(text, /Book bag space/);
  assert.match(text, /¥14,170/);
  assert.match(text, /Seat E/);
  assert.match(text, /Takkyubin/);
  assert.match(text, /Same day in Kyoto/);
  // The bags fold is open on the day itself.
  assert.ok(await box.locator('details[data-keep="tv-bags"]').evaluate((d) => d.open));
  // A train time fills in the clock times and the free hours before check-in.
  await box.locator('[data-tv-time]').fill('10:30');
  await box.locator('[data-tv-time]').dispatchEvent('change');
  text = await box.textContent();
  assert.match(text, /Leave by 9:45 am/);
  assert.match(text, /There about 12:50 pm/);
  assert.match(text, /1 h free/);
  assert.doesNotMatch(text, /A train around/);
  // Kept after a reload.
  await page.reload();
  await page.waitForSelector('.tv-today');
  assert.match(await page.textContent('.tv-today'), /Leave by 9:45 am/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the day before a move: send big bags today', async () => {
  const page = await at('2027-07-13T09:00:00');
  const text = await page.textContent('.rd-today');
  assert.match(text, /Tomorrow: Shinkansen to Kyoto/);
  assert.match(text, /Send big bags today\?/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the day plan folds the travel day; a free-seat move says just get on', async () => {
  const page = await at('2027-06-01T09:00:00');
  const folds = page.locator('.transferday .tv-fold');
  assert.equal(await folds.count(), 2);
  await folds.nth(1).locator(':scope > summary').click();
  const text = await folds.nth(1).textContent();
  assert.match(text, /Just get on/);
  assert.match(text, /JR Special Rapid or Hankyu/);
  assert.doesNotMatch(text, /Book bag space/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Ready to go: train seats with the day each opens and the July fare rise', async () => {
  // Months ahead: Smart EX (a year ahead) is open, stations not yet.
  const page = await at('2026-12-09T09:00:00');
  await page.locator('.rd-ready > summary').click();
  const row = page.locator('details[data-keep="rd-seats"]');
  await row.waitFor();
  assert.match(await row.locator(':scope > summary').textContent(), /Train seats/);
  assert.match(await row.locator(':scope > summary').textContent(), /1 of 1 open to book/);
  await row.locator(':scope > summary').click();
  const text = await row.textContent();
  assert.match(text, /Tokyo → Kyoto · Nozomi/);
  assert.match(text, /Open now on Smart EX/);
  assert.match(text, /Stations from 14 Jun/);
  assert.match(text, /1 Jul 2027/);
  assert.match(text, /160 cm/);
  assert.doesNotMatch(text, /Kyoto → Osaka/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a move with no stored facts still gets a calm road', async () => {
  const page = await at('2027-07-14T08:00:00', {
    ...JAPAN,
    trip: ['paris', 'london'],
    days: { paris: 4, london: 3 },
  });
  assert.match(await page.textContent('.rd-today h2'), /Paris to London/);
  const text = await page.textContent('.tv-today');
  assert.match(text, /By 11 am/);
  assert.match(text, /Most stays keep bags/);
  assert.doesNotMatch(text, /Takkyubin|Book bag space/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a flight between cities keeps its one line (Airport steps covers it)', async () => {
  const page = await at('2027-07-14T08:00:00', {
    ...JAPAN,
    trip: ['osaka', 'paris'],
    days: { osaka: 4, paris: 3 },
  });
  assert.equal(await page.locator('.tv-today').count(), 0);
  assert.match(await page.textContent('.rd-today'), /Osaka to Paris/);
  assert.equal(await page.locator('.transferday .tv-fold').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.close();
});
