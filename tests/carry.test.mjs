// Browser checks for carrying ID day to day (src/entry.js, data/entry.json carry): the At the
// border tile in Tokyo (the passport itself), Rome (ID) and Paris (a copy is fine), none in
// London, and Today's passport line on a Japan trip day.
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

test('At the border: passport on you in Tokyo, ID in Rome, a copy in Paris, none in London', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('#qg-entry');
  assert.match(
    await page.textContent('#qg-entry .en-carry'),
    /Day to day\s*Passport on you\s*A copy won’t do/,
  );
  // Said once: the guide's rules no longer repeat it.
  assert.doesNotMatch(await page.textContent('#city-help'), /photocopy/);
  for (const [id, re] of [
    ['rome', /ID on you/],
    ['paris', /ID or a copy/],
  ]) {
    await page.goto(`${origin}/#/city/${id}?tab=arrival&card=all`);
    await page.waitForSelector('#qg-entry');
    assert.match(await page.textContent('#qg-entry .en-carry'), re);
  }
  await page.goto(`${origin}/#/city/london?tab=arrival&card=all`);
  await page.waitForSelector('#qg-entry');
  assert.ok(!(await page.$('#qg-entry .en-carry')));
  assert.deepEqual(page.errors, []);
});

test('Today on a Tokyo trip day: Passport on you', async () => {
  const state = { trip: ['tokyo'], days: { tokyo: 4 }, startDate: '2027-07-06' };
  const page = await openApp(browser, origin, { state, hash: '#/' });
  await page.clock.install({ time: new Date('2027-07-07T09:00:00') });
  await page.goto(origin + '/#/trip');
  await page.waitForSelector('.rd-today');
  assert.match(await page.textContent('.rd-today .en-today'), /Passport on you/);
  assert.deepEqual(page.errors, []);
});
