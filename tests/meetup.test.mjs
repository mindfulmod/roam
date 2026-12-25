// Four friends land in Tokyo at different times and fly home from Osaka the same way (src/meetup.js,
// src/meetupsheet.js, src/edges.js), several phones on one trip against tests/fake-backend.mjs: your
// own flight shapes only your own days, nobody knows it until you say so, and the group's first and
// last day fit when you are together. Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn, PHONE } from './helpers.mjs';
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
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const JAPAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 3 },
  startDate: '2027-07-05',
  budget: { origin: 'toronto', currency: 'CAD' },
};
const FIRST = '2027-07-05',
  LAST = '2027-07-16',
  NAMES = ['Alex', 'Sam', 'Noor', 'Jo'];
const LANDS = [
  ['10:20', 'HND'],
  ['15:05', 'NRT'],
  ['15:30', 'NRT'],
  ['21:40', 'HND'],
];
function japan(now, told = []) {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(now) + (Date.now() - t0) }),
    ids = NAMES.map((n) => fake.member(n));
  for (const id of ids.slice(1)) fake.befriend(ids[0], id);
  const trip = fake.trip('Japan', FIRST, LAST, ids),
    g = { fake, ids, trip, now, open: [] };
  for (const [i, row] of told)
    fake.parties.push({
      trip_id: trip,
      account_id: ids[i],
      arrives_on: null,
      arrives_at: null,
      leaves_on: null,
      leaves_at: null,
      adults: 0,
      kids: 0,
      ...row,
    });
  return g;
}
const lands = (is) =>
  is.map((i) => [i, { arrives_on: FIRST, arrives_at: LANDS[i][0], arrives_via: LANDS[i][1] }]);
async function phone(g, who, { tz = 'Asia/Tokyo', state = {} } = {}) {
  const page = await openApp(browser, origin, {
    backend: g.fake,
    session: { ...g.fake.sessionFor(g.ids[who]), expires_at: LATER },
    state: { ...JAPAN, ...state, with: g.trip },
    hash: '#/trip',
    tz,
    viewport: PHONE,
  });
  await page.clock.install({ time: new Date(g.now) });
  await page.reload();
  g.open.push(page);
  await sync(page);
  return page;
}
async function sync(page) {
  await drawn(page);
  await page.evaluate(async () => {
    await loadMore();
    await tsPullTrips();
    for (let i = 0; i < 60 && tsStore().outbox.length; i++) {
      tsKick();
      await new Promise((r) => setTimeout(r, 50));
    }
    await plPull(S.with);
    route();
  });
  await drawn(page);
}
const done = async (g) => {
  for (const p of g.open) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};
const tap = async (page, sel) => {
  await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`Nothing on the page matches ${s}`);
    el.click();
  }, sel);
  await page.waitForTimeout(150);
};
const text = (page, sel) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.innerText || '').replace(/[\s\u00a0]+/g, ' '),
    sel,
  );
const read = (page, f, x) => page.evaluate(f, x);
const plans = (page, city = 'tokyo') =>
  read(page, (c) => citySchedule(C[c]).bins.map((b) => b.items.map((p) => p.id)), city);
const agreed = (page, city = 'tokyo') => read(page, (c) => S.agreed[c], city);
const open = (page, day) =>
  read(page, (d) => document.querySelector(`[data-keep="day-${d}"]`).setAttribute('open', ''), day);
async function type(page, id, value) {
  await page.fill(id, value);
  await page.dispatchEvent(id, 'change');
  await page.clock.runFor(2500);
  await drawn(page);
}

test('one person’s flight stays theirs: not in the days they share, not on another phone', async () => {
  const g = japan('2027-05-01T09:00:00Z'),
    [a, b] = [await phone(g, 0), await phone(g, 1)],
    plain = await plans(b),
    osaka = await plans(b, 'osaka');
  await read(a, () => {
    localStorage.setItem(jlLandKey(), '21:40');
    localStorage.setItem(lvFlyKey(rdDates().last), '10:00');
    rerenderTrip();
  });
  assert.deepEqual((await plans(a))[0], [], 'Alex lands at night, so Alex’s first day is empty');
  await tap(a, '[data-action="dy-share"]');
  await sync(a);
  await sync(b);
  const ids = (days) => Object.values(days).map((d) => d.map(([id]) => id));
  assert.deepEqual(ids(await agreed(b)), plain, 'the days Sam would have had anyway');
  assert.deepEqual(ids(await agreed(b, 'osaka')), osaka);
  assert.ok(!/21:40|10:00/.test(JSON.stringify(await read(b, () => plView(S.with)))));
  assert.equal(g.fake.parties.length, 0);
  // On Alex's own phone the shared first day says what goes on before Alex is there.
  await open(a, 1);
  assert.equal(
    await a.locator('[data-keep="day-1"] .ds-pills', { hasText: 'Before you’re there' }).count(),
    plain[0].length,
  );
  assert.doesNotMatch(await text(b, '#day-plans'), /Before you’re there|holds more than fits/);
  await done(g);
});

