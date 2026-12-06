// Browser checks for Where to stay (src/wherestay.js): the areas card at the top of the Practical
// tab, its map, and a saved stay marked on its area. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

test('Practical tab opens with the areas to stay in, a map and one ticket per area', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto?tab=arrival' });
  await page.waitForSelector('.staycard');
  // The card comes first on the tab, before the quick guide.
  assert.equal(
    await page.evaluate(() => {
      const s = document.querySelector('#city-stay'),
        g = document.querySelector('#city-guide');
      return Boolean(g && s.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
    true,
  );
  const names = await page.$$eval('.ws-area h4', (h) => h.map((x) => x.textContent));
  assert.equal(names.length, 4);
  assert.match(names.join('|'), /Gion & Higashiyama/);
  // Each ticket: a picture, 1-3 tags, four meters with spoken labels, one short line, a hotels link.
  const first = await page.$('.ws-area');
  assert.ok(await first.$('.ws-photo img, .ws-photo svg'));
  assert.equal((await first.$$('.ws-meters li')).length, 4);
  assert.match(
    await first.$eval('.ws-meters .qg-meter', (m) => m.getAttribute('aria-label')),
    /^Sights on foot: /,
  );
  assert.match(
    await first.$eval('.ws-acts a', (a) => a.href),
    /google\.com\/maps\/search\/hotels\/@35\.\d+,135\.\d+,15z/,
  );
  // The quick guide's old one-line "Where to stay" row is gone where the card exists.
  assert.equal(await page.$('#qg-base'), null);
  // The map draws itself with one numbered pin per area.
  await page.$eval('.ws-map', (m) => m.scrollIntoView());
  await page.waitForSelector('.ws-mpin');
  assert.equal((await page.$$('.ws-mpin')).length, 4);
  // A pin lights its ticket.
  await page.click('.ws-mpin >> text=3');
  await page.waitForSelector('#ws-kyoto-2.lit');
  // Booked? opens the stay picker.
  await page.click('.ws-booked');
  await page.waitForSelector('#stay-map');
  assert.deepEqual(page.errors, []);
});

test('a saved stay is marked on its area, on the ticket and the map', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/tokyo?tab=arrival',
    state: { stays: { tokyo: { lat: 35.7118, lon: 139.7966, label: 'My ryokan' } } },
  });
  await page.waitForSelector('.ws-area.mine');
  assert.match(await page.textContent('.ws-area.mine h4'), /Asakusa/);
  assert.match(await page.textContent('.ws-area.mine .ws-here'), /Your stay/);
  assert.equal(await page.$('.ws-booked'), null);
  await page.$eval('.ws-map', (m) => m.scrollIntoView());
  await page.waitForSelector('.ws-mine');
  assert.deepEqual(page.errors, []);
});

test('a city without areas has no card', async () => {
  const stay = JSON.parse(await readFile(root + '/data/stay.json', 'utf8'));
  const meta = JSON.parse(await readFile(root + '/data/meta.json', 'utf8'));
  const id = meta.cityOrder.find((c) => !stay.cities[c]);
  if (!id) return;
  const page = await openApp(browser, origin, { hash: `#/city/${id}?tab=arrival` });
  await page.waitForSelector('#city-guide, .infogrid');
  assert.equal(await page.$('.staycard'), null);
  assert.deepEqual(page.errors, []);
});

test('Ready to go: places to sleep per trip city, with a jump to Where to stay', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: {
      trip: ['tokyo', 'kyoto'],
      days: { tokyo: 3, kyoto: 2 },
      startDate: '2027-07-10',
      stays: { tokyo: { label: '<b data-injected>x</b>', lat: 35.68, lon: 139.76 } },
    },
  });
  await page.clock.install({ time: new Date('2027-06-25T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  const row = page.locator('details.rd-row:has(input[data-checklist="rd-stays"])');
  assert.match(await row.locator('.rd-short').textContent(), /1 of 2 cities set/);
  await row.locator('summary').click();
  assert.equal(await page.$('[data-injected]'), null, 'the stay name is shown as text');
  await row.locator('[data-action="ws-jump"][data-id="kyoto"]').click();
  await page.waitForSelector('#city-stay');
  assert.match(page.url(), /#\/city\/kyoto\?tab=arrival/);
  assert.deepEqual(page.errors, []);
});
