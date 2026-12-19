// Browser checks for When things open (src/hours.js): Madrid's late meals and kitchen gap on the
// Practical tab, the drawn day, and Today's "Lunch by" line at 1 pm there; Tokyo's line waits
// in More mid-morning. Run `npm run build` first.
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

test('Madrid: lunch 2–4 pm, kitchens close 4–9 pm, the drawn day; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/madrid?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.ohcard');
  const tiles = await page.$$eval('.ohcard .oh-tile', (t) => t.map((x) => x.textContent));
  assert.equal(tiles.length, 4);
  assert.match(tiles[1], /Lunch\s*2–4 pm/);
  assert.match(tiles[2], /Dinner\s*9–11:30 pm/);
  assert.match(tiles[3], /Shops\s*10 am–2 pm, 5–9 pm/);
  assert.match(await page.textContent('.ohcard .oh-gap'), /Kitchens close 4–9 pm\s*Tapas bars/);
  assert.equal(await page.$$eval('.ohcard .oh-eat', (r) => r.length), 3);
  assert.equal(await page.$$eval('.ohcard .oh-shop', (r) => r.length), 2);
  assert.match(await page.textContent('#pr-hours .pr-fact'), /Lunch 2–4 pm\s*Dinner 9–11:30 pm/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.ohcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.getAttribute('class')),
  );
  assert.deepEqual(wide, []);
  assert.deepEqual(page.errors, []);
});

const today = async (state, at) => {
  const page = await openApp(browser, origin, { state, hash: '#/' });
  await page.clock.install({ time: new Date(at) });
  await page.goto(origin + '/#/trip');
  await page.waitForSelector('.rd-today');
  return page;
};

test('Today in Madrid at 1 pm: Lunch by 3:30 pm leads', async () => {
  // 1 pm in Madrid in June (UTC+2).
  const page = await today(
    { trip: ['madrid'], days: { madrid: 4 }, startDate: '2027-06-20' },
    '2027-06-21T11:00:00Z',
  );
  const line = await page.textContent('.rd-now .oh-today');
  assert.match(line, /Lunch by 3:30 pm/);
  assert.match(line, /Kitchens close 4–9 pm/);
  assert.deepEqual(page.errors, []);
});

test('Today in Tokyo mid-morning: the hours wait in More', async () => {
  // 9 am in Tokyo (UTC+9).
  const page = await today(
    { trip: ['tokyo'], days: { tokyo: 4 }, startDate: '2027-06-20' },
    '2027-06-21T00:00:00Z',
  );
  assert.ok(!(await page.$('.rd-now .oh-today')));
  assert.match(await page.textContent('.rd-more .oh-today'), /Lunch 11 am–2:30 pm/);
  assert.deepEqual(page.errors, []);
});
