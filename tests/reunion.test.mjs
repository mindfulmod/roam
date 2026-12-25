// A family reunion of ten in Mexico, lived through on several phones: people come and go on their
// own days, bring children and a grandparent who have no phone, and share a house and its costs.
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
const AT = (iso) => new Date(`${iso}:00-06:00`);
const NAMES = ['Ana', 'Ben', 'Rosa', 'Carlos', 'Dee', 'Elena', 'Nico'];
const PLAN = {
  trip: ['mexico-city', 'puerto-vallarta'],
  days: { 'mexico-city': 4, 'puerto-vallarta': 6 },
  startDate: '2027-03-20',
  people: 10,
  stays: {
    'mexico-city': { label: 'Casa Condesa', lat: 19.4116, lon: -99.1745 },
    'puerto-vallarta': { label: 'Casa Amapas', lat: 20.5975, lon: -105.239 },
  },
};
const backendAt = (iso) => {
  const t0 = Date.now();
  return fakeBackend({ at: () => +AT(iso) + (Date.now() - t0) });
};
// Seven with a phone. Ana brings two children, Rosa a grandparent; Elena lands on the third day,
// Nico flies home two days early.
function reunion(iso, said = true) {
  const fake = backendAt(iso),
    ids = NAMES.map((n) => fake.member(n));
  for (const f of ids.slice(1)) fake.befriend(ids[0], f);
  const trip = fake.trip('Reunion', '2027-03-20', '2027-03-30', ids);
  const party = (id, row) =>
    fake.parties.push({
      trip_id: trip,
      account_id: id,
      arrives_on: null,
      arrives_at: null,
      leaves_on: null,
      leaves_at: null,
      adults: 0,
      kids: 0,
      ...row,
    });
  if (said) {
    party(ids[0], { kids: 2 });
    party(ids[2], { adults: 1 });
    party(ids[5], { arrives_on: '2027-03-22', arrives_at: '15:20' });
    party(ids[6], { leaves_on: '2027-03-28', leaves_at: '14:00' });
  }
  return { fake, ids, trip, state: { ...PLAN, with: trip } };
}
async function phone(s, who, iso, hash = '#/trip') {
  const page = await openApp(browser, origin, {
    backend: s.fake,
    session: { ...s.fake.sessionFor(s.ids[who]), expires_at: LATER },
    state: s.state,
    hash,
    tz: 'America/Mexico_City',
  });
  await page.clock.install({ time: AT(iso) });
  await page.reload();
  await drawn(page);
  // The plan has reached this phone.
  await page.evaluate(async () => {
    await loadMore();
    await Promise.all([tsPullTrips(), plPull(S.with), tsPullLog(S.with)]);
    route();
  });
  await drawn(page);
  return page;
}
const has = (page, sel, re) =>
  page.waitForFunction(
    ([s, r]) =>
      [...document.querySelectorAll(s)].some((el) =>
        new RegExp(r).test(el.innerText.replace(/\s+/g, ' ')),
      ),
    [sel, re.source],
  );
// What a phone sends arrives a moment after the tap.
async function until(ok) {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(ok(), 'it never reached the others');
}
const text = (page, sel) =>
  page.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ') || '', sel);

test('you say your days and who comes with you, and everyone counts', async () => {
  const s = reunion('2027-01-10T19:00', false),
    a = await phone(s, 0, '2027-01-10T19:00');
  await a.click('[data-action="trip-tab"][data-id="together"]');
  await a.click('.ge-row[data-action="cg-open"]');
  await a.waitForSelector('.cg-sheet');
  await a.click('.cg-sheet [data-key="kids"][data-dir="1"]');
  await a.click('.cg-sheet [data-key="kids"][data-dir="1"]');
  await a.click('[data-action="cg-save"]');
  await has(a, '.cg-card', /9 of you/);
  await until(() => s.fake.parties.length === 1);
  assert.equal(s.fake.parties[0].kids, 2);
  // A road for each of you; the whole trip is said to a screen reader only.
  assert.equal(await a.$$eval('.cg-card li', (l) => l.length), 7);
  assert.deepEqual(a.errors, []);
  await a.close();
});

