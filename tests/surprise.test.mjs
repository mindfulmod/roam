// A surprise trip, lived through on two phones: planned in secret, put away, the note that never says
// where, what can't be kept back, and the envelope. Why each thing is so: docs/surprise.md.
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

const PLAN = {
  trip: ['siena', 'florence'],
  days: { siena: 4, florence: 3 },
  startDate: '2027-06-12',
  people: 2,
  saved: ['tokyo-sensoji'],
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
const HUSH = { on: true, who: 'Sam', from: 'Alex' };
const NOW = '2027-02-01T10:00:00-05:00';
// `open`: the surprise was open a moment ago, so it still is.
async function phone({ state = PLAN, hash = '#/trip', now = NOW, open = true } = {}) {
  const page = await openApp(browser, origin, { state, hash: '#/about', tz: 'America/Toronto' });
  await page.clock.install({ time: new Date(now) });
  await page.evaluate(
    ([s, o, h]) => {
      localStorage.setItem(STATE_KEY, JSON.stringify(s));
      if (o) sessionStorage.setItem('qt-left', String(Date.now()));
      history.replaceState(null, '', h);
    },
    [state, open, hash],
  );
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => moreDone && tapDone);
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const says = (page, re) =>
  page.evaluate(
    (s) => (document.title + '\n' + document.body.innerText).match(new RegExp(s, 'gi')) || [],
    re.source,
  );
// Florence is in a ready-made trip anyone is offered, so on open pages Siena is the word to look for.
const PLACE = /siena|tuscany/;
const note = (page) => page.evaluate(() => qtNoteOf());

test('set up from the trip, then put away: no page says a word of it', async () => {
  const page = await phone();
  const id = await page.evaluate(() => {
    const p = Object.values(P).find((x) => x.cityId === 'siena').id;
    S.saved.push(p);
    persist();
    return p;
  });
  await page.click('[data-action="chg-open"][data-id="menu"]');
  await page.click('.chg-tile[data-action="qt-open"]');
  await page.fill('#qt-who', 'Sam');
  await page.click('.qt-form button');
  await page.waitForSelector('.qt-card');
  await page.click('.qt-pill');
  await page.waitForFunction(() => !S.hush.on);
  assert.deepEqual(await page.evaluate(() => [S.trip, S.saved, location.hash]), [
    [],
    ['tokyo-sensoji'],
    '#/',
  ]);
  assert.equal(await page.locator('.qt-pill').count(), 0);
  for (const h of ['#/', '#/trip', '#/saved', '#/calendar', '#/feed', '#/log', '#/me']) {
    await go(page, h);
    await page.waitForTimeout(150);
    assert.deepEqual(await says(page, PLACE), [], h);
  }
  // An earlier copy of the trip, made before it was a surprise, is not listed either.
  await page.evaluate(() => kpEarlier());
  assert.deepEqual(await says(page, PLACE), []);
  await page.evaluate(() => closeModal());

  // The way back wants a city's name: not the country, not the first letters.
  await go(page, '#/trip');
  await page.click('.qt-find');
  for (const q of ['italy', 'sie', 'Sam', '']) {
    await page.fill('#qt-name', q);
    await page.click('.qt-form button');
    assert.equal(await page.textContent('.qt-no'), 'Nothing by that name.', q);
  }
  await page.fill('#qt-name', 'sienna');
  await page.click('.qt-form button');
  await page.waitForSelector('.qt-card');
  assert.ok((await page.evaluate(() => S.saved)).includes(id));
  await done(page);
});

test('it puts itself away when the app opens, but not over a quick reload', async () => {
  const state = { ...PLAN, hush: HUSH };
  let page = await phone({ state });
  assert.equal(await page.evaluate(() => S.trip.length), 2);
  assert.doesNotMatch(await page.title(), PLACE);
  await done(page);
  page = await phone({ state, open: false, hash: '#/city/siena' });
  assert.deepEqual(await page.evaluate(() => [S.trip.length, S.aside.length, location.hash]), [
    0,
    1,
    '#/',
  ]);
  await done(page);
  // From the first day it stays: nobody types a name in an airport queue.
  page = await phone({ state, open: false, now: '2027-06-12T09:00:00-04:00' });
  assert.equal(await page.evaluate(() => S.trip.length), 2);
  assert.equal(await page.locator('.qt-pill').count(), 1);
  await done(page);
});

test('the phone’s list of open apps sees a blank page', async () => {
  const page = await phone({ state: { ...PLAN, hush: HUSH } });
  const hide = (on) =>
    page.evaluate((v) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => v });
      document.dispatchEvent(new Event('visibilitychange'));
      return document.documentElement.classList.contains('qt-veil');
    }, on);
  assert.equal(await hide(true), true);
  assert.equal(await hide(false), false);
  assert.equal(await page.evaluate(() => S.trip.length), 2);
  await hide(true);
  await page.clock.fastForward(3 * 60e3);
  await hide(false);
  assert.equal(await page.evaluate(() => S.trip.length), 0);
  await done(page);
});

