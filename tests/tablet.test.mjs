// Older pages and the journey planners on a tablet and a laptop (run `npm run build` first).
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
const TRIP = {
  budget: { origin: 'toronto' },
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
};
const open = (hash, viewport, state = { budget: { origin: 'toronto' } }, touch) =>
  openApp(browser, origin, { hash, viewport, state, ...(touch ? { touch } : {}) });
const TABLET = { width: 820, height: 1180 };
const PHONE = { width: 390, height: 844 };

test('tablet: home fits, and its heading lines up with the search box', async () => {
  for (const width of [768, 820, 899]) {
    const page = await open('#/', { width, height: 1100 });
    await page.waitForSelector('.home-hero-copy h1');
    const at = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      h1: document.querySelector('.home-hero-copy h1').getBoundingClientRect().left,
      next: document.querySelector('.home-cover-more, .doors, .contgrid').getBoundingClientRect()
        .left,
    }));
    assert.equal(at.wide, 0, `${width}: nothing runs past the edge`);
    assert.ok(Math.abs(at.h1 - at.next) < 3, `${width}: ${JSON.stringify(at)}`);
    await page.context().close();
  }
});

test('tablet: Help me choose shows its three answers side by side', async () => {
  const page = await open('#/choose', TABLET);
  await page.waitForSelector('.pickcard');
  const tops = await page.$$eval('.pickcard', (l) =>
    l.map((e) => Math.round(e.getBoundingClientRect().top)),
  );
  assert.equal(tops.length, 3);
  assert.equal(new Set(tops).size, 1, String(tops));
  await page.context().close();
});

test('calendar: the skyline is never cut at the top on a wide screen', async () => {
  for (const width of [820, 1280, 1800]) {
    const page = await open('#/calendar/2027-07', { width, height: 1100 }, TRIP);
    const box = await (await page.waitForSelector('.cl-sky svg.skyline')).boundingBox();
    // Drawn 1200 x 300: any flatter and the tops of the towers go.
    assert.ok(box.width / box.height <= 4.02, `${width}: ${box.width} x ${box.height}`);
    await page.context().close();
  }
});

test('journeys: the way back names the page you came from', async () => {
  const page = await open('#/city/kyoto', PHONE);
  const doors = await page.waitForSelector('a[href="#/journey/kumano"]');
  await doors.click();
  const back = await page.waitForSelector('.jn-page .backline a');
  assert.equal((await back.textContent()).trim(), 'Kyoto');
  await back.click();
  await page.waitForSelector('.citypage');
  await page.context().close();
});

