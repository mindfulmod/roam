// A trip of months: it folds by country and city, holds what is behind you, can be left open after a
// fixed part, and its story opens a city at a time (src/longtrip.js, src/story.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serveDist, openApp, drawn, go } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const DAYS = {
    bogota: 4,
    medellin: 4,
    cartagena: 4,
    quito: 4,
    banos: 3,
    cuenca: 3,
    lima: 3,
    huaraz: 4,
    cusco: 7,
    puno: 2,
    'la-paz': 4,
    uyuni: 3,
    'san-pedro-de-atacama': 4,
    santiago: 3,
    'buenos-aires': 5,
  },
  PLAN = {
    trip: Object.keys(DAYS),
    days: DAYS,
    startDate: '2027-02-06',
    people: 2,
    checklist: ['pl-days'],
  };
async function phone(iso, state = PLAN, hash = '#/trip') {
  const page = await openApp(browser, origin, { state, hash });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  return page;
}
const trip = (page) => page.evaluate(() => S.trip.join(' '));

test('three months can be searched for, and the ready routes last as long as they say', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.fill('#browse-search', 'three months in south america');
  assert.match(
    await page.locator('#search-suggest [role=option]').first().innerText(),
    /South America/,
  );
  const lens = await page.evaluate(() =>
    [
      ...ROUTES['South America'],
      ...ROUTE_SEASONS['South America'].filter((_, i) => i % 2).flat(),
    ].map(routeLen),
  );
  assert.deepEqual(lens, [5, 7, 10, 14, 30, 60, 90, 90, 90]);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a long trip folds by country and city, and an added city goes where it is on the way', async () => {
  const page = await phone('2026-12-25T12:00:00Z');
  assert.equal(await page.innerText('.tripcover h1'), 'South America');
  assert.equal(await page.locator('.lt-land').count(), 6);
  assert.equal(await page.locator('.lt-city').count(), 15);
  assert.equal(await page.locator('.lt-fold[open]').count(), 0);
  // Opened folds stay open when the page is drawn again.
  await page.click('.lt-land >> nth=1');
  await page.evaluate(() => renderTrip());
  assert.equal(await page.locator('.lt-fold[open]').count(), 1);
  await page.evaluate(() => toggleTrip('arequipa'));
  assert.match(await trip(page), /cusco arequipa puno/);
  await page.waitForFunction(() => ltCard('arequipa'));
  await page.waitForFunction(() => $('.just-moved'));
  assert.equal(await page.evaluate(() => ltCard('arequipa').closest('.lt-land').open), true);
  await page.click('.toast button');
  assert.match(await trip(page), /arequipa$/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on the road the past stays put, and an open plan asks what is next', async () => {
  const page = await phone('2027-02-23T15:00:00Z', { ...PLAN, firm: 'quito' });
  assert.match(await page.innerText('.lt-next'), /After Quito, it’s open/);
  assert.match(await page.innerText('.lt-city[data-keep="city-lima"]'), /about/);
  assert.equal(await page.locator('.routecard.been').count(), 3);
  await page.evaluate(() => {
    toggleTrip('medellin');
    toggleTrip('quito');
    optimizeRoute();
  });
  assert.match(await trip(page), /^bogota medellin cartagena quito banos /);
  // Two days in Quito have gone: it can't be made shorter than three.
  for (let i = 0; i < 4; i++)
    await page.evaluate(() =>
      $('.stepper [data-action="days"][data-id="quito"][data-dir="-1"]').click(),
    );
  assert.equal(await page.evaluate(() => S.days.quito), 3);
  // Beds are asked for as far as the plan is fixed.
  assert.match(
    await page.evaluate(() => rdItems().find((r) => r.id === 'stays').short),
    /of 4 cities/,
  );
  // Over land from Peru, Ecuador asks for more than at its airports.
  const rows = () => page.evaluate(() => ltEntryRows(enTripCountries()).map((r) => r.id));
  assert.deepEqual(await rows(), ['onward']);
  await page.click('[data-action="lt-go"]');
  assert.equal(await page.evaluate(() => S.firm), 'banos');
  await page.evaluate(() =>
    loadCities(['mancora']).then(() => {
      S.trip = ['bogota', 'mancora', 'cuenca'];
      S.days = { bogota: 20, mancora: 10, cuenca: 5 };
    }),
  );
  assert.ok((await rows()).includes('land'));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the story of a long trip opens a city at a time', async () => {
  const page = await phone('2027-05-12T12:00:00Z', PLAN, '#/');
  await page.evaluate(() => {
    const stops = rdDayList().flatMap((d, i) =>
      (d.items || []).slice(0, 2).map((p, j) => ({
        uid: `s${i}x${j}`,
        date: tpShift('2027-02-06', i),
        in: ['09:00', '14:00'][j],
        out: ['11:00', '16:00'][j],
        place: p.id,
        photos: [],
      })),
    );
    localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops }));
  });
  await page.reload();
  await drawn(page);
  await go(page, '#/story/my-trip');
  await page.waitForSelector('.st-chap');
  assert.equal(await page.locator('.st-chap').count(), 15);
  assert.equal(await page.locator('.st-chap[open]').count(), 1);
  await page.evaluate(() => $('[data-action="story-day"][data-id="c3"]').click());
  assert.equal(await page.evaluate(() => $('#st-chap-3').open), true);
  assert.equal(await page.innerText('#story-days .active'), 'Quito');
  await page.evaluate(() => storyGoto(storyNow.stops.length - 1));
  assert.equal(await page.innerText('#story-days .active'), 'Buenos Aires');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
