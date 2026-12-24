// Browser checks for While you wait (src/taste.js): one thing at a time before the trip, under the
// to-dos, spread by the calendar, the same for friends, and nothing once the trip starts.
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

const JAPAN = {
  budget: { origin: 'toronto', currency: 'CAD' },
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
  people: 4,
};
async function plan(state, clock = '2026-12-24T10:00:00', hash = '#/trip') {
  const page = await openApp(browser, origin, { state, hash });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector(hash === '#/trip' ? '.trippage .tripcover' : '.home .hn-ticket');
  return page;
}
const row = async (page) => (await page.textContent('.tw-row b')).trim();

test('one thing at a time, under Ready to go, a book first and the words last', async () => {
  const page = await plan(JAPAN);
  assert.equal(await row(page), 'Convenience Store Woman');
  assert.ok(
    await page.evaluate(
      () => $('.rd-card').compareDocumentPosition($('.tw-row')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ),
    'after the to-dos',
  );
  // Every pick gets its turn, in order, and the next day it names is the day it changes.
  const walk = await page.evaluate(() => {
    const n = twList().length,
      out = [];
    for (let left = 220; left > 0; left--) {
      const day = tpShift(S.startDate, -left),
        x = twNow(n, left, S.startDate);
      out.push({ day, ...x });
    }
    return { n, out };
  });
  assert.equal(walk.n, 10);
  const seen = [...new Set(walk.out.map((x) => x.i))];
  assert.deepEqual(seen, [...Array(10).keys()]);
  for (let i = 1; i < walk.out.length; i++) {
    const [a, b] = [walk.out[i - 1], walk.out[i]];
    if (a.i !== b.i) assert.equal(a.next, b.day);
  }
  assert.equal(walk.out.at(-1).next, '');
  assert.deepEqual(page.errors, []);
});

test('the sheet: tick it, look at the rest, and nothing is lost', async () => {
  const page = await plan(JAPAN);
  await page.click('.tw-row');
  await page.waitForSelector('.tw-sheet .tw-win svg');
  assert.match(await page.textContent('.tw-by'), /^Sayaka Murata, 2016$/);
  assert.match(await page.textContent('.tw-next'), /^Another one \d+ \w+\. No hurry\.$/);
  assert.equal(await page.locator('.tw-list li').count(), 9);
  await page.click('[data-action="tw-done"]');
  assert.equal(await page.getAttribute('[data-action="tw-done"]', 'aria-pressed'), 'true');
  await page.click('.tw-list [data-id="okonomiyaki"]');
  assert.equal(await page.textContent('.tw-sheet h2'), 'Okonomiyaki');
  assert.equal(await page.locator('.tw-tick').count(), 1);
  await page.keyboard.press('Escape');
  assert.match(await page.textContent('.tw-row'), /Next one \d+ \w+/);
  await page.reload();
  await page.waitForSelector('.tw-row');
  assert.match(await page.textContent('.tw-row'), /Next one/, 'kept');
  assert.deepEqual(page.errors, []);
});

test('only for the wait, for away, and for who is going', async () => {
  const on = await plan(JAPAN, '2027-07-11T10:00:00');
  assert.equal(await on.locator('.tw-row').count(), 0, 'not on the trip');
  const undated = await plan({ ...JAPAN, startDate: '' });
  assert.equal(await undated.locator('.tw-row').count(), 0, 'no dates, no wait');
  const home = await plan({ ...JAPAN, trip: ['montreal'], days: { montreal: 3 } });
  assert.equal(await home.locator('.tw-row').count(), 0, 'not for your own country');
  const kids = await plan({ ...JAPAN, kids: 'small' });
  assert.equal(await row(kids), 'My Neighbor Totoro');
  assert.ok(!(await kids.evaluate(() => twList().some((x) => x.grown))));
  const two = await plan({ ...JAPAN, trip: ['paris', 'rome'], days: { paris: 3, rome: 3 } });
  const list = await two.evaluate(() => twList().map((x) => [x.id, shortName(C[x.city])]));
  assert.ok(list.length <= 10);
  assert.deepEqual(list.slice(0, 2), [
    ['little-prince', 'Paris'],
    ['invisible-cities', 'Rome'],
  ]);
  assert.ok(!list.some(([id]) => id === 'brilliant-friend'), 'Naples only');
});

test('home says so once when a new one has come', async () => {
  const page = await plan(JAPAN, '2026-12-24T10:00:00', '#/');
  assert.equal(await page.locator('.hn-chip[data-action="tw-open"]').count(), 0);
  // The second one comes 25 weeks before the first day: 16 January.
  await page.clock.setSystemTime(new Date('2027-01-17T10:00:00'));
  await page.reload();
  await page.click('.hn-chip[data-action="tw-open"]');
  assert.equal(await page.textContent('.tw-sheet h2'), 'My Neighbor Totoro');
  await page.keyboard.press('Escape');
  await page.clock.setSystemTime(new Date('2027-01-18T10:00:00'));
  await page.reload();
  await page.waitForSelector('.home .hn-ticket');
  await page.waitForFunction(() => S.trip.every(cityReady));
  assert.equal(await page.locator('.hn-chip[data-action="tw-open"]').count(), 0);
  assert.deepEqual(page.errors, []);
});
