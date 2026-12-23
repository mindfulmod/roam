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

test('every country with two cities or more has a plan that fits the days asked for', async () => {
  const page = await openApp(browser, origin, { hash: '#/country/italy' });
  const bad = await page.evaluate(() => {
    const out = [];
    for (const country of countryNames().values())
      for (const [d] of CHOOSE_DAYS) {
        const ids = cnRoute(country, d),
          each = Object.values(cnDays(ids, d)),
          sum = each.reduce((a, b) => a + b, ids.length - 1);
        if (sum !== d || each.some((n) => n < 1) || new Set(ids).size !== ids.length)
          out.push([country, d, ids, each]);
        if (ids.includes('mecca') || ids.includes('medina')) out.push([country, 'asks first']);
      }
    for (const [country, ids] of Object.entries(CN_CLASSIC))
      for (const id of ids) if (C[id]?.country !== country) out.push([country, id]);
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

test('the empty city picker waits for a pick before offering the trip', async () => {
  const page = await openApp(browser, origin, { hash: '#/trip' });
  assert.equal(await page.locator('.week-in .moodtile').count(), 6);
  await page.locator('.trip-start [data-action="choose-cities"]').click();
  assert.equal(await page.locator('#pick-finish').isVisible(), false);
  await page.locator('#choose-city-list [data-action="trip-toggle"]').first().click();
  assert.match(await page.innerText('#pick-finish'), /See my trip · 1 city/);
  await page.context().close();
});
