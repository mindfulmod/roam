// Browser checks for a trip with a wheelchair (S.chair, src/chair.js, data/chair.json): asked for in
// plain words, days leave out steps and say so, unknown is said as unknown, help is asked in time.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

const CHAIR = JSON.parse(readFileSync(new URL('../data/chair.json', import.meta.url)));
const TRIP = {
  trip: ['london', 'paris', 'barcelona'],
  days: { london: 4, paris: 4, barcelona: 3 },
  startDate: '2027-06-07',
  people: 2,
  chair: true,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const open = async (state, hash, now, tz = 'America/Toronto') => {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.clock.install({ time: new Date(now) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => moreDone);
  return page;
};

test('plain words: "with a wheelchair" is understood and remembered, with Undo', async () => {
  const page = await open({}, '#/', '2027-01-05T10:00:00-05:00');
  const asks = await page.evaluate(() =>
    ['wheelchair', 'accessible trip to spain', 'a week in spain with a wheelchair'].map((q) =>
      searchAsk(plain(q))?.ideas.includes('chair'),
    ),
  );
  assert.deepEqual(asks, [true, true, true]);
  await page.fill('#browse-search', 'paris with a wheelchair');
  await page.locator('#search-suggest [data-action="sg"][data-id="paris"]').first().click();
  await page.waitForURL(/city\/paris/);
  assert.equal(await page.evaluate(() => S.chair), true);
  await page.locator('.toast button', { hasText: 'Undo' }).click();
  assert.equal(await page.evaluate(() => S.chair), false);
  assert.deepEqual(page.errors, []);
});

test('days leave out steps, name what was left out, and never guess', async () => {
  const page = await open(TRIP, '#/trip', '2027-02-01T10:00:00-05:00');
  const levels = await page.evaluate(() =>
    S.trip.flatMap((id) =>
      citySchedule(C[id]).bins.flatMap((b) => b.items.map((x) => whLevel(P[x.id]))),
    ),
  );
  assert.ok(levels.length > 20 && !levels.includes(0));
  const out = page.locator('.wh-out');
  assert.match(await out.locator('summary').textContent(), /\d+ left out: steps at the way in/);
  assert.match(await out.locator('p').textContent(), /Arc de Triomphe[\s\S]*Catacombs/);
  // One mark a stop: known, or said to be unknown.
  const pills = await page.evaluate(() =>
    [...document.querySelectorAll('.wc-pill')].map((x) => x.textContent.trim()),
  );
  assert.ok(pills.includes('Way in not known') && pills.some((t) => /^Step-free/.test(t)));
  assert.deepEqual(page.errors, []);
});

test('place sheet: the official page wins, and nothing known is said plainly', async () => {
  const page = await open(TRIP, '#/city/paris', '2027-02-01T10:00:00-05:00');
  const sheet = async (id) => {
    await page.evaluate((x) => openPlace(x), id);
    return page.locator('.wc-place').first().textContent();
  };
  const arc = await sheet('paris-arc-de-triomphe-and-the-champs-elysees');
  assert.match(arc, /Steps at the way in[\s\S]*284 steps[\s\S]*paris-arc-de-triomphe\.fr/);
  assert.match(await sheet('barcelona-cal-pep'), /Way in not known[\s\S]*Ask them before you go/);
  assert.deepEqual(page.errors, []);
});

test('Ready to go: flying with the chair, each train’s space, and places to ask', async () => {
  const page = await open(TRIP, '#/trip', '2027-02-01T10:00:00-05:00');
  const rows = await page.evaluate(() => whReadyRows().map((r) => [r.id, r.short, r.more]));
  assert.deepEqual(
    rows.map((r) => r[0]),
    ['chairfly', 'chairtrain', 'chairways'],
  );
  assert.match(rows[0][2], /48 hours/);
  assert.match(rows[1][2], /Eurostar[\s\S]*75 min[\s\S]*TGV INOUI/);
  assert.match(rows[2][1], /^\d+ of \d+ places to ask$/);
  // Off, none of it.
  assert.equal(await page.evaluate(() => ((S.chair = false), whReadyRows().length)), 0);
  assert.deepEqual(page.errors, []);
});

test('Today: train help the day before, the ramp on the day, airport help before the flight home', async () => {
  const today = async (now, tz) => {
    const page = await open(TRIP, '#/trip', now, tz);
    const t = await page.locator('.wh-today').first().textContent();
    assert.deepEqual(page.errors, []);
    await page.context().close();
    return t;
  };
  const [eve, day, end] = await Promise.all([
    today('2027-06-10T09:00:00+01:00', 'Europe/London'),
    today('2027-06-11T07:40:00+01:00', 'Europe/London'),
    today('2027-06-17T10:00:00+02:00', 'Europe/Madrid'),
  ]);
  assert.match(eve, /Eurostar tomorrow/);
  assert.match(day, /Be there 75 min before, for the ramp[\s\S]*G7 Access/);
  assert.match(end, /Flying home soon[\s\S]*Taxi Amic/);
});

test('Japan: the wheelchair seat, and no waiting time made up where the railway names none', async () => {
  const japan = {
    ...TRIP,
    trip: ['tokyo', 'kyoto', 'osaka'],
    days: { tokyo: 4, kyoto: 3, osaka: 2 },
  };
  const ready = await open(japan, '#/trip', '2027-02-01T10:00:00-05:00');
  const train = await ready.evaluate(() => whTrainRow().more);
  assert.match(train, /Shinkansen[\s\S]*SmartEX[\s\S]*smart-ex\.jp/);
  assert.doesNotMatch(train, /undefined|null/);
  assert.deepEqual(ready.errors, []);
  const move = await open(japan, '#/trip', '2027-06-11T07:40:00+09:00', 'Asia/Tokyo');
  const today = await move.locator('.wh-today').first().textContent();
  assert.match(today, /Come early, for the ramp[\s\S]*GO taxi app/);
  assert.doesNotMatch(today, /undefined|null/);
  assert.deepEqual(move.errors, []);
});

test('Bangkok, Taipei, Istanbul: what no official page confirms is said, and the ride back is asked in time', async () => {
  const trip = {
    ...TRIP,
    trip: ['taipei', 'bangkok', 'istanbul'],
    days: { taipei: 3, bangkok: 3, istanbul: 3 },
  };
  const page = await open(trip, '#/trip', '2027-02-01T10:00:00-05:00');
  const cards = await page.evaluate(() => S.trip.map((id) => whCityHtml(C[id])));
  assert.match(cards[0], /a lift at every station[\s\S]*tel:\+88624128333/);
  assert.match(cards[1], /couldn’t confirm a lift at every station[\s\S]*Don’t count on one/);
  assert.match(cards[2], /1 hour before[\s\S]*couldn’t confirm a taxi/);
  // The wheelchair bus back to the airport needs a call, so it comes up before the last day.
  assert.match(await page.evaluate(() => whFlyRow().more), /ask at least 6 h before/);
  assert.deepEqual(page.errors, []);
});

test('Say it: a way in with no steps leads, in the big view too', async () => {
  const page = await open(TRIP, '#/city/paris', '2027-02-01T10:00:00-05:00');
  await page.waitForFunction(() => tapDone);
  const first = await page.evaluate(
    () =>
      sayCards(
        C.paris,
        C.paris.say.find((l) => l.code === 'fr'),
      ).split('</b>')[0],
  );
  assert.match(first, /Y a-t-il une entrée sans marches/);
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => sayShow('paris', 'fr:step'));
  assert.match(await page.locator('.say-big').textContent(), /A way in with no steps\?/);
  assert.deepEqual(page.errors, []);
});

test('data: every fact names an official page', () => {
  for (const [id, w] of Object.entries(CHAIR.places)) {
    assert.ok([0, 1, 2].includes(w.level) && w.way, id);
    assert.match(w.url, /^https:\/\//, id);
    assert.doesNotMatch(w.url, /openstreetmap|wikidata|wikipedia|tripadvisor/, id);
  }
});

test('text at 200%: the city page with a trip on it, and its place sheets, never go sideways', async () => {
  const page = await openApp(browser, origin, {
    state: TRIP,
    hash: '#/city/paris?tab=arrival&card=legs',
    textScale: 200,
  });
  await page.waitForFunction(() => moreDone);
  await page.waitForSelector('.citycost-head');
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - screen.width);
  assert.ok((await wide()) <= 1, `${await wide()}px too wide`);
  await page.evaluate(() => openPlace('paris-arc-de-triomphe-and-the-champs-elysees'));
  await page.locator('.wc-place').waitFor();
  assert.ok((await wide()) <= 1, `${await wide()}px too wide`);
});
