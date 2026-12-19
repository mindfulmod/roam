// Browser checks for Home while you're away (src/away.js): the Ready to go row's small ticks,
// the count on the row, the row ticking itself, and the winter pipes line. Run `npm run build` first.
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

test('Away row: ticks count, row ticks itself; Montreal in January warns about pipes', async () => {
  const state = {
    trip: ['lisbon'],
    days: { lisbon: 4 },
    startDate: '2027-01-20',
    budget: { origin: 'montreal' },
  };
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    viewport: { width: 320, height: 640 },
  });
  await page.clock.install({ time: new Date('2027-01-14T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  const row = page.locator('details[data-keep="rd-away"]');
  assert.match(await row.locator('.rd-short').textContent(), /Mail, a key, plants/);
  assert.equal(await row.locator('.aw-item').count(), 8);
  assert.match(await row.textContent(), /Heat at 15°, not off/);
  assert.match(await row.textContent(), /Canada Post Hold Mail/);
  // Six days out: the mail hold is due, the taps are not yet.
  assert.ok(await page.$('.aw-item.soon input[data-checklist="aw-mail"]'));
  assert.ok(!(await page.$('.aw-item.soon input[data-checklist="aw-door"]')));
  await row.locator('.aw-item').first().locator('label').click();
  assert.match(await row.locator('.rd-short').textContent(), /1 of 8 · next: a spare key/);
  while (await row.locator('.aw-item:not(.done)').count())
    await row.locator('.aw-item:not(.done) label').first().click();
  assert.match(await row.locator('.rd-short').textContent(), /Home is sorted/);
  assert.ok(await row.locator('.rd-tick input').isChecked());
  const saved = await page.evaluate(() => S.checklist.filter((x) => /^(aw-|rd-away)/.test(x)));
  assert.equal(saved.length, 9);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.aw-list *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  // Kept after a reload, and done.
  await page.reload();
  await page.waitForSelector('.rd-ready');
  assert.equal(await page.evaluate(() => awReadyRow().auto), true);
  assert.deepEqual(page.errors, []);
});

test('Away row in summer from Sydney: heating turned down, post office', async () => {
  const state = {
    trip: ['tokyo'],
    days: { tokyo: 4 },
    startDate: '2027-07-20',
    budget: { origin: 'sydney' },
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.waitForSelector('.rd-ready');
  const titles = await page.evaluate(() => awList().map((x) => x.title + ' / ' + x.note));
  assert.ok(titles.includes('Heat or air con turned down / Saves energy while you’re gone'));
  assert.ok(titles.some((t) => /Ask the post office/.test(t)));
  assert.deepEqual(page.errors, []);
});
