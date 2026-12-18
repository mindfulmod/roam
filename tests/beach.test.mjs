// Browser checks for At the beach (src/beach.js, data/beach.json): the Practical card (beach
// photos, flags by country, the rip, lifeguards, notes, sunscreen rule), only where beaches are
// among the places, plus Today's beach line and the pack row. Run `npm run build` first.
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

const flags = (page) => page.$$eval('.bc-flags b', (b) => b.map((x) => x.textContent));

test('Gold Coast: swim between the flags, the rip, beaches as photos', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/gold-coast?tab=arrival&card=all',
  });
  await page.waitForSelector('.bccard');
  assert.deepEqual(await flags(page), ['Swim between these', 'No swimming']);
  assert.equal(await page.locator('.bc-spot').count(), 1);
  assert.match(await page.textContent('.bc-rip'), /swim sideways/);
  assert.match(await page.textContent('.bccard'), /Rips are the big danger/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Phuket: coloured flags and the marine park sunscreen rule; Ohrid: a lake, no flags; Bayeux: none', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/phuket?tab=arrival&card=all',
  });
  await page.waitForSelector('.bccard');
  assert.deepEqual(await flags(page), [
    'Calm',
    'Take care',
    'No swimming',
    'Jellyfish or stingers',
  ]);
  assert.match(await page.textContent('.bccard'), /oxybenzone/);
  await page.goto(`${origin}/#/city/ohrid?tab=arrival&card=all`);
  await page.waitForSelector('.bccard');
  assert.ok(!(await page.$('.bc-flags')));
  assert.ok(!(await page.$('.bc-rip')));
  await page.goto(`${origin}/#/city/bayeux?tab=arrival&card=all`);
  await page.waitForSelector('.pr-board');
  assert.ok(!(await page.$('#pr-beach')));
  assert.deepEqual(page.errors, []);
});

test('A Honolulu trip: mineral sunscreen in the pack list; a beach day gets its line', async () => {
  const page = await openApp(browser, origin, { state: {}, hash: '#/city/honolulu' });
  await page.waitForSelector('.cityhero, .city-hero, h1');
  const beach = await page.evaluate(() => bcBeaches(C.honolulu)[0]?.id);
  assert.ok(beach);
  const state = {
    trip: ['honolulu'],
    days: { honolulu: 3 },
    startDate: '2027-07-10',
    plan: { honolulu: [beach] },
  };
  const trip = await openApp(browser, origin, { state, hash: '#/trip' });
  await trip.clock.install({ time: new Date('2027-07-06T09:00:00') });
  await trip.reload();
  await trip.waitForSelector('.rd-ready');
  await trip.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await trip.waitForSelector('.pk-sheet');
  assert.match(await trip.textContent('.pk-sheet'), /Mineral \(reef-safe\) sunscreen/);
  const line = await trip.evaluate((id) => bcTodayHtml(C.honolulu, { items: [P[id]] }), beach);
  assert.match(line, /Read the flag/);
  assert.equal(await trip.evaluate(() => bcTodayHtml(C.honolulu, { items: [] })), '');
  assert.deepEqual(page.errors, []);
  assert.deepEqual(trip.errors, []);
});
