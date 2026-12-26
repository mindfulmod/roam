// Plans change (src/changed.js, src/changecard.js, src/changesheet.js, docs/changing-a-trip.md): four
// friends move Japan by a month, make it shorter, swap a city, lose a friend, wait and call it off, on
// one phone and on several. Nothing may stay "booked" on a day that is gone, and all of it can be taken
// back. Run `npm run build` first; `npm test` does both.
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
const LATER = Math.floor(Date.parse('2031-01-01') / 1000),
  NOW = '2027-06-20T10:00:00Z',
  JAPAN = {
    trip: ['tokyo', 'kyoto', 'osaka'],
    days: { tokyo: 4, kyoto: 4, osaka: 3 },
    startDate: '2027-07-10',
    people: 4,
    budget: { origin: 'toronto', currency: 'CAD' },
    saved: ['kyoto-fushimi'],
  };
const ticket = (id, kind, title, day, at, place = '') => ({
  id: `t${id}aaaaaa`,
  kind,
  title,
  day,
  at,
  place,
  ref: '',
  imgs: [],
});
const TICKETS = [
  ticket('out', 'flight', 'Toronto to Tokyo', '2027-07-09', '13:25'),
  ticket('hotel', 'stay', 'Hotel Gracery', '2027-07-10', '15:00'),
  ticket('lab', 'sight', 'teamLab Planets', '2027-07-12', '13:00', 'tokyo-teamlab'),
  ticket('train', 'train', 'Train to Kyoto', '2027-07-14', '10:00'),
  ticket('ryokan', 'stay', 'Ryokan Yamato', '2027-07-14', '15:00'),
  ticket('home', 'flight', 'Osaka to Toronto', '2027-07-22', '17:00'),
];
const read = (page, f, x) => page.evaluate(f, x);
const text = (page, sel) =>
  read(
    page,
    (s) => (document.querySelector(s)?.innerText || '').replace(/[\s\u00a0]+/g, ' ').trim(),
    sel,
  );
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached', timeout: 8000 });
  await read(page, (s) => document.querySelector(s).click(), sel);
  await page.waitForTimeout(150);
};
// Open the sheet, go to one of its ways, tap through it.
async function change(page, view, ...sels) {
  await tap(page, '[data-action="chg-open"][data-id="menu"]');
  await tap(page, `[data-action="chg-go"][data-id="${view}"]`);
  for (const s of sels) await tap(page, s);
}
const month = (page) =>
  change(
    page,
    'move',
    '[data-action="chg-date"][data-id="2027-08-10"]',
    '[data-action="chg-move"]',
  );
// "Hotel Gracery 2027-07-10 > 2027-08-10"
const loose = (page) => read(page, () => chList().map((b) => `${b.title} ${b.day} > ${b.want}`));
const back = (page) => tap(page, '.toast button');

async function solo({ state = {}, now = NOW, tickets = TICKETS } = {}) {
  const page = await openApp(browser, origin, {
    state: { ...JAPAN, ...state },
    hash: '#/trip',
    tz: 'UTC',
    viewport: PHONE,
  });
  await read(page, (t) => localStorage.setItem('tr-tickets', JSON.stringify(t)), tickets);
  await page.clock.install({ time: new Date(now) });
  await page.reload();
  await drawn(page);
  return page;
}
const over = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('moved a month: every booking says its new day, and Undo puts it all back', async () => {
  const page = await solo({ state: { checklist: ['pl-days'] } });
  await change(page, 'move', '[data-action="chg-date"][data-id="2027-08-10"]');
  const diff = await text(page, '.chg-diff');
  assert.match(diff, /You miss .*Gion Matsuri/);
  assert.match(diff, /6 bookings to change/);
  await tap(page, '[data-action="chg-move"]');
  assert.deepEqual(await loose(page), [
    'Toronto to Tokyo 2027-07-09 > 2027-08-09',
    'Osaka to Toronto 2027-07-22 > 2027-08-22',
    'Hotel Gracery 2027-07-10 > 2027-08-10',
    'Ryokan Yamato 2027-07-14 > 2027-08-14',
    'Train to Kyoto 2027-07-14 > 2027-08-14',
    'teamLab Planets 2027-07-12 > 2027-08-12',
  ]);
  assert.match(await text(page, '.toast'), /You moved the trip to 10 Aug\. 6 bookings to change\./);
  assert.match(
    await text(page, '#app'),
    /2 bookings to change/,
    'the Book step does not say booked',
  );
  await back(page);
  assert.deepEqual(await loose(page), []);
  assert.equal(await read(page, () => S.startDate), '2027-07-10');
  await over(page);
});

