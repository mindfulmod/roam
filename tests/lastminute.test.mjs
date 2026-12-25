// Two friends in Montréal decide on a Wednesday to fly to Lisbon on Friday (src/soon.js): from the
// search to the evening flight and the landing, with nothing that counts from months ahead.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn, go } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const HOME = 'America/Toronto',
  WED = '2027-04-14T19:30:00-04:00';
const PLAN = {
  trip: ['lisbon'],
  days: { lisbon: 5 },
  startDate: '2027-04-16',
  people: 2,
  checklist: ['pl-days'],
  budget: { origin: 'montreal', currency: 'CAD' },
};
const FLIGHT = {
  id: 'tflight001',
  title: 'TS 480 to Lisbon',
  kind: 'flight',
  day: '2027-04-16',
  at: '22:45',
  imgs: [],
};
async function phone(iso, { state = PLAN, keep = {}, hash = '#/trip', tz = HOME } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.evaluate((k) => {
    for (const [key, v] of Object.entries(k)) localStorage.setItem(key, JSON.stringify(v));
  }, keep);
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
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
const text = (page, sel) =>
  page.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' '), sel);

test('the search reads a city with a day and a length, and opens that plan', async () => {
  const page = await phone(WED, {
    state: { budget: { origin: 'montreal', currency: 'CAD' } },
    hash: '#/',
  });
  const said = (q) => page.evaluate((x) => searchSuggest(x)[0]?.label || '', q);
  assert.equal(await said('lisbon friday 5 days'), 'Plan Lisbon: Fri 16 Apr, 5 days');
  assert.equal(await said('5 days in lisbon'), 'Plan Lisbon: 5 days');
  assert.match(await said('lisbon in two days'), /Fri 16 Apr/, 'in two days is when');
  assert.match(await said('montreal to lisbon april 16'), /^Plan Lisbon: Fri 16 Apr/);
  assert.match(await said('new york tonight'), /^Plan New York.*Wed 14 Apr/);
  assert.equal(await said('lisbon'), 'Lisbon');
  assert.match(
    await said('a week in singapore'),
    /^Plan Singapore: 1 week/,
    'a country, as before',
  );
  assert.equal(await said('last minute'), 'Leaving soon');
  await page.fill('#browse-search', 'lisbon friday 5 days for two');
  await tap(page, '#search-suggest [data-kind="soon"]');
  await page.waitForSelector('.ps-card');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.days.lisbon, S.startDate, S.people]), [
    ['lisbon'],
    5,
    '2027-04-16',
    2,
  ]);
  assert.equal(await page.evaluate(() => lmLate()), true, 'dates picked two days before');
  await done(page);
});

test('two days before: what to do first, nothing that is too late to do', async () => {
  const page = await phone(WED, { keep: { 'tr-dated': { '2027-04-16': '2027-04-14' } } });
  const book = await text(page, '.ps-panel');
  assert.match(book, /Book these first/);
  assert.match(book, /Then a bed, before the sights/);
  assert.doesNotMatch(book, /months before|A few weeks before|When tickets open|a week each/);
  const split = await page.evaluate(() => {
    const ids = (l) => l.map((r) => r.id);
    const x = rdSplit(rdItems(), 2);
    return { now: ids(x.now), wait: ids(x.wait), early: ids(x.early) };
  });
  for (const id of ['flights', 'stays', 'book', 'passport'])
    assert.ok(split.now.includes(id), `${id} is to do now`);
  assert.deepEqual(split.early, [], 'nothing was done long ago');
  assert.ok(split.wait.includes('plug') && split.wait.includes('away'));
  // Nights before that have gone are not asked for.
  const nights = await page.evaluate(() => {
    const d = document.createElement('div');
    d.innerHTML = jlReadyHtml(jlInfo());
    return d.querySelectorAll('.jl-nights li').length;
  });
  assert.equal(nights, 2);
  await done(page);

  // The same dates picked long ago (or by an older app): "Already done?" as ever.
  const old = await phone(WED);
  assert.equal(await old.evaluate(() => lmLate()), false);
  assert.ok((await old.evaluate(() => rdSplit(rdItems(), 2).early.length)) > 1);
  await done(old);
});

