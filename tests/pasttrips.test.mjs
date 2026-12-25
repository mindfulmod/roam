// Trips you took before the app (src/pasttrips.js): put on from a line of plain words, a few taps
// or a pasted list, then looked back on. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const NOW = '2026-12-23T10:00:00';
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
const past = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1') || '{}').past || []);
async function open(state, hash, opts = {}) {
  const page = await openApp(browser, origin, { state, hash: '#/guide', ...opts });
  await page.clock.setFixedTime(new Date(NOW));
  await go(page, hash);
  return page;
}
const TRIPS = [
  { id: 'a', cities: ['lisbon', 'porto'], from: '2019-06-01', to: '2019-08-31', rough: 'summer' },
  { id: 'b', cities: ['rome'], from: '2018-01-01', to: '2018-12-31', rough: 'year' },
  { id: 'c', cities: ['istanbul'], from: '2025-12-01', to: '2025-12-31', rough: 'month' },
  { id: 'd', cities: ['bali'], from: '2023-02-08', to: '2023-02-14' },
];

test('a line of plain words is read as cities and a time', async () => {
  const page = await open({}, '#/calendar/all');
  await page.waitForFunction(() => tapDone);
  const read = await page.evaluate(
    (lines) =>
      lines.map((l) => {
        const r = ptRead(l);
        return [r.ids.join(), r.when ? ptLabel(r.when) : r.late ? 'late' : '', r.rest || r.land];
      }),
    [
      'Rome and Florence, summer 2019',
      'NYC Christmas 2015',
      'Paris 12-19 May 2016',
      '28 Dec - 4 Jan 2020 Reykjavik',
      'winter 2018/19 Banff',
      'last summer in Croatia: Split and Dubrovnik',
      "Istanbul Sept '22",
      'Japan spring 2023',
      'Athens 2027',
      'Rome and Foobar 2018',
    ],
  );
  assert.deepEqual(read, [
    ['rome,florence', 'Summer 2019', ''],
    ['new-york', 'December 2015', ''],
    ['paris', '12 May to 19 May 2016', ''],
    ['reykjavik', '28 Dec 2019 to 4 Jan 2020', ''],
    ['banff', 'Winter 2019', ''],
    ['split,dubrovnik', 'Summer 2026', ''],
    ['istanbul', 'September 2022', ''],
    ['', 'Spring 2023', 'Japan'],
    ['athens', 'late', ''],
    ['rome', '2018', 'foobar'],
  ]);
  await page.context().close();
});

