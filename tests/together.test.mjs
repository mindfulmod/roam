// Browser checks for logging a trip together (src/tlsync.js, src/tlgroup.js), with two phones
// signed in as two friends against the stand-in for the accounts project
// (tests/fake-backend.mjs): starting a shared trip from the plan, inviting and joining, taps at
// one place shown as one visit, taps with no signal sent when it returns, a lost answer sent
// again without doubling, suggestions, "I wasn't there", photos fetched with your own sign-in and
// hidden from viewers, other people's words shown as text, a refused change kept in sight,
// signing out with changes waiting, and leaving. Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, serveDist, openApp, drawn, root, PHONE } from './helpers.mjs';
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

const PLAN = { trip: ['kyoto'], saved: ['kyoto-kiyomizu'], startDate: '2027-07-10' };
const DAY = '2027-07-12';
// Sessions that outlast the phones' clocks, which are set to the trip.
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const HOSTILE = `"><img src=x onerror="window.__ran=1"><b data-injected>x</b>`;
const fx = (n) => path.join(root, 'tests/fixtures', n);

// One phone: signed in as `id`, with the Kyoto plan, its clock on the trip.
async function phone(fake, id, { hash = '#/log', time = `${DAY}T09:00:00`, state = PLAN } = {}) {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(id), expires_at: LATER },
    state,
    hash,
  });
  await page.clock.install({ time: new Date(time) });
  await page.reload();
  await drawn(page);
  if (hash.startsWith('#/log')) await page.waitForSelector('#tg-bar .tg-logs');
  return page;
}
// Found and clicked in one go: between two steps a page that draws itself again (the account
// page does, once its fresh copy arrives) could take the button away and swallow the tap.
const tap = async (page, sel) => {
  await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`Nothing on the page matches ${s}`);
    el.click();
  }, sel);
  await page.waitForTimeout(150);
};
const has = (page, sel, re) =>
  page.waitForFunction(
    ([s, src]) => new RegExp(src).test(document.querySelector(s)?.innerText || ''),
    [sel, re.source],
  );
async function waitToast(page, re) {
  await page.waitForFunction(
    (src) =>
      [...document.querySelectorAll('.toast')].some((t) => new RegExp(src, 'i').test(t.innerText)),
    re.source,
  );
}
// Waits until the stand-in holds what is expected.
async function until(check, what = 'the stand-in never got there') {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(what);
}
// What a phone does when signal comes back: send what waits, then fetch the trip's news.
const refresh = (page) => page.evaluate(() => dispatchEvent(new Event('online')));
const injected = (page) =>
  page.evaluate(() => ({
    ran: window.__ran === 1,
    elements: document.querySelectorAll('[data-injected]').length,
  }));
const clean = { ran: false, elements: 0 };
// Nothing on the page is wider than the phone.
async function fits(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= PHONE.width, `${await page.evaluate(() => location.hash)} is ${width}px wide`);
}
// The stand-in's clock runs on the trip's day too, so "two weeks ago" means the same to both.
const onTrip = (time = `${DAY}T09:00:00`) => {
  const t0 = Date.now();
  return fakeBackend({ at: () => Date.parse(time) + (Date.now() - t0) });
};
const friends = () => {
  const fake = onTrip(),
    alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  return { fake, alex, sam };
};
const done = async (...pages) => {
  for (const p of pages) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};

