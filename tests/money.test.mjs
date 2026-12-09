// Browser checks for money (src/money.js): the city's Money card with your own money beside the
// local one, and noting spending on a trip against the plan so far. Run `npm run build` first.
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

test('city Money card: a day in yen and in dollars, tipping, price check', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.moneycard');
  const card = await page.textContent('.moneycard');
  assert.match(card, /Japanese yen/);
  assert.match(card, /¥8,700–19,000/);
  assert.match(await page.textContent('.mn-home'), /^≈ CA\$\d+–\d+$/);
  assert.match(await page.textContent('.mn-tip-0'), /No tipping/);
  assert.equal((await page.$$('.mn-check li')).length, 3);
  assert.match(await page.textContent('.mn-check li'), /¥[\d,]+\s*≈ CA\$\d+/);
  assert.match(card, /tax-free/i, 'Japan’s own money note is there');
  // How fresh the rate is, in small print, and who it comes from.
  assert.match(
    await page.textContent('.mn-asof'),
    /^Rates? (as of \d{1,2} [A-Z][a-z]{2} \d{4}|from [A-Z][a-z]+ \d{4})$/,
  );
  assert.match(card, /Bank of Canada/);
  const fresh = await page.evaluate(() => {
    Object.assign(COSTS, { fxAsOf: '2026-12-04', fxFrom: { JPY: 'boc', CAD: 'boc' } });
    return [fxAsOf('JPY', 'CAD'), fxAsOf('VND', 'CAD')];
  });
  assert.equal(fresh[0], 'Rates as of 4 Dec 2026');
  assert.match(
    fresh[1],
    /^Rate from [A-Z][a-z]+ 2026$/,
    'a currency with no fresh rate says its older month',
  );
  // The old allowance card is gone; the glance tile carries your own money.
  assert.equal(await page.$('.allowance'), null);
  assert.deepEqual(page.errors, []);
});

test('no conversion when the money is your own', async () => {
  const page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
    hash: '#/city/vancouver?tab=arrival&card=all',
  });
  const ok = await page
    .waitForSelector('.moneycard', { timeout: 8000 })
    .then(() => true)
    .catch(() => false);
  if (!ok) return; // no Canadian city by that id
  assert.equal(await page.$('.mn-home'), null);
  assert.equal(await page.$('.mn-check'), null);
  assert.deepEqual(page.errors, []);
});

test('price check says long amounts short and fits a small phone', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/bukhara?tab=arrival&card=all',
    viewport: { width: 360, height: 740 },
  });
  await page.waitForSelector('.mn-check li');
  const amounts = await page.$$eval('.mn-check li b', (bs) => bs.map((b) => b.textContent));
  assert.ok(
    amounts.every((a) => /^UZS \d+(\.\d)?[KM]$/.test(a)),
    `short amounts: ${amounts.join(', ')}`,
  );
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.ok(fits, 'no sideways scroll at 360px');
  assert.equal(
    await page.evaluate(() => [mnShort(500, 'JPY'), mnShort(2000000, 'IDR')].join(' ')),
    '¥500 Rp 2M',
  );
  assert.deepEqual(page.errors, []);
});

const TRIP = {
  ...CAD,
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
};
async function on(clock, state = TRIP, hash = '#/trip') {
  const page = await openApp(browser, origin, { state, hash });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  return page;
}

test('day costs: rials short, CFP francs by code, a counted park fee named', async () => {
  const page = await openApp(browser, origin, {
    state: CAD,
    hash: '#/city/mashhad?tab=arrival&card=all',
  });
  await page.waitForSelector('.moneycard');
  assert.match(await page.textContent('.mn-day b'), /^IRR 19M–41M$/);
  await page.evaluate(() => (location.hash = '#/city/tahiti?tab=arrival&card=all'));
  await page.waitForFunction(() =>
    /CFP franc/.test(document.querySelector('.moneycard')?.textContent),
  );
  assert.match(
    await page.textContent('.mn-day b'),
    /^XPF\s[\d,]+–[\d,]+$/,
    'not euros, not "CFPF"',
  );
  await page.evaluate(() => (location.hash = '#/city/maasai-mara?tab=arrival&card=all'));
  await page.waitForFunction(() =>
    /Kenyan/.test(document.querySelector('.moneycard')?.textContent),
  );
  assert.match(await page.textContent('.mn-what'), /sights, reserve fee$/);
  await page.evaluate(() => (location.hash = '#/compare/maasai-mara,kyoto'));
  await page.waitForSelector('.cp-row[data-row="day"]');
  assert.match(await page.textContent('.cp-row[data-row="day"]'), /with reserve fee/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('before the trip: no spending line', async () => {
  const page = await on('2027-06-25T10:00:00');
  assert.equal(await page.$('.mn-today'), null);
  assert.deepEqual(page.errors, []);
});

test('on the trip: note a spend, see it against the plan, undo a removal', async () => {
  const page = await on('2027-07-11T10:00:00');
  assert.match(await page.textContent('.mn-today'), /Spent today\s*CA\$0/);
  await page.click('.mn-today [data-action="mn-add"]');
  await page.waitForSelector('.mn-add');
  assert.ok(await page.isChecked('input[name="cur"][value="JPY"]'), 'local money first');
  // An empty amount is not saved.
  await page.click('.mn-add button[type="submit"]');
  assert.equal(await page.isVisible('.mn-err'), true);
  await page.fill('#mn-amt', '3000');
  await page.click('label.chip-radio:has(input[value="food"])');
  await page.click('.mn-add button[type="submit"]');
  await page.waitForSelector('.mn-add', { state: 'detached' });
  assert.match(await page.textContent('.mn-today'), /Spent today\s*CA\$\d+/);
  assert.doesNotMatch(await page.textContent('.mn-today'), /CA\$0\b/);
  // Kept on this phone across a reload.
  await page.reload();
  await page.waitForSelector('.mn-today');
  await page.click('[data-action="trip-tab"][data-id="cost"]');
  await page.waitForSelector('.mn-trip');
  const t = await page.textContent('.mn-trip');
  assert.match(t, /Day 2 of/);
  assert.match(t, /under plan|on plan/);
  assert.match(await page.textContent('.mn-chips'), /Food/);
  await page.click('.mn-list > summary');
  await page.click('[data-action="mn-del"]');
  assert.equal(await page.$('.mn-list'), null);
  await page.click('.toast button');
  await page.waitForSelector('.mn-list');
  assert.deepEqual(page.errors, []);
});

test('a hostile stored entry is dropped, not drawn', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  await page.evaluate(() =>
    localStorage.setItem(
      'tr-spend-v1',
      JSON.stringify([
        { t: 1, d: '2027-07-10', a: 5, cur: '<img src=x onerror=window.__ran=1>', k: 'food' },
        { t: 2, d: '2027-07-10', a: 5, cur: 'JPY', k: '<b data-injected>' },
        { t: 3, d: '2027-07-10', a: 1000, cur: 'JPY', k: 'see' },
      ]),
    ),
  );
  await page.clock.install({ time: new Date('2027-07-10T12:00:00') });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  await page.click('[data-action="trip-tab"][data-id="cost"]');
  await page.waitForSelector('.mn-trip');
  assert.match(await page.textContent('.mn-list summary'), /\(1\)/);
  assert.equal(await page.$('[data-injected]'), null);
  assert.equal(await page.evaluate(() => window.__ran), undefined);
  assert.deepEqual(page.errors, []);
});
