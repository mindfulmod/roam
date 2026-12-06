// Browser checks for easing a trip with friends (src/groupease.js), three phones on one shared
// trip against the stand-in (tests/fake-backend.mjs), their clocks on a day of the trip: energy
// answers kept to each phone with only the lowest shown once all answered, a meeting point with
// "I'm here" and "Late", even up showing each person only their own lines and evening itself
// once paid back, Ask the group from What now?, and "New" on what friends added.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, PHONE } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const DAY = '2027-07-12';
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const HOSTILE = `"><img src=x onerror="window.__ran=1"><b data-injected>x</b>`;

function group() {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(`${DAY}T09:00:00`) + (Date.now() - t0) }),
    alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    noor = fake.member('Noor');
  fake.befriend(alex, sam);
  fake.befriend(alex, noor);
  const trip = fake.trip('Japan, the three of us', '2027-07-10', '2027-07-20', [alex, sam, noor]);
  return { fake, alex, sam, noor, trip };
}
// One phone on the trip's Route tab, its clock on the third day in Kyoto.
async function phone(fake, id, trip, { hash = '#/trip', time = `${DAY}T09:00:00` } = {}) {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(id), expires_at: LATER },
    state: {
      trip: ['kyoto'],
      days: { kyoto: 6 },
      startDate: '2027-07-10',
      with: trip,
      stays: { kyoto: { label: 'Ryokan Yamato', lat: 34.99, lon: 135.77 } },
    },
    hash,
  });
  await page.clock.install({ time: new Date(time) });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#app')?.children.length > 0);
  if (hash === '#/trip') await page.waitForSelector('#ge-box .ge-energy');
  return page;
}
const tap = async (page, sel) => {
  await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`Nothing on the page matches ${s}`);
    el.click();
  }, sel);
  await page.waitForTimeout(150);
};
const text = (page, sel) =>
  page.evaluate((s) => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' '), sel);
async function until(check, what = 'the stand-in never got there') {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(what);
}
// Send what waits and fetch the group's news, as the box does every half minute.
const pull = (page) =>
  page.evaluate(async () => {
    await tsPush();
    await plPull(S.with);
    geRefresh();
  });
async function fits(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= PHONE.width, `${await page.evaluate(() => location.hash)} is ${width}px wide`);
}
const done = async (...pages) => {
  for (const p of pages) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};

test('energy: each answer stays on its phone, and the group sees only the lowest once all answered', async () => {
  const { fake, alex, sam, noor, trip } = group();
  const a = await phone(fake, alex, trip),
    s = await phone(fake, sam, trip),
    n = await phone(fake, noor, trip);
  await fits(a);
  await tap(a, '.ge-level[data-key="3"]');
  await tap(s, '.ge-level[data-key="1"]');
  await until(() => fake.energy.length === 2, 'two answers never arrived');
  await pull(a);
  assert.match(await text(a, '.ge-energy'), /Waiting on Noor/);
  assert.doesNotMatch(await text(a, '.ge-energy'), /Gentle day/);
  // Alex's phone holds only Alex's own answer.
  assert.deepEqual(await a.evaluate(() => plView(S.with).energyMine.map((e) => e.level)), [3]);
  await tap(n, '.ge-level[data-key="2"]');
  await until(() => fake.energy.length === 3);
  await pull(a);
  await pull(s);
  assert.match(await text(a, '.ge-energy'), /Gentle day for the group/);
  assert.match(await text(s, '.ge-energy'), /Gentle day for the group/);
  // Nothing says who was tired.
  assert.doesNotMatch(await text(a, '#ge-box'), /Sam|Noor/);
  assert.ok(await a.$('.ge-result [data-action="nn-open"][data-key="rest"]'));
  await done(a, s, n);
});

test('meet again: one sets where and when, the others see it, say they are there or late', async () => {
  const { fake, alex, sam, trip } = group();
  const a = await phone(fake, alex, trip),
    s = await phone(fake, sam, trip);
  await tap(a, '[data-action="ge-meet"]');
  await a.waitForSelector('.ge-meetsheet');
  await fits(a);
  // The stay is offered first, then today's stops with their pictures.
  assert.match(await text(a, '.ge-spots'), /Ryokan Yamato/);
  await tap(a, '.ge-when, .ge-chip[data-key="120"]');
  await tap(a, '[data-action="ge-setmeet"]');
  await until(() => fake.meets.size === 1, 'the meeting point never arrived');
  const m = [...fake.meets.values()][0];
  assert.equal(m.at, '11:00');
  assert.equal(m.label, 'Ryokan Yamato');
  await a.waitForSelector('#ge-box .ge-meet');
  assert.match(await text(a, '.ge-meet'), /11 am/);
  await pull(s);
  await s.waitForSelector('#ge-box .ge-meet');
  await tap(s, '[data-action="ge-late"]');
  await tap(s, '[data-action="ge-late"]');
  await until(() => fake.marks.some((k) => k.late_min === 30), 'late never reached 30');
  await pull(a);
  assert.match(await text(a, '.ge-meet-who'), /\+30/);
  await tap(s, '[data-action="ge-here"]');
  await until(() => fake.marks.some((k) => k.state === 'here'));
  await pull(a);
  assert.equal(await a.$$eval('.ge-tag.here', (x) => x.length), 1);
  // Only Alex can take it away.
  assert.ok(await a.$('[data-action="ge-unmeet"]'));
  assert.equal(await s.$('[data-action="ge-unmeet"]'), null);
  await tap(a, '[data-action="ge-unmeet"]');
  await until(() => fake.meets.size === 0 && fake.marks.length === 0);
  await done(a, s);
});

