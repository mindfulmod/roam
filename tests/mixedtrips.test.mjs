// Kinds of trip together, and one after the other (26 Dec 2026): a wedding in a ski week, a walk that
// moves, a ski week in the town of last summer's walk, an Undo with another plan open. Each of these
// once lost or mixed something up. Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const budget = { origin: 'toronto', currency: 'CAD' },
  WALK = { trip: ['chamonix'], days: { chamonix: 10 }, startDate: '2027-07-09', people: 3, budget },
  SKI = {
    trip: ['whistler'],
    days: { whistler: 7 },
    startDate: '2027-02-06',
    people: 4,
    budget,
    ski: { on: true, first: 2, none: 1, days: {} },
  },
  WED = { on: true, name: 'Ann and Bo', day: '2027-02-09', at: '16:00' },
  BEDS = {
    on: true,
    way: 'week',
    gap: 1,
    beds: {
      't-contamines': { n: 'Refuge de Nant Borrant', ok: true, day: '2027-07-10' },
      't-chapieux': { n: 'Refuge des Mottets', ok: true, day: '2027-07-11' },
      't-elisabetta': { n: 'Rifugio Elisabetta', ok: false },
    },
  };
async function phone(state, { walk, hash = '#/trip', ...o } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz: 'America/Toronto', ...o });
  await page.clock.install({ time: new Date('2026-12-26T15:00:00Z') });
  await page.evaluate((w) => w && localStorage.setItem('tr-tmb', JSON.stringify(w)), walk);
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const read = (page, f, x) => page.evaluate(f, x);
const tap = (page, sel) => read(page, (s) => document.querySelector(s).click(), sel);
const text = (page, sel) =>
  read(page, (s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ') || '', sel);
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('a change can only be taken back on the plan it was made on', async () => {
  const page = await phone({
    trip: ['tokyo', 'kyoto'],
    days: { tokyo: 4, kyoto: 4 },
    startDate: '2027-07-10',
    budget,
  });
  const move = () =>
    read(page, () => {
      S.startDate = '2027-08-10';
      chDone();
    });
  await move();
  assert.equal(await read(page, () => chBack().length), 1);
  await read(page, () =>
    asStart({ trip: ['rome'], days: { rome: 4 }, startDate: '2027-03-02' }, 'Rome.'),
  );
  assert.equal(await read(page, () => chBack().length), 0);
  await read(page, () => chUndo());
  assert.deepEqual(await read(page, () => [S.trip, S.aside.map((p) => p.trip)]), [
    ['rome'],
    [['tokyo', 'kyoto']],
  ]);
  await done(page);
});

test('a walk belongs to its plan: a ski week in the same town is no walk', async () => {
  const page = await phone(WALK, { walk: BEDS });
  assert.deepEqual(await read(page, () => cmnLive().map((x) => x.id)), ['tmb']);
  // A new walk is put on another plan first, from its own page: every plan then knows its own.
  await read(page, () => {
    wkSet('tmb', true);
    persist();
    asStart(
      {
        trip: ['chamonix'],
        days: { chamonix: 6 },
        startDate: '2027-02-06',
        ski: { ...S.ski, on: true },
      },
      'Ski.',
    );
  });
  assert.deepEqual(await read(page, () => cmnLive()), []);
  assert.doesNotMatch(await text(page, '#day-plans'), /17 km|Nant Borrant/);
  await read(page, () => asTake(S.aside[0].id));
  assert.deepEqual(await read(page, () => cmnLive().map((x) => x.id)), ['tmb']);
  await done(page);
});

test('a journey put on in place of a trip: the trip waits whole, its wedding with it', async () => {
  const page = await phone(
    { ...SKI, wed: WED, checklist: ['rd-flights'] },
    { hash: '#/journey/tmb' },
  );
  await page.fill('#cmn-from', '2027-07-20');
  await tap(page, '[data-action="cmn-plan"]');
  assert.match(await text(page, '.modal'), /Whistler waits in Your trips/);
  await tap(page, '[data-action="cmn-plan-yes"]');
  assert.deepEqual(
    await read(page, () => [S.trip, S.wed.on, S.ski.on, S.checklist, S.walks, S.loose]),
    [['chamonix'], false, false, [], ['tmb'], {}],
  );
  assert.equal(await read(page, () => S.aside[0].wed.name), 'Ann and Bo');
  await tap(page, '.toast button');
  assert.deepEqual(await read(page, () => [S.trip, S.wed.name, S.aside]), [
    ['whistler'],
    'Ann and Bo',
    [],
  ]);
  await done(page);
});

test('a walk moved by a month: its beds are not booked until the huts are told', async () => {
  const page = await phone(WALK, { walk: BEDS });
  await read(page, () => {
    S.startDate = '2027-08-09';
    chDone();
  });
  assert.match(await text(page, '.chg-card'), /1 booking to change.*2 beds on the walk/);
  const words = () => read(page, () => cmnSendText(cmnState('tmb')));
  assert.match(await words(), /Nant Borrant \(booked for 10 Jul\)/);
  await tap(page, '[data-action="chg-did"]');
  assert.match(await words(), /Nant Borrant\n/);
  assert.equal(await read(page, () => cmnAll('tmb').beds['t-chapieux'].day), '2027-08-11');
  await tap(page, '.toast button');
  assert.match(await words(), /booked for 10 Jul/);
  // Moved back, all is right again.
  await read(page, () => {
    S.startDate = '2027-07-09';
    chDone();
  });
  assert.match(await words(), /Nant Borrant\n/);
  assert.equal(await read(page, () => chList().length), 0);
  await done(page);
});

test('nobody skis on the day of the wedding, or the slow one after it', async () => {
  const page = await phone({ ...SKI, wed: WED });
  assert.deepEqual(await read(page, () => swDays(C.whistler)), [2, 3, 6]);
  assert.doesNotMatch(
    await read(page, () => document.querySelectorAll('.daycard')[3].textContent),
    /Lifts|Lesson|more than fits/,
  );
  await done(page);
});

test('two drop out of a ski week: never more skiers than travellers', async () => {
  const page = await phone(SKI);
  await read(page, () => {
    S.people = 2;
    persist();
    rerenderTrip();
  });
  await tap(page, '[data-action="sw-open"]');
  assert.equal((await text(page, '.sw-who')).replace(/\D/g, ''), '020');
  assert.match(await read(page, () => swCostWords(C.whistler, 7, 2)), /for 2 .*lessons for 2/);
  await done(page);
});

test('“Come a day sooner” leaves every day on its date, and Undo puts the numbers back', async () => {
  const page = await phone(
    {
      ...WALK,
      agreed: { chamonix: { 10: [['chamonix-cha-midi', '10:00']] } },
      ski: { on: true, first: 0, none: 0, days: { chamonix: [10] } },
      wed: { on: true, day: '2027-07-09' },
    },
    { walk: BEDS },
  );
  const at = () =>
    read(page, () => [
      S.startDate,
      Object.keys(S.agreed.chamonix),
      S.ski.days.chamonix,
      cmnState('tmb').from,
      chList().length,
    ]);
  const was = ['2027-07-09', ['10'], [10], '2027-07-10', 0];
  assert.deepEqual(await at(), was);
  await tap(page, '[data-action="wg-fix"][data-id="sooner"]');
  assert.deepEqual(await at(), ['2027-07-08', ['11'], [11], '2027-07-10', 0]);
  await tap(page, '.toast button');
  assert.deepEqual(await at(), was);
  await done(page);
});

test('a day with a place this version does not know opens without it', async () => {
  const page = await phone({
    ...WALK,
    agreed: { chamonix: { 2: [['chamonix-from-a-newer-app', '10:00']] } },
  });
  assert.equal(await read(page, () => document.querySelectorAll('.daycard').length), 10);
  await done(page);
});

test('very large text: the hours of a day never lie over its words', async () => {
  const over = (page, sel) =>
    read(
      page,
      (s) =>
        [...document.querySelectorAll(s)].filter((li) => {
          const box = (el) => {
              const r = document.createRange();
              r.selectNodeContents(el);
              return r.getBoundingClientRect();
            },
            [a, b] = [li.querySelector('time'), li.querySelector('span')].map(box);
          return a.right > b.left + 1 && a.bottom > b.top + 4 && b.bottom > a.top + 4;
        }).length,
      sel,
    );
  const big = { textScale: 200, viewport: { width: 360, height: 740 } };
  let page = await phone({ ...SKI, wed: WED }, big);
  await tap(page, '[data-action="wg-open"]');
  assert.equal(await over(page, '.wg-sheet .wg-road li'), 0);
  await done(page);
  page = await phone(
    {
      trip: ['tokyo'],
      days: { tokyo: 5 },
      startDate: '2027-07-10',
      budget,
      saved: ['tokyo-disneysea'],
    },
    big,
  );
  await tap(page, '[data-action="fw-open"]');
  assert.ok(await read(page, () => document.querySelectorAll('.modal .fw-steps li').length > 4));
  assert.equal(await over(page, '.modal .fw-steps li'), 0);
  await done(page);
  page = await phone(WALK, { ...big, walk: BEDS, hash: '#/journey/tmb?step=t-chapieux' });
  assert.ok(
    await read(
      page,
      () => document.querySelector('#cmn-own').getBoundingClientRect().right <= innerWidth,
    ),
  );
  await done(page);
});
