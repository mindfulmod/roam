// Browser checks for the postcard from today (src/postcard.js): one of your own photos with the
// city's stamp, skyline and a few words, handed to the phone's share menu. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, serveDist, openApp, setOffline } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const STATE = { trip: ['kyoto', 'tokyo'], days: { kyoto: 4, tokyo: 2 }, startDate: '2027-07-10' };
// 12 July 2027 in Kyoto, with a wide photo and then a tall one taken today, and one from yesterday.
async function today(sw = false) {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip', sw });
  await page.clock.install({ time: new Date('2027-07-12T15:00:00') });
  await page.evaluate(async () => {
    const stop = (uid, date, place, id) => ({
      uid,
      date,
      in: '09:00',
      out: '10:00',
      place,
      photos: [{ id, t: '09:30' }],
    });
    localStorage.setItem(
      'roam-trip-log',
      JSON.stringify({
        v: 1,
        stops: [
          stop('a0', '2027-07-11', 'kyoto-fushimi', 'uaaaaaa0'),
          stop('a1', '2027-07-12', 'kyoto-kiyomizu', 'uaaaaaa1'),
          { ...stop('a2', '2027-07-12', 'kyoto-fushimi', 'uaaaaaa2'), in: '12:00', out: '13:00' },
        ],
      }),
    );
    for (const [i, w, h] of [
      [0, 80, 60],
      [1, 800, 600],
      [2, 600, 800],
    ]) {
      const cv = document.createElement('canvas');
      [cv.width, cv.height] = [w, h];
      const g = cv.getContext('2d');
      g.fillStyle = `rgb(${i * 100} 80 200)`;
      g.fillRect(0, 0, w, h);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg'));
      await tlpPut(`uaaaaaa${i}`, { blob });
    }
  });
  await page.reload();
  return page;
}
const ready = (page) =>
  page.waitForSelector('.pc-stage:not([aria-busy]) ~ .pc-acts [data-action="pc-send"]:enabled');
const card = (page) =>
  page.$eval('.pc-card', (c) => ({
    w: c.width,
    h: c.height,
    alt: c.getAttribute('aria-label'),
    sum: [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data].reduce(
      (a, b, i) => (a * 31 + b * (i % 7)) % 1e9,
      0,
    ),
  }));

test('a postcard from today: your photo, your words, saved as a picture', async () => {
  const page = await today();
  await page.click('.rd-today [data-action="sn-card"]');
  await ready(page);
  // Only today's two photos, newest first, and the card turns with the photo.
  assert.equal(await page.locator('.pc-strip .wu-ph').count(), 2);
  assert.equal(await page.inputValue('#pc-words'), 'Hello from Kyoto');
  const tall = await card(page);
  assert.ok(tall.w > tall.h, 'a tall photo sits beside the words');
  await page.click('.pc-strip .wu-ph >> nth=1');
  await ready(page);
  const wide = await card(page);
  assert.ok(wide.h > wide.w, 'a wide photo sits above the words');
  // The words are drawn as they are typed, and stay when the photo changes.
  await page.fill('#pc-words', 'Best noodles yet');
  const said = await card(page);
  assert.match(said.alt, /Kyoto stamp and skyline, and “Best noodles yet”/);
  assert.notEqual(said.sum, wide.sum);
  await page.click('.pc-strip .wu-ph >> nth=0');
  await ready(page);
  assert.equal(await page.inputValue('#pc-words'), 'Best noodles yet');
  const wait = page.waitForEvent('download');
  await page.click('[data-action="pc-save"]');
  const file = await wait;
  assert.equal(file.suggestedFilename(), 'Postcard-Kyoto.jpg');
  const bytes = await readFile(await file.path());
  assert.deepEqual([...bytes.subarray(0, 2)], [0xff, 0xd8]);
  assert.ok(!bytes.includes('Exif'), 'nothing hidden in the file');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => pcNow === null);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('Send opens the share menu with the picture, and closing it saves nothing', async () => {
  const page = await today();
  await page.click('[data-action="sn-card"]');
  await ready(page);
  await page.evaluate(() => {
    const set = (k, v) => Object.defineProperty(navigator, k, { configurable: true, value: v });
    window.sent = [];
    set('canShare', () => true);
    set('share', async ({ files, title }) => {
      sent.push([files[0].name, files[0].type, title]);
      throw new DOMException('closed', 'AbortError');
    });
    window.download = () => sent.push('saved');
  });
  await page.click('[data-action="pc-send"]');
  await page.waitForFunction(() => sent.length);
  await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => sent), [
    ['Postcard-Kyoto.jpg', 'image/jpeg', 'Postcard from Kyoto'],
  ]);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('no tile without a photo of yours from today; a friend’s photo is never offered', async () => {
  const page = await today();
  await page.waitForSelector('[data-action="sn-card"]');
  const got = await page.evaluate(() => {
    const own = snOwn([{ id: 'a', mine: true }, { id: 'b' }], 'trip').map((x) => x.id);
    localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops: [] }));
    snRedraw();
    return [own, Boolean(document.querySelector('[data-action="sn-card"]'))];
  });
  assert.deepEqual(got, [['a'], false]);
  await page.context().close();
});

test('it is made with no signal too, though the sheet was never opened before', async () => {
  const page = await today(true);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForSelector('[data-action="sn-card"]');
  await setOffline(page, true);
  await page.click('[data-action="sn-card"]');
  await ready(page);
  assert.match((await card(page)).alt, /Hello from Kyoto/);
  await setOffline(page, false);
  await page.context().close();
});