test('trips go on one after another by typing, then show on the map and keep', async () => {
  const page = await open({}, '#/trip');
  await tap(page, '[data-action="pt-add"]');
  for (const l of ['Lisbon and Porto summer 2019', 'Rome 2018']) {
    await page.fill('#pt-q', l);
    await page.press('#pt-q', 'Enter');
  }
  assert.equal(await page.locator('.pt-stamps .st-stamp').count(), 2);
  await tap(page, '[data-action="pt-end"]');
  await page.waitForSelector('.pt-yr');
  assert.match(await page.innerText('#pt-counts'), /2 countries\s*3 cities\s*2 trips/);
  assert.match(await page.innerText('.pt-list'), /2019\s+Lisbon and Porto\s+Summer 2019/);
  await page.reload();
  await page.waitForSelector('.pt-yr');
  // The slider walks the years, and the counts are that year's.
  await page.evaluate(() => {
    const r = document.querySelector('#pt-year');
    r.value = 0;
    r.dispatchEvent(new Event('input'));
  });
  assert.equal(await page.textContent('#pt-year-n'), '2018');
  assert.match(await page.innerText('#pt-counts'), /1 country/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('by taps: cities, a year, a season; a typed city is confirmed by its tile, not dropped', async () => {
  const page = await open({}, '#/calendar/all');
  await tap(page, '[data-action="pt-add"]');
  await page.fill('#pt-q', 'porto');
  await tap(page, '#pt-found [data-id="porto"]');
  assert.equal(await page.inputValue('#pt-q'), '');
  await tap(page, '#pt-found [data-id="lisbon"]');
  assert.match(await page.innerText('.pt-ask'), /Porto and Lisbon: which year/);
  await tap(page, '#pt-years [data-id="2019"]');
  await tap(page, '#pt-parts [data-id="summer"]');
  await tap(page, '[data-action="pt-save"]');
  const [p] = await past(page);
  assert.deepEqual(
    [p.cities, p.from, p.to, p.rough],
    [['porto', 'lisbon'], '2019-06-01', '2019-08-31', 'summer'],
  );
  // Its stamp opens it again to change.
  await tap(page, '[data-action="pt-redo"]');
  await tap(page, '#pt-years [data-id="2020"]');
  await tap(page, '[data-action="pt-save"]');
  assert.deepEqual(
    (await past(page)).map((x) => [x.id, x.from]),
    [[p.id, '2020-06-01']],
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a pasted list goes on a trip a line, and what it could not read waits', async () => {
  const page = await open({}, '#/calendar/all');
  await tap(page, '[data-action="pt-add"]');
  await page.evaluate(() => {
    const d = new DataTransfer();
    d.setData(
      'text/plain',
      'Rome 2018\nJapan 2023\n<img src=x onerror=alert(1)>\nLisbon, Porto summer 2019\nRome 2018',
    );
    document
      .querySelector('#pt-q')
      .dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true }));
  });
  assert.equal((await past(page)).length, 2);
  const left = await page.locator('.pt-left li').allInnerTexts();
  assert.deepEqual(
    left.map((t) => t.trim()),
    ['Japan 2023', '<img src=x onerror=alert(1)>'],
  );
  await tap(page, '[data-action="pt-fix"][data-id="0"]');
  assert.match(await page.innerText('.pt-ask'), /Where in Japan/);
  await tap(page, '#pt-found [data-id="kyoto"]');
  await tap(page, '[data-action="pt-save"]');
  assert.equal((await past(page)).length, 3);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a rough trip has no road; it stands under its year or month', async () => {
  const page = await open({ past: TRIPS }, '#/calendar/2019-07');
  assert.equal(await page.locator('.cl-road').count(), 0);
  await go(page, '#/calendar/2019');
  assert.equal(await page.locator('.cl-stamps .st-stamp').count(), 2);
  await go(page, '#/calendar/2025-12');
  assert.match(await page.innerText('.cl-ticket'), /Istanbul\s+December 2025/);
  await go(page, '#/calendar/2023-02');
  assert.ok((await page.locator('.cl-road').count()) > 0);
  await page.context().close();
});

test('a trip keeps the places loved, a word and a photo; the photo survives the tidy', async () => {
  const page = await open({ past: TRIPS }, '#/calendar/all?trip=a');
  await page.waitForSelector('.pt-trip');
  await tap(page, '.pt-words [data-id="Calm"]');
  await tap(page, '.pt-places .cl-city');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.setInputFiles('[data-pt-photos]', {
    name: 'a.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await page.waitForSelector('#pt-pics img[data-tlp][src^="blob:"]');
  const p = (await past(page)).find((x) => x.id === 'a');
  assert.equal(p.word, 'Calm');
  assert.equal(p.places.length, 1);
  assert.equal(p.photos.length, 1);
  // Years later the log tidies photos nothing points to: this one is pointed to.
  await page.clock.setFixedTime(new Date('2029-01-01T10:00:00'));
  const kept = await page.evaluate(async () => {
    await tlpTidy([]);
    return tlpKeys();
  });
  assert.deepEqual(kept, p.photos);
  // And it is in the copy you save.
  assert.equal(await page.evaluate(() => kpFacts(kpNow()).photos), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a city you have been to says so, and home remembers a trip from this time of year', async () => {
  const page = await open({ past: TRIPS }, '#/city/istanbul');
  assert.match(await page.innerText('.pt-been'), /You were here\s+December 2025/);
  await page.evaluate(() =>
    localStorage.setItem(
      'tr-home-visit',
      JSON.stringify({ at: '2026-12-20T10:00:00Z', lastMonth: 12 }),
    ),
  );
  await go(page, '#/');
  assert.match(await page.innerText('.hn-news'), /Istanbul, a year ago/);
  await tap(page, '.hn-news .hn-chip');
  await page.waitForSelector('.pt-trip');
  assert.match(await page.innerText('.pt-head'), /Istanbul/);
  await go(page, '#/city/tokyo');
  assert.equal(await page.locator('.pt-been').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('signed in, your profile carries your map; a friend’s never does', async () => {
  const fake = fakeBackend({ at: () => Date.parse(NOW) }),
    alex = fake.member('Alex'),
    maya = fake.member('Maya');
  fake.befriend(alex, maya);
  const page = await open({ past: TRIPS }, '#/me', {
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: Math.floor(Date.parse('2031-01-01') / 1000) },
  });
  await page.waitForSelector('.pt-map .leaflet-container');
  assert.match(await page.innerText('#pt-counts'), /4 trips\s*Only you/);
  await go(page, '#/people/' + (maya.id || maya));
  await page.waitForSelector('.acct-profile');
  assert.equal(await page.locator('.pt-map').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a trip logged in the app is not put on a second time by hand', async () => {
  const page = await open({}, '#/calendar/all');
  await page.evaluate(() =>
    localStorage.setItem(
      'roam-trip-log',
      JSON.stringify({
        v: 1,
        stops: [
          {
            uid: 'a1',
            date: '2026-05-02',
            in: '09:00',
            out: '11:00',
            place: 'rome-vatican-museums',
          },
        ],
      }),
    ),
  );
  await page.reload();
  await go(page, '#/calendar/all');
  await tap(page, '[data-action="pt-add"]');
  await page.fill('#pt-q', 'Rome May 2026');
  await page.waitForSelector('.pt-ask');
  assert.match(await page.innerText('.pt-ask'), /You logged this trip/);
  await page.fill('#pt-q', 'Rome May 2025');
  await page.waitForSelector('[data-action="pt-save"]');
  await page.context().close();
});
