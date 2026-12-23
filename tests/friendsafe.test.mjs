// Browser checks that a friend, or someone passing as one, cannot do more on your phone than you
// said yes to: everything a trip's travellers can write is shown as text on every screen, an
// invite link asks before it makes a friend, a lost phone can be signed out from another, and
// where your friends sleep leaves this phone with the trip. The rules in the database are tested
// in supabase/tests/99_friend_safety.sql. Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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

const DAY = '2027-07-12';
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const HOSTILE = `"><img src=x onerror="window.__ran=1"><b data-injected>x</b>`;
const PLAN = { trip: ['kyoto'], days: { kyoto: 4 }, startDate: '2027-07-10' };
const injected = (page) =>
  page.evaluate(() => ({
    ran: window.__ran === 1,
    elements: document.querySelectorAll('[data-injected]').length,
  }));
const clean = { ran: false, elements: 0 };

const onTrip = () => {
  const t0 = Date.now();
  return fakeBackend({ at: () => Date.parse(`${DAY}T10:00:00`) + (Date.now() - t0) });
};
async function phone(fake, id, state, hash = '#/trip') {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(id), expires_at: LATER },
    state: { ...PLAN, ...state },
    hash,
  });
  await page.clock.install({ time: new Date(`${DAY}T10:00:00`) });
  await page.reload();
  return page;
}
const tap = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`Nothing on the page matches ${s}`);
    el.click();
  }, sel);
const pull = (page) =>
  page.evaluate(async () => {
    await tsPush();
    await plPull(S.with);
  });

