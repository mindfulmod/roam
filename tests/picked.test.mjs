// Browser checks that a pick shows (src/picked.css): tap a month, a filter or a pin and the thing
// you tapped looks clearly different from the ones beside it, and says what it is.
import { test, before, after } from 'node:test';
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

// Every group of choices: exactly the pick stands out from the ones beside it, by a solid fill or
// a clear frame. The two are compared as drawn, so a class with no style behind it fails here.
const GROUPS = [
  ['#/budget', '[data-action="bud-days"]'],
  ['#/budget', '[data-action="bud-style"]'],
  ['#/choose', '[data-action="ch-month"]'],
  ['#/choose', '[data-action="ch-mood"]'],
  ['#/compare/kyoto,lisbon', '[data-action="cp-month"]'],
  ['#/map', '[data-action="map-kind"]'],
  ['#/calendar', '.cl-mode button'],
  ['#/city/kyoto?tab=shop', '[data-action="shop-tier"]'],
];
for (const dark of [false, true])
  test(`a tapped choice stands out from its neighbours, ${dark ? 'dark' : 'light'}`, async () => {
    const page = await openApp(browser, origin, { hash: '#/guide' });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    for (const [hash, sel] of GROUPS) {
      await go(page, hash);
      await page.waitForSelector(sel);
      await page.evaluate((s) => document.querySelectorAll(s)[1].click(), sel);
      await page.waitForTimeout(300);
      const looks = await page.evaluate((s) => {
        const seen = (el) => {
          const paint = (pseudo) => {
            const c = getComputedStyle(el, pseudo);
            return [c.backgroundColor, c.borderColor, c.boxShadow, c.outline, c.content].join();
          };
          return paint() + paint('::before');
        };
        return [...document.querySelectorAll(s)].map((el) => ({
          on: el.matches('.active, .on, [aria-pressed="true"]'),
          look: seen(el),
        }));
      }, sel);
      const on = looks.filter((x) => x.on);
      assert.equal(on.length, 1, `${hash} ${sel}: one pick is marked`);
      assert.ok(looks[1].on, `${hash} ${sel}: the one that was tapped`);
      assert.ok(
        looks.every((x) => x.on || x.look !== on[0].look),
        `${hash} ${sel}: the pick looks different`,
      );
    }
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

test('the open place is the ringed pin on the map', async () => {
  const page = await openApp(browser, origin, { hash: '#/map/kyoto' });
  await page.waitForSelector('.map-pin >> visible=true');
  await page.evaluate(() => showMapCard(mapOrder[14]));
  const pin = page.locator('.map-pin.focused');
  assert.equal(await pin.count(), 1);
  // Its stone is edged in ink, not the pale rim of the others.
  const edge = (el) => getComputedStyle(el.querySelector('.mm-shape path')).stroke;
  assert.notEqual(
    await pin.evaluate(edge),
    await page.locator('.map-pin:not(.focused)').first().evaluate(edge),
  );
  await page.context().close();
});

test('the story day row never leaves the pick half under Play', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample' });
  const days = page.locator('#story-days .chip:not(.st-playchip)');
  for (const i of [1, 4, 0]) {
    await days.nth(i).evaluate((el) => el.click());
    await page.waitForTimeout(400);
    const [play, chip, row] = await Promise.all([
      page.locator('.st-playchip').boundingBox(),
      page.locator('#story-days .chip.active').boundingBox(),
      page.locator('#story-days').boundingBox(),
    ]);
    assert.ok(chip.x >= play.x + play.width, `chip ${i} clears Play`);
    assert.ok(chip.x + chip.width <= row.x + row.width + 1, `chip ${i} is whole`);
  }
  await page.context().close();
});
