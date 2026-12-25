// Browser checks for eating abroad (src/food.js): How eating works on the Practical tab, and My
// food card (pick once, then big local words with English beneath). Run `npm run build` first.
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

test('city page: How eating works card for Japan', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/kyoto?tab=arrival&card=all',
  });
  await page.waitForSelector('.eatcard');
  assert.match(await page.textContent('.fd-how'), /ticket at the machine/);
  // Tap water is said in the quick guide and tipping in Money, not here again.
  const tiles = await page.textContent('.fd-tiles');
  assert.doesNotMatch(tiles, /Tap water|tipping/i);
  assert.match(await page.textContent('#qg-water'), /Drink from the tap/);
  assert.match(await page.textContent('.moneycard'), /No tipping/);
  assert.match(await page.textContent('.eatcard .fd-what'), /What to eat here/);
  // With nothing picked, all three diets show.
  assert.equal((await page.$$('.fd-diet-row')).length, 3);
  assert.match(await page.textContent('.fd-diets-list'), /Veggie · hard/);
  // Eating is one of the shown tiles.
  assert.ok(Boolean(await page.$('.pr-main #pr-eat')));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('food card: pick vegetarian and peanuts, see it in Japanese', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.eatcard');
  await page.click('.eatcard [data-action="food"]');
  await page.waitForSelector('.fd-pick');
  assert.ok(await page.$eval('.fd-pick [data-action="food"]', (b) => b.disabled));
  await page.click('[data-action="fd-diet"][data-key="veg"]');
  await page.click('[data-action="fd-pick"][data-key="allergic:peanut"]');
  assert.equal(
    await page.$eval('[data-key="dont:fish"]', (b) => b.getAttribute('aria-pressed')),
    'true',
  );
  await page.click('.fd-pick [data-action="food"]');
  await page.waitForSelector('.fd-card');
  const card = await page.textContent('.fd-card');
  assert.match(card, /食べられないもの/);
  assert.match(card, /肉/);
  assert.match(card, /落花生/);
  assert.match(card, /ごく少量でも/);
  assert.match(card, /Peanuts/);
  // Picks are kept: the city card now shows only the veggie row.
  await page.click('[data-action="close-modal"]');
  await page.reload();
  await page.waitForSelector('.eatcard');
  assert.equal((await page.$$('.fd-diet-row')).length, 1);
  assert.match(await page.textContent('.eatcard [data-action="food"]'), /My food card/);
  assert.deepEqual(page.errors, []);
});

test('food card: a language without food words gets English and a translate link', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/reykjavik?tab=arrival&card=all',
  });
  await page.evaluate(() =>
    localStorage.setItem('tr-food', JSON.stringify({ dont: [], allergic: ['sesame'] })),
  );
  await page.reload();
  await page.waitForSelector('#city-help');
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => foodOpen('reykjavik'));
  await page.waitForSelector('.fd-card');
  assert.match(await page.textContent('.fd-card'), /I am allergic to:[\s\S]*Sesame/);
  const href = await page.$eval('.fd-note a', (a) => a.href);
  assert.match(href, /translate\.google\.com\/.*tl=is/);
  assert.deepEqual(page.errors, []);
});

test('food card: Arabic reads right to left, English lines stay left to right', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/cairo?tab=arrival&card=all',
  });
  await page.evaluate(() =>
    localStorage.setItem('tr-food', JSON.stringify({ dont: ['pork'], allergic: [] })),
  );
  await page.reload();
  await page.waitForSelector('.eatcard');
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => foodOpen('cairo'));
  await page.waitForSelector('.fd-card');
  assert.equal(await page.$eval('.fd-card', (e) => e.dir), 'rtl');
  assert.equal(await page.$eval('.fd-card small', (e) => e.dir), 'ltr');
  assert.deepEqual(page.errors, []);
});

test('Today and Say it open the food card', async () => {
  const state = { trip: ['osaka'], days: { osaka: 3 }, startDate: '2027-07-10' };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  await page.click('.rd-today [data-action="say"]');
  await page.waitForSelector('.say-sheet [data-action="food"]');
  await page.click('.say-sheet [data-action="food"]');
  await page.waitForSelector('.fd-pick');
  await page.click('[data-action="close-modal"]');
  await page.click('.rd-today [data-action="food"]');
  await page.waitForSelector('.fd-pick');
  assert.deepEqual(page.errors, []);
});
