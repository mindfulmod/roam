// Browser checks for Flying a drone (src/drone.js): Marrakech takes it at customs, Tokyo wants
// a sign-up over 100 g, Lisbon's one EU sign-up, Cusco's permit and Machu Picchu line, and the
// Ready to go row. Run `npm run build` first.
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

const tile = (page, n) => page.textContent(`.drcard .dr-tile:nth-child(${n})`);

test('Marrakech at customs, Tokyo over 100 g, Lisbon EU sign-up, Cusco permit; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/marrakech?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.drcard');
  assert.equal(await page.locator('.drcard .dr-tile').count(), 3);
  assert.match(await tile(page, 1), /In your bag\s*Taken at customs/);
  assert.match(await page.textContent('.drcard .dr-warn'), /Leave it at home/);
  assert.match(await page.textContent('#pr-drone .pr-fact'), /Leave the drone at home/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.drcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('.drcard');
  assert.match(await tile(page, 2), /Sign up online\s*100 g and over/);
  assert.match(await page.textContent('.drcard'), /towns and cities you need a permit/);
  assert.ok(!(await page.$('.drcard .dr-warn')));
  await page.goto(`${origin}/#/city/lisbon?tab=arrival&card=all`);
  await page.waitForSelector('.drcard');
  assert.match(await tile(page, 2), /Sign up online\s*Any with a camera/);
  assert.match(await page.textContent('.drcard'), /One EU sign-up/);
  assert.match(await page.textContent('.drcard .mv-fine'), /Official rules/);
  await page.goto(`${origin}/#/city/cusco?tab=arrival&card=all`);
  await page.waitForSelector('.drcard');
  assert.match(await tile(page, 2), /Permit first\s*Often weeks/);
  assert.match(await page.textContent('.drcard'), /Machu Picchu/);
  assert.deepEqual(page.errors, []);
});

test('A Lisbon and Marrakech trip: Leave the drone at home names Morocco only', async () => {
  const state = {
    trip: ['lisbon', 'marrakech'],
    days: { lisbon: 3, marrakech: 3 },
    startDate: '2027-03-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.waitForSelector('.rd-ready');
  assert.match(await page.textContent('.rd-ready'), /Leave the drone at home/);
  assert.match(await page.textContent('.rd-ready'), /Visitors can’t fly one in Morocco/);
  assert.deepEqual(page.errors, []);
});
