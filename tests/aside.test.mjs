// More than one trip planned at once (src/aside.js): the open plan waits whole while another is
// planned, comes back whole, and comes to the front by itself on its first day.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const JAPAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 3 },
  startDate: '2027-07-10',
  checklist: ['passport'],
  lodging: { tokyo: 120 },
  wheels: ['tokyo'],
  people: 4,
  saved: [],
};
const WAITS = {
  id: 'pwait1',
  trip: ['montreal'],
  days: { montreal: 3 },
  startDate: '2027-02-13',
  people: 2,
};
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')));
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
async function open(state, now, hash) {
  const page = await openApp(browser, origin, { state, hash: '#/guide' });
  await page.clock.setFixedTime(new Date(now));
  await go(page, hash);
  return page;
}

test('a new trip leaves the big one waiting whole, and Undo puts everything back', async () => {
  const page = await open(JAPAN, '2027-01-05T10:00:00', '#/trip');
  await page.waitForSelector('.tp-row, .tp-list, .trippage');
  await page.evaluate(() =>
    asStart(
      { trip: ['montreal'], days: { montreal: 3 }, startDate: '2027-02-13' },
      'Montreal it is.',
    ),
  );
  let s = await stored(page);
  assert.deepEqual(s.trip, ['montreal']);
  assert.equal(s.people, 4); // mostly the same people
  assert.deepEqual(s.checklist, []);
  assert.deepEqual(s.wheels, []); // the car rented there stays with that trip
  assert.equal(s.aside.length, 1);
  assert.deepEqual(s.aside[0].trip, ['tokyo', 'kyoto']);
  assert.equal(s.aside[0].people, 4);
  assert.equal(s.aside[0].lodging.tokyo, 120);
  assert.match(await page.innerText('.toast'), /Tokyo and Kyoto waits in Your trips/);
  await tap(page, '.toast button');
  s = await stored(page);
  assert.deepEqual(s.trip, ['tokyo', 'kyoto']);
  assert.equal(s.startDate, '2027-07-10');
  assert.equal(s.people, 4);
  assert.equal(s.lodging.tokyo, 120);
  assert.deepEqual(s.aside, []);
  assert.deepEqual(s.wheels, ['tokyo']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a waiting plan sits in Your trips, and a tap swaps the two', async () => {
  const page = await open({ ...JAPAN, aside: [WAITS] }, '2027-01-05T10:00:00', '#/trip');
  await tap(page, 'a[href="#/trip?plan=pwait1"]');
  await page.waitForFunction(
    () => JSON.parse(localStorage['roam-atlas-v1']).trip[0] === 'montreal',
  );
  assert.equal(await page.evaluate(() => location.hash), '#/trip');
  const s = await stored(page);
  assert.equal(s.startDate, '2027-02-13');
  assert.equal(s.people, 2);
  assert.deepEqual(s.aside[0].trip, ['tokyo', 'kyoto']);
  assert.deepEqual(s.aside[0].checklist, ['passport']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on its first day a waiting plan comes to the front, unless the other was opened by hand', async () => {
  const page = await open({ ...JAPAN, aside: [WAITS] }, '2027-02-13T09:00:00', '#/trip');
  await page.waitForFunction(
    () => JSON.parse(localStorage['roam-atlas-v1']).trip[0] === 'montreal',
  );
  const id = (await stored(page)).aside[0].id;
  await go(page, '#/trip?plan=' + id);
  await page.waitForFunction(() => JSON.parse(localStorage['roam-atlas-v1']).trip[0] === 'tokyo');
  await go(page, '#/');
  await go(page, '#/trip');
  assert.equal((await stored(page)).trip[0], 'tokyo');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('both are on the calendar, and home counts down to the sooner one', async () => {
  const page = await open(
    { ...JAPAN, aside: [WAITS] },
    '2027-02-01T10:00:00',
    '#/calendar/2027-02',
  );
  await page.waitForSelector('.cl-road');
  assert.ok(
    (await page.$$eval('.cl-road b', (l) => l.map((b) => b.textContent))).includes('Montreal'),
  );
  await go(page, '#/');
  await page.waitForFunction(() =>
    /Montreal in 12 days/.test(document.querySelector('h1')?.textContent),
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a broken or unknown waiting plan does no harm on opening', async () => {
  const page = await open(
    { ...JAPAN, aside: [{ id: 'x' }, null, 'no', { ...WAITS, trip: ['montreal', 'atlantis'] }] },
    '2027-01-05T10:00:00',
    '#/trip',
  );
  const s = await page.evaluate(() => ({ trip: S.trip, aside: S.aside }));
  assert.deepEqual(s.trip, ['tokyo', 'kyoto']);
  assert.equal(s.aside.length, 1);
  assert.deepEqual(s.aside[0].trip, ['montreal']);
  assert.deepEqual(s.aside[0].lost, ['atlantis']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
