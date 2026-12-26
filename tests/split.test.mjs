// Browser checks for splitting up and regrouping (src/split.js): three phones on one shared trip
// against the stand-in (tests/fake-backend.mjs), on a day of the trip. Run `npm run build` first;
// `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';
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

function group() {
  const t0 = Date.now(),
    fake = fakeBackend({ at: () => Date.parse(`${DAY}T10:00:00`) + (Date.now() - t0) }),
    [alex, sam, noor] = ['Alex', 'Sam', 'Noor'].map((n) => fake.member(n));
  fake.befriend(alex, sam);
  fake.befriend(alex, noor);
  const trip = fake.trip('Japan, the three of us', '2027-07-10', '2027-07-20', [alex, sam, noor]);
  return { fake, alex, sam, noor, trip };
}
async function phone(fake, id, trip, time = '10:00') {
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
    hash: '#/trip',
    viewport: { width: 320, height: 640 },
  });
  await page.clock.install({ time: new Date(`${DAY}T${time}:00`) });
  await page.reload();
  await page.waitForSelector('#ge-box .ge-energy');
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
async function until(check, what) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(what);
}
const pull = (page) =>
  page.evaluate(async () => {
    tsRetryAt = 0;
    await tsPush();
    await plPull(S.with);
    geRefresh();
    nuRefresh();
  });
const done = async (...pages) => {
  for (const p of pages) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};
// Alex names two ways to go and a meeting at the stay in three hours.
async function split(page, fake) {
  await tap(page, '[data-action="ge-meet"]');
  await page.waitForSelector('.ge-meetsheet');
  await tap(page, '.spl-stops [data-action="spl-side"]');
  await page.fill('#spl-more', 'Shopping');
  await tap(page, '.ge-chip[data-key="180"]');
  assert.equal(await page.inputValue('#spl-more'), 'Shopping', 'typed words outlive a redraw');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await tap(page, '[data-action="ge-setmeet"]');
  await until(() => fake.sides.size === 2, 'the ways to go never arrived');
  await page.waitForSelector('#ge-box .spl');
}
const pick = (page, n) => tap(page, `.spl-row:nth-child(${n}) [data-action="spl-pick"]`);

test('each says where they are off to; the others see it, and Next up follows your half', async () => {
  const { fake, alex, sam, noor, trip } = group();
  const a = await phone(fake, alex, trip),
    s = await phone(fake, sam, trip),
    n = await phone(fake, noor, trip);
  await split(a, fake);
  assert.match(await text(a, '.spl h3'), /Split up until 1 pm/);
  await pick(a, 1);
  await pull(s);
  assert.match(await text(s, '.spl-row:nth-child(1)'), /Alex/);
  assert.match(await text(s, '.spl-quiet'), /Not said yet: .*Noor/);
  await pick(s, 1);
  await pull(n);
  await pick(n, 3);
  await until(() => fake.picks.length === 3, 'three answers never arrived');
  await pull(a);
  assert.equal(await text(a, '.spl-quiet'), '');
  assert.match(await text(a, '.spl-row:nth-child(3)'), /Noor/);
  assert.match(await text(a, '.spl-else'), /1:30 pm\? Everyone goes back to the stay/);
  // Next up: Alex's half, and for Noor, on their own, the meeting itself.
  const side = [...fake.sides.values()].find((x) => x.place_id);
  assert.ok((await text(a, '#nu')).includes(side.label));
  assert.match(await text(a, '#nu'), /meet again/i);
  assert.match(await text(n, '#nu'), /Meet at Ryokan Yamato/);
  assert.match(await text(n, '#nu'), /way into the stay/i);
  // A cost starts with your half.
  assert.deepEqual(await a.evaluate(() => splWith(gePlan()).length), 2);
  await tap(a, '[data-action="ge-money"]');
  assert.deepEqual(
    await a.evaluate(() => [...geMoney.for].sort()),
    [alex, sam].sort(),
    'the cost is for the two of them',
  );
  // Changing your mind, and taking it back.
  await pick(s, 2);
  await until(() => fake.picks.find((k) => k.account_id === sam)?.side_id !== side.id);
  await pick(s, 2);
  await until(() => !fake.picks.some((k) => k.account_id === sam), 'taken back');
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // Anyone says you are back together.
  await tap(n, '[data-action="spl-end"]');
  await until(() => [...fake.splits.values()][0].ended_at, 'never ended');
  await pull(a);
  assert.equal(await text(a, '.spl'), '');
  await done(a, s, n);
});

