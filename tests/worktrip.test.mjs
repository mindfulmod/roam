// Five days in Singapore for work, nine to five from Wednesday to Friday (src/busy.js): from the
// search to the free Saturday. Run `npm run build` first; `npm test` does both.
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

const BUDGET = { origin: 'toronto', currency: 'CAD' },
  PLAN = {
    trip: ['singapore'],
    days: { singapore: 5 },
    startDate: '2027-04-06', // a Tuesday
    people: 1,
    checklist: ['pl-days'],
    budget: BUDGET,
    work: { on: true, days: {}, pays: ['travel', 'stay'] },
  };
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'America/Toronto' } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.evaluate(() => localStorage.setItem('tr-land:2027-04-06:singapore', '17:30'));
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof ownDone !== 'undefined' && moreDone && ownDone);
  return page;
}
const there = (iso, more = {}) => phone(iso, { tz: 'Asia/Singapore', ...more });
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
const text = (page, sel) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(),
    sel,
  );
const bins = (page, id = 'singapore') =>
  page.evaluate(
    (c) =>
      citySchedule(C[c]).bins.map((b) => ({
        ids: b.items.map((p) => p.id),
        busy: b.edge?.busy || null,
        fits: !b.edge || feFits(b.items, b.edge),
      })),
    id,
  );

test('"for work" in the search opens a plan with the weekdays taken', async () => {
  const page = await phone('2027-03-01T10:00:00-05:00', { state: { budget: BUDGET }, hash: '#/' });
  const said = (q) => page.evaluate((x) => searchSuggest(x)[0]?.label || '', q);
  assert.equal(await said('work trip to singapore'), 'Plan Singapore: 5 days');
  assert.equal(await said('conference in berlin 3 days'), 'Plan Berlin: 3 days');
  assert.match(await said('5 days in singapore'), /^Plan Singapore/);
  await page.fill('#browse-search', 'singapore april 6 5 days for work');
  await tap(page, '#search-suggest [data-kind="soon"]');
  await page.waitForSelector('.bz-pace');
  assert.equal(await text(page, '.bz-pace span'), 'Work Wed to Fri, 9 am to 5 pm');
  assert.equal(await page.evaluate(() => S.work.on), true);
  await done(page);
});

test('evenings and the free Saturday are planned, nothing stands in work hours', async () => {
  const page = await phone('2027-03-01T10:00:00-05:00');
  const days = await bins(page);
  assert.deepEqual(
    days.map((d) => d.busy),
    [null, [9, 17], [9, 17], [9, 17], null],
  );
  assert.ok(days.every((d) => d.fits));
  assert.deepEqual(days[0].ids, [], 'landing at 5:30 pm');
  assert.ok(days.slice(1, 4).every((d) => d.ids.length));
  assert.ok(days[1].ids.includes('singapore-gardens-by-the-bay'), 'an evening sight in an evening');
  assert.ok(days[4].ids.length >= 2, 'the free day is a full one');
  const all = days.flatMap((d) => d.ids);
  assert.equal(new Set(all).size, all.length, 'each place once');
  // Work pays the flight and the room.
  const cost = await page.evaluate(() =>
    tripCost()
      .lines.filter((l) => ['travel', 'stay'].includes(l.part))
      .map((l) => l.r[1]),
  );
  assert.deepEqual(cost, [0, 0]);
  // Meetings: no visa, and where the ministry says so; the body clock says how nine will feel.
  const rows = await page.evaluate(() =>
    Object.fromEntries(rdItems().map((r) => [r.id, `${r.short} ${r.more || ''}`])),
  );
  assert.match(rows.permit, /Meetings: fine[\s\S]*mom\.gov\.sg/);
  assert.match(rows.body, /Wednesday 9 am is 9 pm at home/);
  await done(page);
});

test('the sheet: a day off, other hours, and back to a holiday', async () => {
  const page = await phone('2027-03-01T10:00:00-05:00');
  await tap(page, '.bz-pace');
  await page.waitForSelector('.bz-sheet');
  await tap(page, '.bz-flip[data-id="2027-04-08"]');
  assert.deepEqual(await page.evaluate(() => Object.keys(S.work.days)), [
    '2027-04-07',
    '2027-04-09',
  ]);
  await page.fill('[data-bz="2027-04-09"][data-k="1"]', '13:00');
  await page.dispatchEvent('[data-bz="2027-04-09"][data-k="1"]', 'change');
  assert.deepEqual(await page.evaluate(() => S.work.days['2027-04-09']), ['09:00', '13:00']);
  // Until before from moves the other end along.
  await page.fill('[data-bz="2027-04-07"][data-k="0"]', '18:00');
  await page.dispatchEvent('[data-bz="2027-04-07"][data-k="0"]', 'change');
  assert.deepEqual(await page.evaluate(() => S.work.days['2027-04-07']), ['18:00', '19:00']);
  assert.ok((await bins(page)).every((d) => d.fits));
  await tap(page, '[data-action="bz-off"]');
  await page.waitForSelector('.bz-sheet', { state: 'detached' });
  assert.equal(await page.evaluate(() => S.work.on), false);
  assert.ok((await bins(page)).every((d) => !d.busy));
  // It never leaves in a shared link, and a new plan starts without it.
  assert.equal(await page.evaluate(() => planEmpty(S).work.on), false);
  await done(page);
});

test('Today on a work day: work until five, then the evening', async () => {
  const early = await there('2027-04-07T07:10:00+08:00');
  assert.match(await text(early, '#nu .nu-t'), /Next up ?Work ?9 am/);
  const card = await text(early, '.rd-today');
  assert.doesNotMatch(card, /Beat the crowds/);
  assert.match(card, /Outside at lunch and 5–7 pm/);
  await done(early);

  const noon = await there('2027-04-07T13:00:00+08:00');
  assert.match(await text(noon, '#nu .nu-t'), /Now ?Work ?Until 5 pm · then Gardens by the Bay/);
  assert.equal(await noon.evaluate(() => caList().length), 0, 'work is not a leave time');
  await done(noon);

  const five = await there('2027-04-07T17:15:00+08:00');
  assert.match(await text(five, '#nu .nu-t'), /Next up ?Gardens by the Bay/);
  await done(five);
});

test('every city holds a work week, with nothing in its hours', async () => {
  const page = await phone('2027-03-01T10:00:00-05:00');
  const wrong = await page.evaluate(async () => {
    const out = [];
    await loadCities(CITIES.map((c) => c.id));
    for (const c of CITIES) {
      S.trip = [c.id];
      S.days = { [c.id]: 7 };
      S.agreed = {};
      const s = citySchedule(c),
        ids = s.bins.flatMap((b) => b.items.map((p) => p.id));
      if (s.bins.length !== 7 || new Set(ids).size !== ids.length) out.push(c.id);
      if (s.bins.some((b) => b.edge?.busy && !feFits(b.items, b.edge))) out.push(`${c.id} hours`);
    }
    return out;
  });
  assert.deepEqual(wrong, []);
  await done(page);
});
