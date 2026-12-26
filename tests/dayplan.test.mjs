// Browser checks for one shared day (src/dayplan.js): setting a day's stops and times by hand,
// and three phones on one trip opening the same days, stay and bookings against the stand-in
// (tests/fake-backend.mjs). Run `npm run build` first; `npm test` does both.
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

const DAY = '2027-07-12';
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const PLAN = { trip: ['kyoto'], days: { kyoto: 4 }, startDate: '2027-07-10' };
async function phone(state, { fake, id, viewport } = {}) {
  const page = await openApp(browser, origin, {
    ...(fake ? { backend: fake, session: { ...fake.sessionFor(id), expires_at: LATER } } : {}),
    state: { ...PLAN, ...state },
    hash: '#/trip',
    ...(viewport ? { viewport } : {}),
  });
  await page.clock.install({ time: new Date(`${DAY}T09:00:00`) });
  await page.reload();
  await page.waitForSelector('.rd-today .dy-today');
  if (fake) await page.waitForFunction(() => plView(S.with));
  return page;
}
const tap = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`Nothing on the page matches ${s}`);
    el.click();
  }, sel);
const setTime = (page, i, at) =>
  page.evaluate(
    ([n, v]) => {
      const x = document.querySelectorAll('.dy-time')[n];
      x.value = v;
      x.dispatchEvent(new Event('change', { bubbles: true }));
    },
    [i, at],
  );
const pull = (page) =>
  page.evaluate(async () => {
    await tsPush();
    await plPull(S.with);
  });
const days = (page) =>
  page.evaluate(() => citySchedule(C.kyoto).bins.map((b) => b.items.map((p) => p.id)));

test('a day by hand: times, order, moving a place between days, kept after a reload', async () => {
  const page = await phone({}, { viewport: { width: 320, height: 640 } });
  const was = await days(page);
  await tap(page, '.dy-today');
  await page.waitForSelector('.dy-sheet');
  assert.match(await page.innerText('.dy-sheet h2'), /Mon 12 Jul/i);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const over = await page.$$eval('.dy-list li', (l) =>
    l.some((x) => x.scrollWidth > x.clientWidth + 1),
  );
  assert.equal(over, false, 'rows fit 320px');
  // Setting this day leaves the others as they were.
  await setTime(page, 0, '13:00');
  const set = await days(page);
  assert.deepEqual(
    set.map((d) => [...d].sort()),
    was.map((d) => [...d].sort()),
  );
  // 1 pm on the first stop leaves the morning's stops before it.
  assert.equal(set[2].at(-1), was[2][0]);
  // A place from another day moves here.
  const from = was.findIndex((d, i) => i !== 2 && d.length),
    moved = was[from][0];
  await page.selectOption('#dy-add', moved);
  let now = await days(page);
  assert.ok(now[2].includes(moved) && !now[from].includes(moved), 'on one day only');
  // Times put the stops in order.
  await setTime(page, now[2].length - 1, '09:30');
  now = await days(page);
  assert.equal(now[2][0], moved);
  await page.click('.modal .close, .modal [data-action="close"]').catch(() => {});
  await page.reload();
  await page.waitForSelector('#nu');
  assert.deepEqual(await days(page), now, 'kept');
  assert.match(await page.innerText('#nu'), /9:30 am/, 'Next up has the time');
  assert.match(await page.innerText('.rd-today .rd-stop'), /9:30 am/);
  await tap(page, '.dy-today');
  // The sheet comes with the last script, which a reload fetches again.
  await page.waitForSelector('.dy-sheet');
  await tap(page, '[data-action="dy-off"]');
  assert.ok(!(await days(page))[2].includes(moved));
  await page.close();
});

test('later: a longer stay fills new days, broken days are dropped, a cleared place leaves', async () => {
  const page = await phone({
    agreed: { kyoto: { 1: [['nope', '10:00'], 5, ['kyoto-fushimi', '99:99']], x: 1 } },
  });
  const ids = await page.evaluate(() => S.agreed.kyoto[1]);
  assert.ok(ids.every(([, at]) => at === ''));
  await page.evaluate(() => {
    dyFreeze('kyoto');
    S.days.kyoto = 5;
  });
  const d = await days(page);
  assert.equal(d.length, 5);
  assert.equal(new Set(d.flat()).size, d.flat().length, 'nothing twice');
  await page.close();
});

