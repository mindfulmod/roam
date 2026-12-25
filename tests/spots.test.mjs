// Browser checks for small things to spot (src/spots.js, data/spots.json): the city page's row, one
// up close, marking it found and taking that back, the place sheet, Today's folded line and the
// stickers in your own story. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, serveDist, openApp, PHONE } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const spots = JSON.parse(await readFile(new URL('../data/spots.json', import.meta.url)));
const kept = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1') || '{}').spots || {});

test('city page: one opens, is found, stays found, and can be taken back', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.sp-city');
  assert.equal(await page.locator('.sp-city .sp-card').count(), spots.cities.kyoto.length);
  const text = await page.textContent('.sp-city');
  assert.doesNotMatch(text, /\d+ ?(\/|of) ?\d+|points|streak/i, 'nothing to complete');

  const id = 'kyoto-fox-key';
  await page.click(`.sp-card[data-sp="${id}"]`);
  await page.waitForSelector('.sp-sheet');
  assert.match(await page.textContent('.sp-sheet'), /A fox with a key/);
  assert.match(await page.getAttribute('.sp-sheet a', 'href'), /^https:/);
  await page.click('.sp-sheet [data-sp-found]');
  await page.waitForSelector('.sp-sheet.found .sp-was');
  assert.ok((await kept(page))[id]);
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForSelector(`.sp-card.found[data-sp="${id}"]`);

  await page.click(`.sp-card[data-sp="${id}"]`);
  await page.click('[data-sp-undo]');
  await page.waitForSelector('.sp-sheet [data-sp-found]');
  assert.deepEqual(await kept(page), {});
  assert.equal(await page.locator('.sp-card.found').count(), 0);
  assert.deepEqual(page.errors, []);
});

test('no row in a city without any, and the row never pushes a small phone sideways', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/tokyo',
    viewport: { width: 320, height: 640 },
  });
  await page.waitForSelector('.sp-city');
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'no sideways scroll',
  );
  await page.goto(origin + '/#/city/kanazawa');
  await page.waitForFunction(() =>
    /Kanazawa/.test(document.querySelector('.cityhero h1')?.textContent),
  );
  assert.equal(await page.locator('.sp-city').count(), 0);
  assert.deepEqual(page.errors, []);
});

test('place sheet: the one at that place, and none elsewhere', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.sp-city');
  await page.evaluate(() => openPlace('kyoto-nijo'));
  await page.waitForSelector('.placesheet .sp-line');
  assert.match(await page.textContent('.placesheet .sp-place'), /The floor that chirps/);
  await page.evaluate(() => openPlace('kyoto-kinkakuji'));
  await page.waitForFunction(() => !document.querySelector('.placesheet .sp-line'));
  assert.deepEqual(page.errors, []);
});

test('Today: one at a time, folded away, and not one already found', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'], days: { kyoto: 4 }, startDate: '2027-07-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  await page.waitForSelector('.sp-line', { state: 'attached' });
  assert.equal(await page.locator('.sp-line').count(), 1);
  assert.equal(await page.locator('.sp-line').isVisible(), false, 'folded');
  const left = await page.evaluate(() => {
    const here = C.kyoto;
    S.spots = Object.fromEntries(here.spots.map((s) => [s.id, '2027-07-11']));
    return [spTodayHtml(here, { items: [] }), spTodayHtml(here, { to: 'osaka' })];
  });
  assert.deepEqual(left, ['', ''], 'nothing once all are found, or on a travel day');
  assert.deepEqual(page.errors, []);
});

const LOG = {
  v: 1,
  stops: [
    { uid: 'a1', date: '2027-07-10', in: '09:00', out: '11:00', place: 'tokyo-sensoji' },
    { uid: 'a2', date: '2027-07-12', in: '10:00', out: '12:00', place: 'kyoto-kiyomizu' },
    { uid: 'a3', date: '2027-07-13', in: '15:00', out: '17:00', place: 'kyoto-fushimi' },
  ],
};
test('your story: finds are stickers on their day, other trips and cities stay out', async () => {
  const page = await openApp(browser, origin, {
    state: {
      spots: {
        'tokyo-sandals': '2027-07-10',
        'kyoto-three-streams': '2027-07-12',
        // Marked at home a few days later: the last day in Kyoto.
        'kyoto-fox-key': '2027-07-18',
        // Another year, and a city that is not in this story.
        'tokyo-cats': '2026-01-01',
        'paris-sparkle': '2027-07-12',
        // Not a day.
        'tokyo-wine': 'soon',
      },
    },
  });
  await page.evaluate((log) => localStorage.setItem('roam-trip-log', JSON.stringify(log)), LOG);
  await page.clock.install({ time: new Date('2027-07-20T10:00:00') });
  await page.reload();
  await page.goto(origin + '/#/story/my-trip');
  await page.waitForSelector('.sp-story .sp-card');
  const days = await page.$$eval('.sp-story:not([hidden])', (els) =>
    els.map((el) => [...el.querySelectorAll('[data-sp]')].map((b) => b.dataset.sp)),
  );
  assert.deepEqual(days, [['tokyo-sandals'], ['kyoto-three-streams'], ['kyoto-fox-key']]);
  await page.setViewportSize(PHONE);
  // Left to itself the click scrolls the sticker to the foot of the screen, where the tab bar slides
  // back in: now and then it did so between press and release, and the tap was lost. So first bring
  // the sticker to the open space between the map and the bar.
  const fox = '.sp-story [data-sp="kyoto-fox-key"]';
  await page.$eval(fox, (el) => {
    const map = document.querySelector('.story-mapcol').getBoundingClientRect().height;
    scrollBy(0, el.getBoundingClientRect().top - map - 120);
  });
  await page.click(fox);
  await page.waitForSelector('.sp-sheet.found');
  assert.deepEqual(page.errors, []);
});
