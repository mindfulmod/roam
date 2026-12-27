// Every kind of trip (src/kinds.js): the page of drawings, and each kind started from each place.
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
const TRIP = {
  trip: ['rome', 'florence'],
  days: { rome: 4, florence: 3 },
  people: 2,
  startDate: '2027-05-10',
  budget: { origin: 'toronto', currency: 'CAD' },
};
const ready = (page) => page.waitForFunction(() => typeof tapDone !== 'undefined' && tapDone);

test('home leads to a page with every kind drawn, a name each and no more', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.locator('.home-more a[href="#/kinds"]').click();
  await page.waitForSelector('.kn-tile');
  const r = await page.evaluate(() => ({
    listed: KIND_ROWS.flatMap(([, ids]) => ids.split(' ')).sort(),
    all: Object.keys(KINDS).sort(),
    art: Object.keys(KIND_ART).sort(),
    long: Object.entries(KINDS).filter(
      ([, k]) =>
        k.label.split(' ').length > 3 ||
        k.has?.some(([i, t]) => t.split(' ').length > 4 || icon(i) === icon('none')),
    ),
    wide: document.documentElement.scrollWidth > innerWidth,
    cut: [...document.querySelectorAll('.kn-tile > span')].filter(
      (e) => e.scrollWidth > e.clientWidth + 1,
    ).length,
  }));
  assert.deepEqual(r.listed, r.all);
  assert.deepEqual(r.art, r.all);
  assert.deepEqual([r.long, r.wide, r.cut], [[], false, 0]);
  assert.equal(await page.locator('.kn-tile svg').count(), r.all.length);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every kind has a page, and every place on it is there', async () => {
  const page = await openApp(browser, origin, { hash: '#/kinds' });
  await ready(page);
  const ids = await page.evaluate(() => Object.keys(KINDS).filter((id) => KINDS[id].go));
  for (const id of ids) {
    await go(page, '#/kinds/' + id);
    const r = await page.evaluate((id) => {
      const k = KINDS[id];
      return {
        h1: document.querySelector('h1').textContent,
        cards: document.querySelectorAll('.kn-card').length,
        // Only a place with a travel warning may be missing.
        gone: k.go.filter((g) => !knStart(k, g)),
        bare: k.go.map((g) => knStart(k, g)?.pic).filter((p) => p && !PHOTO[p]),
        dead: [...document.querySelectorAll('.kn-card[href]')]
          .map((a) => a.getAttribute('href'))
          .filter((h) => h.includes('/country/') && !countryOf(h.match(/country\/([\w-]+)/)[1])),
        wide: document.documentElement.scrollWidth > innerWidth,
      };
    }, id);
    assert.ok(r.h1 && r.cards >= 2, `${id}: ${JSON.stringify(r)}`);
    assert.deepEqual([r.gone, r.dead, r.wide, r.bare], [[], [], false, []], id);
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a tap makes it that kind of trip', async () => {
  const page = await openApp(browser, origin, { hash: '#/kinds' });
  await ready(page);
  const is = {
    wedding: () => S.wed.on,
    honeymoon: () => S.people === 2,
    surprise: () => S.people === 2,
    work: () => S.work.on,
    soon: () => rdDates().first > tlToday(),
    kids: () => S.kids === 'small',
    teens: () => S.kids === 'teen' && S.people === 4,
    baby: () => S.kids === 'baby',
    parents: () => S.gentle,
    solo: () => S.people === 1,
    group: () => S.people === 8,
    chair: () => S.chair,
    van: () => S.van.on,
    cruise: () => S.cruise.on && Boolean(S.cruise.p),
    sleeper: () => Boolean(nightRide(C[S.trip[0]], C[S.trip[1]])),
    ski: () => S.ski.on && Boolean(swOf(C[S.trip[0]])),
    lights: () => S.trip.length === 1,
  };
  const ids = await page.evaluate(() =>
    Object.keys(KINDS).filter((id) => KINDS[id].go?.some((g) => !/^[#@]/.test(g))),
  );
  assert.deepEqual(ids.sort(), Object.keys(is).sort());
  for (const id of ids) {
    const plans = await page.evaluate(
      (id) =>
        KINDS[id].go.map((g) => {
          const x = knStart(KINDS[id], g);
          lmGo(x.plan);
          return [g, S.trip.join(' ')];
        }),
      id,
    );
    for (const [i, [g]] of plans.entries()) {
      await page.evaluate(([id, i]) => lmGo(knStart(KINDS[id], KINDS[id].go[i]).plan), [id, i]);
      assert.ok(await page.evaluate(is[id]), `${id}: ${g}`);
      const [left, asked] = await page.evaluate(
        (g) => [S.trip, g.startsWith('van ') ? vnPlan(g.slice(4), 0).ids : null],
        g,
      );
      assert.deepEqual(left, asked || g.replace(/ \d+/g, '').split(' '), `${id}: ${g}`);
    }
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the plan opened from a card is a new one; a trip already planned waits', async () => {
  const page = await openApp(browser, origin, { hash: '#/kinds/ski', state: TRIP });
  await ready(page);
  assert.equal(await page.locator('.kn-mine').count(), 0, 'no snow in Rome');
  await page.locator('.kn-card', { hasText: 'Whistler' }).click();
  await page.waitForSelector('.trippage .tripcover');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.ski.on, S.aside[0].trip]), [
    ['whistler'],
    true,
    ['rome', 'florence'],
  ]);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a wedding, a cruise, work or a surprise goes onto the trip there is', async () => {
  for (const [id, sheet] of [
    ['wedding', '.wg-sheet'],
    ['cruise', '.cz-sheet'],
    ['work', '.modal'],
    ['surprise', '.modal'],
  ]) {
    const page = await openApp(browser, origin, { hash: '#/kinds/' + id, state: TRIP });
    await ready(page);
    assert.match(await page.innerText('.kn-mine'), /(Add to|Keep) Rome and Florence/);
    await page.locator('.kn-mine').click();
    await page.waitForSelector('.modal');
    assert.ok(await page.locator(sheet).count(), id);
    assert.deepEqual(await page.evaluate(() => S.trip), ['rome', 'florence']);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('a camper van is offered to a trip in New Zealand, and to no other', async () => {
  const nz = { ...TRIP, trip: ['auckland', 'rotorua'], days: { auckland: 4, rotorua: 3 } };
  const page = await openApp(browser, origin, { hash: '#/kinds/van', state: nz });
  await ready(page);
  await page.locator('.kn-mine').click();
  await page.waitForSelector('.modal');
  assert.match(await page.innerText('.modal'), /camper van/i);
  assert.deepEqual(await page.evaluate(() => S.trip), nz.trip);
  assert.deepEqual(page.errors, []);
  await page.context().close();
  const rome = await openApp(browser, origin, { hash: '#/kinds/van', state: TRIP });
  await ready(rome);
  assert.equal(await rome.locator('.kn-mine').count(), 0);
  await rome.context().close();
});

test('a surprise started here asks at once who it is for', async () => {
  const page = await openApp(browser, origin, { hash: '#/kinds/surprise' });
  await ready(page);
  await page.locator('.kn-card', { hasText: 'Paris' }).click();
  await page.waitForSelector('.modal');
  assert.match(await page.innerText('.modal'), /surprise/i);
  assert.deepEqual(await page.evaluate(() => S.trip), ['paris']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('search knows the kinds by name, and a feel leads to its kind', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await ready(page);
  const first = (q) =>
    page.evaluate((q) => {
      const x = searchSuggest(q)[0];
      return x && [x.kind, x.id];
    }, q);
  for (const [q, id] of [
    ['sleeper train', 'sleeper'],
    ['night trains', 'sleeper'],
    ['work trip', 'work'],
    ['surprise trip for my wife', 'surprise'],
    ['surprise trip', 'surprise'],
    ['long trip', 'months'],
    ['types of trips', ''],
  ])
    assert.deepEqual(await first(q), ['kinds', id], q);
  assert.equal((await first('surprise me'))[0], 'ask');
  const slow = await first('vienna with my parents');
  assert.equal(slow[0], 'soon');
  assert.match(slow[1], /n=1/);
  // The empty box offers them too.
  await page.locator('#browse-search').focus();
  await page.locator('#search-suggest [data-kind="kinds"]').click();
  await page.waitForSelector('.kn-tile');
  await go(page, '#/feel/snow');
  await page.locator('.kn-door').click();
  await page.waitForSelector('.kn-one');
  assert.equal(await page.innerText('h1'), 'Ski week');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
