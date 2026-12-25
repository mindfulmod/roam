// Browser checks for Pick together (src/whereto.js): one phone passed round, each person's picks
// out of sight of the next, thrown away once added up, and a place that suits everyone made into a
// trip. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go, drawn } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const tap = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const kept = (page) => page.evaluate(() => sessionStorage.getItem('tr-whereto'));
const pick = (page, key, id) =>
  tap(page, `[data-action="wt-tap"][data-key="${key}"][data-id="${id}"]`);
// One person's turn: what sounds good, places from the pictures, and limits.
async function turn(page, { moods = [], places = [], cap, skips = [] }) {
  for (const m of moods) await pick(page, 'moods', m);
  await tap(page, '[data-action="wt-next"]');
  for (const p of places) await pick(page, 'places', p);
  await tap(page, '[data-action="wt-next"]');
  if (cap) await tap(page, `[data-key="cap"]:nth-child(${cap})`);
  for (const s of skips) await pick(page, 'skips', s);
  await tap(page, '[data-action="wt-next"]');
}

test('pick together: three people, one phone, a trip', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/choose',
    state: {
      budget: { origin: 'toronto', month: 5, days: 10 },
      trip: ['tokyo'],
      days: { tokyo: 4 },
    },
  });
  await tap(page, '.choose-head [href="#/whereto"]');
  await page.waitForSelector('.wt-start');
  await tap(page, '[data-action="wt-n"][data-id="3"]');
  await tap(page, '[data-action="wt-go"]');
  assert.equal(await page.locator('.wt-moods .moodtile').count(), 6);
  const deck = await page.evaluate(() => [...wt.deck]);
  assert.equal(deck.length, 12);
  assert.equal(
    await page.evaluate((ids) => new Set(ids.map((id) => C[id].country)).size, deck),
    12,
    'a country each',
  );
  const all = deck[4];
  await turn(page, { moods: ['food'], places: [all, deck[0]], skips: ['crowd'] });

  // Passed on: nothing of the first turn is on the page, and the next one starts clean.
  assert.match(await page.textContent('.wt-cover'), /Pass it on/);
  assert.equal(await page.locator('.wtpage .active, .wtpage img').count(), 0);
  assert.equal(await page.isVisible('.nav'), false, 'one thing to do');
  await tap(page, '[data-action="wt-on"]');
  assert.equal(await page.locator('.wtpage .active').count(), 0);

  // The page is closed halfway through a turn: whoever holds the phone taps on first.
  await pick(page, 'moods', 'nature');
  await page.reload();
  await drawn(page);
  await page.waitForSelector('.wt-cover');
  await tap(page, '[data-action="wt-on"]');
  assert.equal(await page.locator('.wtpage .active').count(), 1);
  await turn(page, { places: [all] });
  await tap(page, '[data-action="wt-on"]');
  await turn(page, { places: [all] });

  // Added up and gone: only what came out is left.
  assert.match(await page.textContent('.wt-cover'), /everyone/);
  assert.doesNotMatch(await kept(page), /"(moods|places|skips|all|deck)":\[[^\]]/);
  assert.deepEqual(await page.evaluate(() => [wt.all, wt.deck, wt.mine.places]), [[], [], []]);
  await tap(page, '[data-action="wt-on"]');
  assert.equal(await page.locator('.wt-card').count(), 3);
  assert.equal(await page.getAttribute('.wt-card', 'data-id'), all, 'the one all three picked');
  const said = await page.textContent('.wtpage');
  assert.match(said, /All of you picked it/);
  assert.doesNotMatch(said, /\b(one|two|1|2) of (you|3)\b|lowest|cheapest/i);

  // The road picks one of the three.
  await tap(page, '[data-action="wt-spin"]');
  assert.equal(await page.locator('.wt-card.picked').count(), 1);

  // It becomes the trip, for three; the one already planned waits.
  await tap(page, '.wt-card [data-action="wt-plan"]');
  await page.waitForFunction(() => location.hash === '#/trip');
  const s = await page.evaluate(() => ({
    trip: S.trip,
    n: S.people,
    m: S.startDate.slice(5, 7),
    waits: S.aside.map((p) => p.trip),
  }));
  assert.ok(s.trip.includes(all));
  assert.equal(s.n, 3);
  assert.equal(s.m, '05');
  assert.deepEqual(s.waits, [['tokyo']]);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('pick together: limits hold for everyone, and nobody is named', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/whereto',
    state: { budget: { origin: 'toronto' } },
  });
  await page.waitForSelector('.wt-start');
  await page.waitForFunction(() => tapDone);
  const r = await page.evaluate(() => {
    const p = (moods, cap = 0, skips = [], places = []) => ({ moods, cap, skips, places }),
      run = (days, month, all) => {
        wt = { ...wtNew(), n: all.length, days, month };
        return wtRank(all, days, month, []);
      };
    return {
      cap: run(7, 5, [p(['food'], 1500), p(['history'])]),
      near: run(7, 7, [p(['beach'], 0, ['far', 'hot']), p([])]),
      dear: run(14, 8, [p(['food'], 100), p([])]).slice(0, 3),
      three: run(3, 0, [p(['food']), p(['nature'])]),
      // Every place in the pictures, picked by all, leads: busy, hot or far as it may be.
      loved: [1, 5, 7, 9].flatMap((m) => {
        wt = { ...wtNew(), n: 2, days: 10, month: m };
        const deck = wtDeck();
        return deck
          .map((id) => [
            id,
            wtRank(
              [p(['food'], 0, ['far', 'hot', 'cold', 'crowd'], [id, deck[0]]), p([], 0, [], [id])],
              10,
              m,
              deck,
            )[0].id,
          ])
          .filter(([a, b]) => a !== b);
      }),
      advised: Object.keys(ADVISED).filter((k) => ADVISED[k] >= 3),
      land: Object.fromEntries(CITIES.map((c) => [c.id, c.country])),
    };
  });
  assert.deepEqual(r.loved, []);
  for (const x of r.cap.slice(0, 6)) assert.ok(x.cost <= 1500 && !x.over, `${x.id} ${x.cost}`);
  for (const x of r.near.slice(0, 6)) assert.ok(x.fly <= 8 && x.hi < 31, x.id);
  assert.ok(
    r.dear.every((x) => x.over),
    'nothing costs that little, and the page says so',
  );
  for (const x of r.three.slice(0, 6)) assert.ok(x.fly <= 5, `${x.id} for a weekend`);
  for (const x of [...r.cap, ...r.near, ...r.three]) {
    assert.ok(!r.advised.includes(r.land[x.id]), `${x.id}: advised against`);
    assert.ok(x.cost > 100 && x.cost < 20000, `${x.id} costs ${x.cost}`);
  }
  assert.equal(new Set(r.cap.map((x) => r.land[x.id])).size, 9, 'nine countries');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('pick together: too dear for someone offers a shorter trip', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/whereto',
    state: { budget: { origin: 'sydney', month: 8, days: 14 } },
  });
  await page.waitForSelector('.wt-start');
  await tap(page, '[data-action="wt-go"]');
  await turn(page, { cap: 1 });
  await tap(page, '[data-action="wt-on"]');
  await turn(page, {});
  await tap(page, '[data-action="wt-on"]');
  const over = await page.evaluate(() => ({ over: wt.out[0].over, short: wt.short?.days }));
  if (over.over) {
    assert.match(await page.textContent('.wt-over'), /Nothing fits every budget/);
    if (over.short) {
      await tap(page, '[data-action="wt-short"]');
      assert.equal(await page.locator('.wt-over').count(), 0);
    }
  } else assert.equal(await page.locator('.wt-over').count(), 0);
  // The plan already open is never the page's to change.
  assert.deepEqual(await page.evaluate(() => S.trip), []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('pick together: found from the search box', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  const kinds = await page.evaluate(() =>
    ['where should we go', 'Trip with friends', 'group trip', 'girls trip'].map(
      (q) => searchSuggest(q)[0]?.kind,
    ),
  );
  assert.deepEqual(kinds.slice(0, 3), ['whereto', 'whereto', 'whereto']);
  assert.notEqual(kinds[3], 'whereto');
  await go(page, '#/whereto');
  await page.waitForSelector('.wt-start');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
