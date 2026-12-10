// Browser checks for After dark (src/safe.js, data/safe.json): the card on the Practical tab
// (night ease, ride home, local tricks), Today's chip and evening "Back to stay", "Let someone
// know" and the tricks in the help sheet. Run `npm run build` first.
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

const TRIP = {
  trip: ['bangkok'],
  days: { bangkok: 3 },
  startDate: '2027-02-10',
  stays: {
    bangkok: { label: 'Riva Hotel', address: '12 Soi Rambuttri', lat: 13.76, lon: 100.497 },
  },
};

test('city page: After dark card for Bangkok', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/bangkok?tab=arrival&card=all',
  });
  await page.waitForSelector('.safecard');
  assert.match(await page.textContent('.sf-night'), /Easy to walk about after dark/);
  assert.equal((await page.$$('.sf-night .sf-pips i.on')).length, 3);
  const names = await page.$$eval('.sf-trick > summary span', (s) => s.map((x) => x.textContent));
  assert.deepEqual(names, ['The palace is closed', 'No meter', 'Ping pong shows']);
  assert.match(await page.textContent('.sf-ride'), /Grab or Bolt/);
  // After dark closes the day's group, after Easy on the legs.
  assert.ok(Boolean(await page.$('#pr-safe:last-child')));
  // Car apps and the last ride are in Getting around, one tap away, not said twice.
  assert.equal(await page.$('.safecard .mv-last'), null);
  assert.ok(await page.$('.safecard [data-action="qg-jump"][data-key="around"]'));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('city page: a calm city has no common tricks, Naples names the areas to skip', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/oslo?tab=arrival&card=all',
  });
  await page.waitForSelector('.safecard');
  assert.match(await page.textContent('.safecard'), /None that are common/);
  await page.goto(origin + '/#/city/naples?tab=arrival&card=all');
  await page.waitForSelector('.safecard .sf-dark');
  assert.match(await page.textContent('.sf-dark'), /Garibaldi/);
  assert.equal((await page.$$('.sf-night .sf-pips i.on')).length, 2);
  assert.deepEqual(page.errors, []);
});

test('Today: night chip, Back to stay in the evening, Let someone know', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-02-11T19:30:00') });
  await page.addInitScript(() => {
    navigator.share = (d) => {
      window.__shared = d.text;
      return Promise.resolve();
    };
  });
  await page.reload();
  await page.waitForSelector('.rd-today .sf-today');
  assert.match(
    await page.textContent('.sf-chip'),
    /Easy after dark.*Watch for: The palace is closed/s,
  );
  assert.match(await page.getAttribute('.sf-home', 'href'), /destination=13\.76%2C100\.497/);
  await page.click('.rd-today [data-action="sf-share"]');
  await page.waitForFunction(() => window.__shared);
  const text = await page.evaluate(() => window.__shared);
  assert.match(text, /I’m in Bangkok, Thailand\./);
  assert.match(text, /Staying at Riva Hotel, 12 Soi Rambuttri\./);
  assert.match(text, /query=13\.76,100\.497/);

  // The help sheet lists the tricks; the chip opens the card.
  await page.click('.rd-today [data-action="help"]');
  await page.waitForSelector('.help-sheet');
  await page.click('.help-sheet #help-scam > summary');
  assert.match(await page.textContent('.help-sheet .sf-list'), /The palace is closed/);
  await page.click('[data-action=close-modal]');
  await page.click('.sf-chip');
  await page.waitForSelector('.safecard');
  assert.deepEqual(page.errors, []);
});

test('Today in the morning: no Back to stay yet', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-02-11T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today .rd-more .sf-today', { state: 'attached' });
  // The night chip waits in More for today until the evening.
  assert.equal(await page.locator('.rd-today .rd-now .sf-today').count(), 0);
  assert.ok(!(await page.$('.sf-home')));
  assert.deepEqual(page.errors, []);
});
