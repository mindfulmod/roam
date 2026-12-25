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

test('the card fills a small phone, the name as big as fits, words never cut', async () => {
  for (const [city, id, min] of [
    ['tokyo', 'tokyo-sensoji', 80],
    ['jerusalem', 'jerusalem-western-wall', 60],
    ['asuncion', 'asuncion-asu-trinidad', 30],
  ]) {
    const page = await openApp(browser, origin, {
      state: {},
      hash: `#/city/${city}`,
      viewport: { width: 320, height: 568 },
    });
    await page.waitForFunction((x) => typeof openPlace === 'function' && P[x], id);
    await page.waitForFunction(() => tapDone);
    await page.evaluate((x) => sayHere(x), id);
    const r = await page.evaluate(() => {
      const m = $('.modal').getBoundingClientRect(),
        h = $('.say-driver .say-huge'),
        box = $('.say-fitbox').getBoundingClientRect(),
        hr = h.getBoundingClientRect();
      return {
        full: m.top <= 0 && m.height >= innerHeight - 1,
        fs: parseFloat(getComputedStyle(h).fontSize),
        inside: hr.left >= box.left - 1 && hr.right <= box.right + 1 && hr.bottom <= box.bottom + 1,
        buttons: $('.say-driver .actions').getBoundingClientRect().bottom <= innerHeight,
      };
    });
    assert.ok(r.full, `${id} fills the screen`);
    assert.ok(r.fs >= min, `${id} name ${r.fs}px`);
    assert.ok(r.inside && r.buttons, `${id} fits`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('Play says the name in its own tongue, then the ask; no voice, no Play', async () => {
  const page = await openApp(browser, origin, { state: {}, hash: '#/city/jerusalem' });
  await page.waitForFunction(() => typeof openPlace === 'function' && P['jerusalem-western-wall']);
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => sayHere('jerusalem-western-wall'));
  await page.waitForSelector('.say-driver');
  assert.equal(await page.$('.say-driver [data-action="say-here-play"]'), null);
  assert.equal(await page.getAttribute('.say-driver .say-huge', 'dir'), 'auto');
  assert.equal(
    await page.evaluate(() => getComputedStyle($('.say-driver .say-huge')).direction),
    'rtl',
  );
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => {
    window.said = [];
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    speechSynthesis.getVoices = () => [{ lang: 'he-IL', name: 'Hebrew' }];
    speechSynthesis.speak = (u) => said.push([u.text, u.lang]);
    speechSynthesis.cancel = () => {};
    sayHere('jerusalem-western-wall');
  });
  await page.click('.say-driver [data-action="say-here-play"]');
  assert.deepEqual(await page.evaluate(() => said), [
    ['הכותל המערבי', 'he'],
    ['לכאן, בבקשה', 'he-IL'],
  ]);
  assert.deepEqual(page.errors, []);
});