test('the plan that was open before it comes back', async () => {
  const other = {
    ...PLAN,
    trip: ['kyoto'],
    days: { kyoto: 4 },
    startDate: '2027-09-01',
    aside: [{ ...PLAN, id: 'psurprise1', hush: HUSH }],
  };
  const page = await phone({ state: other });
  assert.deepEqual(await says(page, PLACE), []);
  await page.click('.qt-find');
  await page.fill('#qt-name', 'Florence');
  await page.click('.qt-form button');
  await page.waitForSelector('.qt-card');
  assert.deepEqual(await page.evaluate(() => S.trip), PLAN.trip);
  await page.click('.qt-pill');
  await page.waitForFunction(() => !S.hush.on);
  assert.deepEqual(await page.evaluate(() => [S.trip, S.days, S.startDate, S.aside.length]), [
    ['kyoto'],
    { kyoto: 4 },
    '2027-09-01',
    1,
  ]);
  await done(page);
});

test('a new plan started while it is open puts it away whole, and Undo brings it back', async () => {
  const page = await phone({
      state: { ...PLAN, hush: HUSH },
    }),
    siena = await page.evaluate(() => Object.values(P).find((p) => p.cityId === 'siena').id);
  await page.evaluate((id) => {
    S.saved = ['tokyo-sensoji', id].filter((x) => P[x]);
    persist();
    asStart({ trip: ['kyoto'], days: { kyoto: 4 }, startDate: '2027-09-01' }, 'Kyoto.');
  }, siena);
  const had = await page.evaluate(() => S.aside[0].hush.kept.saved);
  assert.deepEqual(had, [siena]);
  assert.ok(!(await page.evaluate((id) => S.saved.includes(id), siena)));
  assert.match(await page.innerText('.toast'), /Your other plan is put away/);
  await page.waitForFunction(() => document.title.startsWith('Kyoto'));
  assert.deepEqual(await says(page, PLACE), []);
  await page.click('.toast button');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.aside.length]), [PLAN.trip, 0]);
  assert.ok(await page.evaluate((id) => S.saved.includes(id), siena));
  await done(page);
});

test('their note: days, passport, packing and what they must know, never where', async () => {
  const page = await phone({ state: { ...PLAN, hush: HUSH } });
  const n = await note(page);
  assert.deepEqual(n.d, ['2027-06-12', '2027-06-19']);
  assert.match(n.pp, /^2027-\d\d-(30|31)$/);
  assert.ok(n.p.length && n.f === 1);
  assert.doesNotMatch(JSON.stringify(n), /siena|florence|ital|europ|schengen/i);
  await page.click('.qt-card [data-id="note"]');
  await page.click('[data-action="qt-see"]');
  await page.waitForSelector('.qt-page');
  const hash = await page.evaluate(() => location.hash);
  await done(page);

  const sam = await openApp(browser, origin, { hash });
  await sam.waitForSelector('.qt-page');
  assert.match(await sam.textContent('.qt-page h1'), /Keep 12 to 19 Jun 2027 free/);
  assert.deepEqual(await says(sam, /siena|florence|italy|tuscany/), []);
  await sam.evaluate(() => {
    navigator.share = async (x) => void (window.sent = x);
  });
  await sam.click('[data-id="where"]');
  assert.match(await sam.evaluate(() => window.sent.text), /like to know where/);
  const [file] = await Promise.all([
    sam.waitForEvent('download'),
    sam.click('[data-action="qt-ics"]'),
  ]);
  assert.equal(file.suggestedFilename(), 'keep-free.ics');
  await done(sam);
});

