// Browser checks for LGBTQ+ travellers (src/lgbtq.js, data/lgbtq.json): the Practical card at
// each level, the city's scene line, and the Ready to go row for countries where it is illegal.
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

const tiles = (page) => page.$$eval('.lqcard .lq-tile b', (b) => b.map((x) => x.textContent));

test('Bangkok: open, hands fine, Silom; Tokyo: mostly relaxed with Ni-chome', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/bangkok?tab=arrival&card=all',
  });
  await page.waitForSelector('.lqcard');
  assert.match(await page.textContent('.lqcard .lq-level'), /Open and welcoming/);
  assert.deepEqual(await tiles(page), ['Holding hands', 'One bed']);
  assert.match(await page.textContent('.lqcard'), /Equal marriage since 2025/);
  assert.match(await page.textContent('.lqcard'), /Silom/);
  assert.equal(await page.locator('.lqcard .lq-dots i.on').count(), 4);
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('.lqcard');
  assert.match(await page.textContent('#pr-lgbtq .pr-fact'), /Legal, mostly relaxed/);
  assert.match(await page.textContent('.lqcard'), /Ni-chome/);
  assert.deepEqual(page.errors, []);
});

test('Marrakech: illegal, apps warning, embassy help; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/marrakech?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.lqcard');
  assert.match(await page.textContent('.lqcard .lq-level'), /Illegal here/);
  assert.deepEqual(await tiles(page), [
    'Holding hands',
    'One bed',
    'Dating apps',
    'Trans or nonbinary',
  ]);
  assert.match(await page.textContent('.lqcard'), /Police may pose as dates/);
  assert.ok(await page.$('.lqcard [data-key="help"]'));
  assert.match(
    await page.innerHTML('.lqcard .mv-fine'),
    /travel\.gc\.ca\/destinations\/morocco#laws/,
  );
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.lqcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  assert.deepEqual(page.errors, []);
});

test('A Dubai and Lisbon trip: one Ready to go row for the UAE only', async () => {
  const state = {
    trip: ['dubai', 'abu-dhabi', 'lisbon'],
    days: { dubai: 3, 'abu-dhabi': 2, lisbon: 3 },
    startDate: '2027-04-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-03-20T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  const row = await page.evaluate(() => lqReadyRow());
  assert.equal(row.short, 'Same-sex relations are illegal in United Arab Emirates');
  assert.equal((row.more.match(/<li>/g) || []).length, 1);
  await page.evaluate(() => {
    S.trip = ['lisbon'];
  });
  assert.equal(await page.evaluate(() => lqReadyRow()), null);
  assert.deepEqual(page.errors, []);
});
