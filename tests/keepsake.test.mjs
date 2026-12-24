// Browser checks for the keepsake of a finished trip (src/keepsake.js): one picture and a small
// book, drawn on the phone from the log. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

const stop = (uid, date, place, photos, note = '') => ({
  uid,
  date,
  in: '09:00',
  out: '11:00',
  place,
  note,
  photos: photos.map((id) => ({ id })),
});
const LOG = {
  v: 1,
  stops: [
    stop('a1', '2027-07-10', 'tokyo-sensoji', ['uaaaaaa1', 'uaaaaaa2'], 'Up before the crowds.'),
    stop('a2', '2027-07-11', 'tokyo-meiji', []),
    stop('a3', '2027-07-12', 'kyoto-kiyomizu', ['uaaaaaa3', 'uaaaaaa4']),
    stop('a4', '2027-07-13', 'kyoto-fushimi', ['uaaaaaa5']),
  ],
};
async function finished(clock = '2027-07-20T10:00:00') {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(async (log) => {
    localStorage.setItem('roam-trip-log', JSON.stringify(log));
    for (let i = 1; i <= 6; i++) {
      const cv = document.createElement('canvas');
      [cv.width, cv.height] = i % 2 ? [80, 60] : [60, 80];
      const g = cv.getContext('2d');
      g.fillStyle = `hsl(${i * 50} 60% 50%)`;
      g.fillRect(0, 0, 80, 80);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg'));
      await tlpPut(`uaaaaaa${i}`, { blob });
    }
  }, LOG);
  return page;
}
async function story(clock) {
  const page = await finished(clock);
  await page.goto(origin + '/#/story/my-trip');
  await page.waitForSelector('.story-page');
  return page;
}
const saved = async (page, action) => {
  const wait = page.waitForEvent('download');
  await page.click(`[data-action="${action}"]`);
  const file = await wait;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
};
const ready = (page, action) =>
  page.waitForSelector(`.ks-stage:not([aria-busy]) ~ .ks-acts [data-action="${action}"]:enabled`);

test('the picture: made from the trip, your photos to choose, saved at print size', async () => {
  const page = await story();
  await page.click('.ks-way.picture');
  await ready(page, 'ks-save');
  const size = await page.$eval('.ks-stage img', (i) =>
    i.decode().then(() => [i.naturalWidth, i.naturalHeight]),
  );
  assert.deepEqual(size, [2400, 3000]);
  // Five photos, four chosen; a fifth waits until one is taken out.
  assert.equal(await page.locator('.ks-strip .wu-ph').count(), 5);
  assert.equal(await page.locator('.ks-strip .wu-ph.on').count(), 4);
  await page.click('.ks-strip .wu-ph:not(.on)');
  assert.equal(await page.locator('.ks-strip .wu-ph.on').count(), 4);
  await page.click('.ks-strip .wu-ph.on >> nth=0');
  assert.equal(await page.locator('.ks-strip .wu-ph.on').count(), 3);
  await ready(page, 'ks-save');
  const { name, bytes } = await saved(page, 'ks-save');
  assert.match(name, /^Tokyo-and-Kyoto\.jpg$/);
  assert.deepEqual([...bytes.subarray(0, 2)], [0xff, 0xd8]);
  assert.deepEqual(page.errors, []);
});

test('the book: a PDF of its pages, and one that folds', async () => {
  const page = await story();
  await page.click('.ks-way.book');
  await ready(page, 'ks-fold');
  const n = await page.locator('.ks-page img').count(),
    alts = await page.$$eval('.ks-page img', (l) => l.map((i) => i.alt));
  assert.match(alts[0], /^Cover/);
  assert.equal(alts[1], 'The way I went');
  for (const d of ['Day 1, Tokyo', 'Day 2, Tokyo', 'Day 3, Kyoto', 'Day 4, Kyoto'])
    assert.ok(
      alts.some((a) => a.includes(d)),
      d,
    );
  const pdf = async (action) => {
    const { name, bytes } = await saved(page, action),
      text = bytes.toString('latin1');
    // The table at the end points at each object in the file.
    const at = Number(/startxref\n(\d+)/.exec(text)[1]);
    assert.equal(text.slice(at, at + 4), 'xref');
    const rows = text.slice(at).match(/\d{10} 00000 n/g);
    rows.forEach((r, i) =>
      assert.ok(text.startsWith(`${i + 1} 0 obj`, Number(r.slice(0, 10))), `object ${i + 1}`),
    );
    return { name, count: Number(/\/Count (\d+)/.exec(text)[1]), text };
  };
  const book = await pdf('ks-save');
  assert.equal(book.name, 'Tokyo-and-Kyoto-book.pdf');
  assert.equal(book.count, n);
  const fold = await pdf('ks-fold');
  assert.equal(fold.count, Math.ceil(n / 4) * 2, 'two pages to a side, four to a sheet');
  // Folded, the cover is on the outside right and the last page on the outside left.
  assert.deepEqual(await page.evaluate(() => ksFoldOrder(8)), [
    [7, 0],
    [1, 6],
    [5, 2],
    [3, 4],
  ]);
  // A photo taken out of the book is not on its pages, and the choice is kept.
  await page.click('.ks-strip .wu-ph.on >> nth=0');
  await page.waitForSelector('.ks-strip .wu-ph:not(.on)');
  assert.deepEqual(await page.evaluate(() => [...ksBookPics(ksNow.k)].length), 4);
  assert.deepEqual(await page.evaluate(() => wuGet(storyNow.id).keep.off), ['uaaaaaa1']);
  // Closing the sheet lets the pages go.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => ksNow === null);
  assert.deepEqual(page.errors, []);
});

