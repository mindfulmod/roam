// Browser checks for Hay fever (src/pollen.js, data/pollen.json): the Ready to go row and pack
// row on a Japan spring trip, the live high-pollen chip from a stand-in Open-Meteo air answer,
// and the quiet season line. Run `npm run build` first.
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

test('Japan in March: cedar pollen row, tablets in the pack list; Okinawa has none', async () => {
  const state = {
    trip: ['tokyo', 'okinawa'],
    days: { tokyo: 3, okinawa: 3 },
    startDate: '2027-03-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-02-20T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  const row = await page.evaluate(() => poReadyRow());
  assert.equal(row.short, 'Cedar pollen in Japan');
  assert.match(row.more, /Tokyo/);
  assert.ok(!/Okinawa/.test(row.more));
  assert.match(row.more, /masks everywhere/);
  const pack = await page.evaluate(() => poPackRows());
  assert.deepEqual(pack[0].why, ['Tokyo']);
  // In July: nothing.
  await page.evaluate(() => (S.startDate = '2027-07-10'));
  assert.equal(await page.evaluate(() => poReadyRow()), null);
  assert.deepEqual(page.errors, []);
});

async function withAir(state, clock, grass) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', allow: [AQ_API] });
  await page.context().route(`${AQ_API}/**`, (r) => {
    const time = [],
      us_aqi = [],
      grass_pollen = [];
    for (const [day, n] of grass)
      for (let h = 0; h < 24; h++) {
        time.push(`${day}T${String(h).padStart(2, '0')}:00`);
        us_aqi.push(30);
        grass_pollen.push(h === 13 ? n : 5);
      }
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ hourly: { time, us_aqi, grass_pollen } }),
    });
  });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  return page;
}

test('Paris in June: high grass pollen today shows a chip that opens the steps', async () => {
  const trip = { trip: ['paris'], days: { paris: 4 }, startDate: '2027-06-10' };
  const page = await withAir(trip, '2027-06-11T08:00:00', [
    ['2027-06-11', 85],
    ['2027-06-12', 20],
    ['2027-06-13', 10],
  ]);
  await page.waitForSelector('.rd-today .po-fc.on');
  assert.match(
    await page.textContent('.po-fc.on'),
    /High pollen today\s*Grass · tablets before you go out/,
  );
  await page.click('.po-fc.on');
  await page.waitForSelector('.po-sheet');
  assert.match(await page.textContent('.po-sheet'), /High grass pollen today/);
  assert.match(await page.textContent('.po-sheet .po-when'), /Grass pollen\s*May to Jul/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('Low pollen in season: no chip, a quiet line in More', async () => {
  const trip = { trip: ['paris'], days: { paris: 4 }, startDate: '2027-06-10' };
  const page = await withAir(trip, '2027-06-11T08:00:00', [
    ['2027-06-11', 12],
    ['2027-06-12', 20],
    ['2027-06-13', 10],
  ]);
  await page.waitForSelector('.rd-today');
  await page.waitForFunction(() => localStorage.getItem('tr-air-fc'));
  assert.ok(!(await page.$('.po-fc.on')));
  assert.match(await page.textContent('.rd-today .rd-more'), /Grass pollen season/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
