// Browser checks for Animals around (src/wild.js): Yellowstone's bison and bears with their
// distances and bear spray, Nara's deer with no number, none in Tokyo, and the pack row.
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

test('West Yellowstone bison 23 m and bears 91 m, Nara deer, none in Tokyo; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/west-yellowstone?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.wdcard');
  const rows = await page.$$eval('.wdcard .wd-row', (r) => r.map((x) => x.textContent));
  assert.equal(rows.length, 2);
  assert.match(rows[0], /Bison.*23 m\s*away/);
  assert.match(rows[1], /Bears.*91 m\s*away/);
  assert.match(await page.textContent('.wdcard'), /Bear spray can’t fly/);
  assert.match(await page.textContent('#pr-wild .pr-fact'), /Bison/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.wdcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.goto(`${origin}/#/city/nara?tab=arrival&card=all`);
  await page.waitForSelector('.wdcard');
  assert.match(await page.textContent('.wdcard .wd-row'), /Deer\s*Feed only deer crackers/);
  assert.ok(!(await page.$('.wdcard .wd-gap')));
  assert.doesNotMatch(await page.textContent('.wdcard'), /Bear spray/);
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('#city-help', { state: 'visible' });
  assert.ok(!(await page.$('#pr-wild')));
  assert.deepEqual(page.errors, []);
});

test('A Jackson and Denver trip packs bear spray for Jackson', async () => {
  const state = {
    trip: ['denver', 'jackson'],
    days: { denver: 2, jackson: 3 },
    startDate: '2027-07-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  assert.match(await page.textContent('.pk-sheet'), /Bear spray, bought there\s*Jackson/);
  assert.deepEqual(page.errors, []);
});
