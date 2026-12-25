// The calendar (src/calendar.js): your trips as roads across the days, free days that become a
// trip, older trips put on by hand, and friends' trips only when asked for and only when shared.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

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
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
};
// Finds and taps in one step, so a redraw in between cannot take the element away.
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
const day = (d) => `.cl-day[data-id="${d}"]`;
const at = async (page, iso) => {
  await page.clock.setFixedTime(new Date(iso));
};
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')));
const roads = (page) => page.$$eval('.cl-road b', (l) => l.map((b) => b.textContent));
async function open(state, now, hash = '#/calendar', opts = {}) {
  const page = await openApp(browser, origin, { state, hash: '#/guide', ...opts });
  await at(page, now);
  await go(page, hash);
  if (hash.startsWith('#/calendar')) await page.waitForSelector('.cl-leaf');
  return page;
}

test('the calendar opens from the trip at the next trip, with its cities on the road and the days to go', async () => {
  const page = await open(TRIP, '2027-06-30T10:00:00', '#/trip');
  await tap(page, '.tp-leaf');
  await page.waitForSelector('.cl-leaf');
  assert.equal(await page.textContent('#cl-title'), 'July 2027');
  assert.ok((await roads(page)).includes('Kyoto'));
  assert.match(await page.innerText('.cl-ticket'), /Tokyo and Kyoto[\s\S]*10[\s\S]*days/);
  assert.match(await page.getAttribute(day('2027-07-11'), 'aria-label'), /Sunday,? 11 July, Tokyo/);
  // A day of the trip opens what is planned, and leads to that day in the plan.
  await tap(page, day('2027-07-11'));
  assert.match(await page.innerText('.cl-sheet'), /Day 2 of 6/);
  assert.ok(await page.locator('.cl-stops li').count());
  await tap(page, '[data-action="cl-plan-day"]');
  await page.waitForSelector('.trippage details[data-keep="day-2"][open]');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on the road, the car is on today', async () => {
  const page = await open(TRIP, '2027-07-12T10:00:00');
  assert.equal(await page.locator('.cl-car').count(), 1);
  assert.match(await page.innerText('.cl-ticket .hn-stub'), /3\s*of 6/);
  await page.context().close();
});

