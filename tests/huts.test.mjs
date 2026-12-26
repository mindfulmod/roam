// A week on the Tour du Mont Blanc, hut to hut, for three from Toronto: found by name, a bed for each
// night, no sightseeing crammed around it, and trail days that don't talk about the town.
// Then the same for a week on Alta Via 1 in the Dolomites, round two rockfalls and past no climbing gear.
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
  trip: ['chamonix'],
  days: { chamonix: 10 },
  startDate: '2027-07-09',
  people: 3,
  budget: { origin: 'toronto', currency: 'CAD' },
};
const WALK = {
  on: true,
  way: 'week',
  gap: 1,
  beds: {
    't-contamines': { n: 'Refuge de Nant Borrant', ok: true },
    't-chapieux': { n: 'Refuge des Mottets', ok: true },
    't-elisabetta': { n: 'Rifugio Elisabetta', ok: false },
  },
};
async function phone(
  hash,
  iso,
  { state = PLAN, walk = WALK, tz = 'Europe/Paris', id = 'tmb' } = {},
) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.clock.install({ time: new Date(iso) });
  await page.evaluate(
    ([j, k]) => j && localStorage.setItem('tr-' + k, JSON.stringify(j)),
    [walk, id],
  );
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const text = (page, sel) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.textContent || '').replace(/[\s\u00a0]+/g, ' '),
    sel,
  );
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const HOME = '2026-12-26T10:00:00-05:00';

test('found by the words people use, and honest about the walks not here', async () => {
  const page = await phone('#/', HOME, { state: {}, walk: null, tz: 'America/Toronto' });
  const found = (q) => page.evaluate((x) => jnSearchHtml(x), q);
  for (const q of ['tour du mont blanc', 'tmb', 'hut to hut', 'mont blanc hike'])
    assert.match(await found(q), /journey\/tmb/, q);
  for (const q of ['alta via 1', 'alta via', 'av1', 'dolomites hike', 'hut to hut'])
    assert.match(await found(q), /journey\/av1/, q);
  assert.match(await found('alta via 2'), /Only Alta Via 1/);
  assert.match(await found('haute route'), /isn’t here yet/);
  assert.equal(await found('dolomites'), '', 'the mountains are not the walk');
  assert.equal(await found('mont blanc'), '', 'the mountain is not the walk');
  assert.doesNotMatch(await found('pilgrimage'), /tmb|av1/);
  await done(page);
});

test('a first day of walking makes a trip with a night to land, and Undo takes it off', async () => {
  const page = await phone('#/journey/tmb', HOME, {
    state: { people: 3, budget: { origin: 'toronto', currency: 'CAD' } },
    walk: null,
    tz: 'America/Toronto',
  });
  await page.fill('#cmn-from', '2027-07-10');
  assert.match(await text(page, '.jn-page'), /busiest weeks/);
  await page.click('[data-action="cmn-plan"]');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.days.chamonix, S.startDate]), [
    ['chamonix'],
    10,
    '2027-07-09',
  ]);
  // The day can be moved within the trip, which grows.
  await page.fill('#cmn-from', '2027-07-12');
  assert.equal(await page.evaluate(() => S.days.chamonix), 12);
  assert.equal(await page.evaluate(() => cmnState('tmb').from), '2027-07-12');
  await page.click('.toast button');
  assert.deepEqual(await page.evaluate(() => S.trip), []);
  // Winter is said plainly.
  await page.fill('#cmn-from', '2027-02-10');
  assert.match(await text(page, '.jn-note.bad'), /Not the season/);
  await done(page);
});

test('a bed for each night: picked, booked, typed by hand, and shut when the hut says so', async () => {
  const page = await phone('#/journey/tmb?step=t-chapieux', HOME, {
    walk: { ...WALK, beds: {} },
  });
  await page.click('[data-action="cmn-bed"][data-key="Refuge des Mottets"]');
  await page.click('.cmn-ok');
  assert.deepEqual(await page.evaluate(() => cmnAll('tmb').beds['t-chapieux']), {
    n: 'Refuge des Mottets',
    ok: true,
    day: '2027-07-11',
  });
  await page.fill('#cmn-own', 'My aunt’s <b>chalet</b>');
  await page.press('#cmn-own', 'Tab');
  assert.equal(await page.evaluate(() => cmnAll('tmb').beds['t-chapieux'].ok), false);
  await page.click('.cmn-ok');
  assert.match(await text(page, '.jn-page .jn-day'), /1 of 7 beds booked/);
  const words = await page.evaluate(() => cmnSendText(cmnState('tmb')));
  assert.match(words, /Sun 11 Jul: .*Sleeping: My aunt’s <b>chalet<\/b>\n/);
  assert.match(words, /no phone signal on 11 Jul and 12 Jul/);
  assert.equal(await page.$('.jn-page .cmn-bed b'), null, 'typed words stay words');
  // Late September: Les Mottets has closed.
  await page.evaluate(() => {
    S.startDate = '2027-09-22';
    cmnSheet('t-chapieux');
  });
  assert.match(await text(page, '[data-key="Refuge des Mottets"]'), /Shut that night/);
  await done(page);
});

