// A first visit reads plainly: add-to-trip buttons say "Trip", and the sample feed says its
// friends are made up before anyone mistakes them for real people.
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

test('city card trip buttons say Trip, and switch to a tick in place', async () => {
  const page = await openApp(browser, origin);
  await page.selectOption('#browse-sort', 'tourism');
  const btn = page.locator('.citycard .addcity[data-id="paris"]').first();
  // A card out of sight isn't drawn yet, so it has no words to read.
  await btn.scrollIntoViewIfNeeded();
  assert.equal((await btn.innerText()).trim(), 'Trip');
  await btn.click();
  assert.equal((await btn.innerText()).trim(), 'Trip');
  assert.match(await btn.getAttribute('class'), /saved/);
  assert.deepEqual(await page.evaluate(() => S.trip), ['paris']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the sample feed says its friends are made up, and the sample avatar waits for it', async () => {
  const page = await openApp(browser, origin);
  assert.equal(await page.locator('.me-link').evaluate((a) => a.hidden), true);
  await go(page, '#/feed');
  await page.locator('.soc-peek').waitFor();
  await page.locator('[data-action="soc-peek-ok"]').click();
  assert.equal(await page.locator('.soc-peek').count(), 0);
  await go(page, '#/');
  assert.equal(await page.locator('.me-link').evaluate((a) => a.hidden), false);
  await go(page, '#/feed');
  assert.equal(await page.locator('.soc-peek').count(), 0, 'the peek came back after Got it');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on a phone the city sections ride under the top bar and a tap lands on that list', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/barcelona' });
  const bar = page.locator('.city-jump');
  assert.equal(await bar.evaluate((n) => n.hidden), true, 'shown over the cover');
  await page.evaluate(() => scrollTo(0, 700));
  await page.waitForFunction(() => !document.querySelector('.city-jump').hidden);
  await bar.locator('[data-tab="food"]').click();
  await page.waitForFunction(
    () => document.querySelector('.citytabs .active')?.dataset.tab === 'food',
  );
  const top = await page.evaluate(
    () => document.querySelector('.citytabs').getBoundingClientRect().top,
  );
  assert.ok(Math.abs(top - 54) < 6, `the tabs sit at ${top}, not under the top bar`);
  assert.equal(await bar.evaluate((n) => n.hidden), true, 'two tab rows at once');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
