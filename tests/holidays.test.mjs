// Browser checks for Holidays and days off (src/holidays.js, data/holidays.json): the Practical
// card on your dates and without a trip, the weekly rhythm, Ready to go, the day plan's mark and
// Today's lines. Run `npm run build` first.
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

// Tokyo 9-12 Aug 2027 (Mountain Day on the 11th), the train on the 13th, Kyoto in Obon week.
const OBON = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 3 },
  startDate: '2027-08-09',
};

test('Practical card: Tokyo on your dates has Mountain Day, Obon and the museum Mondays', async () => {
  const page = await openApp(browser, origin, { state: OBON, hash: '#/city/tokyo?tab=arrival' });
  await page.waitForSelector('#pr-hol');
  assert.match(await page.textContent('#pr-hol summary'), /Mountain Day, 11 Aug/);
  assert.match(await page.textContent('#pr-hol summary'), /Many museums shut Mondays/);
  await page.click('#pr-hol summary');
  await page.waitForSelector('#qg-hol', { state: 'visible' });
  const t = await page.textContent('#qg-hol');
  assert.match(t, /On your dates/);
  assert.match(t, /Mountain Day/);
  assert.match(t, /Banks and offices shut/);
  assert.match(t, /Golden Week|New Year break/); // later big weeks, folded
  // Before you go: after Festivals.
  const order = await page.$$eval('.pr-tile', (els) => els.map((e) => e.id));
  assert.ok(order.indexOf('pr-hol') > order.indexOf('pr-events') || !order.includes('pr-events'));
  assert.deepEqual(page.errors, []);
});

test('Every city has days; Munich has its own; Berlin shuts on Sundays; no trip = coming up', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/berlin?tab=arrival&card=hol' });
  await page.waitForSelector('#qg-hol', { state: 'visible' });
  const t = await page.textContent('#qg-hol');
  assert.match(t, /Coming up|No holidays in the next few weeks/);
  assert.match(t, /Shops shut Sundays/);
  assert.match(t, /Most shops shut/);
  assert.match(t, /Shut tomorrow\?/);
  const r = await page.evaluate(async () => {
    await loadCity('munich');
    const missing = Object.values(C)
      .filter((c) => c.countryGuide && !c.hol)
      .map((c) => c.id);
    return {
      missing,
      munich: hdOn(C.munich, '2027-05-27')?.name,
      berlin: hdOn(C.berlin, '2027-05-27'),
      xmas: hdOn(C.berlin, '2027-12-25'),
      sunday: hdWeekly(C.berlin, '2027-08-15'),
    };
  });
  assert.deepEqual(r.missing, []);
  assert.equal(r.munich, 'Corpus Christi');
  assert.equal(r.berlin, null);
  assert.equal(r.xmas.big, true);
  assert.deepEqual(r.sunday, ['sun']);
  assert.deepEqual(page.errors, []);
});

test('Ready to go and the day plan: Mountain Day and Obon on the Japan trip, inside 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: OBON,
    hash: '#/trip',
    viewport: { width: 320, height: 568 },
  });
  await page.clock.install({ time: new Date('2027-07-20T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  const row = page.locator('details[data-keep="rd-hol"]');
  assert.match(await row.locator('.rd-short').textContent(), /Mountain Day, Obon \+1/);
  // The third is Kyoto's own evening: the fires on the hills.
  assert.equal(await row.locator('.hd-list li').count(), 3);
  assert.match(await row.textContent(), /Gozan|Daimonji|fires/i);
  const pills = await page.$$eval('.daytitle .hd-pill', (els) => els.map((e) => e.textContent));
  assert.ok(pills.includes('Mountain Day'), pills.join());
  assert.ok(pills.includes('Obon'), pills.join());
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.rd-ready details.rd-row, .hd-list li, .daytitle')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.dataset.keep || d.textContent),
  );
  assert.deepEqual(wide, []);
  assert.deepEqual(page.errors, []);
});

test('Today: Mountain Day leads in the morning; Kyoto in Obon week', async () => {
  const page = await openApp(browser, origin, { state: OBON, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-08-11T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.match(await page.textContent('.rd-now .hd-today'), /Mountain Day today/);
  await page.clock.setFixedTime(new Date('2027-08-15T13:00:00'));
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.match(await page.textContent('.rd-now .hd-today'), /Obon here/);
  await page.click('.rd-now .hd-today');
  await page.waitForSelector('#qg-hol', { state: 'visible' });
  assert.deepEqual(page.errors, []);
});

test('Today in Berlin on a Saturday evening: shops shut tomorrow', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['berlin'], days: { berlin: 3 }, startDate: '2027-08-13' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-08-14T19:30:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.match(await page.textContent('.rd-today'), /Shops shut tomorrow/);
  assert.deepEqual(page.errors, []);
});
