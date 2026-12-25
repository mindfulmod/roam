// The Japan trip lived through a second time: where the newer parts meet each other. What one friend
// books, or moves, has to be true on the others' phones too.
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
const AT = (iso) => new Date(`${iso}:00+09:00`);
const STAYS = {
  tokyo: { label: 'Hotel Gracery', lat: 35.6951, lon: 139.7016 },
  kyoto: { label: 'Ryokan Yamato', lat: 35.0037, lon: 135.7788 },
  osaka: { label: 'Cross Hotel', lat: 34.6702, lon: 135.501 },
};
const PLAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 4, osaka: 3 },
  startDate: '2027-07-10',
  stays: STAYS,
  // The days the group agreed on, by city and day in that city.
  agreed: {
    tokyo: {
      1: [['tokyo-sensoji', '']],
      2: [
        ['tokyo-meiji', ''],
        ['tokyo-shibuya', ''],
      ],
      3: [
        ['tokyo-tsukiji', ''],
        ['tokyo-teamlab', '13:00'],
      ],
      4: [['tokyo-museum', '']],
    },
  },
  saved: ['tokyo-sensoji', 'tokyo-meiji', 'tokyo-shibuya', 'tokyo-tsukiji', 'tokyo-teamlab'],
};
const backendAt = (iso) => {
  const t0 = Date.now();
  return fakeBackend({ at: () => +AT(iso) + (Date.now() - t0) });
};
async function phone(fake, id, iso, { state, hash = '#/' } = {}) {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: id && { ...fake.sessionFor(id), expires_at: LATER },
    state,
    hash,
    tz: 'Asia/Tokyo',
  });
  await page.clock.install({ time: AT(iso) });
  await page.reload();
  await drawn(page);
  return page;
}
const pull = (page) =>
  page.evaluate(async () => {
    await tsPush();
    await Promise.all([tsPullTrips(), plPull(S.with), tsPullLog(S.with)]);
    geRefresh();
  });
const open = async (page, iso, hash) => {
  await page.clock.setSystemTime(AT(iso));
  await page.evaluate((h) => (location.hash = h), hash);
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
};
const text = (page, sel) =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ')).join(' | '),
    sel,
  );
const done = async (...pages) => {
  for (const p of pages) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};
function two(iso) {
  const fake = backendAt(iso),
    [alex, sam] = ['Alex', 'Sam'].map((n) => fake.member(n));
  fake.befriend(alex, sam);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-22', [alex, sam]);
  return { fake, alex, sam, trip, state: { ...PLAN, with: trip } };
}
// Bookings of the group, ticked as booked, added on this phone.
const book = (page, rows) =>
  page.evaluate(async (list) => {
    await loadMore();
    if (!plView(S.with)) await plPull(S.with);
    for (const r of list) {
      const id = tsUuid();
      plQueue(S.with, [
        { k: 'p:add', row: { id, kind: 'booking', ...r } },
        { k: 'p:edit', item: id, patch: { done: true } },
      ]);
    }
    await tsPush();
  }, rows);

test('what a friend booked is booked on your phone too, at its hour', async () => {
  const t = two('2027-06-20T10:00'),
    a = await phone(t.fake, t.alex, '2027-06-20T10:00', { state: t.state, hash: '#/trip' }),
    s = await phone(t.fake, t.sam, '2027-06-20T10:00', { state: t.state, hash: '#/trip' });
  await pull(s);
  assert.deepEqual(await s.evaluate(() => [tkFlights(), tkRides().held]), ['', 0]);
  await book(a, [
    { title: 'Flight AC 1', booking_type: 'flight', starts_on: '2027-07-10', starts_at: '13:15' },
    { title: 'Flight AC 2', booking_type: 'flight', starts_on: '2027-07-22', starts_at: '17:30' },
    {
      title: 'teamLab Planets',
      booking_type: 'ticket',
      city_id: 'tokyo',
      starts_on: '2027-07-12',
      starts_at: '13:00',
    },
    { title: 'Nozomi', booking_type: 'train', starts_on: '2027-07-14', starts_at: '11:03' },
  ]);
  await pull(s);
  assert.deepEqual(
    await s.evaluate(() => [
      tkFlights(),
      tkRides().held,
      tkToBook([P['tokyo-teamlab'], P['tokyo-shibuya']]).map((p) => p.id),
    ]),
    ['both', 1, ['tokyo-shibuya']],
  );
  // The folded days say when, without opening them.
  await open(s, '2027-06-20T10:00', '#/trip');
  assert.match(await text(s, '.daycard'), /1:00 pm teamLab Planets/);
  assert.match(await text(s, '.transferday'), /Nozomi · 11:03 am/);
  // On the day: 1 pm is on the stop, the morning stop leads, and nobody is told to come at opening.
  await open(s, '2027-07-12T08:30', '#/trip');
  assert.match(await text(s, '.rd-stops'), /Tsukiji.*1:00 pm teamLab/);
  assert.doesNotMatch(await text(s, '.rd-today'), /Beat the crowds: teamLab/);
  await done(a, s);
});

