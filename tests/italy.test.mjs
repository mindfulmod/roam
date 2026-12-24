// Italy for two, lived through on two phones: the joins between picking a plan, booking it, being
// there and looking back. The Japan trip for four is in fourfriends.test.mjs.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn, go } from './helpers.mjs';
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
const PLAN = {
  trip: ['rome', 'florence', 'venice'],
  days: { rome: 4, florence: 2, venice: 2 },
  startDate: '2027-05-01',
  people: 2,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function phone(iso, { state = PLAN, fake, id, hash = '#/trip', tz = 'Europe/Rome' } = {}) {
  const page = await openApp(browser, origin, {
    state,
    hash,
    tz,
    ...(fake && { backend: fake, session: id && { ...fake.sessionFor(id), expires_at: LATER } }),
  });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const done = async (...pages) => {
  for (const p of pages) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
const has = (page, sel, re) =>
  page
    .waitForFunction(
      ([s, src]) =>
        new RegExp(src).test((document.querySelector(s)?.innerText || '').replace(/\s+/g, ' ')),
      [sel, re.source],
      { timeout: 15e3 },
    )
    .catch(async () =>
      assert.match(await page.evaluate((s) => document.querySelector(s)?.innerText || '', sel), re),
    );
const days = (page, city) =>
  page.evaluate((id) => citySchedule(C[id]).bins.map((b) => b.items.map((p) => p.id)), city);
const BOOKED = [
  {
    id: 'ttrain0001',
    title: 'Train to Florence',
    kind: 'train',
    day: '2027-05-05',
    at: '11:35',
    imgs: [],
  },
  {
    id: 'tuffizi001',
    title: 'Uffizi Gallery',
    kind: 'sight',
    place: 'florence-uffizi-gallery',
    day: '2027-05-07',
    at: '14:00',
    ref: 'SECRET1',
    imgs: [],
  },
];

test('a first plan holds what people come for, on days its doors are open', async () => {
  const p = await phone('2027-02-01T10:00:00+01:00');
  // Two days in Florence: its three big sights before a market or a starred dinner.
  const florence = (await days(p, 'florence')).flat();
  for (const id of ['uffizi-gallery', 'duomo-and-brunelleschi-dome', 'accademia-gallery'])
    assert.ok(florence.includes(`florence-${id}`), id);
  const all = [];
  for (const c of PLAN.trip) all.push(...(await days(p, c)).flat());
  assert.deepEqual(
    await p.evaluate((ids) => ids.filter((id) => P[id].michelin?.distinction === 'stars'), all),
    [],
    'a starred dinner is only there when you saved it',
  );
  // 2 May 2027 is a Sunday: the Vatican Museums go on another day, whatever the first day is.
  const shut = await p.evaluate(() => {
    const out = [];
    for (let i = 0; i < 7; i++) {
      S.startDate = tpShift('2027-05-01', i);
      const from = tkFirstDay('rome');
      citySchedule(C.rome).bins.forEach((b, n) =>
        b.items.forEach((x) => crShutOn(x, tpShift(from, n)) && out.push(`${S.startDate} ${x.id}`)),
      );
    }
    return out;
  });
  assert.deepEqual(shut, []);
  await done(p);
});

test('a ready week that is already in the trip says so', async () => {
  const p = await phone('2027-02-01T10:00:00+01:00', { hash: '#/country/italy?d=7' });
  await tap(p, '[data-action="cn-use"]');
  await has(p, '.toast', /already in your trip/);
  assert.deepEqual(await p.evaluate(() => S.trip), PLAN.trip);
  await done(p);
});

test('booked by one, known by both: times shared, the place on its ticket’s day', async () => {
  const at = '2027-03-01T10:00:00+01:00',
    t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(at) + Date.now() - t0 }),
    [mia, theo] = ['Mia', 'Theo'].map((n) => fake.member(n));
  fake.befriend(mia, theo);
  const trip = fake.trip('Italy for two', '2027-05-01', '2027-05-10', [mia, theo]),
    state = { ...PLAN, with: trip };
  const m = await phone(at, { state, fake, id: mia }),
    t = await phone(at, { state: { ...state, budget: {} }, fake, id: theo });
  const pull = (page) =>
    page.evaluate(async () => {
      await tsPush();
      await Promise.all([plPull(S.with), tsPullLog(S.with)]);
    });
  await pull(m);
  // No home city on Theo's phone: the price on the cover says what it leaves out.
  await has(t, '.tc-total', /each \+ flights/);
  await m.evaluate(() => dyShare());
  await m.evaluate((list) => {
    tkWrite(list.map((t) => tkClean(t)));
    rerenderTrip();
  }, BOOKED);
  // The Uffizi was planned for the 6th, the ticket is for the 7th: one tap for everyone.
  await tap(m, '[data-action="tk-move"]');
  assert.deepEqual(
    (await days(m, 'florence')).map((d) => d.includes('florence-uffizi-gallery')),
    [false, true],
  );
  await tap(m, '[data-action="tk-pouch"]');
  await has(m, '.tk-tell', /Tell Theo these times/);
  await tap(m, '[data-action="tk-tell"]');
  await m.waitForFunction(() => !document.querySelector('.tk-tell'));
  await pull(m);
  await pull(t);
  const got = await t.evaluate(() => plView(S.with).items.filter((i) => i.kind === 'booking'));
  assert.equal(got.length, 2);
  assert.ok(got.every((i) => i.done));
  assert.doesNotMatch(JSON.stringify(got), /SECRET1/);
  // On the day, Theo's phone knows when to leave for the train.
  await t.clock.setSystemTime(new Date('2027-05-05T08:00:00+02:00'));
  await go(t, '#/');
  await go(t, '#/trip');
  await has(t, '#nu', /Train to Florence 11:35 am · leave by/);
  await done(m, t);
});

test('a member who opens a trip’s invite link finds the trip, not an empty page', async () => {
  const at = '2027-02-01T10:00:00+01:00',
    t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(at) + Date.now() - t0 }),
    [mia, theo] = ['Mia', 'Theo'].map((n) => fake.member(n));
  const trip = fake.trip('Italy for two', '2027-05-01', '2027-05-10', [mia]);
  const m = await phone(at, { state: { ...PLAN, with: trip }, fake, id: mia });
  await tap(m, '[data-id="together"]');
  await tap(m, '[data-action="tg-people"], [data-action="pl-people"]');
  await tap(m, '.modal [data-action="acct-invite"]');
  await m.waitForSelector('.modal input');
  await m.locator('.modal button', { hasText: 'Make the link' }).click();
  await m.waitForFunction(() =>
    [...document.querySelectorAll('.modal input')].some((i) => i.value.includes('#/join/')),
  );
  const link = await m.$$eval(
    '.modal input',
    (l) => l.map((i) => i.value.match(/#\/join\/\S+/)?.[0]).filter(Boolean)[0],
  );
  const t = await phone(at, { state: {}, fake, id: theo, hash: link });
  await tap(t, '[data-action="acct-use-invite"]');
  await tap(t, '[data-action="tg-join"]');
  await t.waitForFunction(() => S.trip.length === 3 && S.with);
  assert.ok(await t.evaluate(() => S.checklist.includes('pl-days')), 'the length is settled');
  await done(m, t);
});

test('home again: names read well, and a guessed hour is never told as time spent', async () => {
  const p = await phone('2027-05-12T19:00:00+02:00', { hash: '#/' });
  const stop = (uid, date, at, out, place) => ({ uid, date, in: at, out, place, photos: [] });
  await p.evaluate(
    (stops) => localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops })),
    [
      stop('a1', '2027-05-02', '09:30', '13:00', 'rome-colosseum-and-roman-forum'),
      stop('a2', '2027-05-02', '15:00', '', 'rome-pantheon'),
      stop('a3', '2027-05-07', '14:00', '', 'florence-uffizi-gallery'),
    ],
  );
  await p.reload();
  await drawn(p);
  await has(p, '#app h1', /Back from Italy/);
  await go(p, '#/story/my-trip');
  await p.waitForSelector('.story-page');
  await has(p, '#app h1', /^Rome and Florence$/);
  assert.equal(await p.locator('.st-stop .st-time .st-bar').count(), 1);
  assert.equal(await p.locator('.st-longest, .st-citybars').count(), 0);
  await done(p);
});
