// Browser checks for Phone and power (src/connect.js, data/connect.json): the card on the
// Practical tab (sockets, data ways, wifi, apps, blocks), Ready to go's Plug adapter and Phone data
// rows, and the packing list's adapter. Run `npm run build` first.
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

const HOME = { budget: { origin: 'toronto' } };
const row = (page, id) => page.textContent(`.rd-row:has(input[data-checklist="rd-${id}"])`);
const card = async (id, state = HOME) => {
  const page = await openApp(browser, origin, { state, hash: `#/city/${id}?tab=arrival&card=all` });
  await page.waitForSelector('.connectcard');
  return page;
};

test('London: a type G adapter, chargers fine, hair tools warned', async () => {
  const page = await card('london');
  const text = await page.textContent('.connectcard');
  assert.match(text, /Adapter: type G/);
  assert.match(text, /230 V/);
  assert.match(text, /Hair tools/);
  assert.match(text, /Travel eSIM/);
  assert.doesNotMatch(text, /One EU eSIM/);
  assert.equal(await page.$$eval('.cn-face.fits', (x) => x.length), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Tokyo: no adapter from Canada, LINE, two-pin note and the Japanese power bank rule', async () => {
  const page = await card('tokyo');
  const text = await page.textContent('.connectcard');
  assert.match(text, /No adapter needed/);
  assert.match(text, /LINE/);
  assert.match(text, /two flat pins/);
  assert.match(text, /Japanese airlines/);
  assert.ok((await page.$$eval('.cn-face.fits', (x) => x.length)) >= 1);
  assert.doesNotMatch(text, /Hair tools/);
  assert.deepEqual(page.errors, []);
});

test('Shanghai: blocked apps, WeChat and Alipay; Paris: one EU eSIM', async () => {
  let page = await card('shanghai');
  let text = await page.textContent('.connectcard');
  assert.match(text, /blocked/);
  assert.match(text, /Alipay/);
  assert.match(text, /3C/);
  page = await card('paris');
  text = await page.textContent('.connectcard');
  assert.match(text, /One EU eSIM/);
  assert.match(text, /Adapter: type C/);
});

test('home city: no sockets or data ways, only wifi and apps', async () => {
  const page = await card('toronto');
  assert.equal(await page.$$eval('.connectcard .cn-face', (x) => x.length), 0);
  assert.equal(await page.$$eval('.connectcard .cn-way', (x) => x.length), 0);
});

test('Ready to go: plug and data rows for a London + Paris trip, adapter in the pack list', async () => {
  const page = await openApp(browser, origin, {
    state: {
      ...HOME,
      trip: ['london', 'paris'],
      days: { london: 4, paris: 4 },
      startDate: '2027-05-10',
    },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-04-20T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  assert.match(await row(page, 'plug'), /Type G and C/);
  const data = await row(page, 'data');
  assert.match(data, /Travel eSIM · about 10 GB/);
  assert.match(data, /United Kingdom and France/);
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  assert.match(await page.textContent('.pk-sheet'), /Plug adapter, type G and C/);
  assert.deepEqual(page.errors, []);
});

test('Ready to go: Tokyo from Canada ticks No adapter needed by itself; short trip = day pass', async () => {
  const page = await openApp(browser, origin, {
    state: { ...HOME, trip: ['tokyo'], days: { tokyo: 2 }, startDate: '2027-05-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-04-20T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  assert.match(await row(page, 'plug'), /No adapter needed/);
  assert.ok(await page.isChecked('input[data-checklist="rd-plug"]'));
  assert.match(await row(page, 'data'), /Day pass · 2 days/);
});