test('visas, clinics, altitude and medicines can’t be left out, and have a day', async () => {
  const at = async (trip, startDate, hush = {}) => {
    const page = await phone({
      state: { ...PLAN, trip, days: {}, startDate, hush: { ...HUSH, ...hush } },
    });
    const out = await page.evaluate(() => ({
      n: qtNoteOf().n.map((x) => x[0]),
      first: qtFirst(),
      card: document.querySelector('.qt-card').innerText,
      due: S.hush.due,
    }));
    await done(page);
    return out;
  };
  const all = { skip: ['visa', 'clinic', 'high', 'meds', 'clothes', 'fly'] };
  const hanoi = await at(['hanoi'], '2027-06-12', all);
  for (const k of ['visa', 'clinic', 'meds']) assert.ok(hanoi.n.includes(k), k);
  assert.ok(hanoi.first.by < '2027-05-15' && hanoi.due === hanoi.first.by);
  assert.match(hanoi.card, /Tell Sam where by/);
  assert.ok((await at(['cusco'], '2027-06-12', all)).n.includes('high'));
  const pass = await at(['paris'], '2027-06-12', { pass: 'other' });
  assert.equal(pass.first.k, 'papers');
  assert.equal((await at(['hanoi'], '2027-06-12', { told: ['place'] })).first, null);
});

test('sending the plan out asks first', async () => {
  const page = await phone({ state: { ...PLAN, hush: HUSH } });
  await page.evaluate(() => {
    window.sent = [];
    navigator.share = async (x) => void window.sent.push(x);
  });
  await page.click('[data-tab="share"], [data-trip-tab="share"], .triptabs button:last-child');
  await page.click('.sharepanel [data-action="share"]');
  await page.waitForSelector('[data-action="qt-anyway"]');
  assert.equal(await page.evaluate(() => window.sent.length), 0);
  // A link for someone else says nothing of whom it is a surprise for.
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(tripPayload())), /Sam|hush/);
  await done(page);
});

test('the envelope: sealed, then theirs to take or leave', async () => {
  const page = await phone({ state: { ...PLAN, hush: HUSH } });
  await page.click('.qt-card [data-id="reveal"]');
  await page.click('[data-action="qt-together"]');
  await page.waitForSelector('.qt-go');
  const hash = await page.evaluate(() => location.hash);
  // On the planner's phone it is a plan for two after this, with a way back.
  await page.click('.qt-go');
  await page.click('[data-action="qt-known"]');
  await page.waitForFunction(() => location.hash === '#/trip' && !S.hush.on);
  assert.equal(await page.evaluate(() => S.trip.length), 2);
  await page.click('.toast button');
  await page.waitForFunction(() => S.hush.on);
  await done(page);

  const sam = await openApp(browser, origin, { hash });
  await sam.waitForSelector('.qt-go');
  assert.deepEqual(await says(sam, PLACE), []);
  // Nor to a screen reader.
  assert.doesNotMatch(await sam.locator('#app').ariaSnapshot(), /siena|florence/i);
  await sam.click('.qt-go');
  await sam.waitForSelector('.qt-told:not([hidden])');
  assert.match(await sam.textContent('.qt-told h1'), /Siena and Florence/);
  assert.equal(await sam.evaluate(() => S.trip.length), 0, 'nothing is theirs until they take it');
  await sam.click('[data-action="shared-take"]');
  await sam.waitForFunction(() => S.trip.length === 2 && !S.hush.on);
  await done(sam);
});

test('a cut or made-up link shows nothing odd', async () => {
  const page = await phone({ state: {}, hash: '#/note/zzzz' });
  await page.waitForSelector('.still, .wrap h1, .wrap h2');
  assert.match(await page.textContent('#app'), /This link doesn’t open/);
  const bad = await page.evaluate(() =>
    packShare({
      v: 1,
      to: '<img src=x onerror=window.bad=1>',
      by: { a: 1 },
      d: ['x', '2027-01-01'],
      w: [1e9, 'a'],
      p: ['constructor', 'hot'],
      pp: '<b>',
      n: [['__proto__'], ['visa', '<i>'], 7],
    }),
  );
  await go(page, '#/note/' + bad);
  await page.waitForSelector('.qt-page');
  assert.equal(await page.evaluate(() => window.bad), undefined);
  assert.equal(await page.locator('.qt-page img').count(), 0);
  assert.equal(await page.locator('.qt-bring li').count(), 1);
  await go(page, '#/open/' + bad);
  assert.match(await page.textContent('#app'), /This link doesn’t open/);
  await done(page);
});
