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
const open = (hash, viewport, state = { budget: { origin: 'toronto' } }) =>
  openApp(browser, origin, { hash, viewport, state });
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
