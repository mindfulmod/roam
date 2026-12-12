// Browser checks for On your own (src/solo.js, data/solo.json): the card on the Practical tab
// (eating alone, Just me in local words, places easy alone, meet people) and the quiet "Easy
// alone" mark in What now?. Run `npm run build` first.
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

test('city page: On your own for Tokyo', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.solocard');
  assert.match(await page.textContent('.so-eat'), /Easy to eat alone/);
  assert.match(await page.textContent('.so-eat'), /Ramen counters/);
  assert.equal((await page.$$('.so-eat .so-plates i.on')).length, 3);
  assert.match(await page.textContent('.solocard .so-one b'), /ひとりです/);
  const pics = await page.$$eval('.solocard .so-pic', (b) => b.map((x) => x.dataset.id));
  assert.equal(pics.length, 4);
  assert.ok(pics.includes('tokyo-tsukiji'));
  const links = await page.$$eval('.solocard .so-meet', (a) => a.map((x) => x.href));
  assert.equal(links.length, 3);
  assert.match(links[0], /google\.com\/search\?q=free%20walking%20tour%20Tokyo/);
  // Sleep easy: the area good alone; Out alone: three back-by times.
  assert.match(await page.textContent('.solocard .so-stay b'), /Shinjuku/);
  assert.equal((await page.$$('.solocard .so-by')).length, 3);
  await page.click('.solocard .so-stay');
  await page.waitForFunction(() =>
    document.querySelector('#ws-tokyo-0')?.classList.contains('qg-flash'),
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Just me fills the screen', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/paris?tab=arrival&card=all',
  });
  await page.waitForSelector('.solocard .so-one');
  await page.click('.solocard .so-one');
  await page.waitForSelector('.say-big');
  assert.match(await page.textContent('.say-huge'), /Une personne/);
  assert.match(await page.textContent('.say-big'), /Just me, one person/);
  assert.deepEqual(page.errors, []);
});

test('a resort country reads harder, a place without easy spots has no tiles', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/maldives?tab=arrival&card=all',
  });
  await page.waitForSelector('.solocard');
  assert.match(await page.textContent('.so-eat'), /Fewer easy spots for one/);
  assert.equal((await page.$$('.so-eat .so-plates i.on')).length, 1);
  assert.ok(!(await page.$('.solocard .so-pics')));
  assert.deepEqual(page.errors, []);
});

test('What now? marks places easy alone only where it sets them apart', async () => {
  const page = await openApp(browser, origin, {
    state: {
      trip: ['tokyo'],
      days: { tokyo: 3 },
      startDate: '2027-07-10',
      stays: { tokyo: { label: 'Stay', address: 'Shinjuku', lat: 35.69, lon: 139.7 } },
    },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T12:30:00') });
  await page.reload();
  await page.waitForSelector('.nn-mood[data-key=eat]');
  await page.click('.nn-mood[data-key=eat]');
  await page.waitForSelector('.nn-sheet .nn-item');
  assert.equal((await page.$$('.nn-solo')).length, 0, 'Tokyo: nearly all are easy alone');
  assert.deepEqual(page.errors, []);
});

test('Out alone: back by goes home, Today keeps the time, I am back clears it', async () => {
  const page = await openApp(browser, origin, {
    state: {
      trip: ['kyoto'],
      days: { kyoto: 3 },
      startDate: '2027-07-10',
      people: 1,
      stays: { kyoto: { label: 'Gion Inn', address: 'Gion', lat: 35.0037, lon: 135.775 } },
    },
    hash: '#/trip',
    tz: 'Asia/Tokyo',
  });
  await page.clock.install({ time: new Date('2027-07-11T18:10:00+09:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  await page.evaluate(() => {
    window.__sent = [];
    navigator.share = async ({ text }) => window.__sent.push(text);
  });
  // Travelling alone, the pick waits in More for today, on the 12-hour clock.
  await page.click('.rd-more > summary');
  const times = await page.$$eval('.rd-today .so-by', (b) => b.map((x) => x.dataset.key));
  assert.deepEqual(times, ['20:00', '21:00', '22:00']);
  assert.match(await page.textContent('.rd-today .so-out'), /Out alone\?.*8 pm.*9 pm.*10 pm/);
  await page.click('.rd-today .so-by[data-key="21:00"]');
  await page.waitForSelector('.rd-today .so-now');
  const sent = await page.evaluate(() => window.__sent[0]);
  assert.match(sent, /Out on my own in Kyoto/);
  assert.match(sent, /Back at Gion Inn by 9 pm/);
  assert.match(sent, /by 10 pm.*\? Please call me/);
  // Drawn again, a running time leads Today (not folded).
  await page.evaluate(() => route());
  await page.waitForSelector('.rd-now .so-now');
  assert.ok(!(await page.$('.rd-now .so-later')), 'no +1 h while there is time');
  // Left open, the clock moves it on by itself: close (+1 h), then past.
  await page.clock.runFor(2.5 * 3600e3);
  await page.waitForSelector('.rd-now .so-later');
  await page.clock.runFor(3600e3);
  await page.waitForSelector('.rd-now .so-now.late');
  await page.click('.rd-now .so-back');
  await page.waitForSelector('.rd-today .so-out');
  assert.match(await page.evaluate(() => window.__sent[1]), /Back at my stay in Kyoto/);
  assert.equal(await page.evaluate(() => localStorage.getItem('tr-out')), null);
  assert.deepEqual(page.errors, []);
});

test('Out alone: city time on a phone still on home time, and past midnight', async () => {
  // A phone left on Toronto time, in Kyoto at 10:40 pm there.
  const page = await openApp(browser, origin, {
    state: {
      trip: ['kyoto'],
      days: { kyoto: 3 },
      startDate: '2027-07-10',
      people: 1,
    },
    hash: '#/city/kyoto?tab=arrival&card=solo',
    tz: 'America/Toronto',
  });
  await page.clock.install({ time: new Date('2027-07-11T22:40:00+09:00') });
  await page.reload();
  await page.waitForSelector('.solocard .so-by');
  await page.evaluate(() => {
    window.__sent = [];
    navigator.share = async ({ text }) => window.__sent.push(text);
  });
  const times = await page.$$eval('.solocard .so-by', (b) => b.map((x) => x.textContent));
  assert.deepEqual(times, ['1 am', '2 am', '3 am'], 'Kyoto hours, not Toronto ones');
  await page.click('.solocard .so-by[data-key="01:00"]');
  await page.waitForSelector('.solocard .so-now');
  const o = await page.evaluate(() => JSON.parse(localStorage.getItem('tr-out')));
  assert.equal(o.byAt, Date.parse('2027-07-12T01:00:00+09:00'), 'the next morning, not today');
  const sent = await page.evaluate(() => window.__sent[0]);
  assert.match(sent, /by 1 am \(12 pm your time\)/, 'and the hour at home');
  // +1 h when close: 1 am becomes 2 am, still the same night.
  await page.clock.runFor(2 * 3600e3);
  await page.waitForSelector('.solocard .so-later');
  await page.click('.solocard .so-later');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('tr-out')).by === '02:00');
  const o2 = await page.evaluate(() => JSON.parse(localStorage.getItem('tr-out')));
  assert.equal(o2.byAt, Date.parse('2027-07-12T02:00:00+09:00'));
  assert.match(await page.evaluate(() => window.__sent[1]), /Back by 2 am/);
  assert.deepEqual(page.errors, []);
});
