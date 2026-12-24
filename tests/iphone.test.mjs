// What an iPhone does differently, checked on the app's own pages: Safari zooms into small fields,
// asks before it downloads, sends files through the share sheet, and turns down picture files in a
// private tab. These run in Chromium with everything else and, with ENGINE=webkit, in Safari's own
// engine (docs/iphone.md). Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const TRIP = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
  saved: ['tokyo-sensoji', 'tokyo-meiji'],
};
const allHere = (page) => page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);

test('no field is small enough to make an iPhone zoom in', async () => {
  const page = await openApp(browser, origin, { state: TRIP });
  await allHere(page);
  const small = new Set();
  let seen = 0;
  for (const hash of [
    '#/',
    '#/map',
    '#/trip',
    '#/budget',
    '#/choose',
    '#/calendar',
    '#/log',
    '#/account',
    '#/city/tokyo',
    '#/city/tokyo?tab=arrival&card=all',
  ]) {
    await go(page, hash);
    const got = await page.evaluate(() => {
      for (const d of document.querySelectorAll('details')) d.open = true;
      return [...document.querySelectorAll('input, select, textarea')]
        .filter((e) => !/checkbox|radio|range|file|hidden/.test(e.type))
        .map((e) => [
          e.id || e.className || e.name || e.type,
          parseFloat(getComputedStyle(e).fontSize),
        ]);
    });
    seen += got.length;
    for (const [name, px] of got) if (px < 16) small.add(`${hash} ${name} ${px}px`);
  }
  assert.ok(seen > 20, `only ${seen} fields found`);
  assert.deepEqual([...small], []);
  await page.context().close();
});

test('a download is still there when Safari has asked about it', async () => {
  const page = await openApp(browser, origin, { state: TRIP });
  await allHere(page);
  const gone = await page.evaluate(async () => {
    const click = HTMLAnchorElement.prototype.click,
      revoke = URL.revokeObjectURL;
    let url = '',
      gone = false;
    HTMLAnchorElement.prototype.click = function () {
      url = this.href;
    };
    URL.revokeObjectURL = (u) => {
      if (u === url) gone = true;
      revoke.call(URL, u);
    };
    download('trip.txt', 'hello', 'text/plain');
    HTMLAnchorElement.prototype.click = click;
    await new Promise((r) => setTimeout(r, 4000));
    return url.startsWith('blob:') ? gone : 'no download';
  });
  assert.equal(gone, false);
  await page.context().close();
});

test('a private tab that turns picture files down still keeps the pictures', async () => {
  const page = await openApp(browser, origin, { state: TRIP });
  await allHere(page);
  const got = await page.evaluate(async () => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, ...key) {
      if (v instanceof Blob || v?.blob instanceof Blob)
        throw new DOMException('no', 'DataCloneError');
      return put.call(this, v, ...key);
    };
    const blob = new Blob(['picture'], { type: 'image/jpeg' }),
      out = [];
    await tlpPut('uaaaaaa1', { blob, date: '2027-07-10', t: '09:00' });
    await tkKeep('taaaaaa1', blob);
    const shot = await tlpGet('uaaaaaa1');
    out.push([shot.blob.type, await shot.blob.text(), shot.date]);
    const pic = await tkGet('taaaaaa1');
    out.push([pic.type, await pic.text()]);
    IDBObjectStore.prototype.put = put;
    await tkKeep('taaaaaa2', blob).catch(() => {});
    out.push(await (await tkGet('taaaaaa2')).text());
    return out;
  });
  assert.deepEqual(got, [
    ['image/jpeg', 'picture', '2027-07-10'],
    ['image/jpeg', 'picture'],
    'picture',
  ]);
  await page.context().close();
});

test('on an iPhone a keepsake goes to the share sheet, where Photos and Print are', async () => {
  const page = await openApp(browser, origin, { state: TRIP });
  await allHere(page);
  const got = await page.evaluate(async () => {
    await keepsakeLoad();
    const set = (k, v) => Object.defineProperty(navigator, k, { configurable: true, value: v }),
      sent = [];
    set('userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)');
    set('canShare', () => true);
    set('share', async ({ files }) => void sent.push([files[0].name, files[0].type]));
    ksNow = { k: { id: '', past: true, title: 'Japan' } };
    await ksHand(new Blob(['x'], { type: 'image/jpeg' }), 'Japan.jpg', false);
    ksNow = null;
    return sent;
  });
  assert.deepEqual(got, [['Japan.jpg', 'image/jpeg']]);
  await page.context().close();
});

test('the open list on a city map starts under World and City guide', async () => {
  const page = await openApp(browser, origin, { hash: '#/map/kyoto' });
  await page.click('.sheet-handle');
  await page.waitForSelector('.map-sheet.open .maplistitem');
  const [bar, count] = await page.evaluate(() =>
    ['.map-citybar', '.sheet-count'].map((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    }),
  );
  assert.ok(count.top >= bar.bottom, `the count is at ${count.top}, the bar ends at ${bar.bottom}`);
  await page.context().close();
});

test('Next up keeps its four buttons on the screen', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-10T12:10:00') });
  await page.reload();
  await page.waitForSelector('.nu-acts [data-action="nu-done"]');
  // Wider letters than ours, as on a phone with another font.
  await page.addStyleTag({ content: '.nu-acts * { letter-spacing: 0.08em }' });
  const past = await page.$$eval('.nu-acts > *', (l) =>
    l.filter((x) => x.getBoundingClientRect().right > innerWidth).map((x) => x.textContent.trim()),
  );
  assert.deepEqual(past, []);
  await page.context().close();
});
