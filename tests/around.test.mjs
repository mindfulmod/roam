// Browser checks for Getting around (src/around.js): the city's card on the Practical tab (ways to
// pay, rough fares in local money and yours, apps, the last ride) and, in Today, walk or ride
// minutes between the day's stops, each a link to directions. Run `npm run build` first.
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

const CAD = { budget: { origin: 'toronto', currency: 'CAD' } };

test('city page: Getting around card with pay, fares, apps and last ride', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.aroundcard');
  const pays = await page.$$eval('.mv-pay', (xs) => xs.map((x) => x.textContent));
  assert.match(pays[0], /Suica/);
  assert.ok(pays.some((p) => /not JR/.test(p)));
  const tiles = await page.textContent('.mv-tiles');
  assert.match(tiles, /One ride/);
  assert.match(tiles, /¥180–330/);
  assert.match(tiles, /≈ CA\$/);
  assert.match(tiles, /About 12:30 am/);
  assert.match(await page.textContent('.mv-apps'), /GO/);
  // Its tile is one of the shown ones, and the guide's "Without a car" row sits in it, said once.
  assert.ok(await page.$('.pr-main #pr-around #qg-transit'));
  assert.equal(await page.$$eval('#qg-transit', (x) => x.length), 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Today: walk or ride minutes between stops, from the stay, and the pay line', async () => {
  const state = {
    ...CAD,
    trip: ['tokyo', 'kyoto'],
    days: { tokyo: 3, kyoto: 2 },
    startDate: '2027-07-10',
    stays: { tokyo: { label: 'Hotel', address: 'Ginza', lat: 35.671, lon: 139.765 } },
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  const stops = (await page.$$('.rd-today .rd-stop')).length;
  assert.ok(stops > 0);
  // One leg into every stop, the first from the stay.
  assert.equal((await page.$$('.rd-today .mv-leg')).length, stops);
  assert.ok(await page.$('.rd-stops > .mv-from + .mv-leg'));
  const leg = await page.$eval('.rd-today .mv-leg', (a) => ({
    href: a.href,
    label: a.getAttribute('aria-label'),
  }));
  assert.match(leg.href, /google\.com\/maps\/dir\/.*travelmode=(walking|transit)/);
  assert.match(leg.label, /(min walk|by train or bus) to .+: directions$/);
  assert.match(await page.textContent('.rd-today .mv-today'), /Suica.*Last ride about 12:30 am/);
  // In the morning the pay line waits in More for today (it leads in the evening).
  assert.equal(await page.locator('.rd-today .rd-now .mv-today').count(), 0);
  await page.click('.rd-today .rd-more > summary');
  await page.click('.rd-today .mv-today');
  await page.waitForSelector('#qg-around');
  assert.match(page.url(), /#\/city\/tokyo\?tab=arrival$/);
  assert.deepEqual(page.errors, []);
});

test('a city without a card still gets leg times in Today', async () => {
  const state = { trip: ['accra'], days: { accra: 3 }, startDate: '2027-07-10' };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  // A city new to the app has no card yet: take Accra's away.
  await page.route(/\/city\/accra\./, async (r) => {
    const res = await r.fetch(),
      detail = await res.json();
    assert.ok(detail.c.around, 'Accra has a card to take away');
    delete detail.c.around;
    await r.fulfill({ response: res, json: detail });
  });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  const stops = (await page.$$('.rd-today .rd-stop')).length;
  if (stops > 1) assert.equal((await page.$$('.rd-today .mv-leg')).length, stops - 1);
  // A boolean, not the element: a failed check on a page handle prints a huge object.
  assert.equal(Boolean(await page.$('.rd-today .mv-today')), false);
  assert.deepEqual(page.errors, []);
});
