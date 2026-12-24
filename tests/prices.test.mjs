// Prices that must agree: a trip worked through by hand, and the same trip priced on every page
// that shows it (receipt, ready-made trips, Pick together, weekends, city page, Save up for it).
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, serveDist, openApp } from './helpers.mjs';

const json = async (p) => JSON.parse(await readFile(new URL(`../data/${p}`, import.meta.url)));
let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const near = (a, b, what) =>
  assert.ok(Math.abs(a - b) < 0.01 * Math.abs(b), `${what}: ${a} ~ ${b}`);
const JAPAN = {
  budget: { origin: 'toronto', currency: 'CAD' },
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 5, kyoto: 4, osaka: 3 },
  startDate: '2027-07-10',
  people: 4,
};

test('Japan for four in July: every line, worked out here from the data', async () => {
  const [costs, fx, moves] = await Promise.all(['costs.json', 'fx.json', 'moves.json'].map(json)),
    yen = fx.rates.JPY,
    cities = Object.fromEntries(
      await Promise.all(JAPAN.trip.map(async (id) => [id, await json(`cities/${id}.json`)])),
    ),
    page = await openApp(browser, origin, { state: JAPAN, hash: '#/trip' });
  await page.click('.triptabs [data-id="cost"]');
  await page.waitForSelector('.receipt');
  const lines = await page.evaluate(() =>
    tripCost()
      .lines.filter((l) => l.part)
      .map((l) => [l.part, l.r[0]]),
  );
  const of = (part) => lines.filter(([p]) => p === part).map(([, usd]) => usd);
  // Fourteen days away: twelve in the cities and two between them. Thirteen nights, two rooms.
  const nights = [5, 5, 3],
    days = [5, 5, 4];
  JAPAN.trip.forEach((id, i) => {
    const year = [...costs.seasons[id]].map((k) => costs.seasonHotel[k]),
      july = year[6] / (year.reduce((a, b) => a + b, 0) / 12);
    near(of('stay')[i], costs.cities[id].hotel[0] * july * 2 * nights[i], `${id} hotel`);
    near(of('daily')[i], cities[id].dailyBudget[0] * yen * 4 * days[i], `${id} days`);
  });
  const rides = moves.legs['kyoto|tokyo'].cost[0] + moves.legs['kyoto|osaka'].cost[0];
  near(of('hops')[0], rides * yen * 4, 'the train fares the travel day cards show');
  const said = await page.textContent('.receipt');
  assert.match(said, /Tokyo · 5 nights/);
  assert.match(said, /Osaka · 3 nights/);
  assert.match(said, /2 rooms/);
  // Rooms are searched for the same nights: 10 July and thirteen nights on is the 23rd.
  const last = await page.getAttribute('.pricelinks a:last-child', 'href');
  assert.match(last, /checkin=2027-07-20&checkout=2027-07-23/);
  assert.deepEqual(page.errors, []);
});

test('the same trip costs the same on every page', async () => {
  const page = await openApp(browser, origin, {
    state: { ...JAPAN, startDate: '', budget: { ...JAPAN.budget, month: 7 } },
    hash: '#/trip',
  });
  await page.waitForFunction(() => typeof wtCost === 'function' && typeof gwCost === 'function');
  const x = await page.evaluate(() => {
    const est = tripCost().est,
      days = S.trip.map((id) => S.days[id]),
      one = (id, d) => {
        const keep = { trip: S.trip, days: S.days };
        Object.assign(S, { trip: [id], days: { [id]: d } });
        const t = tripCost();
        Object.assign(S, keep);
        return t.est;
      };
    wt = { ...wtNew(), n: S.people };
    return {
      est,
      ready: pick(templateCost({ cities: S.trip, days }).total),
      together:
        wtCost(
          S.trip.map((id, i) => [id, days[i]]),
          7,
        ) * S.people,
      saving: suCost().est * S.people,
      cities: [
        ['lisbon', 3],
        ['tokyo', 7],
        ['banff', 10],
      ].map(([id, d]) => [id, one(id, d), pick(cityCost(C[id], d).total)]),
      weekend: gwCost(C['kingston-ontario'], 3, 7) * S.people,
      stay: one('kingston-ontario', 3) - pick(cityCost(C['kingston-ontario'], 3).parts.travel),
    };
  });
  near(x.ready, x.est, 'ready-made trip');
  near(x.together, x.est, 'Pick together');
  near(x.saving, x.est, 'Save up for it');
  for (const [id, trip, card] of x.cities) near(card, trip, `${id} card and trip`);
  near(x.weekend, x.stay, 'weekend');
});

test('rides between cities grow with the distance; a flight across the world is no train fare', async () => {
  const page = await openApp(browser, origin, { state: JAPAN, hash: '#/' });
  const x = await page.evaluate(() => ({
    near: hopUSD(C.kyoto, C.nara),
    far: hopUSD(C.tokyo, C.paris),
    both: [hopUSD(C.osaka, C.kyoto), hopUSD(C.kyoto, C.osaka)],
    // Driving to Banff from Calgary, there is no second car to rent; flying in, there is.
    cars: ['calgary', 'toronto'].map((o) => cityCost(C.banff, 4, 2, ORIGIN[o]).parts.car[0]),
    rial: fxAsOf('IRR', 'CAD'),
  }));
  assert.ok(x.near[0] < 15, `${x.near}`);
  assert.ok(x.far[0] > 300, `${x.far}`);
  assert.deepEqual(...x.both);
  assert.equal(x.cars[0], 0);
  assert.ok(x.cars[1] > 0);
  assert.match(x.rial, /^Rate from \w+ 20\d\d$/);
});
