// Browser checks for If the ground shakes (src/quake.js, data/quake.json): the Practical card
// (how often, Drop/Cover/Hold on, after, phone alerts, local app), only in quake countries, and the
// Ready to go row. Run `npm run build` first.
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

test('Tokyo: common small shakes, three moves, go high at the coast, Safety tips app', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.qkcard');
  assert.match(await page.textContent('.qk-level'), /Small shakes are common/);
  assert.equal(await page.locator('.qk-dots i.on').count(), 3);
  const moves = await page.$$eval('.qk-tile b', (b) => b.map((x) => x.textContent));
  assert.deepEqual(moves, ['Drop', 'Cover', 'Hold on']);
  assert.match(await page.textContent('.qk-warn'), /go high now/);
  assert.match(await page.textContent('.qkcard'), /loud alarm seconds before/);
  assert.match(await page.textContent('.qkcard .fd-actions'), /Safety tips/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Reykjavik: volcano line, no coast line; Paris: no card at all', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/reykjavik?tab=arrival&card=all',
  });
  await page.waitForSelector('.qkcard');
  assert.match(await page.textContent('.qkcard'), /Near a volcano/);
  assert.ok(!(await page.$('.qk-warn')));
  await page.goto(`${origin}/#/city/paris?tab=arrival&card=all`);
  await page.waitForSelector('.pr-board');
  assert.ok(!(await page.$('.qkcard')));
  assert.ok(!(await page.$('#pr-quake')));
  assert.deepEqual(page.errors, []);
});

test('Ready to go: one row for Japan, fitting a 320 px phone; none for Paris', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 3 }, startDate: '2027-07-10' },
    hash: '#/trip',
    viewport: { width: 320, height: 568 },
  });
  await page.clock.install({ time: new Date('2027-07-06T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  const row = page.locator('details[data-keep="rd-quake"]');
  assert.match(
    await row.locator('.rd-short').textContent(),
    /Safety tips app, and your phone’s emergency alerts on/,
  );
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  assert.equal(await row.locator('.qk-ready li').count(), 1);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.qk-ready li')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.textContent),
  );
  assert.deepEqual(wide, []);
  await row.locator('[data-action="qg-jump"]').click();
  await page.waitForSelector('#qg-quake', { state: 'visible' });
  await page.evaluate(() => {
    S.trip = ['paris'];
  });
  assert.equal(await page.evaluate(() => qkReadyRow()), null);
  assert.deepEqual(page.errors, []);
});

test('Big countries: the card only where the risk is (LA yes, New York and Cancún no)', async () => {
  const page = await openApp(browser, origin, { state: {}, hash: '#/' });
  const got = await page.evaluate(() =>
    Object.fromEntries(
      ['los-angeles', 'honolulu', 'new-york', 'cancun', 'mexico-city', 'toronto', 'vancouver'].map(
        (id) => {
          const x = qkInfo(C[id]);
          return [id, x ? `${x.q}${x.app ? ' ' + x.app[0] : ''}` : null];
        },
      ),
    ),
  );
  assert.deepEqual(got, {
    'los-angeles': '2 MyShake',
    honolulu: '2',
    'new-york': null,
    cancun: null,
    'mexico-city': '3',
    toronto: null,
    vancouver: '1',
  });
  assert.deepEqual(page.errors, []);
});
