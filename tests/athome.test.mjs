// Browser checks for Home, far away (src/athome.js): the Home row in Ready to go (both clocks as
// two lanes, the check-in rhythm, the route sent home), and on Today the clock at home, "I'm OK"
// and the faces, the low one opening "Go easy today". Run `npm run build` first.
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
async function at(clock, state = JAPAN, tz) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', tz });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    window.__shared = [];
    navigator.share = async (x) => window.__shared.push(x.text);
  });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .rd-card');
  return page;
}

test('home: Ready to go shows when to call and keeps the rhythm', async () => {
  const page = await at('2027-06-25T10:00:00');
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  await openReady(page);
  const row = page.locator('[data-keep="rd-home"]');
  // July: Tokyo is 13 h ahead of Toronto. 8-11 am in Tokyo is 7-10 pm the evening before.
  assert.equal(await row.locator('.rd-short').textContent(), 'Calls 8–11 am · Agree a check-in');
  await row.locator('summary').click();
  assert.match(
    await row.locator('.hm-lanes').getAttribute('aria-label'),
    /8–11 am in Tokyo, 7–10 pm in Toronto/,
  );
  assert.equal(await row.locator('.rd-tick input').isChecked(), false);
  await row.locator('.hm-chip[data-key="day"]').click();
  assert.equal(await row.locator('.rd-short').textContent(), 'Calls 8–11 am · Every evening');
  assert.equal(await row.locator('.rd-tick input').isChecked(), true, 'a rhythm ticks the row');
  await row.locator('[data-action="hm-route"]').click();
  const sent = await page.evaluate(() => window.__shared);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /^My trip:\nTokyo · 10–13 Jul\nKyoto · 15–17 Jul\nOsaka · 19–20 Jul/);
  assert.match(sent[0], /I'll check in every evening\.$/);
  assert.doesNotMatch(sent[0], /https?:/, 'no link');
  // Kept after a reload.
  await page.reload();
  await page.waitForSelector('.rd-ready');
  assert.match(
    await page.locator('[data-keep="rd-home"] .rd-short').textContent(),
    /Every evening/,
  );
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('home: Today has the clock at home, I am OK and the faces', async () => {
  // 9 am in Tokyo: a good time to call (8 pm in Toronto), so the line leads.
  let page = await at('2027-07-15T09:00:00+09:00', JAPAN, 'Asia/Tokyo');
  const box = page.locator('.rd-today .rd-now .hm-today');
  await box.waitFor();
  assert.match(await box.locator('.hm-clock').textContent(), /Toronto\s*8:00 pm/);
  assert.match(await box.locator('.hm-good').textContent(), /Good time to call/);
  await box.locator('.hm-ok').click();
  const sent = await page.evaluate(() => window.__shared);
  assert.equal(sent[0], 'All good in Kyoto. Day 6 of 11.');
  assert.match(await box.locator('.hm-ok').textContent(), /Sent/);
  // The low face opens the gentle sheet; calm spots open What now? on Rest.
  await box.locator('.hm-face.hm-f-low').click();
  const sheet = page.locator('.hm-sheet');
  await sheet.waitFor();
  assert.match(await sheet.textContent(), /Go easy today/);
  const tastes = await sheet.locator('.hm-tastes a').allTextContents();
  assert.deepEqual(tastes.slice(0, 2), ['Brunch\u00a0↗', 'Diner\u00a0↗']);
  await sheet.locator('[data-action="hm-calm"]').click();
  await page.locator('.nn-sheet .nn-tab.on[data-key="rest"]').waitFor();
  assert.deepEqual(page.errors, []);
  await page.close();
  // 2 pm: nobody at home is up, so the line waits in More, still "Sent" today.
  page = await at('2027-07-15T14:00:00+09:00', JAPAN, 'Asia/Tokyo');
  assert.equal(await page.$('.rd-today .rd-now .hm-today'), null);
  assert.ok(await page.$('.rd-today .rd-more .hm-today'));
  assert.match(
    await page.locator('.rd-more .hm-later').textContent(),
    /Call 8–11 am here/,
    'the local clock, not home',
  );
  assert.deepEqual(page.errors, []);
  await page.close();
});
