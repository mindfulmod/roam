// The trip story as a road: photos whole, skylines drawn only when near, and the tap-through page.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

const STORY = '#/story/japan-sample';
let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function story(viewport) {
  const page = await openApp(browser, origin, { hash: STORY, viewport });
  await drawn(page);
  await page.waitForSelector('.st-dayroad .st-stop');
  return page;
}

test('every day has its own road, and each photo keeps its own shape', async () => {
  const page = await story({ width: 390, height: 844 });
  const got = await page.evaluate(() => ({
    days: STORIES[storyNow.id].days.length,
    roads: document.querySelectorAll('#story-timeline .st-dayroad > .st-day').length,
    off: [...document.querySelectorAll('#story-timeline .st-photo')]
      .map((el) => {
        const box = el.querySelector('.st-print') || el,
          s = getComputedStyle(box),
          w = box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
          h = box.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
        return [parseFloat(getComputedStyle(el).getPropertyValue('--r')), w / h];
      })
      .filter(([r, now]) => !(Math.abs(r - now) < 0.06)),
    wide: document.documentElement.scrollWidth > innerWidth,
  }));
  assert.equal(got.roads, got.days);
  assert.deepEqual(got.off, [], 'photo shapes that are not their own');
  assert.equal(got.wide, false);
  await page.close();
});

test('a skyline is drawn when the reader gets near it, without moving the page', async () => {
  const page = await story({ width: 390, height: 700 });
  const last = page.locator('.st-sky').last();
  assert.equal(await last.locator('svg').count(), 0);
  const tall = await page.evaluate(() => document.querySelector('#story-timeline').offsetHeight);
  await last.scrollIntoViewIfNeeded();
  await last.locator('svg').first().waitFor();
  assert.equal(
    await page.evaluate(() => document.querySelector('#story-timeline').offsetHeight),
    tall,
  );
  await page.close();
});

test('the drawing code for skylines is fetched once, whoever asks', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => keepsakeLoad());
  await page.evaluate(() => Promise.all([skylineLoad(),ksTools([], ''), skylineLoad()]));
  assert.equal(await page.evaluate(() => typeof skylineSvg), 'function');
  assert.deepEqual(page.errors, []);
  await page.close();
});

for (const [name, viewport] of [
  ['phone', { width: 390, height: 844 }],
  ['short phone', { width: 320, height: 568 }],
])
  test(`playing the trip on a ${name}: the map stays large, the photo whole and beside no words`, async () => {
    const page = await story(viewport);
    await page.evaluate(() => storyTap(0));
    await page.waitForSelector('.st-tap-card');
    for (let i = 0; i < 2; i++)
      await page.evaluate(() => document.querySelector('[data-action="story-tap-next"]').click());
    const got = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect(),
        pic = box('.st-tap-pic .st-lay'),
        copy = box('.st-tap-copy'),
        img = document.querySelector('.st-tap-pic img, .st-tap-pic .nophoto');
      return {
        pic: pic.width,
        apart: pic.bottom <= copy.top + 1 || pic.right <= copy.left + 1,
        inside: pic.right <= innerWidth && copy.bottom <= innerHeight + 1,
        map: document.querySelector('.st-tap-map').offsetHeight / innerHeight,
        img: !!img,
      };
    });
    assert.ok(got.img && got.pic > 80, 'the photo shows');
    assert.ok(got.apart, 'photo and words do not overlap');
    assert.ok(got.inside);
    assert.ok(got.map > 0.35, `map is ${got.map} of the page`);
    await page.close();
  });
