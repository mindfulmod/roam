// Browser checks for crossing the street (data/drive.json cross, src/drive.js): Hanoi's Driving
// card line and Today's line on the first day, Delhi says look right first, Paris says nothing.
// Run `npm run build` first.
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

test('Driving card: Hanoi crossing line; none in Paris', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/hanoi?tab=arrival&card=all',
  });
  await page.waitForSelector('#qg-drive');
  assert.match(await page.textContent('#qg-drive .dv-cross'), /never stop or run/);
  await page.goto(`${origin}/#/city/paris?tab=arrival&card=all`);
  await page.waitForSelector('#qg-drive');
  assert.ok(!(await page.$('#qg-drive .dv-cross')));
  assert.deepEqual(page.errors, []);
});

for (const [id, re] of [
  ['hanoi', /Crossing the street\s*Scooters flow around you/],
  ['delhi', /Look right first\s*Traffic rarely stops/],
]) {
  test(`Today, first day in ${id}: ${re}`, async () => {
    const state = { trip: [id], days: { [id]: 3 }, startDate: '2027-03-10' };
    const page = await openApp(browser, origin, { state, hash: '#/' });
    await page.clock.install({ time: new Date('2027-03-10T03:00:00Z') });
    await page.goto(origin + '/#/trip');
    await page.waitForSelector('.rd-today');
    assert.match(await page.textContent('.rd-today .dv-today'), re);
    assert.deepEqual(page.errors, []);
  });
}