test('papers close to the day: permits today, a passport in person', async () => {
  const at = (city) => phone(WED, { state: { ...PLAN, trip: [city], days: { [city]: 4 } } });
  let page = await at('london');
  const row = (id) =>
    page.evaluate((x) => {
      const r = rdItems().find((y) => y.id === x);
      return `${r.short} ${r.more} ${r.soon ? 'SOON' : ''}`;
    }, id);
  assert.match(await row('permit'), /^Apply today: ETA.*up to 3 days.*SOON/s);
  await page.evaluate(() => localStorage.setItem('tr-passport-v1', '2027-04-01'));
  assert.match(await row('passport'), /in person.*next business day.*urgent-emergency-passport/s);
  await done(page);
  page = await at('delhi');
  assert.match(await row('permit'), /^Ask the embassy today/, 'the e-visa takes four days');
  await done(page);
});

test('a night flight: start the day you land, then the evening of the flight has its own card', async () => {
  let page = await phone(WED);
  await tap(page, '[data-action="ps-step"][data-id="dates"]');
  await page.waitForSelector('.lm-night');
  assert.match(await text(page, '.lm-night'), /You land Sat 17 Apr/);
  await tap(page, '.lm-night [data-action="fe-move"]');
  await page.waitForFunction(() => S.startDate === '2027-04-17');
  assert.equal(await page.evaluate(() => S.days.lisbon), 4, 'home on the same day');
  assert.equal(await page.evaluate(() => feFlyDay()), '2027-04-16');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.lm-night').length), 0);
  await done(page);

  const state = { ...PLAN, startDate: '2027-04-17', days: { lisbon: 4 } },
    keep = { 'tr-tickets': [FLIGHT] };
  page = await phone('2027-04-16T09:00:00-04:00', { state, keep });
  assert.match(await text(page, '.lm-fly'), /Fly to Lisbon.*10:45 pm.*airport by 7:45 pm/);
  // The alert goes by the clock at home: 7:45 pm in Montréal is 23:45 UTC.
  assert.deepEqual(
    await page.evaluate(() => caList().map((e) => [e.title, new Date(e.start).toISOString()])),
    [['Airport: TS 480 to Lisbon', '2027-04-16T23:45:00.000Z']],
  );
  assert.match(await page.evaluate(() => caFile(caList())), /DESCRIPTION:Take-off 10:45 pm/);
  await page.evaluate(() => loadOwn().then(() => caDraw()));
  assert.match(await text(page, '.ca-list'), /7:45 pm ?Airport: TS 480/, 'when to be there');
  await go(page, '#/');
  assert.match(await text(page, '#app'), /TS 480 to Lisbon.*airport by 7:45 pm/);
  await done(page);

  page = await phone('2027-04-16T23:40:00-04:00', { state, keep });
  assert.match(await text(page, '.lm-fly'), /On the way to Lisbon.*Lands about 11 am, tomorrow/);
  await done(page);
});

test('the first day at home: when to be at the airport, and no lunch in Lisbon yet', async () => {
  const keep = { 'tr-tickets': [FLIGHT] };
  let page = await phone('2027-04-16T09:00:00-04:00', { keep });
  const today = await text(page, '.rd-today');
  assert.match(today, /10:45 pm · airport by 7:45 pm/);
  assert.doesNotMatch(today, /Lunch|Body clock|Getting in|Room key|What now/);
  await done(page);
  // Landed the morning after: the way into town, check-in and the body clock come then.
  page = await phone('2027-04-17T11:00:00+01:00', { keep, tz: 'Europe/Lisbon' });
  const landed = await text(page, '.rd-today');
  assert.match(landed, /Getting in/);
  assert.match(landed, /Body clock/);
  assert.match(landed, /Check in from/);
  await done(page);
  // No flight kept: it is asked for, not a stop in a city an ocean away.
  page = await phone('2027-04-16T09:00:00-04:00');
  assert.match(await text(page, '.nu'), /Your flight to Lisbon/);
  await done(page);
});
