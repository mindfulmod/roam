// Why a sight stands where it does (rankWhy and poolStats in src/app/11-ranking.js).
// Run `npm run build` first; `npm test` does both.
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

test('the sights people travel for come first', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
  await page.waitForSelector('.topfive .t5card');
  await page.evaluate(() => loadPlaces());
  const top = (id, n) =>
    page.evaluate(
      ([id, n]) =>
        C[id].items
          .map((x) => P[x.id])
          .filter((p) => p.kind === 'see')
          .sort((a, b) => popularityRank(a) - popularityRank(b))
          .slice(0, n)
          .map((p) => p.name)
          .join(' | '),
      [id, n],
    );
  assert.match(await top('tokyo', 3), /Senso-ji/);
  assert.match(await top('kyoto', 3), /Fushimi Inari.*Kiyomizu|Kiyomizu.*Fushimi Inari/);
  assert.match(await top('kyoto', 5), /Arashiyama/);
  assert.match(await top('osaka', 3), /Osaka Castle.*Dotonbori|Dotonbori.*Osaka Castle/);
  assert.match(await top('paris', 3), /Louvre/);
  assert.doesNotMatch(await top('paris', 5), /Catacombs/);
  assert.match(await top('rome', 5), /Vatican Museums/);
  assert.match(await top('new-york', 5), /Statue of Liberty/);
  // Every sight has a place in the order, also one with no article of its own.
  const bad = await page.evaluate(() =>
    PLACES.filter((p) => (p.kind === 'see') !== Boolean(popularityRank(p))).map((p) => p.id),
  );
  assert.deepEqual(bad, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a sight says why in a few words, and its sheet shows what counts', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('#city-places .placecard');
  const cards = await page.$$eval('#city-places .placecard', (l) =>
    l.map((c) => [c.querySelector('.t5n')?.textContent, c.querySelector('.whymark')?.textContent]),
  );
  assert.deepEqual(
    cards.map(([n]) => n),
    cards.map((_, i) => String(i + 1)),
  );
  assert.ok(cards.every(([, why]) => why && why.split(' ').length <= 4));
  await page.click('#city-places .placecard .cardlink');
  await page.waitForSelector('.rank-reason .rw');
  const text = await page.innerText('.rank-reason');
  assert.match(text, /Why it’s no\.\s1 in Kyoto/);
  assert.match(text, /Read about/);
  assert.match(text, /languages/);
  assert.match(text, /First visit/);
  assert.doesNotMatch(text, /stars|rating|reviews/i);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('food is our own pick, never called the most popular', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto?tab=food' });
  await page.waitForSelector('#city-places .placecard');
  assert.match(await page.innerText('#place-result-count'), /Our picks/);
  assert.equal(await page.locator('#city-places .t5n').count(), 0);
  await page.context().close();
});

test('home’s top cities carry their number in the world, none left out', async () => {
  const page = await openApp(browser, origin);
  await page.selectOption('#browse-sort', 'tourism');
  const nums = await page.$$eval('#browse-results .cityrow:last-of-type .t5n', (l) =>
    l.map((e) => Number(e.textContent)),
  );
  assert.deepEqual(nums, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  await page.context().close();
});