test('a shared trip from the plan: the phone’s log moves in, a friend is invited and joins', async () => {
  const { fake, alex, sam } = friends();
  const a = await phone(fake, alex);
  // An earlier trip logged on this phone in May, which is not this one and stays on the phone.
  await a.evaluate(() =>
    localStorage.setItem(
      'roam-trip-log',
      JSON.stringify({
        v: 1,
        stops: [
          { uid: 'may1', date: '2027-05-02', in: '10:00', out: '11:00', place: 'kyoto-fushimi' },
        ],
      }),
    ),
  );
  await a.reload();
  await a.waitForSelector('#tg-bar .tg-logs');
  // Logged on this phone before there was a shared trip, with a photo.
  await tap(a, '[data-action="tl-here"]');
  await a.setInputFiles('.lg-card .tl-addphoto input', [fx('kyoto-0930.jpg')]);
  await a.waitForFunction(() => document.querySelector('.lg-card img.tl-photo[src]'));
  await tap(a, '[data-action="tg-start"]');
  await a.waitForSelector(`.tg-start input[name="who"][value="${sam}"]`);
  // The name and dates come from the plan.
  assert.equal(await a.inputValue('#tg-title'), 'Kyoto');
  assert.equal(await a.inputValue('#tg-from'), '2027-07-10');
  assert.ok((await a.inputValue('#tg-to')) > '2027-07-10', 'no end date from the plan');
  assert.equal(await a.isChecked('.tg-start [name="bring"]'), true);
  assert.match(await a.innerText('.tg-start'), /Move the 1 place logged on this phone/);
  assert.equal(await a.isChecked('.tg-start [name="plan"]'), true);
  await a.check(`.tg-start input[name="who"][value="${sam}"]`);
  await a.$eval('.tg-start', (f) => f.requestSubmit());
  await waitToast(a, /is ready/);
  const trip = [...fake.trips.keys()][0];
  assert.deepEqual(
    fake.travellers.map((t) => [t.account_id, t.status]),
    [
      [alex, 'active'],
      [sam, 'invited'],
    ],
  );
  // The stop and its photo were sent (the file before its row), and the phone's own log is clear.
  await until(() => fake.stops.size === 1 && fake.photos.size === 1, 'the stop was not sent');
  const stop = [...fake.stops.values()][0],
    photo = [...fake.photos.values()][0];
  assert.equal(stop.place_id, 'kyoto-kiyomizu');
  assert.equal(stop.left_at, null, 'the open stop was closed when it moved in');
  assert.equal(photo.stop_id, stop.id);
  assert.ok(fake.files.has(`${trip}/${photo.id}.jpg`), 'the photo file was not uploaded');
  const order = fake.calls.map((c) => c.path.split('?')[0]);
  assert.ok(
    order.indexOf(`/storage/v1/object/trip-photos/${trip}/${photo.id}.jpg`) <
      order.indexOf('/rest/v1/photos'),
    'the photo row went before its file',
  );
  assert.deepEqual(
    await a.evaluate(() =>
      JSON.parse(localStorage.getItem('roam-trip-log')).stops.map((x) => x.uid),
    ),
    ['may1'],
    'the earlier trip left the phone, or this one stayed',
  );
  await has(a, '#tl-sync', /Sent/);
  assert.equal(await a.innerText('#tl-title'), 'Kyoto');
  assert.match(await a.innerText('#tg-bar'), /Sam is invited/);
  // The plan joined the trip: one trip with a plan, a log and a story, beside May's.
  await a.evaluate(() => (location.hash = '#/trip'));
  await a.waitForSelector('.tp-bar');
  assert.equal(await a.getAttribute('.tp-bar a[aria-current]', 'href'), '#/trip');
  assert.equal(await a.locator(`.tp-bar a[href="#/log?trip=${trip}"]`).count(), 1);
  assert.equal(await a.locator(`.tp-bar a[href="#/story/t-${trip}"]`).count(), 1);
  assert.deepEqual(await a.$$eval('.tp-trip small', (l) => l.map((x) => x.textContent)), [
    'On the road · day 3',
    'Story · May 2027',
  ]);
  // Until Sam joins, Alex travels alone: the story does not say who logged each stop or took
  // each photo, and speaks of one map and one passport.
  await a.evaluate((t) => (location.hash = `#/story/t-${t}`), trip);
  await a.waitForSelector('#story-timeline .st-photo img');
  assert.doesNotMatch(await a.innerText('#story-timeline'), /logged by/i);
  assert.equal(await a.locator('#story-timeline .st-cap').count(), 0, 'a wordless photo has words');
  assert.match(await a.innerText('.st-after'), /on your map, and your passport has 1 new stamp\./);
  await tap(a, '.st-lock');
  // Who can see it: the share sheet, closed while Alex is the only traveller.
  await has(a, '.vw-sheet .vw-state', /Closed\. Only you can see it/);
  await tap(a, '.vw-sheet [data-action="close-modal"]');
  await a.evaluate((t) => (location.hash = `#/log?trip=${t}`), trip);
  await a.waitForSelector('#tg-bar .tg-logs');

  // Sam: the Feed says Alex invited them, and inviting was Alex's yes, so Sam can join.
  const b = await phone(fake, sam, { hash: '#/feed' });
  await b.waitForSelector('#tg-needs [data-action="tg-join"]:not([disabled])');
  assert.match(await b.innerText('#tg-needs'), /Alex invited you to travel/);
  await tap(b, '#tg-needs [data-action="tg-join"]');
  await waitToast(b, /on the trip/);
  await b.waitForFunction(() => location.hash.startsWith('#/log'));
  // One tap logs the group: Sam is at Kiyomizu too, and sees Alex's photo, fetched with Sam's
  // own sign-in. No photo has a link anyone else could open.
  await has(b, '#tl-panel', /You are at[\s\S]*Kiyomizu[\s\S]*Alex logged it/);
  await b.waitForFunction(() => document.querySelector('.lg-card .tg-shot img[src]'));
  assert.ok(
    fake.calls.some((c) =>
      c.path.startsWith(`/storage/v1/object/authenticated/trip-photos/${trip}/${photo.id}`),
    ),
  );
  assert.ok(!fake.calls.some((c) => /\/object\/(public|sign)\//.test(c.path)));
  // Back on Alex's phone, Sam is on the trip.
  await refresh(a);
  await has(a, '#tg-bar', /You and Sam/);
  await done(a, b);
});

// A slow phone gets the late file (the shared trips' code) after the first fetch of your trips is
// due, 600 ms in: that fetch waits for it instead of failing, and the Trip tab still finds your
// trips (the old run had a ReferenceError and skipped fetching for two minutes; seen in CI).
test('a slow phone: the first fetch of shared trips waits for the code that reads them', async () => {
  const { fake, alex } = friends();
  fake.trip('Japan', DAY, '2027-07-20', [alex]);
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: LATER },
  });
  let release;
  const held = new Promise((r) => (release = r));
  await page.route(/\/late\.\w+\.js$/, async (r) => {
    await held;
    await r.continue();
  });
  const fetched = () => fake.calls.some((c) => c.path.includes('my_trips'));
  // Let the first load's own fetch (600 ms in) land before counting: on a slow runner it could
  // still be on its way after the count was cleared and look like the reloaded page's (#368 CI).
  await until(fetched, 'the first load never fetched its trips');
  fake.calls.length = 0;
  // The page's load event waits for the held file, so only wait for the new page to start.
  await page.reload({ waitUntil: 'commit' });
  await page.waitForTimeout(1200);
  assert.ok(!fetched(), 'trips were fetched before the code that reads them');
  release();
  await page.waitForFunction(() => moreDone);
  await until(fetched, 'the shared trips were never fetched');
  await page.waitForFunction(
    () => document.querySelector('.nav a[data-nav="trip"]')?.getAttribute('href') !== '#/trip',
  );
  await done(page);
});

