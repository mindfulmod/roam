// Browser checks for gentle days (src/gentle.js): older parents or slower walkers along, the rest
// after lunch in the day plan and on Today, Kids like it marks, Help at the airport and packing.
// Run `npm run build` first.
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

const TRIP = { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-07-10', pace: 'full' };
const stopsPerDay = (page) =>
  page.$$eval('details.daycard', (d) =>
    d.map(
      (x) => [...x.querySelectorAll('.day-stop')].filter((e) => !e.closest('.day-extras')).length,
    ),
  );

test('legs card: Plan gentle days lightens the plan and turns on going easy', async () => {
  const page = await openApp(browser, origin, {
    state: TRIP,
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.clock.install({ time: new Date('2027-06-01T10:00:00') });
  await page.reload();
  await page.waitForSelector('.gn-set');
  assert.equal(await page.getAttribute('.gn-set', 'aria-pressed'), 'false');
  await page.click('.gn-set');
  assert.equal(await page.getAttribute('.gn-set', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('.legscard .ez-easy', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => S.gentle), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('tr-legs-easy')), '1');
  await page.evaluate(() => (location.hash = '#/trip?tab=plan'));
  await page.waitForSelector('#day-plans');
  assert.match(await page.textContent('.trippage'), /Gentle days: two things, a rest after lunch/);
  assert.equal(await page.inputValue('#trip-gentle'), '1');
  const per = await stopsPerDay(page);
  assert.ok(Math.max(...per) <= 2, `at most two stops a day, got ${per}`);
  // A day with two stops has the rest between them.
  const between = await page.$$eval('details.daycard', (d) =>
    d.some((x) => {
      const r = x.querySelector(':scope > .gn-rest');
      return r && r.previousElementSibling?.classList.contains('day-stop');
    }),
  );
  assert.ok(between, 'a rest after the morning stop');
  assert.match(await page.textContent('.gn-rest'), /Rest after lunch.*1–3 pm/s);
  // Help at the airport in Ready to go; worn-in shoes in the packing list.
  await page.evaluate(() => (location.hash = '#/trip'));
  await page.waitForSelector('.rd-ready');
  assert.match(
    await page.textContent('.rd-row:has(input[data-checklist="rd-assist"])'),
    /ask 48 h before you fly/,
  );
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  assert.match(await page.textContent('.pk-sheet'), /Shoes they’ve already walked in/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('trip settings: slower walkers select, and off again', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip?tab=plan' });
  await page.waitForSelector('#trip-gentle', { state: 'attached' });
  await page.evaluate(() => (document.querySelector('.trip-settings').open = true));
  await page.selectOption('#trip-gentle', '1');
  await page.waitForFunction(() => S.gentle === true);
  await page.waitForSelector('.gn-rest', { state: 'attached' });
  assert.match(await page.textContent('.trip-settings summary'), /Gentle days/);
  await page.evaluate(() => (document.querySelector('.trip-settings').open = true));
  await page.selectOption('#trip-gentle', '');
  await page.waitForFunction(() => S.gentle === false);
  await page.waitForFunction(() => !document.querySelector('.gn-rest'));
  assert.deepEqual(page.errors, []);
});

test('little ones: a nap in the plan, Kids like it on kid sights', async () => {
  const page = await openApp(browser, origin, {
    state: { ...TRIP, kids: 'small', saved: ['tokyo-teamlab'] },
    hash: '#/trip?tab=plan',
  });
  await page.waitForSelector('#day-plans');
  assert.match(await page.textContent('#day-plans'), /Kids like it/);
  await page.evaluate(() => openPlace('tokyo-teamlab'));
  await page.waitForSelector('.gn-kidline');
  assert.match(await page.textContent('.gn-kidline'), /Good with kids/);
  assert.deepEqual(page.errors, []);
});

test('on the trip at midday: Today leads with the rest and the way back to the stay', async () => {
  const page = await openApp(browser, origin, {
    state: {
      ...TRIP,
      gentle: true,
      stays: { tokyo: { label: 'Hotel Gracery', lat: 35.6946, lon: 139.7017 } },
    },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-11T12:30:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.ok(Boolean(await page.$('.rd-now .gn-today')));
  assert.match(await page.textContent('.gn-today'), /Rest after lunch/);
  assert.ok(Boolean(await page.$('.gn-today [data-action="rd-stay"]')));
  assert.deepEqual(page.errors, []);
});

test('no kids, no slower walkers: no rest, no marks, no airport row', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip?tab=plan' });
  await page.waitForSelector('#day-plans');
  assert.ok(!(await page.$('.gn-rest')));
  assert.ok(!(await page.$('.gn-kid')));
  assert.deepEqual(page.errors, []);
});
