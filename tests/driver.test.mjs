// Browser checks for Show a driver (src/say.js sayHere): a place's own-script name filling the
// screen under "Please take me here" in the city's language, and the same words on My stay.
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

async function place(city, id) {
  const page = await openApp(browser, origin, { state: {}, hash: `#/city/${city}` });
  await page.waitForFunction(() => typeof openPlace === 'function');
  await page.evaluate((x) => openPlace(x), id);
  await page.waitForSelector('.placesheet');
  return page;
}

test('Tokyo temple: the name big, asked for in Japanese', async () => {
  const page = await place('tokyo', 'tokyo-sensoji');
  await page.click('.say-here-btn');
  await page.waitForSelector('.say-driver');
  assert.equal(await page.textContent('.say-driver .say-huge'), '浅草寺');
  assert.equal(await page.getAttribute('.say-driver .say-huge', 'lang'), 'ja');
  assert.match(await page.textContent('.say-here-ask'), /ここまでお願いします/);
  assert.match(await page.textContent('.say-driver .say-en'), /Senso-ji/);
  assert.match(await page.getAttribute('.say-driver a[href*="google.com/maps"]', 'href'), /Senso/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.click('.say-driver [data-action="place"]');
  await page.waitForSelector('.placesheet .say-here-btn');
  assert.deepEqual(page.errors, []);
});

test('a place with no local name has no button', async () => {
  const page = await openApp(browser, origin, { state: {}, hash: '#/city/london' });
  await page.waitForFunction(() => typeof openPlace === 'function');
  const id = await page.evaluate(() => Object.keys(P).find((k) => P[k].cityId === 'london'));
  await page.evaluate((x) => openPlace(x), id);
  await page.waitForSelector('.placesheet');
  assert.equal(await page.$('.say-here-btn'), null);
  assert.deepEqual(page.errors, []);
});

test('My stay shows the words to a driver too', async () => {
  const page = await openApp(browser, origin, {
    state: {
      trip: ['seoul'],
      days: { seoul: 3 },
      startDate: '2027-07-10',
      stays: { seoul: { label: 'Hotel', address: '서울 중구', lat: 37.56, lon: 126.98 } },
    },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await page.reload();
  await page.waitForSelector('[data-action="rd-stay"]');
  await page.click('[data-action="rd-stay"]');
  assert.match(await page.textContent('.rd-stay .say-here-ask'), /여기로 가 주세요/);
  assert.deepEqual(page.errors, []);
});
