// Browser checks for "How the trip feels" on the Route tab (src/tripfit.js): pace, a shorter
// way, the big sights and their fixes, and the calm line once all is fine.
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

async function at(state) {
  const page = await openApp(browser, origin, {
    state: { startDate: '2027-07-10', ...state },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-05-01T10:00:00') });
  await page.reload();
  await page.waitForSelector('.trippage .tf-card');
  return page;
}
const openTile = async (page, key) =>
  (await page.$(`.tf-tile[data-id="${key}"].on`)) || page.click(`.tf-tile[data-id="${key}"]`);
const shot = (page, name) =>
  process.env.TF_SHOTS && page.locator('.tf-card').screenshot({ path: `/tmp/tf/${name}.png` });

test('a rushed trip: pace says so, one tap shares days out, undo works', async () => {
  const page = await at({
    trip: ['tokyo', 'hakone', 'kyoto', 'nara', 'osaka'],
    days: { tokyo: 1, hakone: 1, kyoto: 1, nara: 1, osaka: 1 },
  });
  assert.match(await page.textContent('.tf-tile[data-id="pace"]'), /Rushed/);
  // The four steps still ask, so the worry shows on its tile and waits for a tap.
  assert.equal(await page.locator('.ps-card').count(), 1);
  assert.equal(await page.locator('.tf-panel').count(), 0, 'two cards ask at once');
  await openTile(page, 'pace');
  await shot(page, 'rushed');
  for (let i = 0; i < 6; i++) await page.click('[data-action="tf-want"][data-dir="1"]');
  assert.equal(await page.textContent('.tf-fit .ps-step b'), '15');
  await page.click('[data-action="tf-fit"]');
  const days = await page.evaluate(() => S.days);
  assert.equal(
    Object.values(days).reduce((a, b) => a + b, 0),
    11,
    '15 days less 4 travel days',
  );
  assert.ok(Object.values(days).every((d) => d >= 2) || days.nara === 1);
  await page.click('.toast button');
  assert.equal(await page.evaluate(() => S.days.tokyo), 1);
  assert.deepEqual(page.errors, []);
});

test('a way that doubles back: a shorter one, set with one tap', async () => {
  const page = await at({
    trip: ['tokyo', 'osaka', 'hakone', 'kyoto'],
    days: { tokyo: 3, osaka: 3, hakone: 2, kyoto: 3 },
  });
  await openTile(page, 'way');
  assert.match(await page.textContent('.tf-tile[data-id="way"]'), /Zigzag/);
  await shot(page, 'way');
  await page.click('[data-action="tf-way"]');
  assert.deepEqual(await page.evaluate(() => S.trip), ['tokyo', 'hakone', 'kyoto', 'osaka']);
  assert.match(await page.textContent('.tf-tile[data-id="way"]'), /Smooth/);
  assert.deepEqual(page.errors, []);
});

test('big sights: one left out can be added or skipped, then all is calm', async () => {
  const page = await at({
    trip: ['kyoto'],
    days: { kyoto: 4 },
    saved: ['kyoto-fushimi', 'kyoto-kiyomizu'],
  });
  const tile = await page.textContent('.tf-tile[data-id="big"]');
  assert.match(tile, /2\/4/);
  await openTile(page, 'big');
  await shot(page, 'big');
  assert.ok(await page.$('[data-action="tf-add"][data-id="kyoto-kinkakuji"]'));
  await page.click('[data-action="tf-add"][data-id="kyoto-kinkakuji"]');
  assert.ok(await page.evaluate(() => S.saved.includes('kyoto-kinkakuji')));
  assert.match(await page.textContent('.tf-tile[data-id="big"]'), /3\/4/);
  await page.click('[data-action="tf-skip"][data-id="kyoto-arashiyama"]');
  assert.match(await page.textContent('.tf-okline'), /You've got the essentials/);
  await shot(page, 'good');
  assert.deepEqual(page.errors, []);
});

test('sights short of a day are one row a city, skipped together', async () => {
  const page = await at({
    trip: ['rome', 'florence'],
    days: { rome: 1, florence: 1 },
  });
  await openTile(page, 'big');
  const rows = await page.$$eval('.tf-rows li', (l) => l.length);
  assert.equal(rows, 2, 'Rome and Florence, one row each');
  assert.equal(await page.$$eval('.tf-rows [data-action="days"]', (l) => l.length), 2);
  const ids = await page.getAttribute('.tf-rows [data-action="tf-skip"]', 'data-id');
  assert.ok(ids.split(' ').length > 1);
  await page.click('.tf-rows [data-action="tf-skip"]');
  assert.equal(await page.$$eval('.tf-rows li', (l) => l.length), 1);
  assert.deepEqual(page.errors, []);
});

test('I have N days stops where the days can go, and the toast says what was set', async () => {
  const page = await at({ trip: ['nara'], days: { nara: 1 } });
  await openTile(page, 'pace');
  for (let i = 0; i < 25; i++) await page.click('[data-action="tf-want"][data-dir="1"]');
  assert.equal(await page.textContent('.tf-fit .ps-step b'), '21');
  await page.click('[data-action="tf-fit"]');
  assert.match(await page.textContent('.toast'), /21 days shared out/);
});

test('gone once the trip starts', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'], startDate: '2027-07-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  assert.equal(await page.$('.tf-card'), null);
});