test('with friends: one tap gives everyone the same days; the last change stands and is told', async () => {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(`${DAY}T09:00:00`) + (Date.now() - t0) }),
    alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-20', [alex, sam]);
  const stay = { kyoto: { label: 'Ryokan Yamato', address: 'Gion', lat: 34.99, lon: 135.77 } };
  const a = await phone({ with: trip, stays: stay }, { fake, id: alex }),
    s = await phone({ with: trip, saved: ['kyoto-nishiki'] }, { fake, id: sam });
  assert.notDeepEqual(await days(a), await days(s), 'two phones, two different plans');
  await pull(a);
  await a.evaluate(() => rerenderTrip());
  await tap(a, '[data-action="dy-share"]');
  await pull(a);
  await pull(s);
  assert.deepEqual(await days(s), await days(a), 'the same days');
  assert.equal(await s.evaluate(() => Boolean(S.stays.kyoto)), false, 'the stay was not sent');
  await tap(a, '[data-action="dy-stay"]');
  await pull(a);
  await pull(s);
  assert.equal(await s.evaluate(() => S.stays.kyoto.label), 'Ryokan Yamato');
  // Sam, with no signal, sets a time; it goes out later and Alex hears of it.
  fake.offline.on = true;
  await tap(s, '.dy-today');
  await setTime(s, 0, '15:15');
  assert.match(await s.innerText('.dy-sub'), /Everyone sees this/);
  await s.evaluate(() => closeModal());
  fake.offline.on = false;
  // The queue waits a few seconds after a failure; no need to here.
  await s.evaluate(() => (tsRetryAt = 0));
  await pull(s);
  await pull(a);
  // The toast before it may still be up for a moment.
  await a.waitForFunction(() =>
    [...document.querySelectorAll('.toast')].some((t) =>
      /Sam changed Mon 12 Jul/i.test(t.innerText),
    ),
  );
  assert.deepEqual(await a.evaluate(() => S.agreed), await s.evaluate(() => S.agreed));
  assert.match(await a.innerText('.dy-card'), /Sam changed them/);
  // A longer stay is filled once, by the phone that changed the route.
  await a.evaluate(() => {
    S.days.kyoto = 5;
    persist();
    plPhoneChanged();
  });
  await pull(a);
  await pull(s);
  assert.equal((await days(s)).length, 5);
  assert.deepEqual(await days(s), await days(a));
  assert.deepEqual([...a.errors, ...s.errors], []);
  await a.context().close();
  await s.context().close();
});

test('bookings: a time, who is coming, and Next up only for them', async () => {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(`${DAY}T09:00:00`) + (Date.now() - t0) }),
    alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-20', [alex, sam]);
  const a = await phone({ with: trip }, { fake, id: alex }),
    s = await phone({ with: trip }, { fake, id: sam });
  await a.evaluate((day) => {
    plQueue(S.with, [
      {
        k: 'p:add',
        row: {
          id: tsUuid(),
          kind: 'booking',
          title: 'Tea ceremony',
          booking_type: 'ticket',
          starts_on: day,
          starts_at: '10:30',
          who: [plMe()],
        },
      },
    ]);
  }, DAY);
  await pull(a);
  await pull(s);
  for (const p of [a, s]) await p.evaluate(() => nuRefresh());
  assert.match(await a.innerText('#nu'), /Tea ceremony/);
  assert.doesNotMatch(await s.innerText('#nu'), /Tea ceremony/, 'Sam is not going');
  await s.evaluate(() => (location.hash = `#/plan/${S.with}`));
  await s.waitForSelector('.pl-booking');
  assert.match(await s.innerText('.pl-booking'), /12 Jul 10:30 am/);
  await tap(s, '[data-action="dy-in"]');
  await s.waitForFunction(() => /All coming/.test(document.body.innerText));
  await tap(s, '[data-action="dy-ticket"]');
  assert.equal(await s.inputValue('#tk-title'), 'Tea ceremony');
  assert.equal(await s.inputValue('#tk-at'), '10:30');
  assert.deepEqual([...a.errors, ...s.errors], []);
  await a.context().close();
  await s.context().close();
});
