// Browser checks for travel days (src/moveday.js, data/moves.json): Today on a travel day (the
// road from check-out to check-in, the train time filling in clock times, seats, big bags, the
// fare, the Fuji window, bags), the day before (send bags ahead), the day plan's travel day, and
// the "Train seats" row in Ready to go. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, openReady } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Tokyo 4 (10-13 Jul), travel day 14 Jul, Kyoto 3 (15-17), travel day 18 Jul, Osaka 2.
const JAPAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function at(clock, state = JAPAN) {
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .rd-card');
  return page;
}

test('Today on the travel day: road, aim time, seats, big bags, fare, Fuji, bags', async () => {
  const page = await at('2027-07-14T08:00:00');
  const box = page.locator('.rd-today .tv-today');
  await box.waitFor();
  let text = await box.textContent();
  assert.match(await page.textContent('.rd-today h2'), /Tokyo to Kyoto/);
  assert.match(text, /Check out/);
  assert.match(text, /By 10 am/);
  assert.match(text, /Nozomi/);
  assert.match(text, /A train around/);
  assert.match(text, /From 3 pm/);
  assert.match(text, /Book bag space/);
  assert.match(text, /¥14,170/);
  assert.match(text, /Seat E/);
  assert.match(text, /Takkyubin/);
  assert.match(text, /Same day in Kyoto/);
  // Price ranges keep both ends together (a word joiner each side of the dash).
  assert.match(text, /¥400\u2060–\u20601,000/);
  // One line a step: the whole day fits a phone, and a tap opens one step at a time.
  assert.ok((await box.boundingBox()).height < 460);
  assert.equal(await box.locator('details[open]').count(), 0);
  await box.locator('summary', { hasText: 'Check out' }).click();
  assert.match(await box.innerText(), /Takkyubin/);
  await box.locator('summary', { hasText: 'Nozomi' }).click();
  assert.match(await box.innerText(), /¥14,170/);
  assert.doesNotMatch(await box.innerText(), /Takkyubin/);
  // A train time fills in the clock times and the free hours before check-in.
  await box.locator('[data-tv-time]').fill('10:30');
  await box.locator('[data-tv-time]').dispatchEvent('change');
  text = await box.textContent();
  assert.match(text, /Leave by 9:45 am/);
  assert.match(text, /There about 12:50 pm/);
  assert.match(text, /1 h free/);
  assert.doesNotMatch(text, /A train around/);
  // Kept after a reload.
  await page.reload();
  await page.waitForSelector('.tv-today');
  assert.match(await page.textContent('.tv-today'), /Leave by 9:45 am/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the day before a move: send big bags today', async () => {
  const page = await at('2027-07-13T09:00:00');
  const text = await page.textContent('.rd-today');
  assert.match(text, /Tomorrow: Shinkansen to Kyoto/);
  assert.match(text, /Send big bags today\?/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the day plan folds the travel day; a free-seat move says just get on', async () => {
  const page = await at('2027-06-01T09:00:00');
  const folds = page.locator('.transferday .tv-fold');
  assert.equal(await folds.count(), 2);
  await folds.nth(1).locator(':scope > summary').click();
  const text = await folds.nth(1).textContent();
  assert.match(text, /Just get on/);
  assert.match(text, /JR Special Rapid or Hankyu/);
  assert.doesNotMatch(text, /Book bag space/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Ready to go: train seats with the day each opens and the July fare rise', async () => {
  // Months ahead: Smart EX (a year ahead) is open, stations not yet.
  const page = await at('2026-12-09T09:00:00');
  await page.locator('.rd-ready > summary').click();
  await openReady(page);
  const row = page.locator('details[data-keep="rd-seats"]');
  await row.waitFor();
  assert.match(await row.locator(':scope > summary').textContent(), /Train seats/);
  assert.match(await row.locator(':scope > summary').textContent(), /1 of 1 open to book/);
  await row.locator(':scope > summary').click();
  const text = await row.textContent();
  assert.match(text, /Tokyo → Kyoto · Nozomi/);
  assert.match(text, /Open now on Smart EX/);
  assert.match(text, /Stations from 14 Jun/);
  assert.match(text, /1 Jul 2027/);
  assert.match(text, /160 cm/);
  assert.doesNotMatch(text, /Kyoto → Osaka/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a move with no stored facts still gets a calm road', async () => {
  const page = await at('2027-07-14T08:00:00', {
    ...JAPAN,
    trip: ['lisbon', 'porto'],
    days: { lisbon: 4, porto: 3 },
  });
  assert.match(await page.textContent('.rd-today h2'), /Lisbon to Porto/);
  const text = await page.textContent('.tv-today');
  assert.match(text, /By 11 am/);
  assert.match(text, /Most stays keep bags/);
  assert.doesNotMatch(text, /Takkyubin|Book bag space|Station locker/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Eurostar: be there 75 min early, leave-by counts it, its own bag rules', async () => {
  const page = await at('2027-07-14T07:00:00', {
    ...JAPAN,
    trip: ['paris', 'london'],
    days: { paris: 4, london: 3 },
  });
  const box = page.locator('.tv-today');
  await box.locator('[data-tv-time]').fill('10:00');
  await box.locator('[data-tv-time]').dispatchEvent('change');
  const text = await box.textContent();
  assert.match(text, /Eurostar/);
  assert.match(text, /75 min before/);
  assert.match(text, /Leave by 8:15 am/);
  assert.match(text, /Gare du Nord/);
  // 10:00 in Paris + 2 h 30 is 11:30 in London, an hour behind.
  assert.match(text, /There about 11:30 am/);
  assert.match(text, /London time/);
  // Eurostar's own bag rules, not the TGV ones (no Ouigo on this train).
  assert.match(text, /Up to 2 big bags and 1 small each/);
  assert.doesNotMatch(text, /Ouigo/);
  assert.match(text, /bag-storage apps/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Ready to go: KTX opens two months ahead at 7 am; Swiss trains just get on', async () => {
  const page = await at('2027-04-01T09:00:00', {
    trip: ['seoul', 'busan'],
    days: { seoul: 4, busan: 3 },
    startDate: '2027-07-10',
    budget: { origin: 'toronto', currency: 'CAD' },
  });
  await page.locator('.rd-ready > summary').click();
  await openReady(page);
  const row = page.locator('details[data-keep="rd-seats"]');
  await row.locator(':scope > summary').click();
  const text = await row.textContent();
  assert.match(text, /Seoul → Busan · KTX/);
  assert.match(text, /From 14 May/);
  assert.match(text, /Sales open 7 am/);
  await page.close();
  const swiss = await at('2027-07-14T08:00:00', {
    ...JAPAN,
    trip: ['zurich', 'lucerne'],
    days: { zurich: 4, lucerne: 3 },
  });
  const t = await swiss.textContent('.tv-today');
  assert.match(t, /Just get on/);
  assert.match(t, /SBB luggage/);
  assert.deepEqual(swiss.errors, []);
  await swiss.close();
});

test('the day before a Swiss move has no next-day bag nudge (SBB takes two days)', async () => {
  const page = await at('2027-07-13T09:00:00', {
    ...JAPAN,
    trip: ['zurich', 'lucerne'],
    days: { zurich: 4, lucerne: 3 },
  });
  assert.doesNotMatch(await page.textContent('.rd-today'), /Send big bags today/);
  await page.close();
});

test('a flight between cities keeps its one line (Airport steps covers it)', async () => {
  const page = await at('2027-07-14T08:00:00', {
    ...JAPAN,
    trip: ['osaka', 'paris'],
    days: { osaka: 4, paris: 3 },
  });
  assert.equal(await page.locator('.tv-today').count(), 0);
  assert.match(await page.textContent('.rd-today'), /Osaka to Paris/);
  assert.equal(await page.locator('.transferday .tv-fold').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Kawaguchiko to Kyoto: bus to Mishima then the Hikari, a ride, never a ferry', async () => {
  const page = await at('2027-07-14T08:00:00', {
    ...JAPAN,
    trip: ['fuji-five-lakes', 'kyoto'],
    days: { 'fuji-five-lakes': 4, kyoto: 3 },
  });
  const t = await page.textContent('.tv-today');
  assert.match(t, /Mishima/);
  assert.match(t, /My ride/);
  assert.match(t, /A ride around/);
  assert.match(t, /¥13,600/);
  const plan = await page.textContent('.transferday');
  assert.match(plan, /Bus and bullet train/);
  assert.doesNotMatch(plan, /ferry/i);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a move with no stored ride says so plainly and never offers ferry dates', async () => {
  const page = await at('2027-07-01T08:00:00', {
    ...JAPAN,
    trip: ['nara', 'kobe'],
    days: { nara: 4, kobe: 3 },
  });
  const plan = await page.textContent('#app');
  assert.doesNotMatch(plan, /ferry/i);
  assert.doesNotMatch(plan, /Geographic proximity/);
  await page.close();
});
