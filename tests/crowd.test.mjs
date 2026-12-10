// Browser checks for crowds and queues (src/crowd.js, data/crowd.json): the place sheet shows how
// busy a sight gets, its calmest time, the days it is shut and a calmer place nearby; Today puts
// the busy early stop first and a shut stop last; the day plan marks a stop shut that day.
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

// Day 1 is Asakusa (kept light after the flight); day 2, 12 July 2027, is a Monday in Ueno, when
// Tokyo National Museum is usually shut.
const STATE = {
  trip: ['tokyo'],
  days: { tokyo: 3 },
  startDate: '2027-07-11',
  saved: ['tokyo-sensoji', 'tokyo-museum', 'tokyo-akihabara', 'tokyo-ueno-park'],
};

test('crowds: Today order, shut stop, place sheet tiles and a calmer place', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date('2027-07-12T08:30:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');

  const stops = await page.$$eval('.rd-today .rd-stop', (b) =>
    b.map((x) => ({ id: x.dataset.id, off: x.classList.contains('cr-off') })),
  );
  assert.equal(stops[0].id, 'tokyo-ueno-park', 'busy early stop leads');
  assert.deepEqual(stops.at(-1), { id: 'tokyo-museum', off: true }, 'shut stop waits at the end');
  const lines = await page.$$eval('.rd-today .cr-line', (p) => p.map((x) => x.textContent));
  assert.equal(lines.length, 2);
  assert.match(lines[0], /Shut today: Tokyo National Museum/);
  assert.match(lines[1], /Beat the crowds: Ueno Park before\s8\sam/);

  // The day plan marks it too.
  const pill = await page.$$eval('.daycard .day-stop', (d) =>
    d
      .filter((x) => x.querySelector('.cr-pill'))
      .map((x) => x.querySelector('h4 button').dataset.id),
  );
  assert.deepEqual(pill, ['tokyo-museum']);

  // Place sheet: crowd and closed tiles; no popularity guess beside them.
  await page.click('.rd-today .rd-stop[data-id="tokyo-museum"]');
  await page.waitForSelector('.modal .g-crowd');
  const tiles = await page.$$eval('.modal .g-tile label', (l) => l.map((x) => x.textContent));
  assert.equal(tiles.filter((t) => t === 'Crowds').length, 1);
  assert.match(await page.textContent('.modal .g-crowd'), /Busy.*Calmest: at opening, weekdays/s);
  assert.match(await page.textContent('.modal .g-shut'), /Mondays/);

  // A calmer place nearby opens in the same sheet.
  await page.click('[data-action=close-modal]');
  await page.click('.rd-today .rd-stop[data-id="tokyo-ueno-park"]');
  await page.waitForSelector('.modal .cr-alt');
  assert.match(await page.textContent('.modal .cr-alt'), /Calmer nearby.*Yanaka/s);
  await page.click('.modal .cr-alt');
  await page.waitForFunction(() =>
    /Yanaka/.test(document.querySelector('#modal-heading')?.textContent),
  );
  assert.ok(!(await page.$('.modal .g-crowd .meter i.on:nth-child(2)')), 'Yanaka is calm');
  // Shut most of the week: the open days, Monday first.
  const words = await page.evaluate(() =>
    [
      [1, 2, 3, 4],
      [1, 2, 3, 5],
    ].map((shut) => crShutWords({ crowd: { shut } })),
  );
  assert.deepEqual(words, ['Fri–Sun', 'Thu, Sat & Sun']);
  assert.deepEqual(errors, []);
  await page.close();
});

test('crowds: an evening-only sight (Shibuya lights) keeps its evening; the shrine leads', async () => {
  const page = await openApp(browser, origin, {
    state: { ...STATE, startDate: '2027-07-10', saved: ['tokyo-meiji', 'tokyo-shibuya'] },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-10T08:30:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  const ids = await page.$$eval('.rd-today .rd-stop', (b) => b.map((x) => x.dataset.id));
  assert.deepEqual(ids, ['tokyo-meiji', 'tokyo-shibuya']);
  assert.doesNotMatch(await page.textContent('.rd-today'), /Beat the crowds: Shibuya/);
  await page.close();
});
