// Browser checks for Food in your bag (src/bag.js): Tokyo's no-meat rule and the declare tile,
// Paris's no meat or cheese from outside Europe, Galápagos's island line, none in Bangkok, and
// the Ready to go row for an Australia and Japan trip.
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

const tile = (page, n) => page.textContent(`.bgcard .bg-tile:nth-child(${n})`);

test('Tokyo declare all, Paris no cheese from home, Galápagos islands, none in Bangkok; 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.bgcard');
  assert.equal(await page.locator('.bgcard .bg-tile').count(), 4);
  assert.match(await tile(page, 1), /Meat\s*Leave it home/);
  assert.match(await tile(page, 4), /Declare all food\s*Up to ¥3 million/);
  assert.match(await page.textContent('.bgcard .bg-warn'), /may be taken, but not fined/);
  assert.match(await page.textContent('#pr-bag .pr-fact'), /Declare all food/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.bgcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.goto(`${origin}/#/city/paris?tab=arrival&card=all`);
  await page.waitForSelector('.bgcard');
  assert.match(await tile(page, 4), /From outside Europe/);
  assert.match(await tile(page, 2), /Cheese and milk\s*Leave it home/);
  assert.match(await page.textContent('.bgcard'), /except bananas/);
  await page.goto(`${origin}/#/city/galapagos?tab=arrival&card=all`);
  await page.waitForSelector('.bgcard');
  assert.equal(await page.locator('.bgcard .bg-tile').count(), 0);
  assert.match(await page.textContent('.bgcard'), /no fresh food, seeds or soil/);
  await page.goto(`${origin}/#/city/bangkok?tab=arrival&card=all`);
  await page.waitForSelector('#city-help', { state: 'visible' });
  assert.ok(!(await page.$('#pr-bag')));
  assert.deepEqual(page.errors, []);
});

test('A Sydney and Tokyo trip: Snacks in your bag names both countries', async () => {
  const state = {
    trip: ['sydney', 'tokyo'],
    days: { sydney: 3, tokyo: 3 },
    startDate: '2027-03-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.waitForSelector('.rd-ready');
  assert.match(await page.textContent('.rd-ready'), /Snacks in your bag/);
  assert.match(await page.textContent('.rd-ready'), /Declare all food in Australia (and|&) Japan/);
  assert.deepEqual(page.errors, []);
});
