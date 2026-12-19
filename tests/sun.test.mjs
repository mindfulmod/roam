// Browser checks for Strong sun (src/sun.js): the Today chip from the forecast's UV index (a
// stand-in Open-Meteo answer), the sheet, and nothing on a mild day. Run `npm run build` first.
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

async function withUv(state, clock, uv) {
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    allow: ['https://api.open-meteo.com'],
  });
  await page.context().route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        daily: {
          time: uv.map((d) => d[0]),
          temperature_2m_max: uv.map(() => 30),
          temperature_2m_min: uv.map(() => 24),
          uv_index_max: uv.map((d) => d[1]),
        },
      }),
    }),
  );
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  return page;
}

test('Tokyo in July, UV 10.6 rounds to 11: an extreme sun chip in the morning that opens the steps', async () => {
  const trip = { trip: ['tokyo'], days: { tokyo: 4 }, startDate: '2027-07-20' };
  const page = await withUv(trip, '2027-07-21T09:00:00', [
    ['2027-07-21', 10.6],
    ['2027-07-22', 9],
    ['2027-07-23', 8],
    ['2027-07-24', 7],
  ]);
  await page.waitForSelector('.rd-today .rd-now .uv-fc.on');
  assert.match(
    await page.textContent('.uv-fc.on'),
    /Extreme sun\s*UV 11 · shade 11 to 3, hat, sunscreen/,
  );
  await page.click('.uv-fc.on');
  await page.waitForSelector('.uv-sheet');
  assert.equal(await page.locator('.uv-steps li').count(), 4);
  assert.match(await page.textContent('.uv-sheet .uv-now'), /UV 11\s*Extreme sun today/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('A mild UV day adds no chip', async () => {
  const trip = { trip: ['london'], days: { london: 4 }, startDate: '2027-03-20' };
  const page = await withUv(trip, '2027-03-21T09:00:00', [
    ['2027-03-21', 3.2],
    ['2027-03-22', 4],
    ['2027-03-23', 2],
    ['2027-03-24', 3],
  ]);
  await page.waitForSelector('.rd-today');
  await page.waitForFunction(() => localStorage.getItem('tr-wx-fc'));
  assert.ok(!(await page.$('.uv-fc.on')));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
