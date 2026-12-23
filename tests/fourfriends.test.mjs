// The Japan trip lived through by friends, from the invite to the story: the joins between
// features that each work alone. Four pretend travellers against the stand-in
// (tests/fake-backend.mjs), their phones on Tokyo time.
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
async function phone(fake, id, iso, { state, hash = '#/', viewport } = {}) {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: id && { ...fake.sessionFor(id), expires_at: LATER },
    state,
    hash,
    viewport,
    tz: 'Asia/Tokyo',
  });
  await page.clock.install({ time: AT(iso) });
  await page.reload();
  await drawn(page);
  return page;
}
// The same phone, later on the trip.
async function later(page, iso) {
  await page.clock.setSystemTime(AT(iso));
  await page.reload();
  await page.waitForSelector('#nu');
}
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
const pull = (page) =>
  page.evaluate(async () => {
    await tsPush();
    await Promise.all([plPull(S.with), tsPullLog(S.with)]);
    geRefresh();
  });
const done = async (...pages) => {
  for (const p of pages) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};
// Four on the trip, its plan on Alex's phone, the bookings each of them added.
function four(iso) {
  const fake = backendAt(iso),
    [alex, sam, noor, kim] = ['Alex', 'Sam', 'Noor', 'Kim'].map((n) => fake.member(n));
  for (const f of [sam, noor, kim]) fake.befriend(alex, f);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-22', [alex, sam, noor, kim]);
  return { fake, alex, sam, noor, kim, trip, state: { ...PLAN, with: trip } };
}
const book = (page, row) =>
  page.evaluate(async (r) => {
    await loadMore();
    if (!plView(S.with)) await plPull(S.with);
    plQueue(S.with, [{ k: 'p:add', row: { id: tsUuid(), kind: 'booking', ...r } }]);
  }, row);

