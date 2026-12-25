// Browser checks for Getting in (src/arrive.js): the city's airports and stations with the easy
// way into town, time and rough cost in local money and yours, and the same help on the day you
// arrive in Today. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

const CAD = { budget: { origin: 'toronto', currency: 'CAD' } };

test('city page: Getting in card with airports, the easy way, time and cost', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.arrivecard');
  const hubs = await page.$$eval('.ar-hub', (xs) =>
    xs.map((x) => x.querySelector('.ar-stamp b')?.textContent),
  );
  assert.deepEqual(hubs.slice(0, 2), ['HND', 'NRT']);
  // Only the first airport is open; the rest fold.
  assert.deepEqual(await page.$$eval('.ar-hub', (xs) => xs.map((x) => x.open)), [
    true,
    false,
    false,
  ]);
  const easy = await page.textContent('.ar-hub[open] .ar-way.easy');
  assert.match(easy, /Keikyu/);
  assert.match(easy, /Shinagawa/);
  assert.match(easy, /15–20 min/);
  assert.match(easy, /¥330/);
  assert.match(await page.textContent('.ar-hub[open] .ar-way.easy .ar-cost small'), /^≈ CA\$\d+$/);
  assert.match(await page.textContent('.arrivecard .ar-tips'), /Suica/);
  // The guide no longer repeats the old one-line note.
  assert.equal(await page.$('#qg-arrival'), null);
  // The card fits a small phone without sideways scrolling.
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('legs in a row: train, then cable car', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/koyasan?tab=arrival&card=all',
  });
  await page.waitForSelector('.arrivecard');
  assert.equal((await page.$$('.ar-way.then')).length, 2);
  assert.match(await page.getAttribute('.ar-way.then', 'aria-label'), /^Then Cable car/);
});

test('arrival day: Today shows the way in, open', async () => {
  const state = {
    ...CAD,
    trip: ['kyoto', 'osaka'],
    days: { kyoto: 3, osaka: 2 },
    startDate: '2027-07-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-10T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.ok(await page.$eval('.rd-arrive', (d) => d.open));
  assert.match(await page.textContent('.rd-arrive .ar-way.easy'), /Haruka/);
  assert.match(await page.textContent('.rd-arrive'), /KIX/);
  assert.deepEqual(page.errors, []);
});

test('a way with no confirmed fare shows its time, and the card says why', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/johannesburg?tab=arrival&card=all',
  });
  await page.waitForSelector('.arrivecard');
  const ways = await page.$$eval('.ar-way', (xs) =>
    xs.map((x) => [x.getAttribute('aria-label'), Boolean(x.querySelector('.ar-cost'))]),
  );
  assert.match(ways[0][0], /^Train: Gautrain to Sandton, 14–15 min, R\s?228/);
  assert.equal(ways[1][1], false);
  assert.match(ways[1][0], /25–50 min$/);
  assert.match(await page.textContent('.arrivecard .ar-fine'), /no fare where/);
  assert.ok(!/undefined|NaN/.test(await page.textContent('.arrivecard')));
  assert.deepEqual(page.errors, []);
});

test('a card claims a check only for what was checked, and the way’s icon sits inside its circle', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/boracay?tab=arrival&card=all',
  });
  await page.waitForSelector('.arrivecard .ar-by', { state: 'attached' });
  const got = await page.evaluate(() => {
    const by = document.querySelector('.ar-by'),
      o = by.getBoundingClientRect(),
      i = by.querySelector('.icon').getBoundingClientRect();
    return {
      fine: ['.arrivecard .ar-fine', '#qg-around .mv-fine'].map(
        (q) => document.querySelector(q)?.textContent,
      ),
      inside: i.left >= o.left && i.right <= o.right,
    };
  });
  // What each card may say follows the data, so checking Boracay later does not break this.
  const read = async (f) =>
      JSON.parse(await readFile(new URL(`../data/${f}.json`, import.meta.url), 'utf8')).cities
        .boracay,
    rough = (await read('arrival')).hubs.map((h) => !!h.rough),
    says = (all, some) =>
      all ? /not checked yet/i : some ? /partly checked Dec 2026/i : /(^|· |\b)checked Dec 2026/i;
  assert.match(got.fine[0], says(rough.every(Boolean), rough.some(Boolean)));
  assert.match(got.fine[1], says((await read('around')).rough));
  assert.ok(got.inside);
  await page.close();
});

test('a card with no fare we could confirm says so', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/kandy?tab=arrival&card=all',
  });
  await page.waitForSelector('.arrivecard');
  assert.equal(await page.$('.arrivecard .ar-cost'), null);
  assert.match(await page.textContent('.arrivecard .ar-fine'), /no fares: we could not confirm/);
  assert.deepEqual(page.errors, []);
});
