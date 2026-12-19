// Browser checks for Smoking and vapes (src/smoke.js): Bangkok's vape ban and beach line,
// Tokyo's marked spots, Milan's city rule, none in Lisbon, and the Ready to go row.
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

const tile = (page, n) => page.textContent(`.smcard .sm-tile:nth-child(${n})`);

test('Bangkok ban, Tokyo marked spots, Milan city rule, none in Lisbon; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/bangkok?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.smcard');
  assert.equal(await page.locator('.smcard .sm-tile').count(), 3);
  assert.match(await tile(page, 1), /Vapes\s*Against the law/);
  assert.match(await page.textContent('.smcard .sm-warn'), /Leave the vape at home/);
  assert.match(await page.textContent('.smcard'), /beaches/);
  assert.match(await page.textContent('#pr-smoke .pr-fact'), /Vapes are against the law/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.smcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('.smcard');
  assert.match(await tile(page, 2), /Smoking\s*Marked spots/);
  assert.ok(!(await page.$('.smcard .sm-warn')));
  await page.goto(`${origin}/#/city/milan?tab=arrival&card=all`);
  await page.waitForSelector('.smcard');
  assert.match(await tile(page, 1), /Vapes\s*Allowed/);
  assert.match(await page.textContent('.smcard'), /10 m from others/);
  await page.goto(`${origin}/#/city/lisbon?tab=arrival&card=all`);
  await page.waitForSelector('#city-help', { state: 'visible' });
  assert.ok(!(await page.$('#pr-smoke')));
  assert.deepEqual(page.errors, []);
});

test('A Singapore and Bangkok trip: Leave the vape at home names both', async () => {
  const state = {
    trip: ['singapore', 'bangkok'],
    days: { singapore: 3, bangkok: 3 },
    startDate: '2027-03-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.waitForSelector('.rd-ready');
  assert.match(await page.textContent('.rd-ready'), /Leave the vape at home/);
  assert.match(
    await page.textContent('.rd-ready'),
    /Vapes are banned in Singapore (and|&) Thailand/,
  );
  assert.deepEqual(page.errors, []);
});
