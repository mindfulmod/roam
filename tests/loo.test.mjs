// Browser checks for Toilets and water (src/loo.js, data/loo.json): the card on the Practical tab
// (pay, seat, paper tiles, the seat's buttons, find and refill lines, "Toilet?" in local words)
// and Today's chip. Run `npm run build` first.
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

test('Tokyo: free, paper flushed, the seat buttons, Toilet? big', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.loocard');
  const tiles = await page.$$eval('.lo-tile b', (b) => b.map((x) => x.textContent));
  assert.deepEqual(tiles, ['Free', 'Mostly seated', 'Paper in the toilet']);
  const keys = await page.$$eval('.lo-key b', (b) => b.map((x) => x.textContent));
  assert.deepEqual(keys, ['止', 'おしり', 'ビデ', '流す']);
  assert.match(await page.textContent('.loocard'), /every station, konbini/);
  assert.match(await page.textContent('.loocard'), /vending machines/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.click('.lo-ask');
  await page.waitForSelector('.say-big');
  assert.match(await page.textContent('.say-huge'), /トイレ/);
  assert.deepEqual(page.errors, []);
});

test('Athens: coins, paper in the bin; Bangkok: spray hose', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/athens?tab=arrival&card=all',
  });
  await page.waitForSelector('.loocard');
  const tiles = await page.$$eval('.lo-tile', (b) => b.map((x) => x.textContent));
  assert.match(tiles[0], /Sometimes a fee€0\.50/);
  assert.equal(tiles[2], 'Paper in the bin');
  assert.ok(!(await page.$('.lo-keys')));
  await page.goto(`${origin}/#/city/bangkok?tab=arrival&card=all`);
  await page.waitForSelector('.loocard');
  assert.match(await page.textContent('.loocard'), /spray hose/);
  assert.match(await page.textContent('.loocard'), /Refill machines/);
  assert.deepEqual(page.errors, []);
});

test('Today: the toilets chip waits in More and opens the card', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['rome'], days: { rome: 3 }, startDate: '2027-07-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T12:30:00') });
  await page.reload();
  await page.waitForSelector('.rd-today .rd-more .lo-today', { state: 'attached' });
  assert.match(await page.textContent('.lo-today'), /€1–1\.50/);
  await page.click('.rd-more summary');
  await page.click('.lo-today');
  await page.waitForSelector('#qg-loo', { state: 'visible' });
  assert.match(await page.textContent('#qg-loo'), /Nasoni/);
  assert.deepEqual(page.errors, []);
});