test('the meeting leads once it is time to go, and a phone with no signal still says where it went', async () => {
  const { fake, alex, sam, trip } = group();
  const a = await phone(fake, alex, trip);
  await split(a, fake);
  await pick(a, 1);
  await until(() => fake.picks.length === 1, 'the answer never arrived');
  const late = await phone(fake, alex, trip, '12:40');
  await pull(late);
  assert.match(await text(late, '#nu'), /Meet at Ryokan Yamato/);
  const s = await phone(fake, sam, trip);
  await pull(s);
  fake.offline.on = true;
  await pick(s, 2);
  assert.equal(await s.getAttribute('.spl-row:nth-child(2) button', 'aria-pressed'), 'true');
  fake.offline.on = false;
  await pull(s);
  await until(() => fake.picks.length === 2, 'the answer was lost offline');
  // A split set with no signal and taken away again leaves nothing to send.
  await tap(s, '[data-action="spl-end"]');
  await until(() => [...fake.splits.values()][0].ended_at, 'never ended');
  await pull(s);
  fake.offline.on = true;
  const left = await s.evaluate(() => {
    const meet = { id: tsUuid(), day: tlToday(), at: '15:00', label: 'The gate' };
    splForm.more = 'A nap';
    tsQueue(S.with, [{ k: 'p:gmeet', row: meet }, ...splOps(meet)]);
    const queued = tsStore().outbox.length;
    tsQueue(S.with, [{ k: 'p:gunmeet', meet: meet.id }]);
    return [queued, tsStore().outbox.length];
  });
  assert.deepEqual(left, [3, 0]);
  await done(a, late, s);
});

test('a stop the other half logs is not put down as yours, until you say so', async () => {
  const { fake, alex, sam, trip } = group();
  const a = await phone(fake, alex, trip),
    s = await phone(fake, sam, trip);
  await split(a, fake);
  await pick(a, 1);
  await pull(s);
  await pick(s, 2);
  await until(() => fake.picks.length === 2, 'two answers never arrived');
  const log = (page) =>
    page.evaluate(async () => {
      tsRetryAt = 0;
      await tsPush();
      await tsPullLog(S.with);
      await plPull(S.with);
      await tsPush();
    });
  const stop = await a.evaluate(() => {
    const id = tsUuid();
    tsQueue(S.with, [
      {
        k: 'stop',
        row: {
          id,
          city_id: 'kyoto',
          place_id: 'kyoto-nishiki',
          kind: 'food',
          title: 'Nishiki',
          day: '2027-07-12',
          arrived_at: '11:00',
        },
      },
    ]);
    return id;
  });
  await log(a);
  await log(s);
  assert.deepEqual(
    await s.evaluate((id) => tsLog(S.with).absences.filter((x) => x.stop === id).length, stop),
    1,
  );
  // "I was there" stays said.
  await s.evaluate((id) => tsQueue(S.with, [{ k: 'back', stop: id }]), stop);
  await log(s);
  await log(s);
  assert.equal(
    await s.evaluate((id) => tsLog(S.with).absences.filter((x) => x.stop === id).length, stop),
    0,
  );
  await done(a, s);
});

test('tapped before the last script is there, and the box drawn again meanwhile: it still opens', async () => {
  const { fake, alex, trip } = group();
  const a = await phone(fake, alex, trip);
  let free;
  const held = new Promise((r) => (free = r));
  await a.context().route(/\/tap\.[^/]*\.js/, async (r) => {
    await held;
    await r.fallback();
  });
  await a.reload();
  await a.waitForSelector('#ge-box .ge-energy');
  assert.equal(await a.evaluate(() => tapDone), false);
  await tap(a, '[data-action="ge-meet"]');
  await a.evaluate(() => geRefresh());
  assert.equal(await a.locator('.ge-meetsheet').count(), 0);
  free();
  await a.waitForSelector('.ge-meetsheet', { timeout: 10000 });
  await done(a);
});