test('the days around the walk stay light, and huts are priced as huts', async () => {
  const page = await phone('#/trip', HOME);
  const days = await page.evaluate(() =>
    citySchedule(C.chamonix).bins.map((b) => [Boolean(b.trail), b.items.length, b.hours]),
  );
  assert.deepEqual(
    days.map((d) => d[0]),
    [false, true, true, true, true, true, true, true, false, false],
  );
  for (const i of [0, 9]) assert.ok(days[i][1] <= 2 && days[i][2] <= 3, String(days[i]));
  const cost = await page.evaluate(() => cityCost(C.chamonix, 10));
  assert.equal(cost.huts.n, 7);
  const line = await page.evaluate(() => tripCost().lines.find((l) => l.part === 'stay'));
  assert.match(line.sub, /7 nights in huts, dinner and breakfast in · 2 in town/);
  assert.deepEqual(await page.evaluate(() => cwDays()), [], 'no laundrette from a hut');
  assert.match(
    await page.evaluate(() => rdItems().find((r) => r.id === 'insurance').more),
    /billed to you/,
  );
  await done(page);
});

test('on the trail: tonight’s bed and the way out, not the town', async () => {
  const page = await phone('#/trip', '2027-07-11T06:45:00+02:00');
  const card = await text(page, '.rd-today');
  assert.match(card, /Tonight: Refuge des Mottets ?Booked/);
  assert.match(card, /See the ways out/);
  assert.match(card, /9° colder at the top/);
  assert.match(card, /Often no phone signal today/);
  assert.doesNotMatch(card, /shops|guest card|What now|Police|clipboard/);
  const says = await page.evaluate(() => [sfMessage('chamonix'), hmOkText('chamonix', 2)]);
  assert.match(says[0], /walking the Tour du Mont Blanc.*\nTonight: Refuge des Mottets/);
  assert.match(says[1], /All good on the Tour du Mont Blanc/);
  await done(page);

  const back = await phone('#/trip', '2027-07-17T09:00:00+02:00');
  assert.match(await text(back, '#nu'), /Champex to Chamonix/);
  await done(back);
});

test('landing on the day the walk starts is said before anything is booked', async () => {
  const page = await phone('#/journey/tmb', HOME, { walk: { ...WALK, gap: 0 } });
  await page.evaluate(() => {
    localStorage.setItem(jlLandKey(), '08:00');
    jnRedraw();
  });
  assert.match(await text(page, '.jn-page'), /You land on your first day of walking/);
  await done(page);
});

const DOLO = {
    trip: ['dolomites'],
    days: { dolomites: 10 },
    startDate: '2027-07-09',
    people: 2,
    budget: { origin: 'toronto', currency: 'CAD' },
  },
  AV1 = {
    on: true,
    way: 'week',
    gap: 1,
    beds: {
      'd-biella': { n: 'Rifugio Biella', ok: true },
      'd-nuvolau': { n: 'Rifugio Nuvolau', ok: false },
    },
  },
  dolomites = { id: 'av1', state: DOLO, walk: AV1, tz: 'Europe/Rome' };

test('Alta Via 1: three lengths, the closures said, and no climbing gear on any way', async () => {
  const page = await phone('#/journey/av1', HOME, dolomites);
  assert.equal(await page.locator('[data-action="cmn-way"]').count(), 3);
  assert.match(await text(page, '.cmn-rise'), /2,752 m.*highest point is Rifugio Lagazuoi/);
  assert.equal(await page.locator('.cmn-rise text:not(.hi-name)').count(), 1, 'one height, once');
  await page.evaluate(() => cmnSheet('d-nuvolau'));
  const day = await text(page, '.jn-sheet');
  assert.match(day, /could not confirm it is open/);
  assert.match(day, /cable car to Passo Falzarego/);
  assert.match(day, /€73 with dinner/);
  await page.evaluate(() => {
    cmnSave('av1', { way: 'all' });
    cmnSheet('d-forno');
  });
  assert.match(await text(page, '.jn-sheet'), /closed for falling rocks/);
  // Nuvolau opens on 20 June: a night before that is shut.
  await page.evaluate(() => {
    S.startDate = '2027-06-12';
    cmnSheet('d-nuvolau');
  });
  assert.match(await text(page, '[data-key="Rifugio Nuvolau"]'), /Shut that night/);
  await done(page);
});

test('Alta Via 1 becomes a trip that starts with a night in Ortisei', async () => {
  const page = await phone('#/journey/av1', HOME, {
    ...dolomites,
    state: { people: 2, budget: { origin: 'toronto', currency: 'CAD' } },
    walk: null,
  });
  await page.fill('#cmn-from', '2027-07-10');
  assert.match(await text(page, '.jn-plan'), /A night in Ortisei first/);
  await page.click('[data-action="cmn-plan"]');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.days.dolomites, S.startDate]), [
    ['dolomites'],
    10,
    '2027-07-09',
  ]);
  await done(page);
});

test('on Alta Via 1, Today has the bed, the way out, the cold and the signal', async () => {
  const page = await phone('#/trip', '2027-07-13T06:45:00+02:00', dolomites);
  const card = await text(page, '.rd-today');
  assert.match(card, /Tonight: Rifugio Nuvolau ?Not booked yet/);
  assert.match(card, /See the ways out/);
  assert.match(card, /10° colder at the top/);
  assert.match(card, /Phone signal comes and goes/);
  assert.doesNotMatch(card, /shops|What now|Police/);
  assert.match(
    await page.evaluate(() => cmnSendText(cmnState('av1'))),
    /Phone signal comes and goes/,
  );
  await done(page);

  const back = await phone('#/trip', '2027-07-17T07:00:00+02:00', dolomites);
  assert.match(await text(back, '#nu'), /Tissi to Palafavera/);
  await done(back);
});
