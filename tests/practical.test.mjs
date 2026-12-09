// Browser checks for the Practical tab board (src/practical.js): every card folds into a picture
// tile, a tap opens it across the row, links open one tile, the trip's part leads, and facts that
// used to repeat between cards are said once. Run `npm run build` first.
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

const TRIP = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 3, kyoto: 2, osaka: 2 },
  startDate: '2027-07-10',
};
const phases = (page) => page.$$eval('.pr-ph', (hs) => hs.map((h) => h.firstChild.textContent));

test('Practical tab: picture tiles in trip order, all folded, short', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/tokyo?tab=arrival',
    viewport: { width: 360, height: 740 },
  });
  await page.waitForSelector('.pr-board');
  assert.deepEqual(await phases(page), [
    'Before you go',
    'Arriving',
    'Day to day',
    'Help and going home',
  ]);
  const keys = await page.$$eval('.pr-tile', (t) => t.map((x) => x.dataset.key));
  for (const k of [
    'guide',
    'entry',
    'wx',
    'money',
    'connect',
    'arrive',
    'stay',
    'around',
    'eat',
    'help',
    'leave',
  ])
    assert.ok(keys.includes(k), k);
  // Nothing open; each tile has a picture, a name and a fact, and is a big enough tap.
  assert.equal(await page.$('.pr-tile[open]'), null);
  for (const t of await page.$$('.pr-tile')) {
    assert.ok(await t.$('.pr-pic > *'));
    assert.ok((await t.$eval('.pr-words b', (b) => b.textContent.trim())).length);
    const box = await (await t.$('summary')).boundingBox();
    assert.ok(box.height >= 44 && box.width >= 120, JSON.stringify(box));
  }
  assert.match(await page.textContent('#pr-money .pr-fact'), /¥8,700–19,000 a day/);
  assert.match(await page.textContent('#pr-arrive .pr-fact'), /HND · NRT/);
  // The quick guide tile puts one fact a line, no dot left at the start of a line.
  assert.deepEqual(await page.$$eval('#pr-guide .pr-line', (l) => l.map((x) => x.textContent)), [
    'Pickpockets: low',
    'English: some',
  ]);
  assert.match(await page.textContent('#pr-connect .pr-fact'), /No adapter needed/);
  // Two tiles a row on a phone; the whole board is far shorter than the cards were.
  const [a, b] = await page.$$('#pr-h-before + .pr-grid > .pr-tile');
  assert.equal((await a.boundingBox()).y, (await b.boundingBox()).y);
  assert.ok((await (await page.$('.pr-board')).boundingBox()).height < 1700);
  // A tap opens the card across the row with its own subtitle on the bar.
  await page.click('#pr-entry > summary');
  await page.waitForSelector('#qg-entry', { state: 'visible' });
  const open = await (await page.$('#pr-entry')).boundingBox();
  assert.ok(open.width > 300);
  assert.match(await page.textContent('#pr-entry .pr-sub'), /Getting into Japan/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  // Open all, then fold all.
  await page.click('[data-action="pr-all"]');
  assert.equal(await page.$('.pr-tile:not([open])'), null);
  await page.click('[data-action="pr-all"]');
  assert.equal(await page.$('.pr-tile[open]'), null);
  assert.deepEqual(page.errors, []);
});

test('Practical tab: a link opens one tile; a quick guide stamp opens the tile holding its row', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo?tab=arrival&card=money' });
  await page.waitForSelector('#city-money', { state: 'visible' });
  assert.equal(await page.$$eval('.pr-tile[open]', (t) => t.length), 1);
  await page.evaluate(() => (location.hash = '#/city/tokyo'));
  await page.waitForSelector('.qg-stamp.qg-transit-5');
  await page.click('.qg-stamp.qg-transit-5');
  await page.waitForSelector('#pr-around[open] #qg-transit[open].qg-flash');
  assert.deepEqual(page.errors, []);
});

test('Practical tab: the part of the trip you are in comes first', async () => {
  const at = async (hash, time) => {
    const page = await openApp(browser, origin, { state: TRIP, hash });
    await page.clock.install({ time: new Date(time) });
    await page.reload();
    await page.waitForSelector('.pr-board');
    const r = [await phases(page), await page.textContent('.pr-phase.now .pr-nowtag')];
    await page.context().close();
    return r;
  };
  let [p, tag] = await at('#/city/tokyo?tab=arrival', '2027-07-11T10:00:00');
  assert.equal(p[0], 'Day to day');
  assert.match(tag, /You are here/);
  [p, tag] = await at('#/city/kyoto?tab=arrival', '2027-07-11T10:00:00');
  assert.equal(p[0], 'Arriving');
  assert.match(tag, /You arrive soon/);
  [p, tag] = await at('#/city/osaka?tab=arrival', '2027-07-18T10:00:00');
  assert.equal(p[0], 'Help and going home');
  assert.match(tag, /Your last day/);
  [p, tag] = await at('#/city/osaka?tab=arrival', '2027-06-01T10:00:00');
  assert.equal(p[0], 'Before you go');
  assert.match(tag, /Your trip is coming/);
});

test('Practical tab: facts once each across the cards', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo?tab=arrival&card=all' });
  await page.waitForSelector('.moneycard');
  // Tipping, cash or card: only in Money (the full words in its tips).
  assert.equal(await page.$('#qg-tip'), null);
  assert.equal(await page.$('#qg-pay'), null);
  assert.match(await page.textContent('.mn-tips'), /tip/i);
  // Emergency numbers: only as call buttons in Something wrong?
  assert.doesNotMatch(await page.textContent('.qg-tags'), /Emergency/);
  assert.match(await page.textContent('.helpcard'), /110/);
  // "Without a car" lives in Getting around, What to eat in How eating works.
  assert.equal(await page.$('#city-guide #qg-transit'), null);
  assert.ok(await page.$('.aroundcard #qg-transit'));
  assert.equal(await page.$('#city-guide #qg-food'), null);
  // The When to go note sits in the weather tile.
  assert.ok(await page.$('#pr-wx .pr-when'));
  assert.deepEqual(page.errors, []);
});

test('Practical tab: a city with no quick guide keeps its notes as tiles', async () => {
  const id = await (async () => {
    const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
    await page.waitForFunction(() => typeof C !== 'undefined' && C.tokyo?.items?.length);
    const r = await page.evaluate(
      () => Object.values(C).find((c) => !c.guide && !c.countryGuide && c.gettingAround)?.id || '',
    );
    await page.context().close();
    return r;
  })();
  if (!id) return; // every city has a guide now
  const page = await openApp(browser, origin, { hash: `#/city/${id}?tab=arrival` });
  await page.waitForSelector('#pr-oldaround');
  assert.deepEqual(page.errors, []);
});
