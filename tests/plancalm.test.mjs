// The group's plan leads with what helps now (src/plan.js): what needs you months ahead, what
// comes next on the road, the route as one line on your own trip, and a laptop's width in use.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';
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

const LAPTOP = { width: 1280, height: 860 };
let n = 0;
async function together(now, viewport) {
  const fake = fakeBackend({ at: () => Date.parse(now) }),
    [alex, sam] = ['Alex', 'Sam'].map((name) => fake.member(name));
  fake.befriend(alex, sam);
  const trip = fake.trip('Japan, the two of us', '2027-07-10', '2027-07-18', [alex, sam]),
    add = (kind, title, more) => {
      const id = `9b2c5a1e-0000-4000-8000-${String(++n).padStart(12, '0')}`;
      fake.items.set(id, {
        id,
        trip_id: trip,
        kind,
        title,
        added_by: sam,
        body: null,
        place_id: null,
        city_id: null,
        due_on: null,
        starts_on: null,
        ends_on: null,
        booking_type: null,
        owner_id: null,
        done: false,
        done_by: null,
        amount: null,
        currency: null,
        per_person: true,
        everyone: false,
        secret: false,
        closes_at: null,
        decided: null,
        created_at: new Date(Date.parse(now) - 864e5).toISOString(),
        ...more,
      });
    };
  const booking = { booking_type: 'train', owner_id: alex };
  add('booking', 'Airport train', { ...booking, starts_on: '2027-07-10', due_on: '2027-06-20' });
  add('booking', 'Train to Kyoto', { ...booking, starts_on: '2027-07-14', due_on: '2027-07-01' });
  add('pack', 'Plug adapter', { everyone: true });
  add('question', 'Early start on Tuesday?', {});
  const page = await openApp(browser, origin, {
    viewport,
    hash: '#/trip',
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: Math.floor(Date.parse('2031-01-01') / 1e3) },
    state: {
      trip: ['tokyo', 'kyoto'],
      days: { tokyo: 4, kyoto: 4 },
      startDate: '2027-07-10',
      with: trip,
    },
  });
  await page.clock.setFixedTime(new Date(now));
  await page.reload();
  await page.waitForSelector('[data-action="trip-tab"][data-id="together"]');
  await page.evaluate(() =>
    document.querySelector('[data-action="trip-tab"][data-id="together"]').click(),
  );
  await page.waitForSelector('.pl-needs');
  await page.waitForSelector('button.pl-routebox');
  return page;
}
const heads = (page, sel) => page.$$eval(sel, (l) => l.map((e) => e.innerText.trim()));

test('weeks ahead, what needs you comes first and the route is one line at the foot', async () => {
  const page = await together('2027-06-25T10:00:00');
  const parts = await heads(page, '.pl-daily h3');
  assert.match(parts[0], /^Needs you/);
  assert.match(parts.at(-1), /^Coming up/);
  assert.match(await page.innerText('.pl-needs'), /Airport train/);
  const last = page.locator('.pl-secs > :last-child');
  assert.match(await last.innerText(), /Change the route\s+Tokyo 4 days · Kyoto 4 days/);
  // It opens the route: the link it replaces led to the page you were already on.
  await last.click();
  await page.waitForSelector('.trippage .routecard');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on the road, what comes next leads, and a booking already behind you stops asking', async () => {
  const page = await together('2027-07-12T09:00:00');
  assert.match((await heads(page, '.pl-daily h3'))[0], /^Coming up/);
  const needs = await page.innerText('.pl-needs');
  assert.match(needs, /Train to Kyoto/);
  assert.doesNotMatch(needs, /Airport train/);
  // Still in the list, to tick off or change.
  assert.match(await page.innerText('#pl-booking'), /Airport train/);
  assert.match((await heads(page, '.pl-secs > .pl-sec[id] > h2')).at(-1), /Packing/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a laptop shows the plan and the days side by side', async () => {
  const page = await together('2027-06-25T10:00:00', LAPTOP);
  const lefts = (sel) =>
    page.$$eval(sel, (l) => new Set(l.map((e) => Math.round(e.getBoundingClientRect().left))).size);
  assert.equal(await lefts('.pl-secs > *'), 2);
  assert.equal(await lefts('.pl-daily > *'), 2);
  await page.locator('button.pl-routebox').click();
  await page.waitForSelector('#day-plans details.daycard');
  assert.equal(await lefts('#day-plans > details.daycard'), 2);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= LAPTOP.width, `${width}px wide`);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
