// Browser checks for Fair prices (src/fair.js, data/fair.json): the card on the Practical tab
// (shop prices, taxi, which money to pick, normal charges, the trap meal, haggling, "No, thanks")
// and its one line in Today. Run `npm run build` first.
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
const CAD = { budget: { origin: 'toronto', currency: 'CAD' } };

test('Rome: fixed prices, meter, coperto is fine, the trap meal names the big sight', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/rome?tab=arrival&card=all',
  });
  await page.waitForSelector('.faircard');
  const tiles = await page.textContent('.fr-tiles');
  assert.match(tiles, /Fixed prices/);
  assert.match(tiles, /Meter on/);
  // Getting around owns the taxi fare; this card points there.
  assert.doesNotMatch(tiles, /15 min/);
  assert.match(await page.textContent('.faircard .fd-actions'), /Taxi fares and apps/);
  assert.match(await page.textContent('.fr-dcc'), /Euro/);
  assert.match(await page.textContent('.fr-ok'), /Coperto/);
  assert.match(await page.textContent('.fr-trap'), /Next to Colosseum and Roman Forum/);
  assert.equal(await page.$('.fr-haggle'), null, 'no haggling where prices are fixed');
  assert.match(await page.textContent('.faircard .fr-word b'), /No, grazie/);
  assert.match(await page.textContent('.faircard .fd-actions'), /Tricks to know \(\d\)/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Marrakech: haggle kindly, agree the taxi first, How much? fills the screen', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/marrakech?tab=arrival&card=all',
  });
  await page.waitForSelector('.faircard');
  assert.match(await page.textContent('.fr-tiles'), /Haggle is normal/);
  assert.match(await page.textContent('.fr-tiles'), /Agree the price first/);
  assert.match(await page.textContent('.faircard > .fr-note'), /settle the fare/);
  await page.click('.fr-haggle summary');
  assert.match(await page.textContent('.fr-steps'), /Offer about half/);
  await page.click('.fr-haggle .fr-word');
  await page.waitForSelector('.say-big');
  assert.match(await page.textContent('.say-big'), /How much\?/);
  assert.deepEqual(page.errors, []);
});

test('home money: no card-money tag, and the Visa source is left out', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/toronto?tab=arrival&card=all',
  });
  await page.waitForSelector('.faircard');
  assert.equal(await page.$('.fr-dcc'), null);
  assert.match(await page.textContent('.fr-ok'), /Tax at the till/);
  assert.doesNotMatch(await page.textContent('.faircard .mv-fine'), /Visa/);
  assert.deepEqual(page.errors, []);
});

test('Today: the taxi and which money to pick, a tap to the card', async () => {
  const page = await openApp(browser, origin, {
    state: { ...CAD, trip: ['bangkok'], days: { bangkok: 3 }, startDate: '2027-07-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T12:30:00') });
  await page.reload();
  // A reference line: it waits in More for today.
  await page.click('.rd-today .rd-more > summary');
  await page.waitForSelector('.fr-today');
  const t = await page.textContent('.fr-today');
  assert.match(t, /Meter on/);
  assert.match(t, /Pay in Thai baht/);
  // The arrow stays at the end of the first line, not alone on a row of its own.
  const [a, b] = await page.$eval('.fr-today', (el) =>
    [el.querySelector('.fr-tw span'), el.lastElementChild].map(
      (x) => x.getBoundingClientRect().top,
    ),
  );
  assert.ok(b < a + 20, `arrow top ${b} vs first chip ${a}`);
  await page.click('.fr-today');
  await page.waitForSelector('#qg-fair.qg-flash');
  assert.deepEqual(page.errors, []);
});

test('Tokyo: picture menus are normal in Japan, so the trap sign is fish priced by weight', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.faircard');
  const trap = await page.textContent('.fr-trap');
  assert.doesNotMatch(trap, /Photo menu/);
  assert.match(trap, /Priced by weight/);
  assert.match(await page.textContent('.fr-ok'), /Otoshi/);
  assert.match(await page.textContent('.faircard .mv-fine'), /JNTO/);
  assert.deepEqual(page.errors, []);
});
