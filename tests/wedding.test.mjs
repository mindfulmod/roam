// A friend's wedding outside Siena, for four from Toronto, lived through: from the search to the
// morning after, with one fixed day the trip is planned around and a way back at one in the morning.
// Run `npm run build` first; `npm test` does both.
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

const WED = {
  on: true,
  name: 'Anna and Marco',
  day: '2027-06-19',
  at: '16:30',
  to: '01:00',
  eve: '19:30',
  next: '11:30',
  ride: 'taxi',
  spot: { label: 'Villa', address: 'Vagliagli, Siena', lat: 43.41, lon: 11.42 },
};
const PLAN = {
  trip: ['siena', 'florence'],
  days: { siena: 5, florence: 3 },
  startDate: '2027-06-17',
  people: 4,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
  stays: { siena: { label: 'Our farmhouse', lat: 43.4, lon: 11.28 } },
  wed: WED,
};
const NOW = '2027-03-01T10:00:00-05:00';
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'Europe/Rome' } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const text = (page, sel) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.textContent || '').replace(/[\s\u00a0]+/g, ' '),
    sel,
  );
const wed = (w) => ({ ...PLAN, wed: { ...WED, ...w } });

test('asked for in one line: there two nights before', async () => {
  const page = await phone(NOW, { state: {}, hash: '#/' });
  const ask = (q) => page.evaluate((x) => searchSuggest(x), q);
  const [plan] = await ask('siena wedding june 19 for 4');
  assert.equal(plan.label, 'A wedding near Siena: Sat 19 Jun, 5 days');
  for (const [q, town] of [
    ['wedding in tuscany', 'Siena'],
    ['my friend’s wedding in ravello', 'Amalfi'],
    ['greece wedding', 'Santorini'],
    ['wedding', 'Siena'],
  ])
    assert.ok(
      (await ask(q)).some((x) => x.label.includes(`wedding near ${town}`)),
      q,
    );
  assert.match((await ask('siena june 17 5 days'))[0].label, /^Plan Siena/);
  await page.evaluate((id) => lmGo(id), plan.id);
  assert.deepEqual(await page.evaluate(() => [S.trip, S.startDate, S.people, S.wed.day]), [
    ['siena'],
    '2027-06-17',
    4,
    '2027-06-19',
  ]);
  await done(page);
});

test('the days leave room: before the dinner, on the day, and the morning after', async () => {
  const page = await phone(NOW);
  const win = await page.evaluate(() => [0, 1, 2, 3].map((n) => feHours(C.siena, n)));
  assert.equal(win[1].to, 18.5);
  assert.deepEqual([win[2].wed, win[2].from, win[2].to], ['day', 10, 13.75]);
  assert.equal(win[3].from, 14);
  assert.match(await text(page, '.wg-pace'), /Anna and Marco’s wedding, Sat 19 Jun, 4:30 pm/);
  assert.equal(await page.locator('.wg-warn').count(), 0);
  await done(page);
});

test('what doesn’t fit is said, and one tap puts it right', async () => {
  const page = await phone(NOW, { state: { ...PLAN, startDate: '2027-06-18' } });
  assert.match(await text(page, '.wg-warn'), /land the day before/);
  await page.locator('[data-action="wg-fix"]').first().click();
  await page.waitForFunction(() => S.startDate === '2027-06-17');
  assert.equal(await page.evaluate(() => S.days.siena), 6);
  const warn = (patch) =>
    page.evaluate((p) => {
      Object.assign(S, p);
      return wgWarn();
    }, patch);
  assert.match((await warn({ startDate: '2027-07-10' }))[0].say, /starts after the wedding/);
  assert.match((await warn({ startDate: '2027-06-13' }))[0].say, /You go from Siena to Florence/);
  // Moving the trip never moves the wedding.
  assert.equal(await page.evaluate(() => S.wed.day), '2027-06-19');
  await done(page);
});

test('on the day: when to leave, until when, and the way back past midnight', async () => {
  const at = async (iso, state) => {
    const page = await phone(iso, { state }),
      t = await text(page, '.nu-card, .nu, [class^="nu-"]');
    await done(page);
    return t;
  };
  const [noon, there, late, slept, sleeping] = await Promise.all([
    at('2027-06-19T14:30:00+02:00'),
    at('2027-06-19T20:30:00+02:00'),
    at('2027-06-20T01:10:00+02:00'),
    at('2027-06-20T09:30:00+02:00'),
    at('2027-06-20T01:10:00+02:00', wed({ ride: 'sleep' })),
  ]);
  assert.match(noon, /wedding.*4:30 pm · leave by 3:15 pm/);
  assert.match(there, /Now.*Until 1 am · then your driver/);
  assert.match(late, /Back to Our farmhouse.*Your driver/);
  assert.match(slept, /Brunch the day after/);
  assert.match(sleeping, /Good night/);
});