test('journeys: a warning stands by the button, and a tapped way stays under the finger', async () => {
  const page = await open('#/journey/buddha', PHONE);
  const way = '[data-action="crc-way"][data-id="life"]';
  await page.waitForSelector(way);
  await page.$eval(way, (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const top = () => page.$eval(way, (e) => e.getBoundingClientRect().top);
  const was = await top();
  await page.$eval(way, (e) => e.click());
  await page.waitForSelector(`${way}[aria-pressed="true"]`);
  assert.ok(Math.abs((await top()) - was) < 3, `${was} -> ${await top()}`);
  const next = await page.$eval('.jn-note.bad', (e) => e.nextElementSibling.className);
  assert.equal(next, 'jn-plan');
  // By when sits on a line of its own, with no dot left hanging before it.
  await page.fill('#crc-from', '2027-11-14');
  await page.waitForSelector('.jn-by');
  const shorts = await page.$$eval('.jn-before .rd-short', (l) =>
    l.map((e) => e.firstChild.textContent),
  );
  assert.ok(shorts.length && shorts.every((s) => !/·\s*$/.test(s)), shorts.join(' | '));
  await page.context().close();
});

test('driving: the licence note is said once', async () => {
  const page = await open('#/city/cusco?tab=arrival&card=all', PHONE);
  await page.waitForSelector('#qg-drive', { state: 'attached' });
  const text = await page.$eval('#qg-drive', (e) => e.textContent);
  assert.equal(text.split('most visitors still hire a driver').length - 1, 1);
  await page.context().close();
});

test('tablet: the map names its city whole', async () => {
  for (const id of ['kyoto', 'san-francisco']) {
    const page = await open(`#/map/${id}`, TABLET);
    const name = await page.waitForSelector('.mcb-city b');
    assert.ok(await name.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), id);
    await page.context().close();
  }
});

// ---------- By touch, at the sizes of real tablets (src/tablet.css, src/tablet.js) ----------
const MINI = { width: 744, height: 1133 };
const turned = ({ width, height }) => ({ width: height, height: width });
const SAVED = ['tokyo-sensoji', 'tokyo-meiji', 'kyoto-fushimi', 'kyoto-kiyomizu'];
const byTouch = (hash, size, state = { ...TRIP, saved: SAVED }) => open(hash, size, state, true);

// Each page is turned and halved as it stands, the way it happens in someone's hands.
for (const [name, hashes] of [
  ['home, ideas and saved', ['#/', '#/choose', '#/saved', '#/duel', '#/budget']],
  ['a city, a country and the map', ['#/city/kyoto', '#/country/japan', '#/map/kyoto', '#/map']],
  ['the trip, calendar and passport', ['#/trip', '#/calendar/2027-07', '#/passport', '#/log']],
  ['Feed, profile and a story', ['#/feed', '#/me', '#/story/japan-sample']],
])
  test(`tablets: nothing runs past the edge, whichever way it is held: ${name}`, async () => {
    for (const hash of hashes) {
      const page = await byTouch(hash, MINI);
      for (const [width, height] of [
        [744, 1133],
        [1133, 744],
        [820, 1180],
        [1180, 820],
        [1024, 1366],
        [1366, 1024],
        [590, 820],
        [678, 1024],
      ]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(60);
        const wide = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        assert.ok(wide <= 0, `${hash} at ${width} x ${height}: ${wide}px too wide`);
      }
      assert.deepEqual(page.errors, [], hash);
      await page.context().close();
    }
  });

test('tablets: two photos a row on an iPad mini, as on a bigger one', async () => {
  const page = await byTouch('#/city/kyoto', MINI);
  const tops = await page.$$eval('.placegrid .placecard', (l) =>
    l.slice(0, 2).map((e) => Math.round(e.getBoundingClientRect().top)),
  );
  assert.equal(tops[0], tops[1]);
  await page.context().close();
});

test('tablets: turning keeps the place you were looking at on screen', async () => {
  for (const size of [MINI, TABLET]) {
    const page = await byTouch('#/city/kyoto', size);
    const card = '.placegrid .placecard:nth-child(12)';
    await page.$eval(card, (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(400);
    for (const to of [turned(size), size]) {
      await page.setViewportSize(to);
      await page.waitForTimeout(700);
      const { top, bottom, h } = await page.$eval(card, (e) => ({
        ...e.getBoundingClientRect().toJSON(),
        h: innerHeight,
      }));
      assert.ok(bottom > 60 && top < h, `${JSON.stringify(to)}: ${top} to ${bottom} of ${h}`);
    }
    await page.context().close();
  }
});

test('tablets: a page you had not scrolled stays at its top when turned', async () => {
  const page = await byTouch('#/city/kyoto', TABLET);
  await page.setViewportSize(turned(TABLET));
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await page.context().close();
});

test('tablets: an upright iPad gives the map its whole width, with the list under it', async () => {
  const page = await byTouch('#/map/kyoto', TABLET);
  await page.waitForSelector('.maplistitem');
  const at = await page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
    return { map: box('#atlasmap'), list: box('.mapaside'), w: innerWidth, h: innerHeight };
  });
  assert.ok(at.map.width >= at.w - 2, JSON.stringify(at));
  assert.ok(at.map.height > at.h * 0.55 && at.list.top >= at.map.bottom - 2, JSON.stringify(at));
  await page.context().close();
});

test('tablets: an iPad mini turned with a place open on the map keeps it open', async () => {
  const page = await byTouch('#/map/kyoto', MINI);
  await page.waitForSelector('.map-pin:not(.mini)');
  await page.$eval('.map-pin:not(.mini)', (e) => e.click());
  await page.waitForSelector('#map-card:not([hidden]) h3');
  const name = await page.$eval('#map-card h3', (e) => e.textContent);
  await page.setViewportSize(turned(MINI));
  await page.waitForSelector('.leaflet-popup h3');
  assert.equal(await page.$eval('.leaflet-popup h3', (e) => e.textContent), name);
  assert.equal(await page.$$eval('.leaflet-control-zoom', (l) => l.length), 1);
  await page.setViewportSize(MINI);
  await page.waitForSelector('#map-card:not([hidden]) h3');
  assert.equal(await page.$eval('#map-card h3', (e) => e.textContent), name);
  assert.equal(await page.$$eval('.leaflet-control-zoom', (l) => l.length), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('tablets: sideways, a place shows its photo and its facts side by side', async () => {
  const page = await byTouch('#/city/kyoto', turned(TABLET));
  await page.$eval('.placecard', (e) => e.click());
  await page.waitForSelector('.placesheet h2');
  const side = () =>
    page.evaluate(() => {
      const p = document.querySelector('.modalphoto').getBoundingClientRect(),
        h = document.querySelector('.placesheet h2').getBoundingClientRect();
      return h.left >= p.right - 1 && h.top < innerHeight / 2;
    });
  assert.ok(await side());
  // Upright again, the photo leads.
  await page.setViewportSize(TABLET);
  await page.waitForTimeout(100);
  assert.ok(!(await side()));
  await page.context().close();
});

test('laptops keep their own layout: what is for tablets asks for a finger', async () => {
  const page = await open('#/map/kyoto', { width: 1000, height: 1100 }, TRIP);
  await page.waitForSelector('.maplistitem');
  const list = await page.$eval('.mapaside', (e) => e.getBoundingClientRect().toJSON());
  assert.ok(list.width < 400 && list.left === 0, JSON.stringify(list));
  await page.context().close();
});