test('the day before you join, then the day itself', async () => {
  const s = reunion('2027-03-21T09:00'),
    e = await phone(s, 5, '2027-03-21T09:00');
  await has(e, 'main', /You join tomorrow/);
  assert.equal(Boolean(await e.$('.rd-today')), false);
  assert.equal(Boolean(await e.$('.mn-today')), false);
  await go(e, '#/');
  await has(e, 'main', /Mexico City tomorrow/);
  await has(e, '.hn-focus', /You join the others/);

  await e.clock.setSystemTime(AT('2027-03-22T12:00'));
  await go(e, '#/trip');
  await e.reload();
  await drawn(e);
  await has(e, '#nu', /You get to Mexico City.*3:20 pm/);
  // Elena's own first day holds what is left of it, and says nothing about the others' morning.
  assert.ok(await e.evaluate(() => rdDayList()[2].day.edge.from > 15.4));
  assert.doesNotMatch(await text(e, '.rd-today'), /The others today/);
  // Energy is for those who are there the whole day.
  assert.equal(Boolean(await e.$('[data-action="ge-energy"]')), false);
  assert.deepEqual(e.errors, []);
  await e.close();

  const a = await phone(s, 0, '2027-03-22T12:00');
  await has(a, '.rd-today', /Elena joins today, 3:20 pm/);
  await a.close();
});

test('you go home first: your own flight, then home while the others stay', async () => {
  const s = reunion('2027-03-28T08:00'),
    n = await phone(s, 6, '2027-03-28T08:00');
  await has(n, '#nu', /Your flight home.*2 pm/);
  await n.clock.setSystemTime(AT('2027-03-29T10:00'));
  await n.reload();
  await drawn(n);
  await has(n, 'main', /You’re home.*until 30 March/);
  await go(n, '#/');
  await has(n, 'main', /Home again/);
  assert.deepEqual(n.errors, []);
  await n.close();
});

test('a dinner is shared by heads, or any way you like, and nobody is ranked', async () => {
  const s = reunion('2027-03-21T09:00'),
    a = await phone(s, 0, '2027-03-21T09:00');
  await a.evaluate(() => document.querySelector('[data-action="ge-money"]').click());
  await a.fill('#ge-amount', '2400');
  // Ana and two children, of the nine there: Elena has not landed.
  await has(a, '.ge-part', /Your part.*800/);
  await a.click('[data-action="ge-own"]');
  await a.click(`[data-action="ge-share"][data-id="${s.ids[0]}"][data-dir="1"]`);
  await has(a, '.ge-part', /Your part.*960/);
  await a.click('[data-action="ge-own"]');
  await a.click('.ge-add [type=submit]');
  await until(() => [...s.fake.spends.values()].length === 1);
  const sheet = await text(a, '.ge-sheet');
  assert.match(sheet, /Rosa.*533/);
  assert.doesNotMatch(sheet, /most|least/i);
  const row = [...s.fake.spends.values()][0];
  assert.equal(
    row.shares.reduce((x, y) => x + y, 0),
    9,
  );
  assert.deepEqual(a.errors, []);
  await a.close();
});

test('four friends ask to join: one yes for all, each named', async () => {
  const s = reunion('2027-01-10T10:00', false);
  for (const t of s.fake.travellers.filter((x) => s.ids.indexOf(x.account_id) > 2))
    Object.assign(t, { status: 'invited', invited_by: s.ids[0] });
  const b = await phone(s, 1, '2027-01-10T10:00', `#/log?trip=${s.trip}`);
  await has(b, '.tg-ask', /Carlos, Dee, Elena and Nico would like to join/);
  await b.click('.tg-ask [data-action="tg-yes"]');
  await b.waitForFunction(() => !document.querySelector('.tg-ask'));
  await until(() => s.fake.approvals.filter((p) => p.traveller_id === s.ids[1]).length > 3);
  const yes = s.fake.approvals.filter((p) => p.traveller_id === s.ids[1]).map((p) => p.invitee_id);
  assert.deepEqual(new Set(yes), new Set(s.ids.slice(3)));
  assert.deepEqual(b.errors, []);
  await b.close();
});

test('the search knows a reunion, and how many you are', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  const ask = async (q, re) => {
    await page.locator('input[type=search]').first().fill(q);
    await has(page, '#search-suggest', re);
  };
  await ask('family reunion', /Family reunion/);
  await ask('Mexico for 10', /A route for 10/);
  await ask('Mexico for 10 days', /10 days/);
  assert.doesNotMatch(await text(page, '#search-suggest'), /route for 10/);
  assert.deepEqual(page.errors, []);
  await page.close();
});
