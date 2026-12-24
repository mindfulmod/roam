// A first trip alone, lived through on one phone: Thailand and Vietnam in two and a half weeks, a
// small budget, hostels, and the moves people really make there: a night bus with a ferry, a night
// train, a van. The trip for two is in italy.test.mjs.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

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
  trip: ['bangkok', 'koh-tao', 'hanoi', 'ninh-binh', 'hue', 'hoi-an'],
  days: { bangkok: 3, 'koh-tao': 3, hanoi: 2, 'ninh-binh': 1, hue: 1, 'hoi-an': 2 },
  startDate: '2027-02-06',
  people: 1,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
const NIGHTS = {
  ...PLAN,
  stays: { 'koh-tao': { label: 'A hostel', lat: 10.096, lon: 99.829 } },
  nights: ['bangkok>koh-tao', 'ninh-binh>hue'],
  budget: { ...PLAN.budget, style: 'hostel' },
};
async function phone(iso, { state = NIGHTS, hash = '#/trip', tz = 'Asia/Bangkok' } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const text = (page, sel) =>
  page.evaluate((s) => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' '), sel);

test('a night ride is a choice, and costs one hotel night less', async () => {
  const page = await phone('2027-01-10T09:00:00+07:00', { state: PLAN });
  const list = () =>
    page.evaluate(() => rdDayList().map((d) => [d.city.id, d.to?.id, d.night?.id]));
  assert.deepEqual((await list())[3], ['bangkok', 'koh-tao', undefined]);
  const nights = () =>
    page.evaluate(() =>
      stopNights(1, new Date('2027-02-06T12:00:00Z')).map((d) => d.toISOString().slice(0, 10)),
    );
  // Three days in Bangkok, the ferry on the fourth, three days on the island, the flight out.
  const before = await nights();
  await page.waitForSelector('.tv-pick input[value]', { state: 'attached' });
  await page.evaluate(() =>
    [...document.querySelectorAll('[data-tv-night="bangkok>koh-tao"]')]
      .find((x) => x.value)
      .click(),
  );
  await page.waitForFunction(() => S.nights.includes('bangkok>koh-tao'));
  // It is on the page twice, in the route and on its day, and both show the choice.
  assert.deepEqual(
    await page.evaluate(() =>
      [...document.querySelectorAll('[data-tv-night="bangkok>koh-tao"]:checked')].map(
        (x) => x.value,
      ),
    ),
    ['1', '1'],
  );
  // Same number of days: you are in Bangkok all of the travel day and wake up on the island.
  assert.deepEqual((await list())[3], ['bangkok', undefined, 'koh-tao']);
  assert.equal((await list()).length, 17);
  const after = await nights();
  assert.equal(after[1], before[1]);
  assert.equal(Date.parse(after[0]) - Date.parse(before[0]), 864e5);
  // It is kept.
  await page.reload();
  await drawn(page);
  assert.deepEqual(await page.evaluate(() => S.nights), ['bangkok>koh-tao']);
  await done(page);
});

test('the day of the night bus, the night on it and the morning after', async () => {
  let page = await phone('2027-02-09T09:00:00+07:00');
  const say = (cid) => page.evaluate((c) => sfMessage(c), cid);
  assert.match(await say('bangkok'), /Tonight: night bus, then ferry from Bangkok to Koh Tao/);
  await done(page);

  page = await phone('2027-02-10T06:00:00+07:00');
  // Still aboard: never "I'm in Koh Tao" to someone at home.
  assert.match(await say('koh-tao'), /On the way from Bangkok to Koh Tao, there about 8:45 am/);
  assert.match(await text(page, '#nu'), /On the way/);
  await done(page);

  page = await phone('2027-02-10T09:05:00+07:00');
  assert.match(await say('koh-tao'), /I’m in Koh Tao/);
  assert.match(await text(page, '#nu'), /Drop your bags/);
  await done(page);
});

test('islands are reached by boat, cars there come with a driver', async () => {
  const page = await phone('2027-01-10T09:00:00+07:00', { state: PLAN });
  const got = await page.evaluate(async () => {
    await Promise.all(['bangkok', 'koh-tao', 'hue', 'hoi-an'].map((c) => loadCity(c)));
    const by = (a, b) => tvMode(C[a], C[b]);
    const nang = C['koh-tao'].items.find((p) => p.id === 'koh-tao-koh-nang-yuan');
    return {
      ferry: by('bangkok', 'koh-tao'),
      van: by('hue', 'hoi-an'),
      islet: mvLegWords(
        mvLeg(
          C['koh-tao'].items.find((p) => p.id !== nang.id),
          nang,
          C['koh-tao'],
        ),
      ),
    };
  });
  assert.match(got.ferry, /^Boat/);
  assert.match(got.van, /van/i);
  assert.match(got.islet, /by longtail boat/);
  await done(page);
});

test('one person can price a bed instead of a room', async () => {
  const page = await phone('2027-01-10T09:00:00+07:00');
  const cost = (style, people) =>
    page.evaluate(
      ([s, n]) => {
        S.budget.style = s;
        S.people = n;
        return { total: tripCost().est, chips: budStyles() };
      },
      [style, people],
    );
  const bed = await cost('hostel', 1),
    room = await cost('thrifty', 1);
  assert.ok(bed.chips.includes('Hostel bed'));
  assert.ok(bed.total < room.total, `${bed.total} < ${room.total}`);
  assert.ok(!(await cost('thrifty', 2)).chips.includes('Hostel bed'));
  await done(page);
});