test('the sheet keeps every answer, and can be taken back', async () => {
  const page = await phone(NOW, { state: { ...PLAN, startDate: '', wed: { on: false } } });
  await page.route('https://photon.komoot.io/**', (r) =>
    r.fulfill({
      json: {
        features: [
          {
            geometry: { type: 'Point', coordinates: [11.42, 43.41] },
            properties: { name: 'Villa', city: 'Vagliagli' },
          },
        ],
      },
    }),
  );
  await page.evaluate(() => withTap(() => 0));
  await page.waitForFunction(() => typeof tapDone !== 'undefined' && tapDone);
  await page.evaluate(() => document.querySelector('[data-action="wg-open"]').click());
  await page.waitForSelector('.wg-sheet');
  await page.evaluate(() => {
    const set = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('wg-name', 'Anna and Marco');
    set('wg-day', '2027-06-19');
    set('wg-at', '16:30');
  });
  // The wedding gives the trip its dates.
  assert.equal(await page.evaluate(() => S.startDate), '2027-06-17');
  await page.fill('#wg-where', 'Villa');
  await page.press('#wg-where', 'Enter');
  await page.locator('[data-action="wg-spot"]').click();
  await page.locator('.wg-rides label', { hasText: 'Driver or taxi' }).click();
  await page.locator('.wg-meal', { hasText: 'Brunch' }).click();
  assert.deepEqual(
    await page.evaluate(() => [S.wed.name, S.wed.at, S.wed.spot.label, S.wed.ride, S.wed.next]),
    ['Anna and Marco', '16:30', 'Villa', 'taxi', '11:30'],
  );
  await page.locator('[data-action="wg-off"]').click();
  assert.equal(await page.evaluate(() => S.wed.on), false);
  await page.locator('.toast button', { hasText: 'Undo' }).click();
  assert.equal(await page.evaluate(() => S.wed.name), 'Anna and Marco');
  await done(page);
});

test('the group has it, a shared link does not', async () => {
  const page = await phone(NOW);
  const [kept, link, junk] = await page.evaluate(() => [
    plWaysClean(plWaysOfPhone()).wed,
    JSON.stringify(tripPayload()),
    cleanWed({ on: true, day: 'soon', at: '99:99', ride: 'horse', spot: { lat: 'x' } }),
  ]);
  assert.equal(kept.ride, 'taxi');
  assert.equal('on' in kept, false);
  assert.ok(!/Anna|Villa/.test(link));
  assert.deepEqual([junk.day, junk.at, junk.ride, junk.spot], ['', '', '', null]);
  await done(page);
});

test('friends on other dates: the wedding reaches every phone, and who lands too late is said', async () => {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(NOW) + (Date.now() - t0) }),
    ids = ['Alex', 'Sam', 'Noor'].map((n) => fake.member(n));
  for (const id of ids.slice(1)) fake.befriend(ids[0], id);
  const trip = fake.trip('Italy', '2027-06-17', '2027-06-25', ids),
    row = { arrives_at: null, leaves_on: null, leaves_at: null, adults: 0, kids: 0 };
  // Sam brings a partner and lands on the day; Noor is home before it.
  fake.parties.push(
    { trip_id: trip, account_id: ids[1], ...row, arrives_on: '2027-06-19', adults: 1 },
    { trip_id: trip, account_id: ids[2], ...row, arrives_on: null, leaves_on: '2027-06-18' },
  );
  const open = async (who, state) => {
    const page = await openApp(browser, origin, {
      backend: fake,
      session: {
        ...fake.sessionFor(ids[who]),
        expires_at: Math.floor(Date.parse('2031-01-01') / 1000),
      },
      state: { ...state, with: trip },
      hash: '#/trip',
      tz: 'America/Toronto',
      viewport: PHONE,
    });
    await page.clock.install({ time: new Date(NOW) });
    await page.reload();
    await sync(page);
    return page;
  };
  const sync = async (page) => {
    await drawn(page);
    await page.evaluate(async () => {
      await loadMore();
      await tsPullTrips();
      await plPull(S.with);
      persist();
      for (let i = 0; i < 60 && tsStore().outbox.length; i++) {
        tsKick();
        await new Promise((r) => setTimeout(r, 50));
      }
      await plPull(S.with);
      route();
    });
    await drawn(page);
  };
  const alex = await open(0, PLAN);
  assert.ok((await alex.evaluate(() => wgWarn())).some((x) => x.say === 'Sam lands that day'));
  // Alex, Sam and Sam's partner need the way back.
  assert.equal(await alex.evaluate(() => wgHeads()), 3);
  await alex.evaluate(() => {
    S.wed = { ...S.wed, ride: 'bus' };
    persist();
  });
  await sync(alex);
  const sam = await open(1, { trip: ['siena'], budget: PLAN.budget });
  assert.deepEqual(await sam.evaluate(() => [S.wed.on, S.wed.day, S.wed.ride]), [
    true,
    '2027-06-19',
    'bus',
  ]);
  assert.match((await sam.evaluate(() => wgWarn()))[0].say, /You land on the day itself/);
  await done(alex);
  await done(sam);
});
