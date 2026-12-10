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
  assert.deepEqual(pics[0], ['images/dishes/japan-ramen.webp', 'Rāmen']);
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
  const order = await page.$$eval('.mn-dish', (xs) => xs.map((x) => x.classList.contains('mn-no')));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
  // Every Thai everyday dish has meat, fish or shrimp (even fried rice): all fade, in order.
  assert.match(await page.textContent('.mn-dish:first-child'), /ผัดไทย/);
  assert.match(
    await page.$eval('.mn-no .mn-tags', (e) => e.getAttribute('aria-label')),
    /you don’t eat/,
  );
  assert.match(await page.textContent('.mn-note'), /Fish sauce/);
  assert.deepEqual(page.errors, []);
});

test('two languages get tabs; a Latin-script country has marks only; English has no button', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/marrakech?tab=arrival&card=all',
  });
  await page.waitForSelector('.eatcard');
  await page.evaluate(() => mnOpen('marrakech'));
  await page.waitForSelector('.mn-sheet');
  assert.match(await page.textContent('.mn-spots'), /دجاج/);
  await page.click('.mn-sheet .say-langs [data-key="fr"]');
  await page.waitForSelector('.mn-sheet .say-langs [data-key="fr"][aria-pressed="true"]');
  assert.match(await page.textContent('.mn-spots'), /Poulet/);
  assert.equal((await page.$$('.mn-dish')).length, 8);
  await page.goto(`${origin}/#/city/rome?tab=arrival&card=all`);
  await page.waitForSelector('.eatcard [data-action="menu"]');
  await page.evaluate(() => mnOpen('rome'));
  await page.waitForSelector('.mn-sheet');
  assert.match(await page.textContent('.mn-spots'), /Maiale/);
  assert.equal((await page.$$('.mn-dish')).length, 0);
  await page.goto(`${origin}/#/city/london?tab=arrival&card=all`);
  await page.waitForSelector('.eatcard');
  assert.equal(await page.$('.eatcard [data-action="menu"]'), null);
  assert.deepEqual(page.errors, []);
});
