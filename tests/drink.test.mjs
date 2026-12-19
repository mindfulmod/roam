// Browser checks for A drink here (src/drink.js): the Practical card with the age, where, the
// street and buying it (Tokyo 20, Barcelona's street fines, Bangkok's methanol line), the
// against-the-law block in Riyadh, and the Ready to go row for a Maldives trip.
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

const tile = (page, n) => page.textContent(`.dkcard .dk-tile:nth-child(${n})`);

test('Tokyo 20, Barcelona street fines, Bangkok cheap spirits, Riyadh none; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.dkcard');
  assert.equal(await page.locator('.dkcard .dk-tile').count(), 4);
  assert.match(await tile(page, 1), /20\s*Age/);
  assert.match(await tile(page, 3), /In the street\s*Fine/);
  assert.match(await page.textContent('#pr-drink .pr-fact'), /20 and over/);
  assert.ok(!(await page.$('.dkcard .dk-warn')));
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.dkcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.goto(`${origin}/#/city/barcelona?tab=arrival&card=all`);
  await page.waitForSelector('.dkcard');
  assert.match(await tile(page, 3), /Banned in some areas/);
  assert.match(await page.textContent('.dkcard'), /Fines for drinking in the street/);
  await page.goto(`${origin}/#/city/bangkok?tab=arrival&card=all`);
  await page.waitForSelector('.dkcard');
  assert.match(await page.textContent('.dkcard .dk-warn'), /methanol/);
  assert.match(await tile(page, 4), /Set hours only/);
  await page.goto(`${origin}/#/city/riyadh?tab=arrival&card=all`);
  await page.waitForSelector('.dkcard .dk-none');
  assert.equal(await page.locator('.dkcard .dk-tile').count(), 0);
  assert.match(await page.textContent('#pr-drink .pr-fact'), /Against the law/);
  assert.deepEqual(page.errors, []);
});

test('A Maldives trip gets No alcohol in your bag; a Tokyo trip does not', async () => {
  const state = { trip: ['maldives'], days: { maldives: 5 }, startDate: '2027-03-10' };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.waitForSelector('.rd-ready');
  assert.match(await page.textContent('.rd-ready'), /No alcohol in your bag/);
  const tokyo = await openApp(browser, origin, {
    state: { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-03-10' },
    hash: '#/trip',
  });
  await tokyo.waitForSelector('.rd-ready');
  assert.doesNotMatch(await tokyo.textContent('.rd-ready'), /No alcohol in your bag/);
  assert.deepEqual([...page.errors, ...tokyo.errors], []);
});
