// A couple's two weeks in the Greek islands from Athens (src/boats.js): the day's real boats, months
// with none, a windy day, and the night back in Athens before the flight home.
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
  trip: ['athens', 'naxos', 'paros', 'santorini'],
  days: { athens: 2, naxos: 4, paros: 2, santorini: 4 },
  startDate: '2027-07-10',
  people: 2,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
const HOME = { ...PLAN, back: 'athens', days: { athens: 2, naxos: 3, paros: 2, santorini: 3 } };
async function phone(iso, state = PLAN, wind = null) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', tz: 'Europe/Athens' });
  if (wind)
    await page.context().route(/api\.open-meteo\.com/, (r) => {
      const sea = r.request().url().includes('wind_speed_10m_max'),
        time = Object.keys(wind);
      r.fulfill({
        json: sea
          ? [1, 2, 3].map(() => ({ daily: { time, wind_speed_10m_max: Object.values(wind) } }))
          : {},
      });
    });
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
  page.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' '), sel);
const MAY = '2027-05-01T09:00:00+03:00';

test('a travel day lists the boats of its own date, and a tap makes one yours', async () => {
  const page = await phone(MAY),
    day = '.tv-day[data-from="athens"]';
  const times = await page.$$eval(`${day} .bt-row`, (l) => l.map((x) => x.dataset.bt));
  assert.deepEqual(times, ['06:45', '07:00', '07:25', '09:30', '15:00']);
  await page.evaluate((s) => document.querySelector(`${s} [data-bt="09:30"]`).click(), day);
  const road = await text(page, `${day} .tv-road`);
  assert.match(road, /Leave by 7:45 am/, 'an hour at the port and the way there');
  assert.match(road, /Piraeus port/);
  assert.match(road, /There about 1:50 pm/, "that boat's own hours, not the slowest one's");
  assert.match(await text(page, `${day} .tv-road`), /If the boat stays in port/);
  assert.equal(
    await page.getAttribute(`${day} .mv-fine a`, 'href'),
    'https://www.gtp.gr/ferries/piraeusport/naxosport',
  );
  // The same boat tapped again is let go.
  await page.evaluate((s) => document.querySelector(`${s} [data-bt="09:30"]`).click(), day);
  assert.match(await text(page, day), /boat is the easy one/);
  await done(page);
});

test('no boats out of season, and none made up where times are not out', async () => {
  const page = await phone(MAY);
  const top = (a, b, date) =>
    page.evaluate(
      ([a, b, date]) => btTopHtml(C[a], C[b], date, null).replace(/<[^>]+>/g, ''),
      [a, b, date],
    );
  await page.evaluate(() => loadCities(['mykonos', 'santorini', 'athens', 'naxos']));
  assert.match(await top('mykonos', 'santorini', '2027-01-20'), /No boats Mykonos to Santorini/);
  assert.match(await top('athens', 'naxos', '2027-02-10'), /Fewer boats at this time of year/);
  assert.match(await top('athens', 'naxos', '2028-07-10'), /aren’t out yet/);
  assert.match(await top('athens', 'naxos', null), /Add your dates/);
  // Tuesdays and Saturdays in spring go at different times.
  const go = (date) =>
    page.evaluate((d) => btSails(C.santorini, C.athens, d).map((s) => s[0]), date);
  assert.ok((await go('2027-05-11')).includes('15:45'));
  assert.ok((await go('2027-05-15')).includes('15:30'));
  await done(page);
});

test('wind from force 7 is said the evening before, and a gale on the day', async () => {
  const wind = { '2027-07-11': 5, '2027-07-12': 15 };
  let page = await phone('2027-07-11T19:00:00+03:00', PLAN, wind);
  await page.waitForSelector('.bt-wind:not([hidden])');
  assert.match(await text(page, '.bt-wind'), /Strong wind tomorrow: fast boats may not sail/);
  await done(page);
  page = await phone('2027-07-12T07:00:00+03:00', PLAN, { '2027-07-12': 19 });
  await page.waitForSelector('.bt-wind:not([hidden])');
  assert.match(await text(page, '.bt-wind'), /Gale today: your boat may not sail.*your money back/);
  await done(page);
  page = await phone('2027-07-12T07:00:00+03:00', PLAN, { '2027-07-12': 9 });
  await page.waitForFunction(() => localStorage.getItem('tr-boat-wind'));
  assert.equal(await page.isVisible('.bt-wind'), false, 'a usual breeze is no news');
  await done(page);
});

test('the last night back in Athens: asked once, same length, in days, cost and undo', async () => {
  const page = await phone(MAY);
  assert.match(await text(page, '.bt-ask'), /Flying home from Athens\?/);
  const was = await page.evaluate(() => [totalDays() + transferDays(), tripCost().est]);
  await page.evaluate(() => document.querySelector('.bt-ask').click());
  const got = await page.evaluate(() => ({
    all: totalDays() + transferDays(),
    days: rdDayList().map((d) => d.city.id + (d.to ? '>' + d.to.id : '')),
    span: rdDates().span,
    heads: tripCost()
      .lines.filter((l) => l.head)
      .map((l) => l.head.split(' · ').slice(0, 2).join(' ')),
    fly: tripCost().lines[0].sub,
    kept: JSON.parse(localStorage.getItem('roam-atlas-v1')).back,
  }));
  assert.equal(got.all, was[0]);
  assert.equal(got.days.length, got.span);
  assert.deepEqual(got.days.slice(-2), ['santorini>athens', 'athens']);
  assert.equal(got.heads.at(-1), 'Athens again 1 night');
  assert.match(got.fly, /⇄ Athens/);
  assert.equal(got.kept, 'athens');
  assert.match(await text(page, '.bt-home'), /Going home.*From Athens/);
  assert.equal(Boolean(await page.$('.bt-ask')), false);
  // The link you send carries it.
  assert.equal(await page.evaluate(() => cleanShared(tripPayload()).back), 'athens');
  await page.evaluate(() => document.querySelector('.bt-back [data-back]').click());
  assert.equal(await page.evaluate(() => S.back), '');
  await done(page);
});

test('the last two days say when to leave for the flight from Athens', async () => {
  let page = await phone('2027-07-23T09:00:00+03:00', HOME);
  assert.equal(await page.evaluate(() => rdDates().last), '2027-07-24');
  assert.match(await text(page, '.rd-today'), /Santorini to Athens.*Tomorrow: going home/);
  await done(page);
  page = await phone('2027-07-24T09:00:00+03:00', HOME);
  await page.evaluate(() => {
    const x = document.querySelector('#lv-fly');
    x.value = '15:00';
    x.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const said = await text(page, '.lv-today');
  assert.match(said, /Leave by 11 am.*ATH/);
  await done(page);
});

test('the Book step says boats, and Help knows a boat that does not sail', async () => {
  const page = await phone(MAY);
  assert.match(
    await page.evaluate(() => psSteps().at(-1).book.at(-1).label),
    /^Boats$/,
    'not trains',
  );
  assert.match(await page.evaluate(() => helpBody(C.naxos)), /Boat not sailing/);
  assert.ok(await page.evaluate(() => C.athens.arrive.hubs.some((h) => h.name === 'Piraeus port')));
  await done(page);
});
