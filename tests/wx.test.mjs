// Browser checks for "Hot or stormy days" (src/wx.js): the city's year on the Practical tab, the
// trip's own months in Ready to go, the sheet's steps and cool swaps, Today's chip, and no row
// for a calm trip. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, openReady } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const JPAUG = {
  trip: ['tokyo', 'kyoto', 'okinawa'],
  days: { tokyo: 3, kyoto: 3, okinawa: 3 },
  startDate: '2027-08-20',
};
async function open(state, clock, hash = '#/trip') {
  const page = await openApp(browser, origin, { state, hash });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  if (clock) {
    await page.clock.install({ time: new Date(clock) });
    await page.reload();
  }
  return page;
}

test('wx: the city year shows heat, tsuyu and typhoon months', async () => {
  const page = await open({}, null, '#/city/tokyo?tab=arrival&card=all');
  await page.waitForSelector('#qg-wx .wx-cell');
  assert.equal(await page.locator('#qg-wx .wx-cell').count(), 12);
  const cls = await page.$$eval('#qg-wx .wx-cell', (x) => x.map((e) => e.className));
  assert.match(cls[5], /\bwet\b/, 'June: rainy season');
  assert.match(cls[7], /storm peak/, 'August: typhoon peak');
  assert.match(cls[7], /\bheat\b/, 'August: hot too');
  assert.match(cls[6], /storm.*wet|wet.*storm/, 'July: tsuyu still shows beside typhoons');
  assert.doesNotMatch(cls[0], /heat|wet|storm/, 'January: calm');
  await page.click('#qg-wx [data-action="wx-open"]');
  await page.waitForSelector('.wx-sheet');
  const folds = await page.$$eval('.wx-sheet .wx-fold', (x) => x.map((e) => e.dataset.wx));
  assert.deepEqual(folds, ['heat', 'wet', 'typhoon']);
  assert.match(await page.textContent('.wx-sheet [data-wx="heat"]'), /call 119/);
  assert.ok((await page.locator('.wx-sheet .wx-cool li').count()) >= 3, 'cool places to swap in');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('wx: a late-August Japan trip gets a row, the sheet and a Today chip', async () => {
  const page = await open(JPAUG, '2027-07-25T10:00:00');
  await page.waitForSelector('.rd-ready');
  await page.click('.rd-ready > summary');
  await openReady(page);
  const row = page.locator('[data-keep="rd-weather"]');
  assert.match(await row.locator('.rd-short').textContent(), /^Hot · typhoon season$/);
  await row.locator('summary').click();
  assert.equal(await row.locator('.wx-cell').count(), 3, 'one August cell per city');
  assert.equal(
    (await row.locator('.wx-cell small').first().textContent()).trim(),
    'Aug',
    'a lone month says its name',
  );
  await row.locator('[data-action="wx-open"]').click();
  await page.waitForSelector('.wx-sheet');
  const says = await page.$$eval('.wx-sheet .wx-city > b small', (x) =>
    x.map((e) => e.textContent),
  );
  assert.deepEqual(says, ['Hot · typhoon peak', 'Hot · typhoon peak', 'Hot · typhoon peak']);
  const folds = await page.$$eval('.wx-sheet .wx-fold', (x) => x.map((e) => e.dataset.wx));
  assert.deepEqual(folds, ['heat', 'typhoon'], 'no rainy season in late August');
  assert.match(await page.textContent('.wx-sheet [data-wx="typhoon"]'), /refunded/);
  await page.context().close();

  const day = await open(JPAUG, '2027-08-21T10:00:00');
  await day.waitForSelector('.rd-today .wx-today');
  assert.match(await day.textContent('.rd-today .wx-today'), /Hot · typhoon season/);
  await day.click('.rd-today .wx-today');
  await day.waitForSelector('.wx-sheet [data-wx="heat"][open]');
  assert.deepEqual(day.errors, []);
  await day.context().close();
});

test('wx: a calm trip has no weather row', async () => {
  const page = await open(
    { trip: ['paris'], days: { paris: 4 }, startDate: '2027-05-10' },
    '2027-04-20T10:00:00',
  );
  await page.waitForSelector('.rd-ready');
  assert.equal(await page.locator('[data-keep="rd-weather"]').count(), 0);
  await page.context().close();
});