test('a booking is changed, cancelled or left, and each tap can be taken back', async () => {
  const page = await solo();
  await month(page);
  const day = (id) => read(page, (i) => tkList().find((t) => t.id === i)?.day, `t${id}aaaaaa`);
  await tap(page, '[data-action="chg-did"][data-id="thotelaaaaaa"]');
  assert.equal(await day('hotel'), '2027-08-10');
  await tap(page, '[data-action="chg-drop"][data-id="tlabaaaaaa"]');
  assert.equal(await day('lab'), undefined);
  assert.equal((await loose(page)).length, 4);
  await back(page);
  assert.equal(await day('lab'), '2027-07-12');
  assert.equal((await loose(page)).length, 5);
  await tap(page, '[data-action="chg-keep"][data-id="ttrainaaaaaa"]');
  assert.equal(await day('train'), '2027-07-14');
  // It is all still there after a reload, and the date can still be taken back from the sheet.
  await page.reload();
  await drawn(page);
  assert.equal((await loose(page)).length, 4);
  await tap(page, '[data-action="chg-open"][data-id="menu"]');
  await tap(page, '[data-action="chg-undo"][data-n="0"]');
  assert.equal(await read(page, () => S.startDate), '2027-07-10');
  assert.deepEqual(await loose(page), ['Hotel Gracery 2027-08-10 > 2027-07-10']);
  await over(page);
});

test('two weeks to nine days: the flight home, the nights and the trains', async () => {
  const page = await solo();
  await change(page, 'days', ...Array(4).fill('[data-action="chg-all"][data-dir="-1"]'));
  assert.match(await text(page, '.chg-total'), /9 days/);
  await tap(page, '[data-action="chg-days"]');
  const list = await loose(page);
  assert.ok(list.includes('Osaka to Toronto 2027-07-22 > 2027-07-18'), list.join('; '));
  assert.ok(!list.some((x) => x.startsWith('Toronto to Tokyo')), 'the flight out still fits');
  assert.match(await text(page, '.chg-card'), /4 nights now 3/);
  assert.equal(await read(page, () => chBack().length), 1, 'four taps are one change');
  await back(page);
  assert.deepEqual(await read(page, () => S.trip.map((id) => S.days[id])), [4, 4, 3]);
  await over(page);
});

test('a city swapped: what was booked there can only be cancelled', async () => {
  const page = await solo();
  await change(page, 'swap', '[data-action="chg-out"][data-id="kyoto"]');
  await tap(page, '[data-action="chg-in"][data-id="nara"]');
  assert.deepEqual(await read(page, () => [S.trip, S.days.nara, S.startDate]), [
    ['tokyo', 'nara', 'osaka'],
    4,
    '2027-07-10',
  ]);
  assert.deepEqual(await loose(page), [
    'Ryokan Yamato 2027-07-14 > ',
    'Train to Kyoto 2027-07-14 > ',
  ]);
  assert.match(await text(page, '.chg-card'), /Kyoto is out/);
  assert.match(await text(page, '.toast'), /Your Kyoto places stay saved/);
  await over(page);
});

test('one fewer: the price each, and Undo', async () => {
  const page = await solo();
  await change(page, 'who');
  assert.match(await text(page, '.chg-sheet'), /3 going .*They are booked for 4/);
  await tap(page, '[data-action="chg-people"]');
  assert.equal(await read(page, () => S.people), 3);
  await back(page);
  assert.equal(await read(page, () => S.people), 4);
  await over(page);
});

