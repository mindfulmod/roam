// Browser checks for adding a trip photo in one or two taps (src/snap.js): from Today a photo finds
// its stop by time, one that fits no stop asks "Where was this?" with today's places, photos from
// several moments go to the log's catch up, and Undo takes it all back. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, serveDist, openApp, root } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const STATE = {
  trip: ['kyoto', 'tokyo'],
  days: { kyoto: 4, tokyo: 2 },
  startDate: '2027-07-10',
  saved: ['kyoto-fushimi'],
};
const fx = (n) => path.join(root, 'tests/fixtures', n);
// The fixture photos were taken on 12 July 2027 at 09:30, 09:42 and 14:10.
async function today(stops = [], hash = '#/trip') {
  const page = await openApp(browser, origin, { state: STATE, hash });
  await page.clock.install({ time: new Date('2027-07-12T15:00:00') });
  await page.evaluate(
    (stops) => localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops })),
    stops,
  );
  await page.reload();
  return page;
}
const stops = (page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem('roam-trip-log')).stops.map((s) => [
      s.place,
      s.in,
      s.out,
      s.photos.length,
    ]),
  );

test('today: a photo finds the stop it was taken at, with no more taps, and Undo takes it back', async () => {
  const page = await today([
    { uid: 'a1', date: '2027-07-12', in: '09:20', out: '10:30', place: 'kyoto-kiyomizu' },
  ]);
  await page.waitForSelector('.rd-today .sn-row .sn-add.sn-first');
  await page.setInputFiles('.sn-row input.sn-pick', [fx('kyoto-0930.jpg'), fx('kyoto-0942.jpg')]);
  await page.waitForFunction(
    () => document.querySelectorAll('.sn-row .sn-shot img.tl-photo[src]').length === 2,
  );
  assert.equal(await page.locator('.modal').count(), 0, 'a sheet asked where');
  assert.match(await page.innerText('.toast'), /first photo, at Kiyomizu/);
  assert.deepEqual(await stops(page), [['kyoto-kiyomizu', '09:20', '10:30', 2]]);
  assert.equal(await page.locator('.sn-add.sn-first').count(), 0, 'the tile stays wide');
  await page.click('.toast button');
  await page.waitForSelector('.sn-add.sn-first');
  assert.deepEqual(await stops(page), [['kyoto-kiyomizu', '09:20', '10:30', 0]]);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('today: a photo that fits no stop asks where, with places as pictures, in one tap', async () => {
  const page = await today();
  await page.waitForSelector('.sn-row');
  await page.setInputFiles('.sn-row input.sn-pick', fx('kyoto-1410.jpg'));
  await page.waitForSelector('.modal .sn-where');
  const opts = await page.$$eval('.sn-opt[data-action="sn-at"]', (b) => b.map((x) => x.dataset.id));
  assert.ok(opts.length >= 2 && opts.length <= 4, `options: ${opts}`);
  assert.ok(
    opts.every((id) => id.startsWith('kyoto-')),
    `options outside Kyoto: ${opts}`,
  );
  // The photo is read back from the phone's store, so it shows a moment after the sheet does.
  await page.waitForSelector('.sn-peek img.tl-photo[src]', { state: 'attached' });
  const pick = opts[0];
  await page.click(`.sn-opt[data-id="${pick}"]`);
  await page.waitForFunction(() => document.querySelectorAll('.sn-row .sn-shot').length === 1);
  // Taken 50 minutes ago with nothing open: you are still there, so the stop stays open.
  assert.deepEqual(await stops(page), [[pick, '14:05', '', 1]]);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('today: photos from two moments go to the catch up on the log', async () => {
  const page = await today();
  await page.waitForSelector('.sn-row');
  await page.setInputFiles('.sn-row input.sn-pick', [fx('kyoto-0930.jpg'), fx('kyoto-1410.jpg')]);
  await page.waitForSelector('.tl-page .lg-group');
  assert.equal(await page.locator('.lg-group').count(), 2);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('log: with no stop open, the "I\'m here" card has a camera that places the photo', async () => {
  const page = await today(
    [{ uid: 'a1', date: '2027-07-12', in: '09:20', out: '10:30', place: 'kyoto-kiyomizu' }],
    '#/log',
  );
  await page.waitForSelector('.lg-here .sn-logadd');
  await page.setInputFiles('.lg-here input.sn-pick', fx('kyoto-0942.jpg'));
  await page.waitForFunction(
    () => document.querySelectorAll('.tl-list img.tl-photo[src]').length === 1,
  );
  assert.deepEqual(await stops(page), [['kyoto-kiyomizu', '09:20', '10:30', 1]]);
  // Somewhere else from the sheet hands the photo to the catch up, already kept.
  await page.setInputFiles('.lg-here input.sn-pick', fx('kyoto-1410.jpg'));
  await page.waitForSelector('.modal .sn-where');
  await page.click('[data-action="sn-else"]');
  await page.waitForSelector('.lg-group');
  assert.equal(await page.locator('.lg-group').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('today: at a place that holds five, the rest are left out (not asked where) and Swap one keeps the sheet open', async () => {
  const page = await today([
    { uid: 'a1', date: '2027-07-12', in: '09:20', out: '10:30', place: 'kyoto-kiyomizu' },
  ]);
  await page.waitForSelector('.sn-row');
  const two = [fx('kyoto-0930.jpg'), fx('kyoto-0942.jpg')];
  await page.setInputFiles('.sn-row input.sn-pick', [...two, ...two, ...two, two[0]]);
  await page.waitForFunction(
    () => document.querySelectorAll('.sn-row .sn-shot img.tl-photo[src]').length === 5,
  );
  assert.equal(await page.locator('.modal').count(), 0, 'a sheet asked where');
  assert.match(await page.innerText('.toast'), /2 left out: a place holds 5/);
  // One more, taken there too: a toast offers the swap, which opens the stop's sheet on the log.
  await page.setInputFiles('.sn-row input.sn-pick', two[1]);
  await page.waitForFunction(() =>
    /5 photos already/.test(document.querySelector('.toast')?.innerText),
  );
  await page.click('.toast button');
  await page.waitForSelector('.tl-modal .tl-fixphotos .tl-fullnote');
  await page.$eval('[data-action="tl-unphoto"]', (el) => el.click());
  await page.waitForSelector('.tl-modal .tl-fixphotos .tl-addphoto input');
  assert.equal(await page.locator('.tl-modal [data-action="tl-unphoto"]').count(), 4);
  assert.deepEqual(await stops(page), [['kyoto-kiyomizu', '09:20', '10:30', 4]]);
  assert.deepEqual(page.errors, []);
  await page.close();
});
