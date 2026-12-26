// Two weeks in a camper van in New Zealand, two friends from Toronto, lived through: from the search to
// giving the van back. The road by its real hours, the ferry between the islands with its times, a
// place to stand each night, and no hotel in the price but the first.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';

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
  trip: ['auckland', 'rotorua', 'wellington', 'kaikoura', 'christchurch', 'wanaka', 'queenstown'],
  days: {
    auckland: 2,
    rotorua: 1,
    wellington: 1,
    kaikoura: 1,
    christchurch: 1,
    wanaka: 1,
    queenstown: 2,
  },
  startDate: '2027-02-10',
  people: 2,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
  van: { on: true, bed: true, last: false },
};
const NZ = 'Pacific/Auckland',
  HOME = ['2026-12-26T10:00:00-05:00', 'America/Toronto'];
async function phone([now, tz], { state = PLAN, hash = '#/trip' } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz, now });
  await page.waitForFunction(() => typeof tapDone !== 'undefined' && tapDone);
  if (hash === '#/trip') await page.waitForSelector('.trippage .triptab');
  return page;
}
const there = (t) => [`2027-02-${t}:00+13:00`, NZ];
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const text = (page, sel) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.textContent || '').replace(/[\s\u00a0]+/g, ' '),
    sel,
  );

test('asked for in one line: the whole trip, and an honest word about other countries', async () => {
  const page = await phone(HOME, { state: {}, hash: '#/' });
  const ask = (q) => page.evaluate((x) => searchSuggest(plain(x)), q);
  const [plan] = await ask('new zealand february 10 14 days for 2 camper van');
  assert.equal(plan.label, 'Camper van in New Zealand from Wed 10 Feb: 14 days');
  for (const q of ['camper van', 'motorhome', 'campervan new zealand', 'van life'])
    assert.equal((await ask(q)).length, 3, q);
  assert.match((await ask('south island campervan 10 days'))[0].label, /10 days, South Island/);
  assert.equal((await ask('campervan iceland'))[0].label, 'Camper vans: only New Zealand so far');
  assert.ok(!(await ask('van gogh')).some((x) => /Camper/.test(x.label)));
  await page.evaluate((id) => lmGo(id), plan.id);
  assert.deepEqual(await page.evaluate(() => [S.trip.length, S.people, S.startDate, S.van]), [
    7,
    2,
    '2027-02-10',
    { on: true, bed: true, last: false },
  ]);
  // The hire is a day short of what the big firms ask for: said, and one tap puts it right.
  const short = await page.evaluate(() => vnWarn().map((w) => w.fix));
  assert.deepEqual(short, ['longer']);
  await page.waitForSelector('[data-action="vn-fix"]');
  await page.waitForFunction(() => tapDone);
  await page.click('[data-action="vn-fix"]');
  assert.equal(await page.evaluate(() => vnWarn().length), 0);
  await done(page);
});

test('the road: real hours, the ferry over the strait, never the Crown Range', async () => {
  const page = await phone(HOME);
  const legs = await page.evaluate(() =>
    S.trip.slice(1).map((id, i) => {
      const a = C[S.trip[i]],
        l = leg(a, C[id]);
      return [l.mode, l.minutes, tvBy(a, C[id])];
    }),
  );
  assert.deepEqual(legs, [
    ['Drive', 215, 'car'],
    ['Drive', 390, 'car'],
    ['Ferry and drive', 335, 'ferry'],
    ['Drive', 150, 'car'],
    ['Drive', 330, 'car'],
    ['Drive', 90, 'car'],
  ]);
  const last = await page.evaluate(() => vnRoadHtml(C.wanaka, C.queenstown, '2027-02-22', false));
  assert.match(last, /Cromwell/);
  assert.match(last, /169\.2/);
  const boats = await page.evaluate(() =>
    btSails(C.wellington, C.kaikoura, '2027-02-16').map((s) => s[0]),
  );
  assert.deepEqual(boats, ['02:00', '08:15', '13:30', '20:30']);
  // Without a van the sea is still the sea, and a known flight stays a flight.
  const plainly = await page.evaluate(() => {
    S.van = { on: false };
    return [
      leg(C.wellington, C.kaikoura).mode,
      leg(C.rotorua, C.wellington).mode,
      tvBy(C.christchurch, C.wellington),
      leg(C.wanaka, C.queenstown).note,
    ];
  });
  assert.deepEqual(plainly.slice(0, 3), ['Ferry and drive', 'Car or bus', 'flight']);
  assert.match(plainly[3], /Crown Range/);
  await done(page);
});