test('two phones: taps at one place are one visit, no signal waits, a lost answer never doubles', async () => {
  const { fake, alex, sam } = friends();
  fake.trip('Kyoto, all of us', '2027-07-10', '2027-07-16', [alex, sam]);
  const a = await phone(fake, alex),
    b = await phone(fake, sam);
  // The trip happening today opens by itself on both phones.
  for (const p of [a, b]) await has(p, '#tl-title', /all of us/);
  // Sam has no signal. Both tap "I'm here" at Kiyomizu.
  await b.context().setOffline(true);
  await tap(a, '[data-action="tl-here"]');
  await tap(b, '[data-action="tl-here"]');
  await until(() => fake.stops.size === 1, 'Alex’s tap was not sent');
  assert.match(await b.innerText('#tl-sync'), /Saved here/);
  assert.match(await b.innerText('.lg-card'), /You are at[\s\S]*Kiyomizu/);
  assert.equal(
    await b.evaluate(
      (id) => JSON.parse(localStorage.getItem('tandem-trips-v1:' + id)).outbox.length,
      sam,
    ),
    1,
  );
  // Signal returns: Sam's tap goes, and both phones show one visit with both names.
  await b.context().setOffline(false);
  await until(() => fake.stops.size === 2, 'Sam’s tap was not sent when signal came back');
  await has(b, '.tl-list', /Alex and you logged it/);
  await refresh(a);
  await has(a, '.tl-list', /You and Sam logged it/);
  assert.equal(await a.locator('.tl-list li').count(), 1, 'two taps showed as two stops');
  // An hour on, Alex logs the next place, but the answer is lost on the way back. The phone
  // sends it again; the database already has it, so nothing doubles.
  await a.clock.fastForward('01:00:00');
  fake.lose.n = 1;
  fake.lose.path = '/rest/v1/trip_stops';
  await tap(a, '[data-action="tl-else"]');
  await a.fill('.tl-search', 'Fushimi');
  await a.waitForSelector('[data-action="tl-choose"][data-id="kyoto-fushimi"]');
  await tap(a, '[data-action="tl-choose"][data-id="kyoto-fushimi"]');
  await until(() => fake.stops.size === 3);
  await a.clock.fastForward('00:06');
  await has(a, '#tl-sync', /Sent/);
  const fushimi = [...fake.stops.values()].find((s) => s.place_id === 'kyoto-fushimi');
  assert.equal(
    fake.calls.filter((c) => c.method === 'POST' && c.body?.id === fushimi.id).length,
    2,
    'the stop was not sent again after the lost answer',
  );
  assert.equal(fake.stops.size, 3);
  // Kiyomizu ended when Fushimi began, on both phones, with nobody tapping "We've left".
  await refresh(b);
  await has(b, '.tl-list', /Kiyomizu[\s\S]*09:0\d to 10:0\d[\s\S]*Fushimi/);
  await done(a, b);
});

