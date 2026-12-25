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
  await page.waitForFunction(() => tapDone);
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

test('a drive from home is paid once for the car, a train by everyone on it', async () => {
  const page = await openApp(browser, origin, {
      state: { ...JAPAN, budget: { origin: 'calgary', currency: 'USD' } },
      hash: '#/trip',
    }),
    { drive } = await json('costs.json'),
    { drives } = await json('weekend.json');
  const x = await page.evaluate(() => {
    const way = (from, people, ...ids) => {
      const r = routeCost(
        ids.map((id) => [id, 3]),
        { people, o: ORIGIN[from], month: () => 0 },
      );
      return { travel: r.parts.travel[0], hops: r.parts.hops[0], car: r.parts.car[0], own: r.own };
    };
    return {
      banff: [1, 2, 5, 6].map((n) => way('calgary', n, 'banff')),
      niagara: [1, 4].map((n) => way('toronto', n, 'niagara-falls').travel),
      loop: way('calgary', 4, 'banff', 'jasper'),
      // Home by air from Vancouver: the car can't be your own, so one is rented in Banff.
      away: way('calgary', 2, 'banff', 'vancouver'),
      tunnel: way('london', 2, 'bruges').travel,
      ways: ['banff', 'drumheller'].map((id) => pick(cityCost(C[id], 3, 4).parts.travel)),
      home: ORIGINS.filter((o) => !COSTS.drive.fuel[o.country]).length,
    };
  });
  const banff = drives.calgary.banff[1] * 2 * drive.litresPerKm[0] * drive.fuel.Canada;
  for (const i of [0, 1, 2]) near(x.banff[i].travel, banff, 'one car');
  near(x.banff[3].travel, banff * 2, 'six need two cars');
  assert.ok(x.banff.every((r) => r.own && r.car === 0));
  near(x.niagara[1], x.niagara[0] * 4, 'four train tickets');
  assert.ok(x.loop.own && x.loop.hops < 80, JSON.stringify(x.loop));
  assert.ok(!x.away.own && x.away.car > 0, JSON.stringify(x.away));
  assert.ok(x.tunnel > drive.sea[0] * 2, 'the crossing is paid');
  assert.equal(x.home, 0);
  // The sheet says so in words.
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => {
    S.people = 4;
    showBudgetMath('banff');
  });
  assert.match(
    await page.innerText('.mathtable'),
    /Getting there\s+Round trip in one car · about 130 km each way · fuel and tolls/,
  );
  assert.deepEqual(page.errors, []);
});

test('far-off places cost what the last small plane, bus or boat costs', async () => {
  const page = await openApp(browser, origin, {
    state: { ...JAPAN, budget: { origin: 'toronto', currency: 'USD' } },
    hash: '#/trip',
  });
  const x = await page.evaluate(() => {
    const fare = (o, id) => fareUSD(ORIGIN[o], C[id], 0);
    return {
      // Typical round trips found on Kayak in December 2026 (docs/prices.md), low and high.
      seen: [
        ['delhi', 'leh', 141, 217],
        ['nairobi', 'lamu', 143, 204],
        ['sydney', 'uluru', 335, 501],
        ['johannesburg', 'okavango', 457, 575],
        ['lima', 'iquitos', 119, 175],
      ].map(([o, id, lo, hi]) => ({ id, lo, hi, f: fare(o, id) })),
      hops: [
        ['arusha', 'serengeti', 162, 202],
        ['manila', 'el-nido', 114, 188],
        ['buenos-aires', 'el-calafate', 95, 190],
        ['bali', 'labuan-bajo', 65, 84],
      ].map(([a, b, lo, hi]) => ({ id: b, lo, hi, r: hopUSD(C[a], C[b]) })),
      near: nearHome(ORIGIN.nairobi, C.serengeti),
      mara: nearHome(ORIGIN.nairobi, C['maasai-mara']).by,
      gain: ['serengeti', 'lhasa', 'zermatt'].map((id) => fare('toronto', id).more?.[0] || 0),
      direct: fare('toronto', 'kyoto').more,
    };
  });
  // An estimate's range has to reach the fares people are shown.
  for (const { id, lo, hi, f } of x.seen)
    assert.ok(f.lo <= hi && f.hi >= lo, `${id}: ${f.lo}-${f.hi} against ${lo}-${hi}`);
  for (const { id, lo, hi, r } of x.hops)
    assert.ok(r[0] <= hi && r[1] >= lo, `${id}: ${r} against ${lo}-${hi}`);
  assert.equal(x.near, null, 'no bus to the Serengeti');
  assert.equal(x.mara, 'car');
  assert.ok(
    x.gain.every((n) => n >= 100),
    `${x.gain}`,
  );
  assert.equal(x.direct, null);
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => showBudgetMath('serengeti'));
  const said = await page.innerText('.modalcontent');
  assert.match(said, /Flights and the last stretch[\s\S]*Small plane from Arusha/);
  // The drives are a line of their own now, not "extra".
  assert.match(said, /Safari car and guide/);
  assert.match(said, /Some camps put drives, meals and fees in one price/);
  assert.deepEqual(page.errors, []);
});
