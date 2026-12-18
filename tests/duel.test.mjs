// Browser checks for This or that (src/duel.js): two pictures at a time, seven taps to one city,
// Neither swaps the first pair, the end shows the kept city, its close second (side by side) and
// the moods the picks leaned to, which can become the Help me choose answers. Run `npm run build` first.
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

const pair = (page) => page.$$eval('.du-pick', (b) => b.map((x) => x.dataset.id));

test('this or that: from Choose, swap, seven picks, the end', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/choose',
    state: { budget: { origin: 'toronto', month: 7 } },
  });
  await page.waitForSelector('.duel-link');
  await page.evaluate(() => document.querySelector('.choose-head .duel-link').click());
  await page.waitForSelector('.du-pair .du-pick');
  assert.equal(await page.evaluate(() => location.hash), '#/duel');
  assert.equal(await page.locator('.du-road i').count(), 7);

  const first = await pair(page);
  assert.equal(first.length, 2);
  assert.notEqual(first[0], first[1]);
  await page.evaluate(() => document.querySelector('[data-action="du-swap"]').click());
  const swapped = await pair(page);
  assert.ok(!swapped.some((id) => first.includes(id)), 'Neither brings two new cities');

  const kept = [];
  for (let i = 0; i < 7; i++) {
    const [a] = await pair(page);
    kept.push(a);
    await page.evaluate(() => document.querySelector('.du-pick[data-side="0"]').click());
    await page.waitForFunction(
      (n) =>
        document.querySelector('.du-end') ||
        document.querySelectorAll('.du-road i.on').length === n,
      i + 1,
    );
    // Neither only in the first round: later pairs are cities you already picked.
    if (i === 3) assert.equal(await page.locator('[data-action="du-swap"]').count(), 0);
  }
  await page.waitForSelector('.du-end');
  const win = kept.at(-1);
  assert.match(
    await page.textContent('.du-win h1'),
    new RegExp(await page.evaluate((id) => C[id].name, win)),
  );
  const cmp = await page.getAttribute('.du-second', 'href');
  assert.match(cmp, new RegExp(`^#/compare/${win},[a-z0-9-]+$`));

  // The moods the picks leaned to become the Help me choose answers.
  if (await page.locator('[data-action="du-lean"]').count()) {
    await page.evaluate(() => document.querySelector('[data-action="du-lean"]').click());
    await page.waitForFunction(() => location.hash === '#/choose');
    assert.ok((await page.evaluate(() => S.moods.length)) > 0);
  }

  await go(page, '#/duel');
  await page.waitForSelector('.du-pick');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('this or that: first home links here, again starts over with new cities', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.waitForSelector('.home-start .duel-link');
  await page.evaluate(() => document.querySelector('.home-start .duel-link').click());
  await page.waitForSelector('.du-pick');
  const seen = new Set();
  for (let i = 0; i < 7; i++) {
    (await pair(page)).forEach((id) => seen.add(id));
    await page.evaluate(() => document.querySelector('.du-pick[data-side="1"]').click());
    await page.waitForTimeout(30);
  }
  await page.waitForSelector('.du-end');
  assert.equal(seen.size, 8, 'eight cities played');
  const countries = await page.evaluate(
    (ids) => new Set(ids.map((id) => C[id].country)).size,
    [...seen],
  );
  assert.equal(countries, 8, 'one city per country');
  await page.evaluate(() => document.querySelector('[data-action="du-again"]').click());
  await page.waitForSelector('.du-pick');
  const next = await pair(page);
  assert.ok(!next.some((id) => seen.has(id)), 'again brings new cities');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
