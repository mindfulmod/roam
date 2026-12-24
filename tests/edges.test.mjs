// The trip's first and last day hold only what fits around the flights (src/edges.js).
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const ROME = {
  trip: ['rome'],
  days: { rome: 4 },
  startDate: '2027-05-03',
  people: 2,
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function phone({ state = {}, tickets, now = '2027-04-20T12:00:00Z' } = {}) {
  const page = await openApp(browser, origin, {
    state: { ...ROME, ...state },
    hash: '#/trip',
    tz: 'America/Toronto',
  });
  if (tickets)
    await page.evaluate((t) => localStorage.setItem('tr-tickets', JSON.stringify(t)), tickets);
  await page.clock.install({ time: new Date(now) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const days = (page, city = 'rome') =>
  page.evaluate((id) => {
    const s = citySchedule(C[id]);
    return { bins: s.bins.map((b) => b.items.map((p) => p.id)), left: s.unplaced.map((p) => p.id) };
  }, city);
const flight = (day, at, id = 'tflight001') => ({
  id,
  title: 'Flight',
  kind: 'flight',
  day,
  at,
  imgs: [],
});
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('an early flight home empties the last morning, and what was on it is listed', async () => {
  const page = await phone();
  const was = await days(page);
  assert.ok(was.bins[3].length, 'no time known, a whole day');
  await page.evaluate(() => document.querySelector('[data-keep="day-4"]').setAttribute('open', ''));
  await page.fill('#fe-home', '13:30');
  await page.dispatchEvent('#fe-home', 'change');
  await page.clock.runFor(2000);
  await page.waitForFunction(() =>
    /Leave by 9:\d\d am/.test(document.querySelector('[data-keep="day-4"] .fe-said')?.textContent),
  );
  const now = await days(page);
  assert.deepEqual(now.bins.slice(0, 3), was.bins.slice(0, 3), 'the other days stay');
  assert.deepEqual(now.bins[3], []);
  for (const id of was.bins[3]) assert.ok(now.left.includes(id), id);
  const text = await page.locator('[data-keep="day-4"]').innerText();
  assert.match(text, /Going home/);
  assert.match(text, /Check out, then head home/);
  assert.equal(await page.inputValue('#fe-home'), '13:30');
  await done(page);
});

test('an evening flight leaves the last day whole', async () => {
  const page = await phone();
  const was = await days(page);
  await page.evaluate(() => localStorage.setItem(lvFlyKey(rdDates().last), '21:30'));
  assert.deepEqual((await days(page)).bins, was.bins);
  // Just after midnight is that night's flight, not the night before.
  await page.evaluate(() => localStorage.setItem(lvFlyKey(rdDates().last), '00:30'));
  assert.deepEqual((await days(page)).bins, was.bins);
  await done(page);
});

test('a late landing keeps the big sights on the full days', async () => {
  const page = await phone();
  await page.evaluate(() => localStorage.setItem(jlLandKey(), '21:00'));
  const now = await days(page);
  assert.deepEqual(now.bins[0], []);
  const kept = now.bins.flat();
  assert.ok(kept.includes('rome-colosseum-and-roman-forum'));
  assert.ok(kept.includes('rome-vatican-museums'));
  await done(page);
});

test('a flight ticket there gives a guess, also when it lands the day after', async () => {
  const page = await phone({ tickets: [flight('2027-05-03', '18:00')] });
  const text = await page.locator('[data-keep="day-1"]').innerText();
  assert.match(text, /Still in the air/);
  assert.match(text, /Lands about \d/);
  const now = await days(page);
  assert.deepEqual(now.bins[0], []);
  assert.ok(now.bins[1].length <= 2, 'the day you land is short');
  // Two flights that day are a change on the way: no guess.
  await page.evaluate(
    (t) => localStorage.setItem('tr-tickets', JSON.stringify(t)),
    [flight('2027-05-03', '08:00'), flight('2027-05-03', '18:00', 'tflight002')],
  );
  assert.ok((await days(page)).bins[0].length);
  await done(page);
});

test('a day set by hand stays, and says when it holds too much', async () => {
  const page = await phone();
  const was = await days(page);
  await page.evaluate(() => {
    dyFreeze('rome');
    localStorage.setItem(lvFlyKey(rdDates().last), '13:30');
    persist();
    rerenderTrip();
  });
  assert.deepEqual((await days(page)).bins, was.bins);
  assert.match(
    await page.locator('[data-keep="day-4"] .fe-said').textContent(),
    /This day holds more than fits/,
  );
  await done(page);
});

test('a place with a ticket on the last morning stays on it', async () => {
  const id = 'rome-galleria-borghese';
  const page = await phone({
    tickets: [
      flight('2027-05-06', '19:00'),
      {
        id: 'tborghese1',
        title: 'Borghese',
        kind: 'sight',
        place: id,
        day: '2027-05-06',
        at: '09:00',
        imgs: [],
      },
    ],
  });
  assert.ok(await page.evaluate((x) => Boolean(P[x]), id));
  assert.ok((await days(page)).bins[3].includes(id));
  await done(page);
});
