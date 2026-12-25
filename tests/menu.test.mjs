// Browser checks for Read the menu (src/menu.js): drawn marks with local words, everyday dishes,
// My food card picks carried over, Japan's ticket machine. Run `npm run build` first.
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

test('Japan: marks, dishes and the ticket machine from How eating works', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.eatcard');
  await page.click('.eatcard [data-action="menu"]');
  await page.waitForSelector('.mn-sheet');
  assert.equal((await page.$$('.mn-spot')).length, 8);
  const spots = await page.textContent('.mn-spots');
  assert.match(spots, /鶏/);
  assert.match(spots, /buta · Pork/);
  assert.equal((await page.$$('.mn-dish')).length, 8);
  assert.match(await page.textContent('.mn-dishes'), /ラーメン[\s\S]*Rāmen/);
  assert.match(await page.textContent('.mn-steps'), /Ticket machine[\s\S]*食券/);
  assert.match(await page.textContent('.mn-cam'), /Japanese offline/);
  const href = await page.$eval('.mn-dish a', (a) => a.href);
  assert.match(href, /google\.com\/search\?tbm=isch&q=R%C4%81men/);
  // Every dish has its own photo, credited in the fold at the end.
  const pics = await page.$$eval('.mn-pic img', (a) =>
    a.map((i) => [i.getAttribute('src'), i.alt]),
  );
  assert.equal(pics.length, 8);
  // The dish's name is written beside its photo, so the photo is quiet to a screen reader
  // (quietPhotos in 01-core.js) rather than saying "Rāmen" twice.
  assert.deepEqual(pics[0], ['images/dishes/japan-ramen.webp', '']);
  const credits = await page.textContent('.mn-credits');
  assert.match(credits, /Photo credits[\s\S]*Rāmen[\s\S]*Wikimedia Commons[\s\S]*CC/);
  assert.equal((await page.$$('.mn-credits li')).length, 8);
  // Nothing picked: no ringed marks, no faded dishes.
  assert.equal((await page.$$('.mn-watch, .mn-no')).length, 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('vegetarian picks ring the meat marks and sink meat dishes to the end', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/bangkok?tab=arrival&card=all',
  });
  await page.evaluate(() =>
    localStorage.setItem(
      'tr-food',
      JSON.stringify({ dont: ['meat', 'fish', 'shell', 'stock'], allergic: [] }),
    ),
  );
  await page.reload();
  await page.waitForSelector('.eatcard');
  // From the food card too.
  await page.click('.eatcard [data-action="food"]');
  await page.waitForSelector('.fd-card');
  await page.click('.fd-sheet [data-action="menu"]');
  await page.waitForSelector('.mn-sheet');
  assert.equal((await page.$$('.mn-watch')).length, 5);
  const order = await page.$$eval('.mn-usual .mn-dish', (xs) =>
    xs.map((x) => x.classList.contains('mn-no')),
  );
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
  // Every Thai everyday dish has meat, fish or shrimp (even fried rice): all fade, in order.
  assert.match(await page.textContent('.mn-usual .mn-dish:first-child'), /ผัดไทย/);
  assert.match(
    await page.$eval('.mn-no .mn-tags', (e) => e.getAttribute('aria-label')),
    /you don’t eat/,
  );
  assert.match(await page.textContent('.mn-sheet'), /Fish sauce/);
  assert.deepEqual(page.errors, []);
});

test('two languages get tabs; a Latin-script country has marks only; English has no button', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/marrakech?tab=arrival&card=all',
  });
  await page.waitForSelector('.eatcard');
  await page.waitForFunction(() => ownDone);
  await page.evaluate(() => mnOpen('marrakech'));
  await page.waitForSelector('.mn-sheet');
  assert.match(await page.textContent('.mn-spots'), /دجاج/);
  await page.click('.mn-sheet .say-langs [data-key="fr"]');
  await page.waitForSelector('.mn-sheet .say-langs [data-key="fr"][aria-pressed="true"]');
  assert.match(await page.textContent('.mn-spots'), /Poulet/);
  assert.equal((await page.$$('.mn-dish')).length, 8);
  await page.goto(`${origin}/#/city/rome?tab=arrival&card=all`);
  await page.waitForSelector('.eatcard [data-action="menu"]');
  await page.waitForFunction(() => ownDone);
  await page.evaluate(() => mnOpen('rome'));
  await page.waitForSelector('.mn-sheet');
  assert.match(await page.textContent('.mn-spots'), /Maiale/);
  assert.equal((await page.$$('.mn-dish')).length, 0);
  await page.goto(`${origin}/#/city/london?tab=arrival&card=all`);
  await page.waitForSelector('.eatcard');
  assert.equal(await page.$('.eatcard [data-action="menu"]'), null);
  assert.deepEqual(page.errors, []);
});