test('telling the group: off until you turn it on, follows a change, gone when taken back', async () => {
  const g = japan('2027-05-01T09:00:00Z'),
    a = await phone(g, 0);
  await open(a, 1);
  await type(a, '#fe-land', '15:05');
  const tell = '[data-keep="day-1"] [data-action="mu-tell"]';
  assert.equal(await a.getAttribute(tell, 'aria-checked'), 'false');
  assert.equal(g.fake.parties.length, 0, 'typing a time tells nobody');
  await tap(a, tell);
  await sync(a);
  assert.equal(g.fake.parties[0].arrives_at, '15:05');
  assert.equal(await a.getAttribute(tell, 'aria-checked'), 'true');
  // Tokyo has two airports, so it asks.
  await open(a, 1);
  await tap(a, '[data-keep="day-1"] [data-action="mu-via"][data-id="NRT"]');
  await sync(a);
  assert.equal(g.fake.parties[0].arrives_via, 'NRT');
  await open(a, 1);
  await type(a, '#fe-land', '16:10');
  await sync(a);
  assert.equal(g.fake.parties[0].arrives_at, '16:10', 'a later flight is told too');
  assert.equal(g.fake.parties[0].arrives_via, 'NRT');
  await tap(a, tell);
  await sync(a);
  assert.deepEqual(
    ['arrives_on', 'arrives_at', 'arrives_via'].map((k) => g.fake.parties[0][k]),
    [null, null, null],
  );
  assert.equal(await read(a, () => jlLand()), '16:10', 'Alex’s own phone keeps it');
  await done(g);
});

