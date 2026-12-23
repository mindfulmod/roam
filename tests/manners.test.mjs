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
  await page.waitForSelector('#pr-manners', { state: 'attached' });
  assert.equal(await page.$('#qg-dress'), null);
  assert.equal(await page.isVisible('#qg-manners'), false);
  await page.click('.pr-more > summary');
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
    // Uji (matcha and Byodo-in) names its kind itself.
    return c.items.filter((p) => p.kind === 'eat' && !p.et && etKind(p, c)).length;
  });
  assert.equal(n, 0);
  assert.deepEqual(page.errors, []);
});

test('place sheet: a sight’s own rules first, with what to wear, then the steps', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForFunction(() => C.kyoto?.manners);
  await page.evaluate(() => openPlace('kyoto-sanjusangen-do'));
  await page.waitForSelector('.et-here');
  const lines = await page.$$eval('.et-lines b', (xs) => xs.map((x) => x.textContent));
  assert.match(lines[0], /No photos inside the hall/);
  const chips = await page.$$eval('.et-here .et-chip', (xs) => xs.map((x) => x.textContent));
  assert.deepEqual(chips, ['Easy shoes, clean socks', 'A few coins to offer']);
  assert.match(await page.textContent('.et-src a'), /inyourpocket/);
  assert.match(await page.textContent('.et-place summary'), /At a temple/);
  // Okunoin has no temple word in its name; its entry names the kind.
  await page.evaluate(() => openPlace('koyasan-koyasan-okunoin'));
  await page.waitForFunction(() =>
    /Gobyōbashi/.test(document.querySelector('.et-here')?.textContent),
  );
  assert.match(await page.textContent('.et-place summary'), /At a temple/);
  // A mosque: long clothes say more than covered shoulders.
  await page.evaluate(() => (location.hash = '#/city/abu-dhabi'));
  await page.waitForFunction(() => C['abu-dhabi']?.manners);
  await page.evaluate(() => openPlace('abu-dhabi-abu-dhabi-grand-mosque'));
  await page.waitForSelector('.et-here');
  const m = await page.$$eval('.et-here .et-chip', (xs) => xs.map((x) => x.textContent));
  assert.ok(m.includes('Long, loose clothes') && m.includes('A scarf for your hair'));
  assert.ok(!m.includes('Shoulders and knees covered'));
  assert.deepEqual(page.errors, []);
});

test('Today: Bring asks for a temple day’s things; “Wear today” waits in More, once', async () => {
  const state = {
    trip: ['kyoto'],
    days: { kyoto: 3 },
    startDate: '2027-07-10',
    plan: {},
  };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-10T08:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.match(await page.innerText('#nu .br-list'), /clean socks/, 'under Next up');
  assert.equal(await page.locator('.rd-now .et-today').count(), 0, 'not said twice');
  const line = await page.$('.rd-more .et-today');
  assert.ok(Boolean(line), 'the how and why are still there');
  assert.match(await line.textContent(), /Wear today.*socks/s);
  assert.match(await line.textContent(), /For /);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});
