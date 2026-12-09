// Browser checks for Local manners (src/manners.js, data/manners.json): do and don't tiles on the
// Practical tab, the city's own tiles first, folds for holy places and baths, "How to visit" in a
// place sheet, and the quick guide's way to the card. Run `npm run build` first.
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

test('Kyoto: Gion lanes first, shoes off, no calls on trains, the shrine steps', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto?tab=arrival&card=all' });
  await page.waitForSelector('.etcard');
  const dos = await page.$$eval('.et-do b', (xs) => xs.map((x) => x.textContent));
  const donts = await page.$$eval('.et-dont b', (xs) => xs.map((x) => x.textContent));
  assert.equal(dos.length, 4);
  assert.equal(donts.length, 4);
  assert.match(dos[0], /Shoes off/);
  assert.match(donts[0], /Gion/);
  assert.ok(donts.some((t) => /No calls on trains/.test(t)));
  assert.match(await page.textContent('.et-dont .et-stamp'), /Don’t/);
  await page.click('#et-shrine-kyoto > summary');
  assert.match(await page.textContent('#et-shrine-kyoto .et-steps'), /Bow twice, clap twice/);
  assert.match(await page.textContent('#et-temple-kyoto'), /At a temple/);
  assert.match(await page.textContent('#et-onsen-kyoto'), /At an onsen/);
  assert.match(await page.textContent('.etcard .mv-fine'), /JNTO/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Manners tile opens the card, which holds the dress line the quick guide used to', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/bangkok?tab=arrival' });
  await page.waitForSelector('#pr-manners');
  assert.equal(await page.$('#qg-dress'), null);
  assert.equal(await page.isVisible('#qg-manners'), false);
  await page.click('#pr-manners > summary');
  await page.waitForSelector('#qg-manners', { state: 'visible' });
  assert.match(await page.textContent('#qg-manners'), /Touching heads/);
  assert.ok(await page.$('#qg-manners .mv-tip'));
  assert.deepEqual(page.errors, []);
});

test('place sheet: a shrine gets its steps; monasteries follow their country', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.click('[data-id="kyoto-fushimi"]');
  await page.waitForSelector('.et-place');
  assert.match(await page.textContent('.et-place summary'), /At a shrine/);
  const kind = async (city, re) => {
    await page.evaluate((id) => (location.hash = '#/city/' + id), city);
    await page.waitForFunction((id) => C[id]?.manners && C[id].items?.length, city);
    return page.evaluate(
      ([id, src]) => {
        const p = C[id].items.find((x) => new RegExp(src).test(x.name));
        return etKind(p, C[id]);
      },
      [city, re],
    );
  };
  assert.equal(await kind('thimphu', 'Tiger'), 'temple');
  assert.equal(await kind('meteora', 'Varlaam'), 'church');
  assert.equal(await kind('naxos', 'Demeter'), '', 'an old Greek temple is a ruin, not a church');
  assert.deepEqual(page.errors, []);
});

test('places that are not holy or baths get no steps', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.placecard');
  const n = await page.evaluate(() => {
    const c = C.kyoto;
    return c.items.filter((p) => p.kind === 'eat' && etKind(p, c)).length;
  });
  assert.equal(n, 0);
  assert.deepEqual(page.errors, []);
});
