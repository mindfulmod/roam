// Browser checks for the newer features on a trip shared by friends (src/plan.js, src/tells.js,
// src/comego.js, src/soon.js, src/longtrip.js), two or three phones on one trip against the stand-in
// (tests/fake-backend.mjs): how a route is travelled reaches everyone, one person's flight, hours and
// early way home stay their own, and what someone can't eat or when they work is told only by them.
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
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

// Friends on one trip, the stand-in's clock at `now`.
function group(names, plan, now) {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(now) + (Date.now() - t0) }),
    ids = names.map((n) => fake.member(n)),
    days = plan.trip.reduce((n, c) => n + plan.days[c], plan.trip.length - 1);
  for (const id of ids.slice(1)) fake.befriend(ids[0], id);
  const trip = fake.trip('Our trip', plan.startDate, shift(plan.startDate, days - 1), ids);
  return { fake, ids, plan, trip, now, open: [] };
}
async function phone(g, who, { state = {}, tz = 'UTC', keep = {} } = {}) {
  const page = await openApp(browser, origin, {
    backend: g.fake,
    session: { ...g.fake.sessionFor(g.ids[who]), expires_at: LATER },
    state: { ...g.plan, ...state, with: g.trip },
    hash: '#/trip',
    tz,
    viewport: PHONE,
  });
  await page.evaluate((x) => {
    for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
  }, keep);
  await page.clock.install({ time: new Date(g.now) });
  await page.reload();
  g.open.push(page);
  await sync(page);
  return page;
}
// What waits is sent, and what the others sent is fetched and drawn.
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
  page.evaluate((s) => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' '), sel);
const read = (page, f) => page.evaluate(f);

const GREECE = {
  trip: ['athens', 'naxos', 'santorini'],
  days: { athens: 3, naxos: 4, santorini: 4 },
  startDate: '2027-07-10',
};

test('a last night in Athens, a night boat and a car are the whole group’s', async () => {
  const g = group(['Alex', 'Sam'], GREECE, '2027-05-01T09:00:00Z'),
    [a, b] = [await phone(g, 0), await phone(g, 1, { state: { wheels: ['naxos', 'rome'] } })];
  await tap(a, '.bt-ask');
  await read(a, () => {
    S.wheels = ['naxos'];
    persist();
  });
  await sync(a);
  await sync(b);
  const said = () => [rdDates().all, rdDayList().length, S.back, S.wheels.sort()],
    [x, y] = [await read(a, said), await read(b, said)];
  assert.equal(x[2], 'athens');
  assert.deepEqual(y.slice(0, 3), x.slice(0, 3), 'the same days and the same way home');
  assert.deepEqual(y[3], ['naxos', 'rome'], 'a car kept for another trip stays');
  // The trip's own dates and "Who's there when" count the way back too.
  assert.equal(g.fake.trips.get(g.trip).ends_on, x[0]);
  assert.equal(await read(b, () => cgSpan(plView(S.with)).last), x[0]);
  // Left out again by the other one.
  await tap(b, '.bt-back [data-back=""]');
  await sync(b);
  await sync(a);
  assert.equal(await read(a, () => S.back), '');
  await done(g);
});

test('a trip from before keeps what each phone had, until someone says', async () => {
  const g = group(['Alex', 'Sam'], GREECE, '2027-05-01T09:00:00Z');
  // As an older app sent it: no word on how it is travelled.
  g.fake.routes.set(g.trip, {
    cities: [
      { city: 'athens', days: 2 },
      { city: 'naxos', days: 4 },
    ],
    starts_on: '2027-07-10',
    rev: 1,
    updated_by: g.ids[0],
    updated_at: '2027-04-01T09:00:00Z',
  });
  const b = await phone(g, 1, { state: { back: 'athens' } });
  assert.deepEqual(await read(b, () => [S.trip, S.back]), [['athens', 'naxos'], 'athens']);
  await done(g);
});

test('how far a long trip is fixed is the same on both phones', async () => {
  const plan = {
      trip: ['lima', 'cusco', 'la-paz', 'santiago', 'buenos-aires', 'rio-de-janeiro'],
      days: Object.fromEntries(
        ['lima', 'cusco', 'la-paz', 'santiago', 'buenos-aires', 'rio-de-janeiro'].map((c) => [
          c,
          7,
        ]),
      ),
      startDate: '2027-02-01',
    },
    g = group(['Alex', 'Sam'], plan, '2026-12-01T09:00:00Z'),
    [a, b] = [await phone(g, 0), await phone(g, 1)];
  await read(a, () => {
    S.firm = 'cusco';
    persist();
  });
  await sync(a);
  await sync(b);
  assert.equal(await read(b, () => S.firm), 'cusco');
  assert.equal(await read(b, () => ltLoose()), true);
  await done(g);
});