test('on hold or called off, nothing counts down, and it can be picked up again', async () => {
  const page = await solo();
  await change(page, 'off', '[data-action="chg-stop"]');
  assert.deepEqual(await read(page, () => [S.hold, S.startDate, rdDates()]), [
    'off:2027-07-10',
    '',
    null,
  ]);
  const said = await text(page, '#app');
  assert.match(said, /Called off/);
  assert.match(said, /Still booked/);
  assert.doesNotMatch(said, /Book ahead|days to go/);
  await read(page, () => (location.hash = '#/'));
  await page.waitForTimeout(300);
  assert.doesNotMatch(await text(page, '#app'), /days to go|in 20 days/i);
  await read(page, () => (location.hash = '#/trip'));
  await tap(page, '[data-action="chg-open"][data-id="again"]');
  await tap(page, '[data-action="chg-move"]');
  assert.deepEqual(await read(page, () => [S.hold, S.startDate]), ['', '2027-07-10']);
  assert.deepEqual(await loose(page), [], 'the same day again: every booking fits again');
  await over(page);
});

test('a step ticked by hand asks again once the dates move', async () => {
  const page = await solo({ tickets: [], state: { checklist: ['rd-flights', 'rd-stays'] } });
  await month(page);
  assert.deepEqual(await read(page, () => chList().map((b) => b.key)), ['rd-flights', 'rd-stays']);
  await tap(page, '[data-action="chg-drop"][data-id="rd-flights"]');
  assert.deepEqual(await read(page, () => S.checklist), ['rd-stays']);
  await over(page);
});

test('a first plan made in the same visit can change at once', async () => {
  const page = await openApp(browser, origin, { hash: '#/trip', tz: 'UTC', viewport: PHONE });
  await page.clock.install({ time: new Date(NOW) });
  await read(page, () => {
    Object.assign(S, { trip: ['tokyo'], days: { tokyo: 4 }, startDate: '2027-07-10' });
    persist();
    route();
  });
  await month(page);
  assert.equal(await read(page, () => S.startDate), '2027-08-10');
  await back(page);
  assert.equal(await read(page, () => S.startDate), '2027-07-10');
  await over(page);
});

test('during the trip only what is ahead can change', async () => {
  const page = await solo({ now: '2027-07-13T09:00:00Z' });
  await tap(page, '[data-action="chg-open"][data-id="menu"]').catch(async () => {
    await read(page, () => withTap(() => chView('menu')));
    await page.waitForTimeout(200);
  });
  assert.doesNotMatch(await text(page, '.chg-sheet'), /Move the dates|on hold|Call it off/);
  assert.match(await text(page, '.chg-sheet'), /Shorter or longer/);
  await tap(page, '[data-action="chg-go"][data-id="swap"]');
  assert.doesNotMatch(await text(page, '.chg-picks'), /Tokyo/);
  await over(page);
});