// A trip on which Alex has written HTML into everything the database lets a traveller write.
function hostileTrip() {
  const fake = onTrip(),
    alex = fake.member(`Alex ${HOSTILE}`, 'alex@example.test'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  Object.assign(fake.profiles.get(alex), { home_city: HOSTILE, bio: HOSTILE });
  const trip = fake.trip(`Kyoto ${HOSTILE}`, '2027-07-10', '2027-07-16', [alex, sam]),
    base = { trip_id: trip, created_at: new Date(Date.parse(`${DAY}T07:00:00`)).toISOString() },
    own = 'u-' + randomUUID(),
    stop = randomUUID();
  fake.places.set(own, {
    id: own,
    name: `Café ${HOSTILE}`,
    local_name: HOSTILE,
    lat: 34.99,
    lon: 135.76,
    city_id: 'kyoto',
    osm_ref: null,
    created_by: alex,
  });
  fake.stops.set(stop, {
    ...base,
    id: stop,
    place_id: own,
    day: DAY,
    arrived_at: '08:00',
    left_at: '09:00',
    note: HOSTILE,
    logged_by: alex,
  });
  const fix = randomUUID();
  fake.fixes.set(fix, {
    ...base,
    id: fix,
    stop_id: stop,
    proposed_by: alex,
    arrived_at: '07:30',
    reason: HOSTILE,
    status: 'open',
  });
  const words = randomUUID();
  fake.comments.set(words, {
    ...base,
    id: words,
    stop_id: stop,
    author_id: alex,
    body: HOSTILE,
  });
  fake.routes.set(trip, {
    cities: [{ city: 'kyoto', days: 4 }],
    starts_on: '2027-07-10',
    rev: 1,
    updated_by: alex,
    updated_at: base.created_at,
  });
  const closes = (h) => new Date(Date.parse(`${DAY}T10:00:00`) + h * 36e5).toISOString();
  for (const [kind, more] of [
    ['idea', {}],
    ['note', {}],
    ['question', {}],
    ['todo', { owner_id: sam, due_on: DAY }],
    ['pack', {}],
    ['booking', { booking_type: 'ticket', starts_on: DAY, starts_at: '18:30', amount: 40 }],
    ['poll', { closes_at: closes(1) }],
    ['poll', { closes_at: closes(-1) }],
    ['poll', { closes_at: closes(-1), secret: true }],
  ]) {
    const id = randomUUID();
    fake.items.set(id, {
      ...base,
      id,
      kind,
      title: HOSTILE,
      body: HOSTILE,
      added_by: alex,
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
      currency: more.amount ? 'CAD' : null,
      per_person: true,
      everyone: false,
      secret: false,
      closes_at: null,
      decided: null,
      ...more,
    });
    if (kind === 'poll') {
      const [first, second] = [0, 1].map((position) => {
        const opt = randomUUID();
        fake.options.set(opt, { ...base, id: opt, item_id: id, label: HOSTILE, position });
        return opt;
      });
      fake.votes.push({ ...base, item_id: id, account_id: alex, option_id: first });
      fake.votes.push({ ...base, item_id: id, account_id: sam, option_id: second });
    }
    const reply = randomUUID();
    fake.replies.set(reply, { ...base, id: reply, item_id: id, author_id: alex, body: HOSTILE });
  }
  const meet = randomUUID(),
    split = randomUUID(),
    side = randomUUID(),
    spend = randomUUID();
  fake.meets.set(meet, {
    ...base,
    id: meet,
    added_by: alex,
    day: DAY,
    at: '18:00',
    label: HOSTILE,
    lat: 34.99,
    lng: 135.76,
  });
  fake.splits.set(split, {
    ...base,
    id: split,
    meet_id: meet,
    added_by: alex,
    day: DAY,
    starts_at: '09:30',
    otherwise: 'stay',
    ended_at: null,
  });
  fake.sides.set(side, { ...base, id: side, split_id: split, label: HOSTILE, position: 0 });
  fake.picks.push({ ...base, split_id: split, account_id: alex, state: 'side', side_id: side });
  fake.spends.set(spend, {
    ...base,
    id: spend,
    added_by: alex,
    paid_by: alex,
    shared_by: [alex, sam],
    amount: 30,
    currency: 'CAD',
    what: 'food',
    note: HOSTILE,
    day: DAY,
  });
  fake.stays.set(`${trip}:kyoto`, {
    ...base,
    city_id: 'kyoto',
    label: HOSTILE,
    address: HOSTILE,
    lat: 34.99,
    lng: 135.77,
    updated_by: alex,
  });
  return { fake, alex, sam, trip };
}

test('whatever a traveller writes on a trip is shown as text on every screen', async () => {
  const { fake, alex, sam, trip } = hostileTrip();
  const page = await phone(fake, sam, { with: trip });
  await page.waitForFunction(() => plView(S.with) && S.stays.kyoto);
  // The plan came from Alex: each of these holds their words.
  const seen = async (what) => {
    assert.deepEqual(await injected(page), clean, 'someone else’s words ran as code: ' + what);
    assert.match(
      await page.evaluate(() => document.body.innerText + document.body.textContent),
      /img src=x/,
      'nothing of Alex’s was on ' + what,
    );
  };
  // The sheets the group shares.
  await page.waitForSelector('#ge-box .ge-row');
  for (const [open, what] of [
    [() => geShow('money'), 'even up'],
    [() => geShow('meet'), 'meet again'],
    [() => vwShareSheet(S.with), 'who can see it'],
  ]) {
    await page.evaluate(open);
    await page.waitForSelector('.modal');
    await page.waitForTimeout(200);
    await seen(what);
    await page.evaluate(() => closeModal());
  }
  for (const hash of [
    '#/trip',
    `#/plan/${trip}`,
    `#/log?trip=${trip}`,
    `#/story/t-${trip}`,
    '#/feed',
    '#/my-trips',
    '#/people/' + alex,
    '#/account',
  ]) {
    await go(page, hash);
    await page.waitForFunction(() => /img src=x/.test(document.body.textContent), null, {
      timeout: 10000,
    });
    await seen(hash);
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('an invite link opened while signed in asks first, and says who it claims to be from', async () => {
  const fake = fakeBackend(),
    am = fake.member('Am'),
    lee = fake.member('Lee');
  const code = fake.invite(lee);
  const page = await openApp(browser, origin, {
    backend: fake,
    session: fake.sessionFor(am),
    hash: `#/join/${code}?from=Sam`,
  });
  await page.waitForSelector('[data-action="acct-use-invite"]');
  assert.match(await page.innerText('#app'), /says it is from Sam/);
  assert.equal(fake.friendships.length, 0, 'opening the link was enough to become friends');
  assert.ok(!fake.invites[0].used_at);
  // Not now leaves the link unused; saying yes uses it.
  await page.click('#app a[href="#/feed"]');
  await page.waitForFunction(() => location.hash === '#/feed');
  assert.equal(fake.friendships.length, 0);
  await go(page, `#/join/${code}`);
  await page.click('[data-action="acct-use-invite"]');
  await page.waitForFunction((id) => location.hash === '#/people/' + id, lee);
  assert.equal(fake.friendships.length, 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('sign out everywhere: a lost phone is turned away, and nothing is claimed with no signal', async () => {
  const fake = fakeBackend(),
    am = fake.member('Am');
  const open = () =>
    openApp(browser, origin, { backend: fake, session: fake.sessionFor(am), hash: '#/account' });
  const mine = await open(),
    lost = await open();
  for (const p of [mine, lost]) await p.waitForSelector('[data-action="acct-signout"][data-all]');
  fake.offline.on = true;
  await tap(mine, '[data-action="acct-signout"][data-all]');
  await mine.waitForFunction(() =>
    /Not signed out anywhere yet/.test(document.querySelector('.toast')?.innerText || ''),
  );
  assert.ok(await mine.evaluate(() => localStorage.getItem('tandem-session-v1')));
  fake.offline.on = false;
  await tap(mine, '[data-action="acct-signout"][data-all]');
  await mine.waitForFunction(() => !localStorage.getItem('tandem-session-v1'));
  // The lost phone's next question is refused, and it forgets the account.
  await lost.evaluate(() => bkRpc('my_trips'));
  await lost.waitForFunction(() => !localStorage.getItem('tandem-session-v1'));
  assert.deepEqual([...mine.errors, ...lost.errors], []);
  await mine.context().close();
  await lost.context().close();
});

test('where a friend sleeps leaves this phone with the trip; your own stay does not', async () => {
  const fake = onTrip(),
    alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-20', [alex, sam]);
  fake.stays.set(`${trip}:kyoto`, {
    trip_id: trip,
    city_id: 'kyoto',
    label: 'Alex’s ryokan',
    address: 'Gion',
    lat: 34.99,
    lng: 135.77,
    updated_by: alex,
  });
  const mine = { label: 'My hotel', address: 'Shinjuku', lat: 35.69, lon: 139.7 };
  const state = { trip: ['kyoto', 'tokyo'], with: trip, stays: { tokyo: mine } };
  const stays = (page) =>
    page.evaluate(() =>
      Object.values(JSON.parse(localStorage.getItem('roam-atlas-v1')).stays).map((s) => s.label),
    );
  const both = ['Alex’s ryokan', 'My hotel'];
  // Signing out.
  const s = await phone(fake, sam, state);
  await s.waitForFunction(() => S.stays.kyoto);
  assert.deepEqual((await stays(s)).sort(), both);
  await s.evaluate(() => bkSignOut());
  assert.deepEqual(await stays(s), ['My hotel']);
  // Off the trip, found out at the next look.
  const s2 = await phone(fake, sam, state);
  await s2.waitForFunction(() => S.stays.kyoto);
  fake.travellers.splice(
    fake.travellers.findIndex((t) => t.account_id === sam),
    1,
  );
  await pull(s2);
  assert.deepEqual(await stays(s2), ['My hotel']);
  assert.equal(await s2.evaluate(() => S.with), '', 'the plan still says it is for that trip');
  assert.deepEqual([...s.errors, ...s2.errors], []);
  await s.context().close();
  await s2.context().close();
});
