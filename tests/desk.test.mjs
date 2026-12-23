// Browser checks for laptops and desktops (src/desk.css, src/app/17-desk.js): sideways rows get
// back / next buttons with a mouse, the city page puts "Torn between?" beside its facts, the feed
// keeps "Needs you" in a column beside the stream, and phones keep their own layout.
// Run `npm run build` first.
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
const box = (page, sel) =>
  page.$eval(sel, (e) => {
    const r = e.getBoundingClientRect();
    return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width) };
  });

test('desktop: sideways rows move with back / next buttons, shown only when there is more', async () => {
  const page = await openApp(browser, origin, { viewport: { width: 1440, height: 900 } });
  await page.waitForSelector('.cityrow .hrow-desk .hrow-go.next');
  const row = page.locator('.cityrow .hrow-desk').first();
  await row.scrollIntoViewIfNeeded();
  assert.match(await row.getAttribute('class'), /at-start/, 'back shows at the start');
  const left = () => row.locator('.hrow').evaluate((r) => r.scrollLeft);
  await row.locator('.hrow-go.next').click();
  // The class follows the row's scroll event, which can land a frame after scrollLeft moves.
  await page.waitForFunction(
    () => {
      const r = document.querySelector('.cityrow .hrow');
      return r.scrollLeft > 100 && !r.parentElement.classList.contains('at-start');
    },
    null,
    { timeout: 3000 },
  );
  assert.doesNotMatch(await row.getAttribute('class'), /at-start/);
  await row.locator('.hrow-go.back').click();
  await page.waitForFunction(() => document.querySelector('.cityrow .hrow').scrollLeft < 4, null, {
    timeout: 3000,
  });
  assert.equal(await left(), 0);
  // The buttons stay out of the tab order (cards are reachable by Tab already).
  assert.equal(await row.locator('.hrow-go.next').getAttribute('tabindex'), '-1');
  // Back on home later, the row is where it was left.
  await row.locator('.hrow-go.next').click();
  await page.waitForTimeout(700);
  const was = await left();
  await go(page, '#/saved');
  await go(page, '#/');
  await page.waitForSelector('.cityrow .hrow-desk');
  assert.ok(Math.abs((await left()) - was) < 4, 'the row lost its place');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('desktop: the city page puts Torn between beside the facts, place tiles four a row', async () => {
  const page = await openApp(browser, origin, {
    viewport: { width: 1440, height: 900 },
    hash: '#/city/kyoto',
  });
  await page.waitForSelector('.city-mid .cp-torn a');
  const glance = await box(page, '.cityglance'),
    torn = await box(page, '.cp-torn');
  assert.ok(torn.l > glance.l + glance.w, 'Torn between is not beside the facts');
  assert.ok(Math.abs(torn.t - glance.t) < 30, 'Torn between does not start level with the facts');
  const cols = await page.$eval(
    '.placegrid',
    (g) => getComputedStyle(g).gridTemplateColumns.split(' ').length,
  );
  assert.equal(cols, 4);
  // Phones: everything stacks as before, and no row buttons.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const g2 = await box(page, '.cityglance'),
    t2 = await box(page, '.cp-torn');
  assert.ok(t2.t > g2.t, 'on a phone Torn between comes under the facts');
  assert.equal(await page.locator('.hrow-go:visible').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('desktop: the feed shows Needs you beside the stream', async () => {
  const page = await openApp(browser, origin, {
    viewport: { width: 1440, height: 900 },
    hash: '#/feed',
  });
  await page.waitForSelector('.soc-rail .soc-needs');
  const rail = await box(page, '.soc-rail'),
    stream = await box(page, '.soc-stream');
  assert.ok(rail.l >= stream.l + stream.w - 1, 'Needs you is not beside the stream');
  const sheet = await box(page, '.soc-feed');
  assert.ok(Math.abs(rail.t - sheet.t) < 30, 'Needs you does not start at the top');
  const friends = await box(page, '.soc-friends');
  assert.ok(friends.l + friends.w <= stream.l + 1, 'friends are not beside the posts');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const r2 = await box(page, '.soc-needs'),
    s2 = await box(page, '.soc-stream');
  assert.ok(r2.t < s2.t, 'on a phone Needs you comes first');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('desktop: the trip plan steps and How the trip feels sit side by side', async () => {
  const page = await openApp(browser, origin, {
    viewport: { width: 1440, height: 900 },
    hash: '#/trip',
    state: { trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 2 }, startDate: '2027-07-10' },
  });
  await page.waitForSelector('.triptab > .tf-card');
  const steps = await box(page, '.triptab > .ps-card'),
    feel = await box(page, '.triptab > .tf-card');
  assert.ok(feel.l > steps.l + steps.w, 'How the trip feels is not beside the steps');
  assert.ok(Math.abs(feel.t - steps.t) < 10);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