// ---------------------------------------------------------------- with friends
const NAMES = ['Alex', 'Sam', 'Noor', 'Jo'];
function group({ parties = [] } = {}) {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(NOW) + (Date.now() - t0) }),
    ids = NAMES.map((n) => fake.member(n));
  for (const id of ids.slice(1)) fake.befriend(ids[0], id);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-22', ids);
  for (const [i, row] of parties)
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
  return { fake, ids, trip, open: [] };
}
async function phone(g, who) {
  const page = await openApp(browser, origin, {
    backend: g.fake,
    session: { ...g.fake.sessionFor(g.ids[who]), expires_at: LATER },
    state: { ...JAPAN, with: g.trip },
    hash: '#/trip',
    tz: 'UTC',
    viewport: PHONE,
  });
  await page.clock.install({ time: new Date(NOW) });
  await page.reload();
  g.open.push(page);
  await sync(page);
  return page;
}
async function sync(page) {
  await drawn(page);
  await read(page, async () => {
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
const book = (page, it) =>
  read(
    page,
    (x) =>
      plQueue(S.with, [{ k: 'p:add', row: { id: tsUuid(), kind: 'booking', done: true, ...x } }]),
    it,
  );
const shut = async (g) => {
  for (const p of g.open) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};

test('with friends: a move reaches everyone, and one of you changes a booking for all', async () => {
  const g = group({ parties: [[2, { arrives_on: '2027-07-12', arrives_at: '15:00' }]] }),
    [a, n] = await Promise.all([phone(g, 0), phone(g, 2)]);
  await book(a, {
    title: 'Hotel Gracery',
    booking_type: 'stay',
    city_id: 'tokyo',
    starts_on: '2027-07-10',
    ends_on: '2027-07-14',
  });
  await sync(a);
  await month(a);
  await sync(a);
  await sync(n);
  assert.match(await text(a, '.tc-copy .eyebrow'), /10 to \d+ Aug/, 'the cover says the new days at once');
  assert.deepEqual(await loose(a), ['Hotel Gracery 2027-07-10 > 2027-08-10']);
  assert.deepEqual(await loose(n), [
    'Hotel Gracery 2027-07-10 > 2027-08-10',
    'The day you join 2027-07-12 > 2027-08-12',
  ]);
  assert.match(await text(n, '.chg-news'), /Alex moved the trip to 10 Aug\./);
  assert.equal(await read(n, () => chBack().length), 0, 'not theirs to take back by accident');
  assert.equal(g.fake.trips.get(g.trip).starts_on, '2027-08-10');
  assert.match(await read(a, () => cgHtml(plView(S.with))), /was .*12.*, before the move/);
  // Noor moves their own day, and says the hotel is changed.
  await tap(n, '[data-action="chg-did"][data-id="in"]');
  await tap(n, `[data-action="chg-did"][data-id="${await read(n, () => chList()[0].key)}"]`);
  await sync(n);
  await sync(a);
  assert.deepEqual([await loose(n), await loose(a)], [[], []]);
  assert.equal(await read(n, () => cgMine().from), '2027-08-12');
  assert.deepEqual(await read(a, () => plView(S.with).items.map((i) => [i.from, i.to, i.done])), [
    ['2027-08-10', '2027-08-14', true],
  ]);
  await tap(n, '[data-action="chg-read"]');
  assert.equal(await text(n, '.chg-news'), '');
  await shut(g);
});

test('with friends: on hold for all, and anyone picks it up again', async () => {
  const g = group(),
    [a, s] = await Promise.all([phone(g, 0), phone(g, 1)]);
  await change(a, 'hold', '[data-action="chg-stop"]');
  await sync(a);
  await sync(s);
  assert.deepEqual(await read(s, () => [S.hold, S.startDate, rdDates()]), [
    'hold:2027-07-10',
    '',
    null,
  ]);
  assert.match(await text(s, '#app'), /On hold .*Alex put the trip on hold\./);
  await tap(s, '[data-action="chg-open"][data-id="again"]');
  await tap(s, '[data-action="chg-date"][data-id="2028-07-10"]');
  await tap(s, '[data-action="chg-move"]');
  await sync(s);
  await sync(a);
  assert.deepEqual(await read(a, () => [S.hold, S.startDate]), ['', '2028-07-10']);
  assert.match(await text(a, '.chg-news'), /Sam picked the trip up again/);
  assert.equal(g.fake.trips.get(g.trip).starts_on, '2028-07-10');
  await shut(g);
});

test('with friends: one drops out, the costs are split again and everyone is told', async () => {
  const g = group(),
    [a, s] = await Promise.all([phone(g, 0), phone(g, 1)]);
  await book(a, {
    title: 'Ryokan Yamato',
    booking_type: 'stay',
    city_id: 'kyoto',
    starts_on: '2027-07-14',
    ends_on: '2027-07-19',
    amount: 1200,
    currency: 'CAD',
    per_person: false,
  });
  await sync(a);
  await change(a, 'who', `[data-action="chg-who"][data-id="${g.ids[1]}"]`);
  assert.match(await text(a, '.chg-diff'), /400.* each, was .*300/);
  await tap(a, '[data-action="chg-without"]');
  await sync(a);
  assert.equal(await read(a, () => plView(S.with).items[0].who.length), 3);
  await back(a);
  await sync(a);
  // Sam leaves by their own hand. Their own plan stays, called off.
  await sync(s);
  await change(s, 'who', '[data-action="chg-leave"]', '[data-action="tg-leave-go"]');
  await s.waitForFunction(() => !S.with);
  await drawn(s);
  assert.deepEqual(await read(s, () => [S.trip.length, S.hold]), [3, 'off:2027-07-10']);
  assert.match(await text(s, '#app'), /Called off/);
  await sync(a);
  assert.equal(await read(a, () => S.people), 3);
  assert.match(await text(a, '.chg-news'), /Sam left the trip\. Check the numbers on 1 booking\./);
  await shut(g);
});