test('suggestions, “I wasn’t there”, photos hidden from viewers, and others’ words as text', async () => {
  const fake = onTrip(`${DAY}T10:30:00`),
    alex = fake.member(`Alex ${HOSTILE}`, 'alex@example.test'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip(`Kyoto ${HOSTILE}`, '2027-07-10', '2027-07-16', [alex, sam]);
  // Alex logged a place of their own at 08:00 (with a note) and then Fushimi Inari at 10:00.
  const own = 'u-' + randomUUID(),
    early = randomUUID(),
    inari = randomUUID(),
    at = new Date(Date.parse(`${DAY}T07:00:00`)).toISOString();
  fake.places.set(own, {
    id: own,
    name: `Café ${HOSTILE}`,
    local_name: null,
    lat: 34.99,
    lon: 135.76,
    city_id: 'kyoto',
    osm_ref: null,
    created_by: alex,
  });
  for (const [id, place, inAt, note] of [
    [early, own, '08:00', `Breakfast ${HOSTILE}`],
    [inari, 'kyoto-fushimi', '10:00', null],
  ])
    fake.stops.set(id, {
      id,
      trip_id: trip,
      place_id: place,
      day: DAY,
      arrived_at: inAt,
      left_at: null,
      est: false,
      note,
      logged_by: alex,
      created_at: at,
    });
  const a = await phone(fake, alex, { time: `${DAY}T10:30:00` }),
    b = await phone(fake, sam, { time: `${DAY}T10:30:00` });
  // Everything Alex wrote is shown to Sam as text.
  await has(b, '.tl-list', /Breakfast/);
  assert.match(await b.innerText('#tl-title'), /img src=x/);
  assert.match(await b.innerText('.tl-list'), /Café "><img/);
  assert.deepEqual(await injected(b), clean, 'someone else’s words ran as code');
  await fits(b);

  // Sam was there earlier than Alex logged: a suggestion, which Alex takes.
  await has(b, '.lg-card', /You are at[\s\S]*Fushimi[\s\S]*Alex[\s\S]*logged it/);
  await tap(b, '.lg-card [data-action="tl-fix"]');
  await b.waitForSelector('.tg-fix');
  await b.fill('.tg-fix input[name="in"]', '09:45');
  await b.fill('.tg-fix input[name="reason"]', 'We got there earlier');
  await b.$eval('.tg-fix', (f) => f.requestSubmit());
  await waitToast(b, /Suggested to Alex/);
  await until(() => fake.fixes.size === 1, 'the suggestion was not sent');
  await refresh(a);
  await has(a, '.tg-fix.ask', /Sam suggests from 09:45[\s\S]*We got there earlier/);
  await tap(a, '.tg-fix.ask [data-action="tg-take"]');
  await until(
    () => fake.stops.get(inari).arrived_at === '09:45',
    'taking it did not change the stop',
  );
  await has(a, '.tl-list', /Fushimi[\s\S]*09:45/);
  await refresh(b);
  await waitToast(b, /took your suggestion/);
  await has(b, '.tl-list', /Your suggestion was taken/);

  // Sam was not at breakfast: one tap, seen by the travellers only.
  await tap(b, '.tl-list li:first-child [data-action="tl-fix"]');
  await b.waitForSelector('[data-action="tg-away"]');
  await tap(b, '[data-action="tg-away"]');
  await until(() => fake.absences.length === 1, '“I wasn’t there” was not sent');
  await has(b, '.tl-list li:first-child', /you weren’t there/);
  await refresh(a);
  await has(a, '.tl-list li:first-child', /You were there/);

  // Alex adds a photo; Sam sees it and hides it from viewers. Only Sam can show it again.
  await a.setInputFiles('.lg-card .tl-addphoto input', [fx('kyoto-0942.jpg')]);
  await until(() => fake.photos.size === 1 && fake.files.size === 1, 'the photo was not sent');
  await refresh(b);
  await b.waitForFunction(() => document.querySelector('.lg-card .tg-shot img[src]'));
  await tap(b, '.lg-card .tg-shot');
  await b.waitForSelector('.tg-photosheet [data-action="tg-hide"]');
  await tap(b, '.tg-photosheet [data-action="tg-hide"]');
  await until(() => fake.hides.length === 1, 'hiding was not sent');
  await refresh(a);
  await a.waitForSelector('.lg-card .tg-shot.hid');
  await tap(a, '.lg-card .tg-shot');
  await has(a, '.tg-photosheet', /Someone on the trip hid it from viewers/);
  assert.equal(await a.locator('.tg-photosheet [data-action="tg-show"]').count(), 0);
  assert.deepEqual(await injected(a), clean);
  assert.deepEqual(await injected(b), clean);
  await done(a, b);
});

test('catching up from photos on a shared trip: photos join a friend’s stop, the rest become yours', async () => {
  const fake = onTrip('2027-07-14T20:00:00'),
    alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip('Kyoto', '2027-07-10', '2027-07-16', [alex, sam]),
    kiyo = randomUUID();
  // Sam logged Kiyomizu on Monday morning. Alex logged nothing that day.
  fake.stops.set(kiyo, {
    id: kiyo,
    trip_id: trip,
    place_id: 'kyoto-kiyomizu',
    day: DAY,
    arrived_at: '09:20',
    left_at: '10:30',
    est: false,
    note: null,
    logged_by: sam,
    created_at: `${DAY}T00:20:00.000Z`,
  });
  // Wednesday evening: Alex catches up from three photos taken on Monday.
  const a = await phone(fake, alex, { time: '2027-07-14T20:00:00' });
  await has(a, '#tl-title', /Kyoto/);
  await tap(a, '[data-action="tl-c-start"]');
  await a.setInputFiles(
    '.tl-catchpick input',
    ['kyoto-0930.jpg', 'kyoto-0942.jpg', 'kyoto-1410.jpg'].map(fx),
  );
  await a.waitForSelector('.lg-group');
  assert.equal(await a.locator('.lg-group').count(), 2, 'photos did not fall into two places');
  assert.match(await a.innerText('.lg-group:nth-of-type(2)'), /Kiyomizu[\s\S]*join it/);
  // Nothing leaves the phone before Alex says it is right.
  assert.equal(fake.files.size, 0);
  await tap(a, '.btn[data-action="tl-c-where"]');
  await a.fill('.tl-search', 'fushimi');
  await a.waitForSelector('#tl-pick [data-action="tl-choose"][data-id="kyoto-fushimi"]');
  await tap(a, '#tl-pick [data-action="tl-choose"][data-id="kyoto-fushimi"]');
  await tap(a, '[data-action="tl-c-commit"]');
  // Two photos join Sam's stop; the third makes a stop of Alex's own, its times worked out.
  await until(
    () => fake.photos.size === 3 && fake.files.size === 3 && fake.stops.size === 2,
    'the catch-up was not sent',
  );
  const fushimi = [...fake.stops.values()].find((x) => x.place_id === 'kyoto-fushimi');
  assert.deepEqual(
    [fushimi.logged_by, fushimi.day, fushimi.arrived_at, fushimi.left_at, fushimi.est],
    [alex, DAY, '13:55', '14:40', true],
  );
  const on = (id) => [...fake.photos.values()].filter((x) => x.stop_id === id).length;
  assert.deepEqual([on(kiyo), on(fushimi.id)], [2, 1]);
  assert.equal(fake.stops.get(kiyo).logged_by, sam, 'Sam’s stop changed hands');
  await has(a, '#tl-sync', /Sent/);

  // Sam sees the photos on their stop, and the shared story tells the day for the travellers.
  const b = await phone(fake, sam, { time: '2027-07-14T20:05:00', hash: `#/story/t-${trip}` });
  await has(b, '#app', /Kyoto[\s\S]*Alex[\s\S]*Sam/);
  await has(b, '#app', /Only the 2 travellers can see this/);
  await has(b, '#app', /Kiyomizu[\s\S]*Fushimi/);
  await fits(b);
  // The shared trip's story sits under Trip, a tap from its log. Sam's plan on this phone shares
  // its dates, so the plan is the trip's first stage, and with one trip there is no row of them.
  assert.equal(await b.getAttribute('.nav a.active', 'data-nav'), 'trip');
  assert.equal(await b.getAttribute('.tp-bar a[aria-current]', 'href'), `#/story/t-${trip}`);
  assert.deepEqual(await b.$$eval('.tp-bar a', (as) => as.map((x) => x.getAttribute('href'))), [
    '#/trip',
    `#/log?trip=${trip}`,
    `#/story/t-${trip}`,
  ]);
  assert.equal(await b.locator('.tp-trips').count(), 0);
  await b.evaluate(() => (location.hash = '#/log/2027-07-12'));
  await has(b, '.tl-list', /Kiyomizu[\s\S]*Fushimi/);
  await b.waitForFunction(
    () => document.querySelectorAll('.tl-list li:first-child .tg-shot img[src]').length === 2,
  );
  // After the trip, on a phone that never fetched its log, the plan still counts the trip as
  // logged: it is over, its story is where it stands, and the next trip can be planned.
  const c = await phone(fake, sam, { time: '2027-07-20T10:00:00', hash: '#/trip' });
  await has(c, '.tp-next', /This trip is over/);
  assert.equal(
    await c.getAttribute('.tp-bar a:has(.tp-now)', 'href'),
    `#/story/t-${trip}`,
    'the trip is not at its story',
  );
  // The page follows the list of trips whenever it comes, also once the plan is drawn: drawn
  // before the phone knew of the trip, the plan stands alone, then joins the trip.
  await c.evaluate(() => {
    tsEdit((d) => (d.list = []));
    route();
  });
  await has(c, '.tp-next', /These dates have passed/);
  await c.evaluate(() => {
    tpPullAt = 0;
    tpPull();
  });
  await has(c, '.tp-next', /This trip is over/);
  assert.equal(await c.getAttribute('.tp-bar a:has(.tp-now)', 'href'), `#/story/t-${trip}`);
  await done(a, b, c);
});

test('a refused change stays in sight, signing out warns about unsent changes, leaving a trip', async () => {
  const { fake, alex, sam } = friends();
  const trip = fake.trip('Kyoto', '2027-07-10', '2027-07-16', [alex, sam]),
    inari = randomUUID();
  fake.stops.set(inari, {
    id: inari,
    trip_id: trip,
    place_id: 'kyoto-fushimi',
    day: DAY,
    arrived_at: '08:30',
    left_at: '09:30',
    est: false,
    note: null,
    logged_by: alex,
    created_at: `${DAY}T00:30:00.000Z`,
  });
  const b = await phone(fake, sam);
  await has(b, '.tl-list', /Fushimi/);
  // With no signal Sam suggests a change, and meanwhile Alex removes the stop.
  await b.context().setOffline(true);
  await tap(b, '.tl-list [data-action="tl-fix"]');
  await b.fill('.tg-fix input[name="in"]', '08:15');
  await b.$eval('.tg-fix', (f) => f.requestSubmit());
  fake.stops.delete(inari);
  fake.trips.get(trip).log_version++;
  await b.context().setOffline(false);
  // The database turns it down: it is shown in plain words, with a way to let it go.
  await b.waitForSelector('.tg-stuck');
  assert.match(await b.innerText('.tg-stuck'), /your suggestion[\s\S]*removed/i);
  await tap(b, '.tg-stuck [data-action="tg-drop"]');
  assert.equal(await b.locator('.tg-stuck').count(), 0);

  // A change made with no signal, then signing out: Sam is asked first, and the change stays.
  await b.context().setOffline(true);
  await tap(b, '[data-action="tl-here"]');
  await b.evaluate(() => (location.hash = '#/account'));
  await b.waitForSelector('[data-action="acct-signout"]');
  await tap(b, '[data-action="acct-signout"]');
  await has(b, '.modal', /1 change has not been sent yet/);
  await tap(b, '.modal [data-action="acct-signout"][data-sure]');
  await b.waitForFunction(() => !localStorage.getItem('tandem-session-v1'));
  const kept = await b.evaluate(
    (id) => JSON.parse(localStorage.getItem('tandem-trips-v1:' + id)),
    sam,
  );
  assert.equal(kept.outbox.length, 1, 'the unsent change was lost on sign-out');
  assert.deepEqual(kept.trips, {}, 'the trip’s log stayed on the phone after signing out');

  // Alex leaves the trip: their part goes with them, and the phone's own log is back.
  const a = await phone(fake, alex);
  await has(a, '#tl-title', /Kyoto/);
  await tap(a, '[data-action="tg-people"]');
  await a.waitForSelector('[data-action="tg-leave"]');
  await tap(a, '[data-action="tg-leave"]');
  await tap(a, '[data-action="tg-leave-go"]');
  await waitToast(a, /You left the trip/);
  assert.ok(!fake.travellers.some((t) => t.account_id === alex));
  assert.equal(await a.innerText('#tl-title'), 'Kyoto');
  await done(a, b);
});

test('an invite link made from a trip: the new friend joins Tandem Roads and finds the trip waiting', async () => {
  const fake = fakeBackend();
  const alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    trip = fake.trip('Japan 2027', '2027-07-10', '2027-07-16', [alex, sam]);
  const a = await phone(fake, alex);
  await tap(a, '[data-action="tg-people"]');
  await a.waitForSelector('.tg-newlink');
  await tap(a, '.tg-newlink');
  await has(a, '.modal', /invites them onto “Japan 2027”/);
  await a.fill('#acct-note', 'Kim');
  await tap(a, '[data-action="acct-make-invite"]');
  await a.waitForSelector('#acct-link');
  const link = await a.inputValue('#acct-link');
  assert.equal(fake.invites.at(-1).trip_id, trip);

  // Kim opens it on their own phone, joins, and lands on the welcome with the trip waiting.
  const k = await openApp(browser, origin, { backend: fake, hash: '#/' + link.split('#/')[1] });
  await has(k, '.acct-kicker', /Alex invited you/);
  await k.fill('#acct-name', 'Kim');
  await k.selectOption('#acct-born-y', '1993');
  await k.fill('#acct-email', 'kim@example.test');
  await tap(k, '[data-acct-form="email"] [type="submit"]');
  await k.waitForSelector('#acct-code');
  await k.fill('#acct-code', fake.codes.get('kim@example.test'));
  await k.waitForFunction(() => location.hash === '#/welcome');
  await has(k, '.acct-welcome .soc-needs', /Alex invited you to travel/);
  await has(k, '.acct-welcome .soc-needs', /The others say yes first/);
  // The trip's name points at Japan, so the invite carries a picture of it.
  assert.equal(await k.locator('.acct-welcome .tg-invite-pic img').count(), 1);
  assert.equal(await k.locator('.acct-welcome [data-action="tg-join"]').count(), 0);
  const kim = fake.travellers.find((t) => t.trip_id === trip && t.status === 'invited');
  assert.equal(kim?.invited_by, alex, 'Kim was not invited onto the trip by Alex');
  // Sam says yes too; Kim joins from the Feed, and a trip still to come opens on its plan.
  fake.approvals.push({ trip_id: trip, invitee_id: kim.account_id, traveller_id: sam });
  await k.evaluate(() => (location.hash = '#/feed'));
  await k.waitForSelector('#tg-needs [data-action="tg-join"]:not([disabled])');
  await tap(k, '#tg-needs [data-action="tg-join"]');
  await waitToast(k, /the plan you make together/);
  await k.waitForFunction((t) => location.hash === `#/plan/${t}`, trip);
  // The first look at the plan leads with the route, before evening up.
  await k.waitForSelector('#pl-body .pl-routebox');
  assert.ok(
    await k.evaluate(
      () =>
        !document.querySelector('.ge-row') ||
        document
          .querySelector('.pl-routebox')
          .compareDocumentPosition(document.querySelector('.ge-row')) &
          Node.DOCUMENT_POSITION_FOLLOWING,
    ),
    'Even up came before the route on a plan with nothing paid yet',
  );
  await done(a, k);
});

test('photos on a group trip: one tap from Today joins a friend’s visit by time, a new place works with no signal', async () => {
  const fake = onTrip(`${DAY}T15:00:00`),
    alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip('Kyoto', '2027-07-10', '2027-07-16', [alex, sam]),
    kiyo = randomUUID();
  fake.stops.set(kiyo, {
    id: kiyo,
    trip_id: trip,
    place_id: 'kyoto-kiyomizu',
    day: DAY,
    arrived_at: '09:20',
    left_at: '10:30',
    est: false,
    note: null,
    logged_by: sam,
    created_at: `${DAY}T00:20:00.000Z`,
  });
  // Today on the Route tab: the camera tile belongs to the group's trip.
  const a = await phone(fake, alex, { time: `${DAY}T15:00:00`, hash: '#/trip' });
  await a.waitForSelector(`.rd-today .sn-row[data-trip="${trip}"]`);
  await a.setInputFiles('.sn-row input.sn-pick', fx('kyoto-0930.jpg'));
  await a.waitForSelector('#tg-bar .tg-logs');
  await waitToast(a, /first photo, at Kiyomizu/);
  await until(
    () => fake.photos.size === 1 && [...fake.photos.values()][0].stop_id === kiyo,
    'the photo did not join Sam’s visit',
  );
  assert.equal(fake.stops.get(kiyo).logged_by, sam, 'Sam’s stop changed hands');
  // No signal: a photo that fits no visit asks where, and is kept until signal returns.
  await a.context().setOffline(true);
  await a.setInputFiles('.lg-here input.sn-pick', fx('kyoto-1410.jpg'));
  await a.waitForSelector('.modal .sn-where');
  await tap(a, '.sn-opt[data-action="sn-at"]');
  await a.waitForFunction(() => document.querySelectorAll('.lg-card img.tl-photo[src]').length);
  assert.equal(fake.stops.size, 1, 'sent with no signal');
  await a.context().setOffline(false);
  await refresh(a);
  await until(() => fake.stops.size === 2 && fake.photos.size === 2, 'not sent once back online');
  const mine = [...fake.stops.values()].find((x) => x.id !== kiyo);
  assert.deepEqual([mine.logged_by, mine.arrived_at, mine.left_at], [alex, '14:05', null]);
  // Back on Today, both photos sit in the day's row.
  await a.evaluate(() => (location.hash = '#/trip'));
  await a.waitForFunction(
    () => document.querySelectorAll('.sn-row .sn-shot img.tl-photo[src]').length === 2,
  );
  assert.deepEqual(a.errors, []);
  await a.context().close();
});