test('even up: each sees only their own lines, and paying back evens it', async () => {
  const { fake, alex, sam, noor, trip } = group();
  const a = await phone(fake, alex, trip),
    s = await phone(fake, sam, trip),
    n = await phone(fake, noor, trip);
  assert.match(await text(a, '[data-action="ge-money"]'), /Who paid what/);
  await tap(a, '[data-action="ge-money"]');
  await a.waitForSelector('.ge-money');
  await fits(a);
  // Alex pays dinner for all three, with a note that tries to be markup.
  await a.evaluate((h) => {
    const f = document.querySelector('.ge-add');
    f.amount.value = '12000';
    f.note.value = h;
    f.requestSubmit();
  }, HOSTILE);
  await a.waitForTimeout(150);
  assert.equal(await a.$eval('#ge-amount', (i) => i.value), '', 'the form is ready for the next');
  await until(() => fake.spends.size === 1, 'the cost never arrived');
  assert.deepEqual([...fake.spends.values()][0].shared_by.length, 3);
  assert.equal([...fake.spends.values()][0].currency, 'JPY', 'Kyoto’s currency comes first');
  assert.match(await text(a, '.ge-lines'), /Sam sends you ¥4,000/);
  assert.match(await text(a, '.ge-lines'), /Noor sends you ¥4,000/);
  await pull(s);
  await tap(s, '[data-action="ge-money"]');
  await s.waitForSelector('.ge-money');
  const sl = await text(s, '.ge-lines');
  assert.match(sl, /You send Alex ¥4,000/);
  assert.doesNotMatch(sl, /Noor/, 'Sam sees only Sam’s own lines');
  // Other people's words are text.
  await s.evaluate(() => (document.querySelector('.ge-all').open = true));
  assert.equal(await s.evaluate(() => document.querySelectorAll('[data-injected]').length), 0);
  assert.notEqual(await s.evaluate(() => window.__ran), 1);
  await tap(s, '[data-action="ge-sent"]');
  await until(() => fake.spends.size === 2);
  await s.waitForFunction(() => /You’re even/.test(document.querySelector('.ge-money')?.innerText));
  await pull(a);
  assert.match(await text(a, '[data-action="ge-money"]'), /Noor sends you ¥4,000/);
  assert.doesNotMatch(await text(a, '[data-action="ge-money"]'), /Sam/);
  await done(a, s, n);
});

test('what now: ask the group makes a 30-minute poll that shows in everyone’s Today', async () => {
  const { fake, alex, sam, trip } = group();
  const a = await phone(fake, alex, trip),
    s = await phone(fake, sam, trip);
  await tap(a, '.nn-mood[data-key="eat"]');
  await a.waitForSelector('.nn-sheet .ge-ask');
  await tap(a, '[data-action="ge-pick"]');
  assert.equal(await a.$$eval('.ge-picked', (x) => x.length), 1);
  await tap(a, '[data-action="ge-ask"]');
  await until(() => [...fake.items.values()].some((i) => i.kind === 'poll'), 'no poll');
  const poll = [...fake.items.values()].find((i) => i.kind === 'poll');
  assert.equal(poll.title, 'Where shall we eat?');
  assert.ok(Date.parse(poll.closes_at) - Date.parse(`${DAY}T09:00:00`) <= 31 * 60e3);
  await until(() => [...fake.options.values()].filter((o) => o.item_id === poll.id).length === 3);
  await pull(s);
  await s.waitForSelector('#ge-box .pl-poll');
  await tap(s, '#ge-box .pl-opt');
  await until(() => fake.votes.some((v) => v.item_id === poll.id));
  await done(a, s);
});

test('new: what friends added since you last looked is marked', async () => {
  const { fake, alex, sam, trip } = group();
  const together = async (page) => {
    await tap(page, '[data-action="trip-tab"][data-id="together"]');
    await page.waitForSelector('#pl-body .pl-routebox');
  };
  // Alex adds a note while Sam is away.
  const a = await phone(fake, alex, trip, { time: `${DAY}T10:00:00` });
  await together(a);
  await a.evaluate(() => {
    const f = document.querySelector('.pl-form[data-kind="note"]');
    f.closest('details').open = true;
    f.title.value = 'Tea at Ippodo';
    f.requestSubmit();
  });
  await until(() => [...fake.items.values()].some((i) => i.title === 'Tea at Ippodo'));
  const s2 = await phone(fake, sam, trip, { time: `${DAY}T11:00:00` });
  // Sam's phone last looked at 8:30, before Alex's note (a fresh test phone has no memory of its own).
  await s2.evaluate(
    ([t, at]) => {
      localStorage.setItem('tr-plan-seen', JSON.stringify({ [t]: at }));
      return plPull(S.with).then(() => route());
    },
    [trip, new Date(`${DAY}T08:30:00`).toISOString()],
  );
  await s2.waitForFunction(() => /1 new/.test(document.querySelector('.pl-card')?.innerText));
  await together(s2);
  await s2.waitForSelector('#pl-body .pl-note .ge-new');
  assert.match(await text(s2, '.pl-note h3'), /Tea at Ippodo New/);
  await done(a, s2);
});
