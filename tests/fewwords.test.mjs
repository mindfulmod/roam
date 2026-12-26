// Fewer words: how much there is to read on the main screens of a phone before anything is opened.
// The limits sit a little above where a pass over every screen left them (Dec 2026). A new line that
// goes over one has to earn its place: shorten it, fold it, or drop what is already said nearby.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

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
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 5, kyoto: 4, osaka: 2 },
  people: 4,
  startDate: '2027-07-10',
  saved: ['tokyo-sensoji', 'tokyo-meiji', 'tokyo-shibuya', 'kyoto-fushimi', 'kyoto-kiyomizu'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function at(hash, now, state) {
  const page = await openApp(browser, origin, { hash, state, tz: 'America/Toronto' });
  await page.clock.install({ time: new Date(now) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.waitForTimeout(400);
  return page;
}
// Words on show: not in a fold, not only for screen readers.
const words = (page) =>
  page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector('#app'), NodeFilter.SHOW_TEXT);
    let n = 0,
      t;
    while ((t = walk.nextNode())) {
      const e = t.parentElement;
      if (e.closest('script, style, option, .sr-only, svg') || !e.checkVisibility()) continue;
      n += t.textContent.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    }
    return n;
  });

for (const [name, hash, now, state, most] of [
  ['home, first visit', '#/', '2027-02-20T10:00:00-05:00', undefined, 210],
  ['home, trip planned', '#/', '2027-06-01T10:00:00-04:00', TRIP, 215],
  ['a city', '#/city/tokyo', '2027-06-01T10:00:00-04:00', TRIP, 510],
  ['Practical tab', '#/city/tokyo?tab=arrival', '2027-06-01T10:00:00-04:00', TRIP, 430],
  ['trip, months ahead', '#/trip', '2027-02-20T10:00:00-05:00', TRIP, 360],
  ['trip, on a day', '#/trip', '2027-07-15T08:30:00+09:00', TRIP, 330],
])
  test(`${name}: at most ${most} words before a tap`, async () => {
    const page = await at(hash, now, state),
      n = await words(page);
    assert.ok(n > 60 && n <= most, `${n} words`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

test('on a trip day the route waits in one line, and opens with its map', async () => {
  const page = await at('#/trip', '2027-07-15T08:30:00+09:00', TRIP);
  assert.equal(await page.locator('.routecard').filter({ visible: true }).count(), 0);
  await page.click('.route-fold > summary');
  await page.waitForSelector('.routecard', { state: 'visible' });
  await page.locator('#trip-map').scrollIntoViewIfNeeded();
  await page.waitForSelector('#trip-map.leaflet-container');
  // A change inside leaves it open.
  await page.click('.routecard [data-action="days"][data-id="osaka"][data-dir="1"]');
  await page.waitForFunction(() => S.days.osaka === 3);
  assert.ok(await page.locator('.routecard').first().isVisible());
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