test('safe picks: words to ask with and dishes to point at, per diet', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/bangkok?tab=arrival&card=all',
  });
  await page.evaluate(() =>
    localStorage.setItem(
      'tr-food',
      JSON.stringify({ dont: ['meat', 'fish', 'shell', 'stock'], allergic: [] }),
    ),
  );
  await page.reload();
  await page.waitForSelector('.eatcard');
  await page.waitForFunction(() => ownDone);
  await page.evaluate(() => mnOpen('bangkok'));
  await page.waitForSelector('.mn-safe.on');
  // A vegetarian sees safe picks first, before the marks, with the words to ask.
  assert.ok(
    await page.evaluate(
      () =>
        document
          .querySelector('.mn-safe')
          .compareDocumentPosition(document.querySelector('.mn-spots')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  );
  assert.equal(await page.getAttribute('.mn-diets [data-key="veg"]', 'aria-pressed'), 'true');
  assert.match(await page.textContent('.mn-ask'), /ไม่ใส่น้ำปลา[\s\S]*No meat, no fish sauce/);
  const veg = await page.$$eval('.mn-safe .mn-dish', (xs) => xs.map((x) => x.textContent));
  assert.ok(veg.some((t) => /Phat Thai jay/.test(t)));
  assert.ok(!veg.some((t) => /Khao mok kai/.test(t)));
  assert.equal((await page.$$('.mn-safe .mn-no')).length, 0);
  assert.equal((await page.$$('.mn-safe .mn-pic img')).length, veg.length);
  // Vegan swaps the words; adding gluten-free narrows to what fits both.
  await page.click('.mn-diets [data-key="vegan"]');
  await page.waitForSelector('.mn-diets [data-key="vegan"][aria-pressed="true"]');
  assert.equal(await page.getAttribute('.mn-diets [data-key="veg"]', 'aria-pressed'), 'false');
  assert.match(await page.textContent('.mn-asks'), /กินเจ/);
  await page.click('.mn-diets [data-key="gf"]');
  await page.waitForSelector('.mn-diets [data-key="gf"][aria-pressed="true"]');
  assert.equal((await page.$$('.mn-asks .mn-ask')).length, 2);
  const both = await page.$$eval('.mn-safe .mn-dish', (xs) => xs.map((x) => x.textContent));
  assert.ok(both.length >= 1 && both.every((t) => /mamuang/.test(t)));
  // Off again: the chips wait quietly after the everyday dishes.
  await page.click('.mn-diets [data-key="vegan"]');
  await page.waitForSelector('.mn-diets [data-key="vegan"][aria-pressed="false"]');
  await page.click('.mn-diets [data-key="gf"]');
  await page.waitForSelector('.mn-safe:not(.on)');
  assert.equal((await page.$$('.mn-safe .mn-dish')).length, 0);
  // Credits list each photo once.
  const names = await page.$$eval('.mn-credits li b', (xs) => xs.map((x) => x.textContent));
  assert.equal(new Set(names).size, names.length);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('safe picks: halal is a calm note where it is easy, dishes where it is not', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/istanbul?tab=arrival&card=all',
  });
  await page.evaluate(() =>
    localStorage.setItem('tr-food', JSON.stringify({ dont: ['pork', 'alcohol'], allergic: [] })),
  );
  await page.reload();
  await page.waitForSelector('.eatcard');
  await page.waitForFunction(() => ownDone);
  await page.evaluate(() => mnOpen('istanbul'));
  await page.waitForSelector('.mn-safe.on');
  assert.match(await page.textContent('.mn-asks'), /Most food here is halal/);
  assert.equal((await page.$$('.mn-asks .mn-ask')).length, 0);
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('.eatcard');
  await page.waitForFunction(() => ownDone);
  await page.evaluate(() => mnOpen('tokyo'));
  await page.waitForSelector('.mn-safe.on');
  assert.match(await page.textContent('.mn-ask'), /豚肉/);
  const ja = await page.$$eval('.mn-safe .mn-dish', (xs) => xs.map((x) => x.textContent));
  assert.ok(ja.some((t) => /Sashimi/.test(t)));
  assert.deepEqual(page.errors, []);
});