const LISBON = {
  trip: ['lisbon', 'porto'],
  days: { lisbon: 4, porto: 3 },
  startDate: '2027-04-16',
  checklist: ['pl-days'],
  budget: { origin: 'montreal', currency: 'CAD' },
};

test('one night flight: only you start later, or all of you', async () => {
  const g = group(['Alex', 'Sam'], LISBON, '2027-03-01T09:00:00Z'),
    a = await phone(g, 0);
  await tap(a, '[data-action="ps-step"][data-id="dates"]');
  assert.equal(await a.locator('.lm-night button').count(), 2);
  await tap(a, '.lm-night [data-action="fe-mine"]');
  assert.match(await text(a, '.toast'), /You join on 17 Apr\. The trip stays as it is/);
  await sync(a);
  const b = await phone(g, 1);
  assert.equal(await read(b, () => S.startDate), '2027-04-16', 'nobody else is moved');
  assert.equal(await read(a, () => S.startDate), '2027-04-16');
  assert.equal(await read(a, () => cgMine().from), '2027-04-17');
  assert.equal(await read(a, () => lmNight()), '', 'answered, so not asked again');
  await tap(b, '[data-action="ps-step"][data-id="dates"]');
  await tap(b, '.lm-night [data-action="fe-move"]');
  await sync(b);
  await sync(a);
  assert.equal(await read(a, () => S.startDate), '2027-04-17', 'all of us moves it for everyone');
  await done(g);
});

test('joining the others tomorrow: tonight’s flight leads Trip and home', async () => {
  const g = group(['Alex', 'Sam'], LISBON, '2027-04-17T16:00:00Z');
  g.fake.parties.push({
    trip_id: g.trip,
    account_id: g.ids[1],
    arrives_on: '2027-04-18',
    arrives_at: '10:30',
    leaves_on: null,
    leaves_at: null,
    adults: 0,
    kids: 0,
  });
  const ticket = [
      {
        id: 'tflight001',
        kind: 'flight',
        title: 'TS 480',
        day: '2027-04-17',
        at: '22:15',
        imgs: [],
      },
    ],
    b = await phone(g, 1, {
      tz: 'America/Toronto',
      keep: { 'tr-tickets': JSON.stringify(ticket) },
    });
  const card = await text(b, '.lm-fly');
  assert.match(card, /Fly to Lisbon.*TS 480/);
  assert.match(card, /7:15/, 'at the airport three hours before');
  assert.match(await text(b, '.cg-wait'), /You join tomorrow/);
  assert.ok(
    (await read(b, () => caList().map((x) => x.day))).every((d) => d >= '2027-04-17'),
    'the calendar has nothing of theirs from before',
  );
  await b.evaluate(() => (location.hash = '#/'));
  await b.waitForSelector('.hn-ticket');
  assert.match(await text(b, '.hn-ticket'), /TS 480/);
  await done(g);
});

test('home before the others: the cities they are in stay put', async () => {
  const g = group(
    ['Alex', 'Sam'],
    {
      trip: ['tokyo', 'kyoto', 'osaka'],
      days: { tokyo: 3, kyoto: 3, osaka: 3 },
      startDate: '2027-04-05',
    },
    '2027-04-10T09:00:00Z',
  );
  g.fake.parties.push({
    trip_id: g.trip,
    account_id: g.ids[1],
    arrives_on: null,
    arrives_at: null,
    leaves_on: '2027-04-07',
    leaves_at: null,
    adults: 0,
    kids: 0,
  });
  const [a, b] = [await phone(g, 0), await phone(g, 1)];
  assert.match(await text(b, '.cg-wait'), /You’re home/);
  assert.equal(await read(a, () => ltStuck()), 2);
  assert.equal(await read(b, () => ltStuck()), 2);
  assert.equal(await read(b, () => ltHeld('kyoto')), true);
  await done(g);
});

const WORK = {
  trip: ['singapore'],
  days: { singapore: 5 },
  startDate: '2027-04-05',
};

