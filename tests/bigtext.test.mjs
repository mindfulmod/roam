// Big text, zoom and screen readers (src/bigtext.css, fitText and quietPhotos in 01-core.js,
// pageSettled in 10-router.js): main phone screens with the phone's text at 200% and the page
// zoomed to 150% never scroll sideways and keep the tab bar readable; a new page names itself and
// takes the reader's focus; photos inside named buttons stay quiet. Run `npm run build` first.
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
  saved: ['tokyo-sensoji', 'kyoto-fushimi'],
};
const SCREENS = [
  '#/',
  '#/city/kyoto',
  '#/city/kyoto?tab=food',
  '#/city/kyoto?tab=arrival',
  '#/saved',
  '#/trip',
  '#/feed',
  '#/me',
  '#/passport',
  '#/account',
  '#/feel/temples?m=4',
  '#/compare/kyoto,lisbon',
  '#/guide',
];

// Sideways overflow, and tab bar items drawn over each other.
const layout = (page) =>
  page.evaluate(() => {
    const tabs = [...document.querySelectorAll('.nav a')].map((a) => a.getBoundingClientRect());
    const clash = tabs.some((r, i) => i && r.left < tabs[i - 1].right - 1);
    const words = [...document.querySelectorAll('.nav .nl')].filter(
      (s) => s.getBoundingClientRect().width > 2,
    );
    // A visible tab word wider than its tab spills into the next one.
    const spill = words.some((s) => s.scrollWidth > s.closest('a').clientWidth + 1);
    return { w: document.documentElement.scrollWidth, W: innerWidth, clash, spill };
  });

for (const [mode, opts] of [
  ['text at 200%', { textScale: 200 }],
  ['page zoomed to 150%', { viewport: { width: 260, height: 563 } }],
]) {
  test(`${mode}: main screens fit across, tab bar readable`, async () => {
    for (const hash of SCREENS) {
      const page = await openApp(browser, origin, { hash, state: TRIP, ...opts });
      await page.waitForTimeout(500);
      const m = await layout(page);
      assert.ok(m.w <= m.W + 1, `${hash} scrolls sideways (${m.w} > ${m.W})`);
      assert.ok(!m.clash && !m.spill, `${hash}: tab bar words overlap`);
      assert.deepEqual(page.errors, [], hash);
      await page.context().close();
    }
  });
}

test('fitText marks big text and tight screens; a normal phone gets neither', async () => {
  const cls = async (o) => {
    const page = await openApp(browser, origin, o);
    const c = await page.evaluate(() => document.documentElement.className);
    await page.context().close();
    return c;
  };
  assert.doesNotMatch(await cls({}), /\b(big|tight|tighter)\b/);
  assert.match(await cls({ textScale: 200 }), /\bbig\b.*\btight\b.*\btighter\b/);
  const zoom = await cls({ viewport: { width: 260, height: 563 } });
  assert.match(zoom, /\btight\b/);
  assert.doesNotMatch(zoom, /\b(big|tighter)\b/);
});

test('a new page names itself and the reader starts at its heading', async () => {
  const page = await openApp(browser, origin, { hash: '#/', state: TRIP });
  // The first page keeps focus where the browser put it.
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'BODY');
  await page.click('.nav a[data-nav="saved"]');
  await page.waitForFunction(() => document.activeElement?.tagName === 'H1');
  const h1 = (await page.textContent('#app h1')).replace(/\s+/g, ' ').trim();
  assert.equal(await page.title(), `${h1} · Tandem Roads`);
  // No ring drawn on the heading, and the page did not jump.
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle),
    'none',
  );
  await go(page, '#/city/kyoto');
  await page.waitForFunction(() => document.activeElement?.closest('h1'));
  assert.match(await page.title(), /^Kyoto · Tandem Roads$/);
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.deepEqual(page.errors, []);
});

test('photos inside buttons and links with words of their own are quiet to screen readers', async () => {
  const page = await openApp(browser, origin, { hash: '#/choose' });
  await page.waitForSelector('.moodtile img, .feeltile img');
  await page.waitForTimeout(200);
  const loud = await page.evaluate(() =>
    [...document.querySelectorAll('#app :is(a, button) img[alt]:not([alt=""])')]
      .filter((img) => {
        const box = img.closest('a, button');
        return !box.hasAttribute('aria-label') && box.textContent.trim();
      })
      .map((img) => img.alt),
  );
  assert.deepEqual(loud, []);
  assert.deepEqual(page.errors, []);
});