test('landing day: together from, who rides in with whom, who comes later', async () => {
  const g = japan('2027-06-20T09:00:00Z', lands([0, 1, 2, 3])),
    b = await phone(g, 1);
  await open(b, 1);
  const line = await text(b, '[data-keep="day-1"] .mu-line');
  // 3:30 pm at Narita, an hour at the border, the slowest easy way in, and rid of the bags.
  assert.match(line, /Together from about [56](:30)? pm/);
  assert.match(line, /You could ride in with Noor/);
  await tap(b, '[data-keep="day-1"] .mu-line');
  await b.waitForSelector('.mu-sheet');
  const rows = await b.$$eval('.mu-row', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.equal(rows.length, 4);
  assert.match(rows[0], /Alex lands 10:20 am.*HND/);
  assert.match(rows[1], /You land 3:05 pm.*Noor lands 3:30 pm.*NRT.*Ride in together/);
  assert.match(rows[2], /Together from/);
  assert.match(rows[3], /Jo lands 9:40 pm/);
  // Too early to set a meeting point.
  assert.equal(await b.locator('[data-action="mu-meet"]').count(), 0);
  await done(g);
});

test('the shared first and last day fit when you are together, at once or with one tap', async () => {
  // Everyone has said before the days are shared: they fit from the start.
  const g = japan('2027-06-20T09:00:00Z', lands([0, 1, 2, 3])),
    a = await phone(g, 0);
  await tap(a, '[data-action="dy-share"]');
  await sync(a);
  const fits = () => {
    const p = plView(S.with),
      b = citySchedule(C.tokyo).bins[0];
    return [b.items.length, muOver(p, S.startDate, b)];
  };
  const [n, over] = await read(a, fits);
  assert.ok(n <= 2, 'an evening, not a whole day');
  assert.equal(over, false);
  await done(g);

  // Shared first, told later.
  const h = japan('2027-06-20T09:00:00Z'),
    s = await phone(h, 1);
  await tap(s, '[data-action="dy-share"]');
  await sync(s);
  const before = await agreed(s);
  h.fake.parties.push(
    ...lands([1, 2]).map(([i, row]) => ({
      trip_id: h.trip,
      account_id: h.ids[i],
      leaves_on: null,
      leaves_at: null,
      adults: 0,
      kids: 0,
      ...row,
    })),
  );
  h.fake.trips.get(h.trip).plan_version++;
  await sync(s);
  await open(s, 1);
  assert.deepEqual(await agreed(s), before, 'nothing moves by itself');
  assert.match(await text(s, '[data-keep="day-1"] .mu-line'), /This day starts before that/);
  await tap(s, '[data-keep="day-1"] .mu-line');
  await s.waitForSelector('.mu-fit');
  assert.match(await text(s, '.mu-unsaid'), /Alex and Jo haven’t said yet/);
  await tap(s, '[data-action="mu-fit"]');
  assert.equal(await s.locator('.mu-fit').count(), 0);
  assert.equal((await read(s, fits))[1], false);
  await sync(s);
  const n2 = await phone(h, 2);
  assert.deepEqual(await agreed(n2), await agreed(s), 'the same on Noor’s phone');
  // What did not fit is on another day or in the list, never lost.
  const now = await read(s, () => {
    const x = citySchedule(C.tokyo);
    return [...x.bins.flatMap((b) => b.items), ...x.unplaced].map((p) => p.id);
  });
  for (const [id] of before[1]) assert.ok(now.includes(id), id);
  await done(h);
});

test('on the day: early in town, on the way, and too late to join', async () => {
  const stays = { tokyo: { label: 'Hotel Gracery', lat: 35.6951, lon: 139.7019 } },
    g = japan('2027-07-05T05:00:00Z', lands([0, 1, 2, 3])),
    a = await phone(g, 0, { state: { stays } });
  assert.match(await text(a, '#ge-box .mu-line'), /Together from about/);
  await tap(a, '#ge-box .mu-line');
  await a.waitForSelector('[data-action="mu-meet"]');
  await tap(a, '[data-action="mu-meet"]');
  assert.match(await text(a, '.mu-stone'), /Meet at .* pm.*Hotel Gracery/);
  await sync(a);
  const [b, j] = [await phone(g, 1), await phone(g, 3)];
  assert.match(await text(b, '#ge-box'), /Hotel Gracery/);
  assert.doesNotMatch(await text(j, '#nu'), /Meet at/, 'Jo is in the air then');
  await done(g);
});

test('going home: who shares a ride out, and one early flight does not end the day for all', async () => {
  const told = [
      [0, '17:40', 'KIX'],
      [1, '18:05', 'KIX'],
      [2, '08:30', 'ITM'],
    ].map(([i, leaves_at, leaves_via]) => [i, { leaves_on: LAST, leaves_at, leaves_via }]),
    g = japan('2027-06-20T09:00:00Z', told),
    a = await phone(g, 0),
    line = () => text(a, '[data-keep="day-12"] .mu-line');
  await open(a, 12);
  assert.match(await line(), /Together until about 1(:30)? pm.*You could ride out with Sam/);
  await tap(a, '[data-keep="day-12"] .mu-line');
  await a.waitForSelector('.mu-sheet');
  const rows = await a.$$eval('.mu-row', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.match(rows[0], /Noor flies 8:30 am.*ITM/);
  assert.match(rows[1], /Together until/);
  assert.match(rows[2], /You fly 5:40 pm.*Sam flies 6:05 pm.*KIX.*Ride out together/);
  // Noor's own last morning has nothing left on it; Alex's does.
  const c = await phone(g, 2);
  assert.deepEqual((await plans(c, 'osaka'))[2], []);
  assert.ok((await plans(a, 'osaka'))[2].length);
  await done(g);
});

test('your days: the airport goes with the time, and your phone follows', async () => {
  const g = japan('2027-06-20T09:00:00Z'),
    a = await phone(g, 0);
  await tap(a, '[data-action="trip-tab"][data-id="together"]');
  await tap(a, '.ge-row[data-action="cg-open"]');
  await a.waitForSelector('.cg-sheet');
  assert.equal(await a.locator('.cg-sheet .mu-via').count(), 0, 'no time yet, nothing to ask');
  await a.fill('#cg-fromAt', '15:05');
  await a.dispatchEvent('#cg-fromAt', 'change');
  await a.waitForSelector('.cg-sheet .mu-via');
  await tap(a, '.cg-sheet [data-action="cg-via"][data-id="NRT"]');
  await tap(a, '[data-action="cg-save"]');
  await sync(a);
  assert.deepEqual([g.fake.parties[0].arrives_at, g.fake.parties[0].arrives_via], ['15:05', 'NRT']);
  assert.equal(await read(a, () => feLanding().h.toFixed(2)), '15.08');
  await done(g);
});
