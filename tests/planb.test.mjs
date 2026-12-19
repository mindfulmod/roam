// Browser checks for If you lose your phone (src/planb.js): the Ready to go row's small ticks,
// the count, and the paper copy with stays, help numbers and the print view. Run `npm run build` first.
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

const state = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
  budget: { origin: 'montreal' },
  stays: {
    tokyo: {
      label: 'Hotel Gracery',
      address: '1-19-1 Kabukicho, Shinjuku',
      lat: 35.6951,
      lon: 139.7016,
    },
  },
};

test('Plan B row: six ticks, count, own words; ticks kept', async () => {
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    viewport: { width: 320, height: 640 },
  });
  await page.clock.install({ time: new Date('2027-07-05T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  const row = page.locator('details[data-keep="rd-planb"]');
  assert.match(
    await row.locator('.rd-short').textContent(),
    /Find My, a second card, a paper copy/,
  );
  assert.equal(await row.locator('.aw-item').count(), 6);
  await row.locator('.aw-item').first().locator('label').click();
  assert.match(await row.locator('.rd-short').textContent(), /1 of 6 · next: a screen lock/);
  // The Home while away row keeps its own words.
  const away = page.locator('details[data-keep="rd-away"]');
  await away.locator('.aw-item').first().locator('label').click();
  assert.match(await away.locator('.rd-short').textContent(), /1 of 8 · next: a spare key/);
  while (await row.locator('.aw-item:not(.done)').count())
    await row.locator('.aw-item:not(.done) label').first().click();
  assert.match(await row.locator('.rd-short').textContent(), /Your plan B is ready/);
  assert.ok(await row.locator('.rd-tick input').isChecked());
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.aw-list *, .pb-acts *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  await page.reload();
  await page.waitForSelector('.rd-ready');
  assert.equal(await page.evaluate(() => pbReadyRow().auto), true);
  assert.deepEqual(page.errors, []);
});

test('Paper copy: cities with dates and stays, help numbers, prints only the paper', async () => {
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    viewport: { width: 320, height: 640 },
  });
  await page.clock.install({ time: new Date('2027-07-05T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  await page.click('[data-action="pb-paper"]');
  await page.waitForSelector('.pb-paper');
  const cities = await page.locator('.pb-city').allTextContents();
  assert.equal(cities.length, 2);
  assert.match(cities[0], /Tokyo.*Sat 10 Jul.*Hotel Gracery.*Kabukicho/);
  assert.match(cities[1], /Kyoto/);
  assert.ok(await page.locator('.pb-city').nth(1).locator('.pb-blank').count());
  const calls = await page.locator('.pb-calls').textContent();
  assert.match(calls, /Japan.*110/);
  assert.match(calls, /Canadians abroad.*\+1 613 996 8885/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.pb-paper *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.className),
  );
  assert.deepEqual(wide, []);
  // In print, only the paper shows.
  await page.evaluate(() => {
    window.print = () => {};
    document.querySelector('[data-action="pb-print"]').click();
  });
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.evaluate(() => document.body.classList.contains('pb-printing')), true);
  assert.equal(await page.locator('#app').isVisible(), false);
  assert.equal(await page.locator('.pb-paper h2').isVisible(), true);
  assert.equal(await page.locator('[data-action="pb-print"]').isVisible(), false);
  assert.deepEqual(page.errors, []);
});