test('the run-up: friends are asked from the plan, and the one who joins has it on their phone', async () => {
  const fake = backendAt('2027-02-01T10:00'),
    alex = fake.member('Alex');
  const a = await phone(fake, alex, '2027-02-01T10:00', { state: PLAN, hash: '#/trip' });
  // From the plan itself: a trip with friends, then straight to asking them.
  await tap(a, '.pl-card');
  await tap(a, '.tg-start [type="submit"]');
  await tap(a, '.modal [data-action="acct-invite"]');
  await a.waitForSelector('.modal input');
  await a.fill('.modal input', 'Sam');
  await a.locator('.modal button', { hasText: 'Make the link' }).click();
  await a.waitForFunction(() =>
    [...document.querySelectorAll('.modal input')].some((i) => i.value.includes('#/join/')),
  );
  const link = await a.$$eval(
    '.modal input',
    (l) => l.map((i) => i.value.match(/#\/join\/\S+/)?.[0]).filter(Boolean)[0],
  );
  // Months before, the log asks nobody where they are.
  const trip = [...fake.trips.keys()][0];
  await go(a, `#/log?trip=${trip}`);
  await a.waitForSelector('#app h1, #app h2');
  assert.equal(await a.locator('[data-action="tl-here"]').filter({ visible: true }).count(), 0);

  const s = await phone(fake, null, '2027-02-01T10:00', { hash: link });
  await s.fill('#acct-name', 'Sam');
  await s.selectOption('#acct-born-y', '1993');
  await s.fill('#acct-email', 'sam@example.test');
  await s.click('[data-acct-form="email"] [type="submit"]');
  await s.waitForSelector('#acct-code');
  await s.fill('#acct-code', fake.codes.get('sam@example.test'));
  await tap(s, '[data-action="tg-join"]');
  // The plan is on Sam's phone too, so the days of the trip will work there.
  await s.waitForFunction(() => S.trip.length === 3 && S.startDate === '2027-07-10' && S.with);
  // Joining ends by opening the plan. Let it, or it opens while the plan is cleared below, and the
  // same address set again further down draws nothing until the next look, 30 s on.
  await s.waitForFunction(
    () => location.hash.startsWith('#/trip') && document.querySelector('#pl-body'),
  );
  // Cleared on purpose, it stays cleared until they ask for it.
  await s.evaluate(async () => {
    const [trip, was] = [S.with, { ...S }];
    Object.assign(S, { trip: [], with: '' });
    await plPull(trip);
    if (S.trip.length) throw new Error('the plan came back by itself');
    Object.assign(S, was);
  });
  // An idea of Alex's goes onto a day from the Together tab.
  await a.evaluate(() => plSuggest(S.with, 'kyoto-fushimi'));
  await a.evaluate(() => tsPush());
  await pull(s);
  await s.evaluate(() => {
    location.hash = `#/plan/${S.with}`;
  });
  await tap(s, '[data-action="dy-idea"]');
  await tap(s, '[data-action="dy-put"][data-n="2"]');
  await s.waitForFunction(() => S.agreed.kyoto?.[2]?.some(([id]) => id === 'kyoto-fushimi'));
  await done(a, s);
});

test('a slow answer never takes back what a friend just added', async () => {
  const { fake, alex, sam, state } = four('2027-02-01T10:00');
  const a = await phone(fake, alex, '2027-02-01T10:00', { state, hash: '#/trip' }),
    s = await phone(fake, sam, '2027-02-01T10:00', { state, hash: '#/trip' });
  await pull(s);
  await a.evaluate(() => plSuggest(S.with, 'kyoto-kiyomizu'));
  await a.evaluate(() => tsPush());
  // Sam's phone asks for the plan and the log, and both answers get stuck on the way.
  await s.evaluate(() => {
    const real = window.fetch,
      gate = new Promise((ok) => (window.free = ok));
    let held = 0;
    window.fetch = async (...q) => {
      const answer = await real(...q);
      if (/rpc\/trip_(plan|log)/.test(q[0].url || q[0]) && ++held <= 2) await gate;
      return answer;
    };
    window.slow = Promise.all([plPull(S.with), tsPullLog(S.with)]);
  });
  await s.waitForTimeout(400);
  await a.evaluate(() => plSuggest(S.with, 'kyoto-fushimi'));
  await a.evaluate(() => tsPush());
  await pull(s);
  const idea = () => s.evaluate(() => Boolean(plIdeaOf(S.with, 'kyoto-fushimi')));
  assert.ok(await idea(), 'the idea arrives');
  await s.evaluate(() => (window.free(), window.slow));
  assert.ok(await idea(), 'and stays when the older answer lands');
  await done(a, s);
});

test('the trip days: what is next, when to leave and what to bring, for the group’s own bookings', async () => {
  const { fake, alex, state } = four('2027-07-10T18:00');
  const a = await phone(fake, alex, '2027-07-10T18:00', { state, hash: '#/trip' });
  // Landed: the stay comes before the sights.
  await has(a, '#nu', /Hotel Gracery Drop your bags/);
  await book(a, {
    title: 'teamLab Planets',
    booking_type: 'ticket',
    starts_on: '2027-07-12',
    starts_at: '13:00',
  });
  await book(a, {
    title: 'Nozomi to Kyoto',
    booking_type: 'train',
    starts_on: '2027-07-14',
    starts_at: '11:00',
  });
  await book(a, {
    title: 'Flight home',
    booking_type: 'flight',
    starts_on: '2027-07-22',
    starts_at: '17:00',
  });
  // Breakfast first, the 1 pm ticket named beside it and asked for before leaving the stay.
  await later(a, '2027-07-12T08:00');
  await has(a, '#nu', /Tsukiji.*then 1 pm teamLab/);
  await has(a, '#nu .br', /Ticket, teamLab Planets/);
  await later(a, '2027-07-12T12:30');
  await has(a, '#nu', /teamLab Planets 1 pm · go now, there about 1:15 pm/);
  // Its time long past, and breakfast with it.
  await later(a, '2027-07-12T15:30');
  assert.doesNotMatch(await a.innerText('#nu'), /Tsukiji|teamLab/);
  await later(a, '2027-07-12T21:00');
  await has(a, '#nu', /Tokyo National Museum Tomorrow/);
  // The train's own name, with when to leave; then the new stay.
  await later(a, '2027-07-14T08:00');
  await has(a, '#nu', /Nozomi to Kyoto 11 am · leave by 10:15 am/);
  await later(a, '2027-07-14T14:30');
  await has(a, '#nu', /Ryokan Yamato Drop your bags/);
  await later(a, '2027-07-22T10:00');
  await has(a, '#nu', /Your flight home 5 pm · leave by/);
  // On a trip day the Trip tab is always Today.
  assert.equal(await a.getAttribute('.nav a[data-nav="trip"]', 'href'), '#/trip');
  await done(a);
});

test('apart for the morning, set the night before, then back together', async () => {
  const { fake, alex, noor, state } = four('2027-07-11T21:00');
  const a = await phone(fake, alex, '2027-07-11T11:00', { state, hash: '#/trip' });
  await a.waitForSelector('#ge-box [data-action="ge-meet"]');
  // Tomorrow's meeting leaves today's stops alone.
  const ids = await a.evaluate(() => {
    const [meet, split, side] = [tsUuid(), tsUuid(), tsUuid()];
    plQueue(S.with, [
      {
        k: 'p:gmeet',
        row: {
          id: meet,
          day: '2027-07-12',
          at: '12:45',
          label: 'teamLab Planets',
          place_id: 'tokyo-teamlab',
        },
      },
      {
        k: 'p:gsplit',
        row: { id: split, meet_id: meet, day: '2027-07-12', starts_at: '09:30', otherwise: 'stay' },
      },
      { k: 'p:gside', row: { id: side, split_id: split, position: 0, label: 'Harajuku shops' } },
      { k: 'p:gpick', split, state: 'side', side },
    ]);
    return { split, side };
  });
  await has(a, '#nu', /Meiji Jingu/);
  await a.evaluate(() => tsPush());
  const n = await phone(fake, noor, '2027-07-12T09:30', { state, hash: '#/trip' });
  await tap(n, `[data-action="spl-pick"][data-id="${ids.side}"]`);
  await has(n, '#nu', /Harajuku shops.*then 12:45 pm meet again/);
  await has(n, '#nu .br', /A way into the stay/);
  // Back together: the meeting is behind you, and the ticketed stop is next at once.
  await tap(n, '[data-action="spl-end"]');
  await has(n, '#nu', /Next up (?!Meet at)/);
  await done(a, n);
});

test('no signal: a stop and a meeting wait on the phone, then reach everyone', async () => {
  const { fake, alex, sam, trip, state } = four('2027-07-13T09:00');
  const a = await phone(fake, alex, '2027-07-13T09:00', { state, hash: '#/trip' });
  await a.waitForSelector('#ge-box [data-action="ge-meet"]');
  fake.offline.on = true;
  await a.evaluate(() =>
    plQueue(S.with, [
      {
        k: 'p:gmeet',
        row: {
          id: tsUuid(),
          day: '2027-07-13',
          at: '15:30',
          label: 'Hotel Gracery',
          lat: 35.6951,
          lng: 139.7016,
        },
      },
    ]),
  );
  // "I'm here" on Today leads to the group's log, with today's stop ready.
  assert.equal(await a.getAttribute('.rd-dock a.rd-dock-btn', 'href'), `#/log?trip=${trip}`);
  await go(a, `#/log?trip=${trip}`);
  await has(a, '#tl-panel', /Tokyo National Museum/);
  await tap(a, '[data-action="tl-here"]');
  // Bars showing and nothing getting through is no signal either.
  await has(a, '#tl-sync', /Saved here/);
  assert.equal(fake.stops.size ?? fake.stops.length, 0);
  fake.offline.on = false;
  await a.evaluate(() => dispatchEvent(new Event('online')));
  await has(a, '#tl-sync', /Sent/);
  const s = await phone(fake, sam, '2027-07-13T13:00', { state, hash: '#/trip' });
  // The museum is behind Sam too, and the walk back from it is counted.
  await has(s, '#nu', /Meet at Hotel Gracery 3:30 pm · leave by 2:/);
  await done(a, s);
});

test('home again: the story counts the days away, not only the days somebody logged', async () => {
  const { fake, alex, trip, state } = four('2027-07-10T18:00');
  const a = await phone(fake, alex, '2027-07-10T18:00', { state, hash: `#/log?trip=${trip}` });
  await tap(a, '[data-action="tl-here"]');
  await has(a, '#tl-sync', /Sent/);
  await a.clock.setSystemTime(AT('2027-07-20T12:00'));
  await a.reload();
  await drawn(a);
  await tap(a, '[data-action="tl-here"]');
  await has(a, '#tl-sync', /Sent/);
  await a.clock.setSystemTime(AT('2027-07-24T12:00'));
  await a.reload();
  await drawn(a);
  await go(a, `#/story/t-${trip}`);
  await has(a, '.st-ribbon', /Tokyo Day 1 Osaka Day 11/);
  await has(a, '.st-facts', /11 days/);
  await done(a);
});
