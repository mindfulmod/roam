// Browser checks for Checking in (src/room.js, data/room.json): the Practical card by country and
// city, door notes kept on the phone and shown in My stay, Ready to go's row and Today's line on
// the day you reach a city. Run `npm run build` first.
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

const JAPAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 3 },
  startDate: '2027-07-10',
  stays: { kyoto: { lat: 35.0037, lon: 135.7681, label: 'Gion machiya', address: 'Gion, Kyoto' } },
};

test('Practical card: Kyoto has its tax, passport, the key box and Japanese rooms', async () => {
  const page = await openApp(browser, origin, { state: JAPAN, hash: '#/city/kyoto?tab=arrival' });
  await page.waitForSelector('#pr-room', { state: 'attached' });
  assert.match(await page.textContent('#pr-room summary'), /In 3 pm · out 10 am/);
  assert.match(await page.textContent('#pr-room summary'), /City tax ¥200–¥10,000/);
  await page.click('.pr-more > summary');
  await page.click('#pr-room summary');
  await page.waitForSelector('#qg-room', { state: 'visible' });
  const t = await page.textContent('#qg-room');
  assert.match(t, /Passport at the desk/);
  assert.match(t, /Each person, each night/);
  assert.match(t, /key box/);
  assert.match(t, /Shoes off at the room door/);
  assert.match(t, /Ryokan serve dinner at a set time/);
  // Arriving: Where to stay, then Checking in, then Sleeping well.
  const order = await page.$$eval('.pr-tile', (els) => els.map((e) => e.id));
  assert.ok(order.indexOf('pr-stay') < order.indexOf('pr-room'));
  assert.ok(order.indexOf('pr-room') < order.indexOf('pr-sleep'));
  assert.deepEqual(page.errors, []);
});

test('Every country has a card; the US asks for ID and holds a card; Paris has no air con as given', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/new-york?tab=arrival&card=room' });
  await page.waitForSelector('#qg-room', { state: 'visible' });
  const t = await page.textContent('#qg-room');
  assert.match(t, /Photo ID and a card/);
  assert.match(t, /A hold on your card/);
  assert.match(t, /How big the card hold is/);
  const r = await page.evaluate(async () => {
    await loadCity('paris');
    const missing = Object.values(C)
      .filter((c) => !rmInfo(c))
      .map((c) => c.id);
    const p = rmInfo(C.paris);
    return { missing, paris: p.norms, tax: rmTax(p), amsterdam: rmTax(rmInfo(C.amsterdam)) };
  });
  assert.deepEqual(r.missing, []);
  assert.ok(r.paris.includes('air'));
  assert.ok(r.paris.indexOf('air') < r.paris.indexOf('floor0'));
  assert.equal(r.tax[0], 'City tax €2.60–€15.60');
  assert.deepEqual(r.amsterdam, ['City tax 12.5%', 'Of the room price · often paid there']);
  assert.deepEqual(page.errors, []);
});

test('Door notes: kept on this phone, big in My stay, on Today the day you reach Kyoto', async () => {
  const page = await openApp(browser, origin, {
    state: JAPAN,
    hash: '#/city/kyoto?tab=arrival&card=room',
  });
  await page.waitForSelector('#qg-room', { state: 'visible' });
  await page.click('#qg-room [data-action="rm-door"]');
  await page.fill('#rm-at', '4 pm');
  await page.fill('#rm-code', '4821');
  await page.fill('#rm-phone', '+81 75-000-0000');
  await page.click('.rm-form [type="submit"]');
  await page.waitForSelector('.rm-form', { state: 'detached' });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('rm-door:kyoto')));
  assert.deepEqual(kept, { at: '4 pm', code: '4821', phone: '+81 75-000-0000' });
  // Not in the plan, so a code never goes into a backup or a share.
  assert.ok(!(await page.evaluate(() => JSON.stringify(S).includes('4821'))));
  // Day 5 is the first day in Kyoto.
  await page.clock.install({ time: new Date('2027-07-14T11:00:00') });
  await page.goto(origin + '/#/trip');
  await page.locator('.tv-today summary', { hasText: 'Check in' }).click();
  await page.waitForSelector('.rm-today');
  const line = await page.textContent('.rm-today');
  assert.match(line, /Check in: 4 pm/);
  assert.match(line, /Code 4821/);
  await page.click('.rd-tools [data-action="rd-stay"]');
  await page.waitForSelector('.rm-big');
  assert.match(await page.textContent('.rm-big .rm-code'), /4821/);
  assert.equal(await page.getAttribute('.rm-big a', 'href'), 'tel:+81750000000');
  // Emptied, the notes go.
  await page.click('.rd-stay [data-action="rm-door"]');
  for (const k of ['at', 'code', 'phone']) await page.fill(`#rm-${k}`, '');
  await page.click('.rm-form [type="submit"]');
  await page.waitForSelector('.rm-form', { state: 'detached' });
  assert.equal(await page.evaluate(() => localStorage.getItem('rm-door:kyoto')), null);
  assert.deepEqual(page.errors, []);
});

test('Ready to go: Checking in row with a line per city, inside a 320 px phone', async () => {
  const page = await openApp(browser, origin, {
    state: JAPAN,
    hash: '#/trip',
    viewport: { width: 320, height: 568 },
  });
  await page.clock.install({ time: new Date('2027-07-06T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  const row = page.locator('details[data-keep="rd-room"]');
  assert.match(await row.locator('.rd-short').textContent(), /City tax in Tokyo and Kyoto/);
  assert.equal(await row.locator('.rm-ready li').count(), 2);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.rd-ready details.rd-row, .rm-ready li')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.dataset.keep || d.textContent),
  );
  assert.deepEqual(wide, []);
  await row.locator('[data-action="rm-door"]').first().click();
  await page.waitForSelector('.rm-form');
  assert.deepEqual(page.errors, []);
});
