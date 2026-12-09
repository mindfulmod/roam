// Browser checks for Airport, step by step (src/fly.js): the Ready to go row and its sheet
// (leaving, with clock times from the take-off time), landing with the trip's own answers for
// passport control, the Today button on day one and on a flying travel day, and no row for a
// trip at home. Run `npm run build` first.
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

// Tokyo 3 (10-12 Jul), travel, Kyoto 2, travel, Osaka 2, then a flight to Paris on 19 Jul.
const TRIP = {
  trip: ['tokyo', 'kyoto', 'osaka', 'paris'],
  days: { tokyo: 3, kyoto: 2, osaka: 2, paris: 2 },
  startDate: '2027-07-10',
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function at(clock, state = TRIP, js = '') {
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  if (js) await page.evaluate(js);
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .rd-card');
  return page;
}

test('Ready to go: Airport steps row opens the leaving road with clock times', async () => {
  const page = await at(
    '2027-07-08T10:00:00',
    TRIP,
    "localStorage.setItem('tr-flyout:2027-07-10:tokyo', '13:45')",
  );
  await page.click('.rd-ready summary');
  const row = page.locator('[data-keep="rd-airport"]');
  assert.match(await row.textContent(), /Airport steps/);
  assert.match(await row.textContent(), /Now/);
  await row.locator('summary').click();
  await row.locator('[data-action="fl-open"]').click();
  await page.waitForSelector('.fl-sheet');
  const text = await page.textContent('.fl-sheet');
  assert.match(text, /Leaving home/);
  assert.match(text, /By 10:45\sam/);
  assert.match(text, /Shuts 12:45\spm/);
  assert.match(text, /Gate shuts 1:30\spm/);
  assert.match(text, /Liquids 100 ml/);
  // Canada has no passport check on the way out.
  assert.doesNotMatch(text, /Passport check/);
  // A new take-off time redraws the times.
  await page.fill('#fl-fly', '07:00');
  await page.dispatchEvent('#fl-fly', 'change');
  assert.match(await page.textContent('.fl-sheet'), /By 4\sam/);
  assert.equal(
    await page.evaluate(() => localStorage.getItem('tr-flyout:2027-07-10:tokyo')),
    '07:00',
  );
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Today, day one: landing in Tokyo with the trip’s answers', async () => {
  const page = await at('2027-07-10T10:00:00');
  await page.click('.rd-today [data-action="fl-open"]');
  await page.waitForSelector('.fl-sheet');
  const text = await page.textContent('.fl-sheet');
  assert.match(text, /Landing in Tokyo/);
  assert.match(text, /Passport control/);
  assert.match(text, /Fingers and a photo/);
  assert.match(text, /If they ask/);
  assert.match(text, /Holiday/);
  // Tokyo, Kyoto, Osaka and the travel days between: days in Japan.
  assert.match(text, /How long\?\s*\d+ days/);
  assert.match(text, /Add my stay/);
  assert.match(text, /Visit Japan Web/);
  assert.match(text, /Into Tokyo/);
  assert.ok(
    await page.evaluate(() => document.querySelector('.fl-sheet').scrollWidth <= innerWidth),
  );
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Today, flying travel day: leaving Osaka has a passport check; landing in Paris', async () => {
  const page = await at('2027-07-19T10:00:00');
  await page.click('.rd-today [data-action="fl-open"]');
  await page.waitForSelector('.fl-sheet');
  let text = await page.textContent('.fl-sheet');
  assert.match(text, /Leaving Osaka/);
  assert.match(text, /Passport check/);
  await page.click('[data-action="fl-side"][data-id="in"]');
  text = await page.textContent('.fl-sheet');
  assert.match(text, /Landing in Paris/);
  assert.doesNotMatch(text, /Fingers and a photo/);
  assert.match(text, /How long\?\s*3 days/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a trip at home: no Airport steps row, no Today button on day one', async () => {
  const HOME = {
    trip: ['toronto'],
    days: { toronto: 2 },
    startDate: '2027-07-10',
    budget: { origin: 'toronto' },
  };
  let page = await at('2027-07-08T10:00:00', HOME);
  assert.equal(await page.locator('[data-keep="rd-airport"]').count(), 0);
  await page.close();
  page = await at('2027-07-10T10:00:00', HOME);
  assert.equal(await page.locator('.rd-today [data-action="fl-open"]').count(), 0);
  await page.close();
});
