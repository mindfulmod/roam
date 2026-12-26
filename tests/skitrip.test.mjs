// A ski week in Whistler for four from Toronto, lived through: one skis well, two never have, one
// doesn't. From the search to the lifts, with who is where each day, the lift passes in the total, and
// no lake paddling in February.
// Run `npm run build` first; `npm test` does both.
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

const PLAN = {
  trip: ['whistler'],
  days: { whistler: 7 },
  startDate: '2027-02-06',
  people: 4,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
  stays: { whistler: { label: 'Our condo', lat: 50.1168, lon: -122.9535 } },
  ski: { on: true, first: 2, none: 1, days: {} },
};
const HOME = { tz: 'America/Toronto' };
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'America/Vancouver' } = {}) {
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
const names = (page, id = 'whistler') =>
  page.evaluate((x) => citySchedule(C[x]).bins.map((b) => b.items.map((p) => p.id)), id);
const NOW = '2026-12-25T10:00:00-05:00';

test('asked for in one line: a plan with ski days, and no town that has no lifts', async () => {
  const page = await phone(NOW, { ...HOME, state: {}, hash: '#/' });
  const ask = (q) => page.evaluate((x) => searchSuggest(x), q);
  const [plan] = await ask('ski whistler feb 6 week for 4 with two beginners and one non skier');
  assert.equal(plan.label, 'Plan Whistler: Sat 6 Feb, 7 days');
  assert.match((await ask('whistler february 7 days'))[0].label, /Sat 6 Feb, 7 days/);
  const japan = (await ask('ski japan')).map((x) => x.label).join();
  for (const town of ['Niseko', 'Hakuba', 'Nozawa Onsen']) assert.ok(japan.includes(town));
  assert.equal((await ask('niseko'))[0].id, 'niseko');
  for (const q of ['aspen', 'ski furano']) assert.match((await ask(q))[0].label, /isn’t here yet/);
  const canada = (await ask('ski canada')).map((x) => x.label).join();
  for (const town of ['Whistler', 'Banff', 'Mont-Tremblant']) assert.ok(canada.includes(town));
  assert.equal((await ask('learn to ski'))[0].label, 'Skiing');
  await page.evaluate((id) => lmGo(id), plan.id);
  assert.deepEqual(await page.evaluate(() => [S.trip, S.people, S.ski]), [
    ['whistler'],
    4,
    { on: true, first: 2, none: 1, days: {} },
  ]);
  await done(page);
});

test('the week: four ski days, an easy one after three, nothing from the summer', async () => {
  const page = await phone(NOW, HOME),
    days = await names(page),
    ski = 'whistler-wh-skiing';
  assert.deepEqual(
    days.map((d) => d.includes(ski)),
    [false, true, true, true, false, true, false],
  );
  const all = days.flat().join();
  assert.ok(!/lakes|garibaldi|bike/.test(all), all);
  assert.deepEqual(days[4], ['whistler-lost-lake-snow', 'whistler-tube-park']);
  // Somewhere new each day for the one who doesn't ski, never where it is shut that day.
  const off = await page.evaluate(() =>
    [...swOff(C.whistler)].map(([n, p]) => [n, p.id, crShutOn(p, swDate(C.whistler, n))]),
  );
  assert.equal(off.length, 4);
  assert.equal(new Set(off.map((x) => x[1])).size, 4);
  assert.ok(off.every((x) => !x[2]));
  // The three lessons run on, then the beginners go by themselves.
  const says = await page.evaluate(() => [2, 4, 6].map((n) => swTracks(C.whistler, n)[1].say));
  assert.deepEqual(says, [
    'Lesson 10:15 am to 3:15 pm',
    'Lesson 10:15 am to 3:15 pm',
    'Easy green runs',
  ]);

  // Passes for three, skis for three, lessons for two.
  const line = await page.evaluate(() => tripCost().lines.find((l) => l.part === 'ski'));
  assert.equal(line.sub, '4 days for 3 · passes, skis and lessons for 2');
  assert.ok(
    await page.evaluate(
      () =>
        Math.abs(cityCost(C.whistler, 7).parts.ski[0] - toUSD((219 + 64) * 12 + 701 * 2, 'CAD')) <
        1,
    ),
  );

  // By when to buy, and an insurance that says what a rescue costs.
  const rows = await page.evaluate(() =>
    rdItems().filter((r) => ['ski', 'insurance'].includes(r.id)),
  );
  assert.equal(rows.find((r) => r.id === 'ski').short, 'Buy passes by Sun 10 Jan');
  assert.match(rows.find((r) => r.id === 'insurance').more, /CA\$848.*CA\$4,394/);
  // A ski day says what comes after the lifts, not twice the same two places.
  const peeks = await page.evaluate(() =>
    [...document.querySelectorAll('.day-peek')].slice(0, 3).map((x) => x.textContent),
  );
  assert.equal(new Set(peeks).size, 3);
  for (const x of peeks) assert.match(x, /^Then /);
  await done(page);
});

test('one sheet: who skis, which days, and what is not confirmed', async () => {
  const page = await phone(NOW, HOME);
  await page.click('.bz-pace[data-action="sw-open"]');
  const sheet = () => text(page, '.sw-sheet');
  assert.match(await sheet(), /Price not confirmed/);
  assert.match(await sheet(), /Book by Sun 10 Jan/);
  await page.click('.sw-day[data-n="4"]');
  assert.deepEqual(await page.evaluate(() => S.ski.days.whistler), [2, 3, 6]);
  await page.click('[data-action="sw-who"][data-key="none"][data-dir="-1"]');
  assert.equal(await page.evaluate(() => S.ski.none), 0);
  await page.click('[data-action="sw-off"]');
  assert.equal(await page.evaluate(() => S.ski.on), false);
  await page.click('.toast button');
  assert.equal(await page.evaluate(() => S.ski.on), true);
  await done(page);

  // Not said to be a ski trip: one tap away in the season, never offered in July.
  const quiet = await phone(NOW, { ...HOME, state: { ...PLAN, ski: undefined } });
  assert.match(await text(quiet, '.bz-pace'), /Here to ski\?/);
  await done(quiet);
  const july = await phone(NOW, { ...HOME, state: { ...PLAN, startDate: '2027-07-10' } });
  assert.equal(await july.evaluate(() => swPaceHtml()), '');
  assert.ok(!/skiing|apres/.test((await names(july)).flat().join()));
  await done(july);
});

// Newer time zone data keeps British Columbia seven hours behind London all year, older data eight in
// winter. The times below hold with either.
test('Today: at the lifts before they open, together again, boots off', async () => {
  const am = await phone('2027-02-08T07:40:00-07:00');
  const card = await text(am, '.sw-today');
  assert.match(card, /Lifts 9 am to 4 pm/);
  assert.match(card, /Lesson 10:15 am to 3:15 pm/);
  assert.match(card, /Meet 4:30 pm/);
  assert.match(card, /Avalanche forecast/);
  assert.match(await text(am, '.nu'), /8:45 am/);
  assert.match(await text(am, '.br'), /lift pass.*Helmet/);
  await done(am);
  const eve = await phone('2027-02-08T18:30:00-07:00');
  assert.match(await text(eve, '.sw-today'), /Boots off.*Lifts again 9 am tomorrow/);
  await done(eve);
  // The easy day has no lifts on it.
  const easy = await phone('2027-02-10T08:00:00-07:00');
  assert.equal(await text(easy, '.sw-today'), '');
  await done(easy);
});

test('a town with little checked says so, and leaves it out of the total', async () => {
  const page = await phone(NOW, {
    ...HOME,
    state: { ...PLAN, trip: ['banff'], days: { banff: 6 } },
  });
  await page.click('.bz-pace[data-action="sw-open"]');
  assert.match(await text(page, '.sw-sheet'), /not in your total: lessons and ski rental/);
  assert.match(await page.evaluate(() => swTracks(C.banff, 2)[0].sub), /Hours not checked/);
  assert.ok((await names(page, 'banff')).flat().includes('banff-skiing'));
  await done(page);
  // Without a ski trip that skiing is never put in the plan.
  const plain = await phone(NOW, {
    ...HOME,
    state: { ...PLAN, trip: ['banff'], days: { banff: 6 }, ski: undefined },
  });
  assert.ok(!(await names(plain, 'banff')).flat().includes('banff-skiing'));
  await done(plain);
});

test('days set by hand keep skiing on every ski day, also after a reload', async () => {
  const page = await phone(NOW, HOME);
  await page.evaluate(() => dySet('whistler', 5, [['whistler-scandinave', '14:00']]));
  const days = async () => (await names(page)).map((d) => d.includes('whistler-wh-skiing'));
  const want = [false, true, true, true, false, true, false];
  assert.deepEqual(await days(), want);
  await page.reload();
  await drawn(page);
  assert.deepEqual(await days(), want);
  await done(page);
});

// Four from Toronto again, a few days in Tokyo first, then Hakuba.
test('Tokyo and a week in the Japanese Alps, asked for in one line', async () => {
  const page = await phone(NOW, { ...HOME, state: {}, hash: '#/' });
  const [plan] = await page.evaluate(() =>
    searchSuggest('tokyo and hakuba feb 3 11 days for 4 with two beginners and one non skier'),
  );
  assert.equal(plan.label, 'Plan Tokyo and Hakuba: Wed 3 Feb, 11 days');
  await page.evaluate((id) => lmGo(id), plan.id);
  await drawn(page);
  // Eleven days with the one between: nobody is on the lifts while the train still runs.
  assert.deepEqual(await page.evaluate(() => [S.trip, S.days.tokyo, S.days.hakuba, S.ski]), [
    ['tokyo', 'hakuba'],
    4,
    6,
    { on: true, first: 2, none: 1, days: {} },
  ]);
  assert.equal(await page.evaluate(() => tkFirstDay('hakuba')), '2027-02-08');
  const days = await page.evaluate(() => [1, 2, 3].map((n) => swTracks(C.hakuba, n)));
  assert.equal(days[0][0].say, 'Lifts 8 am to 4 pm');
  assert.equal(days[0][0].sub, 'Night skiing at Goryu until 9:30 pm');
  // A start time nobody published is not made up; far away is said to be far.
  assert.equal(days[0][1].say, 'Lesson, day 1');
  assert.equal(days[1][2].sub, 'A day out: back for dinner');
  const row = await page.evaluate(() => rdItems().find((r) => r.id === 'ski').short);
  assert.equal(row, 'Book lessons now: they fill up');
  await done(page);
});

test('Nozawa Onsen: lit lifts on Saturdays only, and a summer with no snow in it', async () => {
  const page = await phone(NOW, {
    ...HOME,
    state: {
      ...PLAN,
      trip: ['nozawa-onsen'],
      days: { 'nozawa-onsen': 9 },
      startDate: '2027-02-04',
    },
  });
  const night = await page.evaluate(() =>
    ['2027-02-05', '2027-02-06', '2027-01-15'].map((d) => swNight(C['nozawa-onsen'], d)),
  );
  assert.deepEqual(night, ['', 'Night skiing until 8 pm', '']);
  await done(page);
  for (const id of ['niseko', 'hakuba', 'nozawa-onsen']) {
    const july = await phone(NOW, {
      ...HOME,
      state: { ...PLAN, trip: [id], days: { [id]: 4 }, startDate: '2027-07-10', ski: undefined },
    });
    const all = (await names(july, id)).flat().join();
    assert.ok(all.length > 20 && !/skiing|hanazono|food-trucks|yamaki/.test(all), all);
    await done(july);
  }
});