test('work hours: never in the days you share, only on your own days, told only by you', async () => {
  const g = group(['Alex', 'Sam'], WORK, '2027-03-01T09:00:00Z'),
    a = await phone(g, 0, { state: { work: { on: true, days: {}, pays: [] } } }),
    b = await phone(g, 1),
    plain = await read(b, () =>
      citySchedule(C.singapore).bins.map((x) => x.items.map((p) => p.id)),
    );
  await tap(a, '[data-action="dy-share"]');
  await sync(a);
  await sync(b);
  assert.deepEqual(
    await read(b, () => Object.values(S.agreed.singapore).map((d) => d.map(([id]) => id))),
    plain,
    'the days Sam would have had anyway',
  );
  assert.equal(await read(a, () => S.work.on), true);
  const all = JSON.stringify(await read(b, () => plView(S.with)));
  assert.ok(!/"09:00"|"tells":\[\{/.test(all), 'nothing of the hours is in what Sam’s phone has');
  // Coming a day later: no guess at work before that.
  await read(a, () =>
    plQueue(S.with, [
      {
        k: 'p:gparty',
        row: {
          arrives_on: '2027-04-06',
          arrives_at: null,
          leaves_on: null,
          leaves_at: null,
          adults: 0,
          kids: 0,
        },
      },
    ]),
  );
  assert.ok((await read(a, () => Object.keys(bzHours()))).every((d) => d > '2027-04-06'));
  // Told, changed, taken back.
  await tap(a, '[data-action="bz-open"]');
  await a.waitForSelector('.bz-sheet .gk-tell');
  assert.equal(
    await a.getAttribute('.gk-tell', 'aria-checked'),
    'false',
    'off until you turn it on',
  );
  await tap(a, '.gk-tell');
  await sync(a);
  await sync(b);
  const told = () => gkOthers()[0]?.work,
    before = await read(b, told);
  assert.deepEqual(before, await read(a, () => gkWork(bzHours())));
  const day = Object.keys(before)[0];
  await tap(a, '[data-action="bz-open"]');
  await tap(a, `.bz-flip[data-id="${day}"]`);
  await sync(a);
  await sync(b);
  assert.equal((await read(b, told))[day], undefined, 'a day switched off is off there too');
  await read(a, () => bzOff());
  await sync(a);
  await sync(b);
  assert.equal(await read(b, told), undefined, 'no longer working is no longer told');
  await done(g);
});

test('an allergy told to the group: left out of a friend’s days, and gone when taken back', async () => {
  const plan = { trip: ['bangkok'], days: { bangkok: 4 }, startDate: '2027-04-05' },
    g = group(['Alex', 'Sam', 'Noor'], plan, '2027-03-01T09:00:00Z'),
    a = await phone(g, 0),
    b = await phone(g, 1),
    clash = () => fdClash(P['bangkok-thipsamai-maha-chai-road'])?.k || '';
  assert.equal(await read(b, clash), '');
  await read(a, () => withTap(() => foodOpen('bangkok')));
  await a.waitForSelector('.fd-pick');
  assert.equal(await a.locator('.gk-tell').count(), 0, 'nothing to tell yet');
  await tap(a, '[data-key="allergic:peanut"]');
  await tap(a, '.fd-pen');
  assert.match(await text(a, '.fd-fine'), /this phone only/);
  await sync(b);
  assert.equal(await read(b, clash), '', 'a food card is nobody else’s business');
  await tap(a, '.gk-tell');
  await sync(a);
  await sync(b);
  assert.equal(await read(b, clash), 'peanut');
  assert.equal(await read(b, () => fdReadyRow()), null, 'no list of pens for someone without one');
  assert.equal(await read(b, () => fdOwn()), false);
  await read(b, () => {
    tripTab = 'together';
    route();
  });
  assert.match(await text(b, '.gk-card'), /Alex Allergic to peanuts\. Carries a pen/);
  assert.equal(await b.locator('.gk-card [data-action="gk-open"]').count(), 1);
  await read(b, () => openPlace('bangkok-thipsamai-maha-chai-road'));
  assert.match(await text(b, '.fd-place'), /Usually has peanuts For someone on your trip/);
  assert.equal(await b.locator('.fd-place button').count(), 0, 'Sam has no card to show');
  await read(b, () => closeModal());
  // A second phone of Alex's, with no food card on it, leaves what was told alone.
  const a2 = await phone(g, 0);
  await read(a2, () => persist());
  await sync(a2);
  assert.equal(g.fake.tells.find((x) => x.account_id === g.ids[0]).food.allergic[0], 'peanut');
  // Emptied on the phone that has it: taken back everywhere.
  await read(a, () => fdSave({ dont: [], allergic: [], pen: false }, 0));
  await sync(a);
  await sync(b);
  assert.equal(await read(b, clash), '');
  assert.equal(await b.locator('.gk-card').count(), 0);
  await done(g);
});

test('step-free ways in, once told, hold for a friend’s days; over, nothing is kept', async () => {
  const plan = { trip: ['rome'], days: { rome: 5 }, startDate: '2027-04-05' },
    g = group(['Alex', 'Sam'], plan, '2027-03-01T09:00:00Z'),
    [a, b] = [await phone(g, 0, { state: { chair: true } }), await phone(g, 1)],
    steps = () =>
      citySchedule(C.rome)
        .bins.flatMap((x) => x.items)
        .filter((p) => whLevel(p) === 0).length;
  assert.ok((await read(b, steps)) > 0);
  await read(a, () => gkSay('pace', gkHave().pace));
  await sync(a);
  await sync(b);
  assert.equal(await read(b, steps), 0);
  assert.equal(await read(b, () => Boolean(S.chair)), false, 'no wheelchair row for Sam');
  // Months later, with no signal since: nothing of Alex's is used or kept.
  await b.clock.setFixedTime(new Date('2027-05-01T09:00:00Z'));
  assert.equal(await read(b, () => gkOthers().length), 0);
  await read(b, () => plPull(S.with));
  assert.equal(await read(b, () => tsStore().trips[S.with].plan.tells.length), 0);
  await done(g);
});

test('a boat picked on one phone is one tap from everyone’s', async () => {
  const g = group(['Alex', 'Sam'], GREECE, '2027-07-13T06:00:00Z'),
    [a, b] = [await phone(g, 0), await phone(g, 1)],
    at = () => tvTrainAt('2027-07-13', C.athens, C.naxos);
  await read(a, () => {
    const x = document.querySelector('.tv-today [data-tv-time]');
    x.value = '07:25';
    x.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sync(b);
  assert.notEqual(await read(b, at), 445);
  await tap(a, '.tv-today [data-action="tv-tell"]');
  assert.equal(await a.locator('.tv-today .tv-tell').count(), 0);
  await sync(a);
  await sync(b);
  assert.equal(await read(b, at), 445);
  await done(g);
});

test('a festival day swapped, and the swap undone, on every phone', async () => {
  const plan = { trip: ['kyoto'], days: { kyoto: 5 }, startDate: '2027-07-15' },
    g = group(['Alex', 'Sam'], plan, '2027-05-01T09:00:00Z'),
    a = await phone(g, 0),
    b = await phone(g, 1),
    ids = await read(a, () => {
      const all = C.kyoto.items.map((p) => P[p.id]),
        near = all.filter(
          (p) => hav(C.kyoto, p) < 8 && !p.excursion && p.duration < 4 && !p.crowd?.shut,
        );
      return [all.find((p) => hav(C.kyoto, p) > 25), ...near].slice(0, 5).map((p) => p.id);
    });
  // The far one on 17 July, the morning of the Gion floats.
  await a.evaluate(([far, ...near]) => {
    near.splice(2, 0, far);
    S.agreed.kyoto = Object.fromEntries(near.map((id, i) => [i + 1, [[id, '']]]));
    persist();
  }, ids);
  await sync(a);
  await tap(a, '[data-action="dy-share"]');
  await sync(a);
  await sync(b);
  const days = () => JSON.stringify(S.agreed.kyoto),
    was = await read(b, days);
  assert.equal(was, await read(a, days));
  await read(b, () => (document.querySelectorAll('.daycard')[2].open = true));
  await tap(b, '[data-action="hd-swap"]');
  await sync(b);
  await sync(a);
  assert.notEqual(await read(a, days), was);
  assert.equal(await read(a, days), await read(b, days));
  await tap(b, '.toast button');
  await sync(b);
  await sync(a);
  assert.equal(await read(b, days), was);
  assert.equal(await read(a, days), was);
  await done(g);
});

test('a poster drawn before the log has come still has all of you, each in one colour', async () => {
  const g = group(['Alex', 'Sam', 'Noor', 'Kai', 'Mia', 'Leo'], WORK, '2027-03-01T09:00:00Z'),
    a = await phone(g, 0);
  const who = await read(a, () => {
    tsEdit((d) => void delete d.trips[S.with].log);
    return poOf(tpTrips().find((t) => t.id === S.with)).who;
  });
  assert.equal(who.length, 6);
  assert.equal(new Set(who.map((x) => x.c)).size, 6);
  await done(g);
});
