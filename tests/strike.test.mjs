// Browser checks for If there's a strike (src/strike.js): Rome's card with the guaranteed hours
// and the ministry's strike list, none in Tokyo. Run `npm run build` first.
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

test('Rome: several a year, local trains 6–9, the strike list; none in Tokyo; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/rome?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.stcard');
  const tiles = await page.$$eval('.stcard .st-tile', (t) => t.map((x) => x.textContent));
  assert.equal(tiles.length, 4);
  assert.match(tiles[0], /How often\s*Several a year/);
  assert.match(tiles[2], /Still runs\s*Local trains 6–9 am/);
  assert.equal(
    await page.getAttribute('.stcard .fd-actions a', 'href'),
    'https://scioperi.mit.gov.it/',
  );
  assert.match(await page.textContent('#pr-strike .pr-fact'), /Strikes: several a year/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.stcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('#city-help', { state: 'visible' });
  assert.ok(!(await page.$('#pr-strike')));
  assert.deepEqual(page.errors, []);
});