test('two taps on free days ahead start a trip with those days', async () => {
  const page = await open({}, '2027-02-01T10:00:00', '#/calendar/2027-10');
  await tap(page, day('2027-10-16'));
  await tap(page, day('2027-10-08'));
  assert.match(await page.innerText('.cl-pickbar'), /8 Oct to 16 Oct[\s\S]*9 days/);
  await tap(page, '[data-action="cl-start"]');
  await page.fill('#cl-q', 'lisbon');
  await tap(page, '.cl-city[data-id="lisbon"]');
  await page.fill('#cl-q', 'porto');
  await tap(page, '.cl-city[data-id="porto"]');
  await tap(page, '[data-action="cl-save"]');
  await page.waitForSelector('.trippage .tripcover');
  const s = await stored(page);
  assert.deepEqual(s.trip, ['lisbon', 'porto']);
  assert.equal(s.startDate, '2027-10-08');
  // Nine days: eight in the two cities and one kept for the move.
  assert.equal(s.days.lisbon + s.days.porto, 8);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('with a plan already, free days offer to move it, and Undo puts it back', async () => {
  const page = await open(TRIP, '2027-02-01T10:00:00', '#/calendar/2027-09');
  await tap(page, day('2027-09-04'));
  await tap(page, '[data-action="cl-start"]');
  await tap(page, '[data-action="cl-move"]');
  assert.equal((await stored(page)).startDate, '2027-09-04');
  assert.ok((await roads(page)).includes('Tokyo'));
  await tap(page, '.toast button');
  assert.equal((await stored(page)).startDate, '2027-07-10');
  assert.equal(await page.locator('.cl-road').count(), 0);
  await page.context().close();
});

test('an older trip is put on by hand, keeps through a reload, moves and comes off', async () => {
  const page = await open({}, '2027-02-01T10:00:00', '#/calendar/2026-05');
  await tap(page, day('2026-05-08'));
  await tap(page, day('2026-05-12'));
  assert.match(await page.innerText('.cl-pickbar'), /I was away/);
  await tap(page, '[data-action="cl-start"]');
  await page.fill('#cl-q', 'lisbon');
  await tap(page, '.cl-city[data-id="lisbon"]');
  await tap(page, '[data-action="cl-save"]');
  assert.deepEqual(await roads(page), ['Lisbon', 'Lisbon']);
  assert.equal(await page.locator('.cl-ticket .st-stamp').count(), 1);
  await page.reload();
  await page.waitForSelector('.cl-ticket');
  await go(page, '#/calendar/2026');
  assert.equal(await page.locator('.cl-stamps .st-stamp').count(), 1);
  await go(page, '#/calendar/2026-05');
  await tap(page, '.cl-ticket');
  await tap(page, '.pt-change summary');
  await page.fill('.cl-hand [name="from"]', '2026-03-03');
  await page.fill('.cl-hand [name="to"]', '2026-03-05');
  await tap(page, '.cl-hand button[type="submit"]');
  await page.waitForFunction(
    () => document.querySelector('#cl-title').textContent === 'March 2026',
  );
  await tap(page, '.cl-ticket');
  await tap(page, '[data-action="cl-hand-off"]');
  assert.equal(await page.locator('.cl-road').count(), 0);
  assert.deepEqual((await stored(page)).past, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('broken or hostile older trips in a backup are dropped', async () => {
  const past = [
    {
      id: '"><img src=x onerror=alert(1)>',
      cities: ['rome'],
      from: '2026-01-02',
      to: '2026-01-03',
    },
    { id: 'b', cities: ['nowhere'], from: '2026-01-02', to: '2026-01-03' },
    { id: 'c', cities: ['rome'], from: '2026-01-09', to: '2026-01-03' },
    { id: 'd', cities: 'rome', from: 'x' },
    null,
  ];
  const page = await open({ past }, '2027-02-01T10:00:00', '#/calendar/2026-01');
  assert.equal(await page.locator('.cl-ticket').count(), 1);
  assert.equal(await page.getAttribute('.cl-ticket', 'data-id'), '20260102');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('arrows and keys turn the leaf, and Back from a page returns to the month you left', async () => {
  const page = await open(TRIP, '2027-02-01T10:00:00', '#/calendar/2027-06');
  await tap(page, '[data-action="cl-step"][data-id="1"]');
  assert.equal(await page.textContent('#cl-title'), 'July 2027');
  await page.focus(day('2027-07-01'));
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), '2027-06-30');
  assert.equal(await page.textContent('#cl-title'), 'June 2027');
  await go(page, '#/saved');
  await page.goBack();
  await page.waitForSelector('.cl-leaf');
  assert.equal(await page.textContent('#cl-title'), 'June 2027');
  await page.context().close();
});

test('friends stay off until asked for; then the sample’s trips show, one friend at a time', async () => {
  const page = await open(TRIP, '2026-12-23T10:00:00', '#/calendar/2026-09');
  assert.equal(await page.locator('.cl-road').count(), 0);
  await tap(page, '[data-action="cl-friends"]');
  assert.deepEqual(await roads(page), ['Istanbul']);
  assert.equal(await page.locator('.cl-chips .soc-sample').count(), 1);
  await tap(page, '[data-action="cl-one"][data-id="maya"]');
  await tap(page, '[data-action="cl-one"][data-id="leo"]');
  assert.equal(await page.locator('.cl-road').count(), 0);
  // The feed's own way in shows every friend again.
  await go(page, '#/feed');
  await tap(page, '.soc-cal');
  await page.waitForSelector('.cl-people');
  assert.equal(await page.locator('.cl-people [aria-pressed="false"]').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('turning to the next month never makes the page wider than the phone', async () => {
  const page = await open(TRIP, '2027-06-01T10:00:00', '#/calendar/2027-07', { motion: true });
  const [widest, screen] = await page.evaluate(async () => {
    let widest = 0;
    const until = performance.now() + 900;
    clStep(1);
    while (performance.now() < until) {
      widest = Math.max(widest, document.documentElement.scrollWidth);
      await new Promise(requestAnimationFrame);
    }
    return [widest, innerWidth];
  });
  assert.ok(widest <= screen, `${widest} px wide on a ${screen} px screen`);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('signed in, a friend’s trip shows only once it is shared with you', async () => {
  const fake = fakeBackend({ at: () => Date.parse('2027-08-01T10:00:00') }),
    alex = fake.member('Alex'),
    maya = fake.member('Maya'),
    leo = fake.member('Leo');
  fake.befriend(alex, maya);
  const trip = fake.trip('Rome <b>by foot</b>', '2027-07-10', '2027-07-14', [maya, leo]);
  const page = await open({}, '2027-08-01T10:00:00', '#/calendar/2027-07?who=friends', {
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: Math.floor(Date.parse('2031-01-01') / 1000) },
  });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.cl-road').count(), 0);
  assert.match(await page.innerText('.cl-note'), /everyone on it says yes/);
  fake.share(trip, [alex]);
  await go(page, '#/feed');
  await go(page, '#/calendar/2027-07');
  await page.waitForSelector('.cl-road.theirs');
  assert.match(await page.innerText('.cl-ticket'), /Rome <b>by foot<\/b>[\s\S]*Maya and Leo/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