test('a trip with friends: only yours until you ask, and never a hidden photo', async () => {
  const page = await story();
  await page.click('.ks-way.picture');
  await ready(page, 'ks-save');
  const got = await page.evaluate(() => {
    const m = storyModel(storyNow.id),
      sam = { id: 'sam', name: 'Sam', color: '#36c' };
    m.st = { ...m.st, shared: true, local: false, dayPhotos: null };
    m.st.travellers = [...m.st.travellers, sam];
    const [a, , c] = m.stops;
    a.photos[1].by = sam;
    a.note = 'Mine · Sam’s';
    a.myNote = 'Mine';
    c.photos[0].hidden = true;
    const read = () => {
      const k = ksFromStory(m);
      return { photos: ksAllPhotos(k), note: k.days[0].rows[0].note };
    };
    const mine = read();
    wuSet(m.id, (v) => (v.keep.all = true));
    return { mine, all: read() };
  });
  assert.deepEqual(got.mine, { photos: ['uaaaaaa1', 'uaaaaaa4', 'uaaaaaa5'], note: 'Mine' });
  assert.deepEqual(got.all, {
    photos: ['uaaaaaa1', 'uaaaaaa2', 'uaaaaaa4', 'uaaaaaa5'],
    note: 'Mine · Sam’s',
  });
  assert.deepEqual(page.errors, []);
});

test('no keepsake while the trip is under way, or on the sample', async () => {
  const page = await story('2027-07-13T20:00:00');
  assert.equal(await page.locator('.st-end').count(), 1);
  assert.equal(await page.locator('.ks-door').count(), 0);
  await page.goto(origin + '/#/story/japan-sample');
  await page.waitForSelector('.st-end');
  assert.equal(await page.locator('.ks-door').count(), 0);
});

test('a trip from before the app makes a picture, with no days made up', async () => {
  const page = await finished();
  await page.evaluate(() => {
    S.past = [
      {
        id: 'p1',
        cities: ['rome', 'florence'],
        from: '2019-06-01',
        to: '2019-08-31',
        rough: 'summer',
        places: [],
        word: '',
        photos: ['uaaaaaa6'],
      },
    ];
    persist();
    ptSheet('p1');
  });
  await page.click('.pt-trip [data-action="keepsake"]');
  await ready(page, 'ks-save');
  assert.equal(await page.locator('.ks-tabs').count(), 0);
  assert.deepEqual(
    await page.evaluate(() => [ksNow.k.when, ...ksNow.k.cities.map((c) => c.stamp)]),
    ['Summer 2019', 'Summer 2019', 'Summer 2019'],
  );
  assert.deepEqual(page.errors, []);
});

test('what you spotted: on its day, in the picture and the book until you take it out', async () => {
  const page = await finished();
  await page.evaluate(() => {
    S.spots = {
      'tokyo-sandals': '2027-07-10',
      'tokyo-cats': '2027-07-10',
      'kyoto-fox-key': '2027-07-13',
      'paris-metro-frog': '2027-07-12',
    };
    persist();
  });
  await page.goto(origin + '/#/story/my-trip');
  await page.waitForSelector('.story-page');
  await page.click('.ks-way.picture');
  await ready(page, 'ks-save');
  const read = () =>
    page.evaluate(() => ({
      days: ksNow.k.days.map((d) => d.spots),
      picture: ksPictureSpots(ksNow.k).map((s) => s.id),
    }));
  assert.deepEqual(await read(), {
    days: [['tokyo-sandals', 'tokyo-cats'], [], [], ['kyoto-fox-key']],
    // One from each day first.
    picture: ['tokyo-sandals', 'kyoto-fox-key', 'tokyo-cats'],
  });
  await page.click('[data-action="ks-tab"][data-id="book"]');
  await ready(page, 'ks-fold');
  await page.uncheck('[data-ks-spots]');
  await ready(page, 'ks-fold');
  assert.deepEqual((await read()).picture, []);
  assert.equal(await page.evaluate(() => wuGet(ksNow.k.id).keep.spots), false);
  assert.equal(await page.locator('[data-ks-spots]').count(), 1, 'it can be put back');
  assert.deepEqual(page.errors, []);
});
