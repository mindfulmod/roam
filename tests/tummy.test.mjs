// Browser checks for Happy tummy (src/tummy.js): the Practical card where the water needs care
// (Delhi skips ice, Bangkok's restaurant ice is fine), none in Tokyo, and the pack rows.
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

const tile = (page, n) => page.textContent(`.tmcard .tm-tile:nth-child(${n})`);

test('Delhi: six tiles, skip the ice, if it happens; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/delhi?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.tmcard');
  assert.equal(await page.locator('.tmcard .tm-tile').count(), 6);
  assert.match(await tile(page, 2), /Ice\s*Skip it/);
  assert.match(await page.textContent('.tmcard .tm-warn'), /past 3 days/);
  assert.match(await page.textContent('#pr-tummy .pr-fact'), /Sealed water bottles/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.tmcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.goto(`${origin}/#/city/bangkok?tab=arrival&card=all`);
  await page.waitForSelector('.tmcard');
  assert.match(await tile(page, 2), /Ice\s*Fine in restaurants/);
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('#city-help', { state: 'visible' });
  assert.ok(!(await page.$('#pr-tummy')));
  assert.deepEqual(page.errors, []);
});

test('A Tokyo and Bangkok trip packs rehydration salts and gel for Bangkok', async () => {
  const state = {
    trip: ['tokyo', 'bangkok'],
    days: { tokyo: 3, bangkok: 3 },
    startDate: '2027-03-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  const pack = await page.textContent('.pk-sheet');
  assert.match(pack, /Rehydration salts\s*Bangkok/);
  assert.match(pack, /Hand gel/);
  assert.deepEqual(page.errors, []);
});
