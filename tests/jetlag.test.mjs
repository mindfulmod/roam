// Browser checks for the body clock helper (src/jetlag.js): the time difference from home in
// Ready to go, the nights before, the plane, a landing time that is kept, light bars for the first
// days, a short first day in the plan, and Today's light line. Run `npm run build` first.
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

test('body clock: Toronto to Tokyo in Ready to go', async () => {
  const page = await at('2027-06-25T10:00:00');
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  await openReady(page);
  const row = page.locator('[data-keep="rd-body"]');
  // July: Toronto is UTC-4, Tokyo UTC+9. The body goes 11 h later, about 1.5 h a day.
  assert.match(await row.locator('.rd-short').textContent(), /^Tokyo \+13 h · about 8 days/);
  await row.locator(':scope > summary').click();
  const nights = await row.locator('.jl-nights b').allTextContents();
  assert.deepEqual(nights, ['12 am', '1 am', '2 am'], 'later each night going west in body time');
  assert.match(await row.locator('.jl-plane').textContent(), /9 am–6 pm Toronto time/);
  // Light: afternoon daylight, low light in the evening, then the stretch moves later.
  const bars = await row.locator('.jl-bar').evaluateAll((b) => b.map((x) => x.ariaLabel));
  assert.equal(bars.length, 3);
  assert.match(bars[0], /daylight 12–6 pm, low light 6–10 pm/);
  // Landing time is kept and turns into a tip.
  await row.locator('#jl-land').fill('09:30');
  await row.locator('#jl-land').dispatchEvent('change');
  assert.match(await row.locator('.jl-land-tip').textContent(), /3 pm.*Nap 20 min/);
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await openReady(page);
  await page.locator('[data-keep="rd-body"] > summary').click();
  assert.equal(await page.inputValue('#jl-land'), '09:30');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('body clock: the first day is short, Today shows the light', async () => {
  let page = await at('2027-06-25T10:00:00');
  const first = page.locator('.daycard[data-keep="day-1"]');
  assert.ok((await first.locator(':scope > .day-stop').count()) <= 2);
  assert.match(await first.locator('.day-route').textContent(), /keep your first day gentle/);
  const second = await page.locator('.daycard[data-keep="day-2"] .day-route').textContent();
  assert.doesNotMatch(second, /gentle/);
  await page.close();

  page = await at('2027-07-10T10:00:00');
  const today = page.locator('.rd-today .jl-today');
  assert.match(await today.textContent(), /Daylight 12–6 pm.*Low light 6–10 pm.*Nap 20 min/);
  await page.close();
  // Day 4: the light line has done its job.
  page = await at('2027-07-13T10:00:00');
  assert.equal(await page.$('.rd-today .jl-today'), null);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('body clock: east to Paris, and nothing for a short hop', async () => {
  let page = await at('2027-06-25T10:00:00', {
    trip: ['paris'],
    days: { paris: 4 },
    startDate: '2027-07-10',
    budget: { origin: 'toronto' },
  });
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  await openReady(page);
  const row = page.locator('[data-keep="rd-body"]');
  assert.match(await row.locator('.rd-short').textContent(), /^Paris \+6 h · about 6 days/);
  await row.locator(':scope > summary').click();
  assert.deepEqual(await row.locator('.jl-nights b').allTextContents(), ['10 pm', '9 pm', '8 pm']);
  // Flying east: low light in the morning, daylight from late morning.
  assert.match(
    await row.locator('.jl-bar').first().getAttribute('aria-label'),
    /daylight 11 am–5 pm, low light 7–11 am/,
  );
  await page.close();
  page = await at('2027-06-25T10:00:00', {
    trip: ['paris'],
    days: { paris: 4 },
    startDate: '2027-07-10',
    budget: { origin: 'london' },
  });
  assert.equal(await page.$('[data-keep="rd-body"]'), null);
  assert.deepEqual(page.errors, []);
  await page.close();
});
