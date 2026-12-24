// The page for this moment: home, a city and the trip lead with what helps a first-time visitor,
// someone planning months ahead, and someone on the trip. Run `npm run build` first.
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
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 3 },
  startDate: '2027-07-10',
  saved: ['tokyo-sensoji', 'kyoto-fushimi'],
};
async function at(hash, time, state = TRIP) {
  const page = await openApp(browser, origin, { state, hash });
  await page.clock.install({ time: new Date(time) });
  await page.reload();
  return page;
}
// The given parts of the page, in the order they come down it.
const order = (page, parts) =>
  page.evaluate(
    (l) =>
      l
        .map((s) => [s, document.querySelector(s)])
        .filter(([, el]) => el)
        .sort(([, a], [, b]) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))
        .map(([s]) => s),
    parts,
  );

test('a city you are reading about: facts, then the list, then the extras', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.sp-city');
  const want = ['.topfive', '.cityglance', '.citytabs', '#city-places', '.sp-city', '.cp-torn'];
  want.push('.likerow', '.jn-doors', '.alsofrom');
  assert.deepEqual(await order(page, [...want].reverse()), want);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the city you are in today: small things to spot first, when to go last', async () => {
  const page = await at('#/city/tokyo', '2027-07-11T09:00:00');
  await page.waitForSelector('.sp-city');
  const want = ['.topfive', '.qg-stamps', '.sp-city', '.citytabs', '#city-places', '.cityglance'];
  assert.deepEqual(await order(page, [...want].reverse()), want);
  // The next city on the same trip is still one to read about.
  await page.evaluate(() => (location.hash = '#/city/kyoto'));
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Kyoto');
  await page.waitForSelector('.sp-city');
  assert.deepEqual(await order(page, ['.sp-city', '.cityglance']), ['.cityglance', '.sp-city']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a city where a walk starts keeps the walk at the top', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/santiago-de-compostela' });
  await page.waitForSelector('.jn-doors');
  assert.deepEqual(await order(page, ['.citytabs', '.jn-doors']), ['.jn-doors', '.citytabs']);
  await page.context().close();
});

test('months ahead the days are an outline; a month before, day 1 opens', async () => {
  const far = await at('#/trip', '2026-12-10T10:00:00');
  await far.waitForSelector('details.daycard');
  assert.equal(await far.locator('details.daycard[open]').count(), 0);
  assert.deepEqual(await order(far, ['#day-plans', '.tripplan']), ['.tripplan', '#day-plans']);
  await far.context().close();
  const near = await at('#/trip', '2027-06-20T10:00:00');
  await near.waitForSelector('details.daycard');
  assert.deepEqual(
    await near.$$eval('details.daycard[open]', (l) => l.map((d) => d.dataset.keep)),
    ['day-1'],
  );
  await near.context().close();
});

test('on the trip: days before the route, days gone in one fold, and it opens for a link', async () => {
  // Day 5, in the morning: Tokyo 3 days, a travel day, then Kyoto.
  const page = await at('#/trip', '2027-07-14T08:00:00');
  await page.waitForSelector('.days-gone');
  assert.deepEqual(await order(page, ['.tripplan', '#day-plans', '.rd-today']), [
    '.rd-today',
    '#day-plans',
    '.tripplan',
  ]);
  assert.match(await page.innerText('.days-gone > summary'), /Days 1 to 4/);
  assert.equal(await page.locator('.days-gone .daycard').count(), 4);
  assert.equal(await page.locator('#day-plans > .daycard').count(), 3);
  assert.equal(await page.locator('#day-plans > .sectionhead').count(), 1, 'Tokyo is behind you');
  assert.equal(await page.locator('details.daycard[open]').count(), 0, 'Today says it above');
  await page.evaluate(() => rdOpenDay(2));
  assert.ok(await page.locator('details[data-keep="day-2"]').isVisible());
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('home on a trip day keeps other trips at the foot, one tap away', async () => {
  const page = await at('#/', '2027-07-11T09:00:00');
  await page.waitForSelector('.hn-ticket');
  assert.deepEqual(await order(page, ['.home-more', '#browse-results', '.hn-ticket']), [
    '.hn-ticket',
    '#browse-results',
    '.home-more',
  ]);
  assert.equal(await page.locator('.home-more a[href="#/weekend"]').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
