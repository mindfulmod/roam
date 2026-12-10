// Browser checks for On your own (src/solo.js, data/solo.json): the card on the Practical tab
// (eating alone, Just me in local words, places easy alone, meet people) and the quiet "Easy
// alone" mark in What now?. Run `npm run build` first.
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

test('city page: On your own for Tokyo', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.solocard');
  assert.match(await page.textContent('.so-eat'), /Easy to eat alone/);
  assert.match(await page.textContent('.so-eat'), /Ramen counters/);
  assert.equal((await page.$$('.so-eat .so-plates i.on')).length, 3);
  assert.match(await page.textContent('.solocard .so-one b'), /ひとりです/);
  const pics = await page.$$eval('.solocard .so-pic', (b) => b.map((x) => x.dataset.id));
  assert.equal(pics.length, 4);
  assert.ok(pics.includes('tokyo-tsukiji'));
  const links = await page.$$eval('.solocard .so-meet', (a) => a.map((x) => x.href));
  assert.equal(links.length, 3);
  assert.match(links[0], /google\.com\/search\?q=free%20walking%20tour%20Tokyo/);
  assert.ok(Boolean(await page.$('.solocard [data-action="sf-share"]')));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Just me fills the screen', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/paris?tab=arrival&card=all',
  });
  await page.waitForSelector('.solocard .so-one');
  await page.click('.solocard .so-one');
  await page.waitForSelector('.say-big');
  assert.match(await page.textContent('.say-huge'), /Une personne/);
  assert.match(await page.textContent('.say-big'), /Just me, one person/);
  assert.deepEqual(page.errors, []);
});

test('a resort country reads harder, a place without easy spots has no tiles', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/maldives?tab=arrival&card=all',
  });
  await page.waitForSelector('.solocard');
  assert.match(await page.textContent('.so-eat'), /Fewer easy spots for one/);
  assert.equal((await page.$$('.so-eat .so-plates i.on')).length, 1);
  assert.ok(!(await page.$('.solocard .so-pics')));
  assert.deepEqual(page.errors, []);
});

test('What now? marks places easy alone only where it sets them apart', async () => {
  const page = await openApp(browser, origin, {
    state: {
      trip: ['tokyo'],
      days: { tokyo: 3 },
      startDate: '2027-07-10',
      stays: { tokyo: { label: 'Stay', address: 'Shinjuku', lat: 35.69, lon: 139.7 } },
    },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T12:30:00') });
  await page.reload();
  await page.waitForSelector('.nn-mood[data-key=eat]');
  await page.click('.nn-mood[data-key=eat]');
  await page.waitForSelector('.nn-sheet .nn-item');
  assert.equal((await page.$$('.nn-solo')).length, 0, 'Tokyo: nearly all are easy alone');
  assert.deepEqual(page.errors, []);
});
