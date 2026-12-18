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
  const btn = page.locator('.citycard .addcity[data-id="paris"]').first();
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