test('the price: a van, campsites and the ferry, one hotel night, no other rental car', async () => {
  const page = await phone(HOME);
  const at = await page.evaluate(() => {
    const c = tripCost();
    return {
      parts: [...new Set(c.lines.map((l) => l.part).filter(Boolean))],
      stays: c.lines.filter((l) => l.part === 'stay').map((l) => l.label),
      days: tripCostVan().days,
      ferry: tripCostVan().part.ferry[0] > 0,
      sum: c.lines.reduce((n, l) => n + (l.r?.[0] || 0), 0),
      total: c.total[0],
    };
  });
  assert.deepEqual(at.parts, ['travel', 'van', 'stay', 'daily']);
  assert.deepEqual(at.stays, ['Campsite and hotel', ...Array(6).fill('Campsite')]);
  assert.equal(at.days, 14);
  assert.ok(at.ferry);
  assert.ok(Math.abs(at.sum - at.total) < 0.01);
  const span = await page.evaluate(() => vnSpan());
  assert.deepEqual([span.start, span.end, span.days], ['2027-02-11', '2027-02-24', 14]);
  await done(page);
});

test('the sheet: a bed on the last night brings the van back a day early; off, and back again', async () => {
  const page = await phone(HOME);
  await page.click('.kd-pace[data-action="vn-open"]');
  await page.waitForSelector('.vn-sheet');
  assert.match(await text(page, '.vn-sheet'), /green warrant and a fixed toilet/);
  assert.match(await text(page, '.vn-sheet'), /Not confirmed: the council rules in Christchurch/);
  assert.equal(await page.locator('.vn-stops details').count(), 7);
  await page.check('[data-van="last"]');
  assert.match(await text(page, '.vn-ends'), /Tue 23 Feb/);
  assert.equal(await page.evaluate(() => tripCostVan().days), 13);
  await page.click('[data-action="vn-off"]');
  assert.equal(await page.evaluate(() => S.van.on), false);
  await page.click('.toast button');
  assert.deepEqual(await page.evaluate(() => S.van), { on: true, bed: true, last: true });
  // Kept over a reload, and it goes to the group with the route.
  await page.reload();
  await page.waitForFunction(() => typeof tapDone !== 'undefined' && tapDone);
  assert.deepEqual(await page.evaluate(() => [S.trip.length, plWaysOfPhone().van]), [
    7,
    { bed: true, last: true },
  ]);
  await done(page);
});

test('on the way: fetch it, sleep somewhere allowed, drive, sail, give it back', async () => {
  const day = async (t, want, never) => {
    const page = await phone(there(t));
    await page.waitForSelector('.rd-today');
    const all = await text(page, '.rd-today');
    for (const re of want) assert.match(all, re, t);
    for (const re of never || []) assert.doesNotMatch(all, re, t);
    await done(page);
  };
  await Promise.all([
    day('11T09:00', [/Pick up the van from 8 am/, /green warrant/]),
    day('13T17:30', [/Tonight/, /six council sites/, /Holiday parks/], [/Check in from/]),
    day('14T08:00', [/Mostly road today/, /Taupō/, /Check the roads first/], [/Room key/]),
    day('16T07:00', [/8:15 am/, /Gas bottles off/], [/Check out/]),
    day('24T09:00', [/Give the van back by 4:30 pm/, /Empty the toilet/], [/Check out/]),
  ]);
});
