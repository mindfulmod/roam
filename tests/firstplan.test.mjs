// A newcomer's first plan: from nothing saved to a finished week, by naming a country or by
// saying what they want in plain words (src/country.js, searchAsk in src/choose.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const first = (page) => page.locator('#search-suggest [role=option]').first();

test('typing a country and Enter gives a ready week; one tap makes it the trip', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.fill('#browse-search', 'italy');
  assert.match(await first(page).innerText(), /Plan Italy: 1 week/);
  await page.press('#browse-search', 'Enter');
  await page.waitForSelector('.cn-plan');
  assert.equal(await page.innerText('.cnpage h1'), 'Italy');
  assert.match(await page.innerText('.cn-sum'), /^7 days/);
  assert.equal(await page.locator('.cn-stop').count(), 2);
  // Swap one place for another: still a week.
  await page.locator('.cn-stop [data-action="cn-out"]').last().click();
  await page.locator('[data-action="cn-in"][data-id="venice"]').click();
  assert.match(await page.innerText('.cn-sum'), /^7 days/);
  assert.match(await page.innerText('.cn-plan'), /Venice/);
  await page.locator('[data-action="cn-use"]').click();
  await page.waitForSelector('.trippage .ps-card');
  assert.deepEqual(await page.evaluate(() => [S.trip, totalDays() + transferDays()]), [
    ['rome', 'venice'],
    7,
  ]);
  // Cities and days are settled, so it opens on Dates, and nothing is counted as undone yet.
  assert.match(await page.innerText('.ps-road .on'), /Dates/);
  assert.equal(await page.locator('.rd-ring b').count(), 0);
  await page.locator('[data-action="ps-month"]').nth(3).click();
  await page.locator('.ps-panel [data-action="ps-step"][data-id="book"]').click();
  assert.match(await page.innerText('.ps-made'), /Your plan is made/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every country and region has a plan that fits the days asked for, in every season', async () => {
  const page = await openApp(browser, origin, { hash: '#/country/italy' });
  const bad = await page.evaluate(() => {
    const out = [];
    const check = (name, d, m) => {
      const { stops, n } = cnRoute(name, d, m),
        ids = stops.map(([id]) => id),
        sum = stops.reduce((a, x) => a + x[1], stops.length - 1);
      // Shorter than asked is fine where that covers it, longer never is.
      if (
        sum !== n ||
        n > d ||
        (d <= 5 && n < d) ||
        stops.some(([id, k]) => !C[id] || k < 1) ||
        new Set(ids).size !== ids.length
      )
        out.push([name, d, m, stops]);
      if (ids.includes('mecca') || ids.includes('medina')) out.push([name, 'asks first']);
      if (ids.some((id) => ADVISED[C[id].country] >= 3)) out.push([name, 'advice is not to go']);
    };
    for (const name of countryNames().values())
      if (cnLevel(name) < 3)
        for (const [d] of CHOOSE_DAYS) for (const m of [0, 1, 7, 10]) check(name, d, m);
    for (const [d] of CHOOSE_DAYS) {
      check('Japan and South Korea', d, 0);
      check('Egypt and Jordan', d, 0);
    }
    // Every written line adds up to a length people can pick, and every name typed leads somewhere.
    const lines = [...Object.values(ROUTES), ...Object.values(ROUTE_SEASONS).flat()].flat();
    for (const l of lines.filter((x) => typeof x === 'string')) {
      const n = l.match(/ \d+/g).map(Number);
      if (![5, 7, 10, 14, 30, 60, 90].includes(n.reduce((a, b) => a + b, n.length - 1))) out.push(l);
    }
    for (const k of [...Object.keys(REGION_ALIAS), ...Object.keys(ROUTE_SEASONS)])
      if (!ROUTES[k]) out.push([k, 'no route']);
    for (const [k, x] of Object.entries(IDEAS))
      for (const id of x.ids?.split(' ') || []) if (!C[id]) out.push([k, id]);
    return out;
  });
  assert.deepEqual(bad, []);
  // Where the advice is not to go, places to read about but nothing to book.
  await go(page, '#/country/iraq');
  assert.equal(await page.locator('.cn-plan').count(), 0);
  assert.match(await page.innerText('.cn-advice'), /Canada’s advice/);
  await go(page, '#/country/nowhere');
  assert.equal(await page.evaluate(() => location.hash), '#/');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('"somewhere warm in february, not expensive" is answered, and kept into the trip', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.fill('#browse-search', 'somewhere warm in february, not expensive');
  assert.match(await first(page).innerText(), /Somewhere warm · low cost · February/);
  await first(page).click();
  await page.waitForSelector('#choose-results .pickcard');
  // Only the picks, with the answers beside them as menus; no long form above.
  assert.equal(await page.locator('.cq').count(), 0);
  assert.equal(await page.inputValue('#ch-when'), '2');
  const picks = await page.evaluate(() =>
    choosePicks.map((id) => [C[id].country, warmHigh(C[id], 2)]),
  );
  assert.ok(
    picks.every(([, hi]) => hi >= 25),
    JSON.stringify(picks),
  );
  assert.equal(new Set(picks.map(([c]) => c)).size, 3, 'three countries');
  // Saying where from keeps the same round budget, now with whole prices.
  await page.selectOption('#ch-from', 'toronto');
  assert.equal(await page.evaluate(() => S.budget.amount), 2000);
  assert.match(await page.innerText('.pickcard .pk-price'), /CA\$/);
  await page.locator('.pickcard [data-action="trip-toggle"]').first().click();
  await page.locator('.toast button', { hasText: 'See my trip' }).click();
  await page.waitForSelector('.trippage .ps-card');
  const trip = await page.evaluate(() => [Object.values(S.days)[0], S.startDate.slice(5, 7)]);
  assert.deepEqual(trip, [7, '02']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('plain asks are read, and names are still names', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  const got = await page.evaluate(() =>
    Object.fromEntries(
      [
        'a week in italy',
        '10 days in japan',
        'usa',
        'new z',
        'cheap',
        'europe',
        'mexico city',
        'paris',
        'beach thailand',
        'singapore',
      ].map((q) => [q, searchSuggest(q)[0]?.kind + ':' + searchSuggest(q)[0]?.id]),
    ),
  );
  assert.deepEqual(got, {
    'a week in italy': 'country:italy?d=7',
    '10 days in japan': 'country:japan?d=10',
    usa: 'country:united-states',
    'new z': 'country:new-zealand',
    cheap: 'ask:',
    europe: 'region:Europe',
    'mexico city': 'city:mexico-city',
    paris: 'city:paris',
    'beach thailand': got['beach thailand'],
    singapore: 'city:singapore',
  });
  assert.match(got['beach thailand'], /^place:/);
  await page.context().close();
});

test('a region, a season and two countries each get a route', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.fill('#browse-search', 'two weeks in the balkans');
  assert.match(await first(page).innerText(), /Plan the Balkans: 2 weeks/);
  await first(page).click();
  await page.waitForSelector('.cn-plan');
  assert.match(await page.innerText('.cn-stop'), /Sarajevo[\s\S]*Bosnia and Herzegovina/);
  // In January the Greek islands are shut: the same week goes to the mainland, and says so.
  await go(page, '#/country/greece?d=7');
  assert.match(await page.innerText('.cn-plan'), /Santorini/);
  await page.selectOption('#cn-when', '1');
  assert.doesNotMatch(await page.innerText('.cn-plan'), /Santorini/);
  assert.match(await page.innerText('.cn-sum'), /Chosen for January/);
  // The days on the page are the days in the trip.
  await page.locator('[data-action="cn-use"]').click();
  await page.waitForSelector('.trippage .ps-card');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.days, S.startDate.slice(5, 7)]), [
    ['athens', 'nafplio', 'delphi'],
    { athens: 3, nafplio: 1, delphi: 1 },
    '01',
  ]);
  await go(page, '#/country/japan-and-south-korea?d=7');
  assert.match(await page.innerText('.cn-plan'), /Tokyo[\s\S]*Seoul/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('plain wishes find three places that suit, and a tap on the wish drops it', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  const wishes = {
    'beach with kids in march': /With kids · beaches · March/,
    honeymoon: /For two/,
    'skiing in january': /Skiing · January/,
    'christmas markets': /Christmas markets · December/,
    'cool in august': /Somewhere cool · August/,
    'cheap city break in europe': /Europe · low cost/,
    'first trip alone': /On my own/,
    'not too crowded in june': /quiet pace · June/,
    'food trip, long weekend': /Food · long weekend/,
    'us national parks': /Plan US national parks/,
    'surprise me': /Surprise me/,
    'petra jordan': /Petra/,
  };
  const got = await page.evaluate(
    (list) => Object.fromEntries(list.map((q) => [q, searchSuggest(q)[0]?.label])),
    Object.keys(wishes),
  );
  for (const [q, re] of Object.entries(wishes)) assert.match(got[q] || '', re, q);
  // "food in japan": the places first, the plan after them.
  assert.deepEqual(
    await page.evaluate(() => {
      const k = searchSuggest('food in japan').map((e) => e.kind);
      return [k[0], k.at(-1)];
    }),
    ['place', 'country'],
  );
  await page.fill('#browse-search', 'beach with kids in march');
  await first(page).click();
  await page.waitForSelector('#choose-results .pickcard');
  const picks = await page.evaluate(() =>
    choosePicks.map((id) => [ideaFits(C[id], 'kids', 3), warmHigh(C[id], 3)]),
  );
  assert.ok(
    picks.every(([k, hi]) => k && hi >= 22),
    JSON.stringify(picks),
  );
  await page.locator('.ch-idea').click();
  assert.equal(await page.locator('.ch-idea').count(), 0);
  assert.deepEqual(await page.evaluate(() => S.budget.ideas), []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the empty city picker waits for a pick before offering the trip', async () => {
  const page = await openApp(browser, origin, { hash: '#/trip' });
  assert.equal(await page.locator('.week-in .moodtile').count(), 6);
  await page.locator('.trip-start [data-action="choose-cities"]').click();
  assert.equal(await page.locator('#pick-finish').isVisible(), false);
  await page.locator('#choose-city-list [data-action="trip-toggle"]').first().click();
  assert.match(await page.innerText('#pick-finish'), /See my trip · 1 city/);
  await page.context().close();
});