test('the plan moves: the trip, its log and its story move with it, until it begins', async () => {
  const t = two('2027-06-20T10:00'),
    a = await phone(t.fake, t.alex, '2027-06-20T10:00', { state: t.state, hash: '#/trip' });
  const move = (starts) =>
    a.evaluate(async (d) => {
      await loadMore();
      await plPull(S.with);
      plQueue(S.with, [
        { k: 'p:route', cities: S.trip.map((city) => ({ city, days: S.days[city] })), starts: d },
      ]);
      await tsPush();
    }, starts);
  const dates = () => {
    const x = t.fake.trips.get(t.trip);
    return [x.starts_on, x.ends_on];
  };
  await move('2027-07-11');
  assert.deepEqual(dates(), ['2027-07-11', '2027-07-23']);
  assert.equal(await a.evaluate(() => tsTrip(S.with).starts), '2027-07-11');
  // Under way, its first day is a fact.
  await a.clock.setSystemTime(AT('2027-07-13T10:00'));
  await move('2027-07-15');
  assert.deepEqual(dates(), ['2027-07-11', '2027-07-23']);
  await done(a);
});

test('Gion Matsuri: on its own days in the plan, the evening before, and on the day', async () => {
  const t = two('2027-07-01T10:00'),
    s = await phone(t.fake, t.sam, '2027-07-01T10:00', { state: t.state, hash: '#/trip' });
  await pull(s);
  await open(s, '2027-07-01T10:00', '#/trip');
  const cards = await s.evaluate(() =>
    [...document.querySelectorAll('.daycard')]
      .filter((c) => /Gion Matsuri/.test(c.innerText))
      .map((c) => c.innerText.match(/\d+ Jul/)[0]),
  );
  assert.deepEqual(cards, ['14 Jul', '15 Jul', '16 Jul', '17 Jul']);
  await open(s, '2027-07-16T18:30', '#/trip');
  assert.match(await text(s, '.rd-today'), /Tomorrow: Gion Matsuri float parade From 9 am/);
  await open(s, '2027-07-17T07:40', '#/trip');
  assert.match(await text(s, '.rd-today'), /Gion Matsuri float parade From 9 am/);
  await done(s);
});

test('the log: today’s plan first, one clock, and home again nobody asks where you are', async () => {
  const t = two('2027-07-11T10:00'),
    s = await phone(t.fake, t.sam, '2027-07-11T15:05', { state: t.state, hash: '#/trip' }),
    log = `#/log?trip=${t.trip}`;
  await pull(s);
  await open(s, '2027-07-11T15:05', log);
  await s.evaluate(() => document.querySelector('[data-action="tl-else"]').click());
  await s.waitForSelector('[data-action="tl-choose"]');
  assert.deepEqual(
    await s.$$eval('[data-action="tl-choose"]', (l) => l.slice(0, 2).map((b) => b.dataset.id)),
    ['tokyo-meiji', 'tokyo-shibuya'],
  );
  await s.evaluate(() => document.querySelector('[data-action="tl-choose"]').click());
  await s.waitForFunction(() => /3:05 pm/.test(document.querySelector('.tl-list')?.innerText));
  await s.evaluate(() => tsPush());
  await open(s, '2027-07-24T10:00', log);
  assert.match(await text(s, '#tl-panel'), /Home again/);
  assert.equal(await s.locator('[data-action="tl-here"]').filter({ visible: true }).count(), 0);
  // The plan of a trip that is over is for looking back: its planning tools step aside.
  await open(s, '2027-07-24T10:00', '#/trip');
  assert.match(await text(s, '.tp-next'), /This trip is over/);
  for (const sel of ['.stepper', '.rc-place.add', '.season-warning', '.dy-open', '.selectcities'])
    assert.equal(await s.locator(sel).filter({ visible: true }).count(), 0, sel);
  await done(s);
});

test('asking three friends in a row keeps your own face, and a flight with one digit is read', async () => {
  const t = two('2027-02-01T10:00'),
    a = await phone(t.fake, t.alex, '2027-02-01T10:00', { state: t.state, hash: '#/trip' });
  await pull(a);
  const face = () => text(a, '.topactions, header');
  const before = await face();
  await a.evaluate(() => acctInviteSheet(S.with));
  for (const n of ['Noor', 'Kim']) {
    await a.waitForSelector('.modal input:not([readonly])');
    await a.fill('.modal input:not([readonly])', n);
    await a.locator('.modal button', { hasText: 'Make the link' }).click();
    await a.waitForSelector('.modal [data-action="acct-invite"]');
    await a.evaluate(() => document.querySelector('.modal [data-action="acct-invite"]').click());
  }
  assert.equal(await face(), before);
  await a.evaluate(() => keepsakeLoad());
  await a.waitForFunction(() => tapDone);
  const read = await a.evaluate(() =>
    cfRead('Air Canada flight AC 1 Toronto YYZ to Tokyo HND 10 Jul 2027 Departs 13:15', cfCtx()).map((x) =>
      [x.title, x.day, x.at].join(' '),
    ),
  );
  assert.match(read[0], /AC ?1\b.* 2027-07-10 13:15/);
  await done(a);
});
