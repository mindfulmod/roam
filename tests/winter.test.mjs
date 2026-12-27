// A winter trip lived through on one phone: Reykjavík and Tromsø in February, two friends, a rental
// car, and evenings kept for the northern lights. src/winter.js, docs/next-up.md "Dark, cold trips".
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

const stay = (label, lat, lon) => ({ label, address: '', lat, lon });
const PLAN = {
  trip: ['reykjavik', 'tromso'],
  days: { reykjavik: 4, tromso: 4 },
  startDate: '2027-02-12',
  people: 2,
  checklist: ['pl-days'],
  stays: {
    reykjavik: stay('Guesthouse Sunna', 64.1425, -21.925),
    tromso: stay('Harbour Hotel', 69.65, 18.96),
  },
  budget: { origin: 'toronto', currency: 'CAD' },
};
const ticket = (id, title, kind, day, at, place = '') => ({
  id,
  title,
  kind,
  day,
  at,
  place,
  ref: '',
  imgs: [],
});
const ICELAND = 'Atlantic/Reykjavik',
  NORWAY = 'Europe/Oslo';
async function phone(iso, { state = PLAN, tickets = [], tz = ICELAND, sky = null } = {}) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', tz });
  await page.clock.install({ time: new Date(iso) });
  await page.evaluate(
    ([t, s]) => {
      localStorage.setItem('tr-tickets', JSON.stringify(t));
      if (!s) return;
      // Cloud cover for each hour of the days given.
      const h = {};
      for (const [day, v] of Object.entries(s.days))
        for (let x = 0; x < 24; x++) h[`${day}T${String(x).padStart(2, '0')}`] = v;
      localStorage.setItem(
        'tr-ln-sky',
        JSON.stringify({ [s.city]: { at: new Date(s.at).getTime(), h } }),
      );
    },
    [tickets, sky && { ...sky, at: iso }],
  );
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => loadCities(S.trip).then(() => route()));
  return page;
}
const text = (page, sel) =>
  page.evaluate((s) => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' '), sel);
const at = async (page, iso) => {
  await page.clock.setFixedTime(new Date(iso));
  await page.evaluate(() => route());
};
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const days = (page, id) =>
  page.evaluate((c) => citySchedule(C[c]).bins.map((b) => b.items.map((p) => p.id)), id);

test('the plan keeps to the light, and the lights to the first full evening', async () => {
  const p = await phone('2026-12-24T10:00:00Z');
  assert.match(await text(p, '.wn-light'), /Light 9:\d\d am to 5:\d\d pm/);
  const ice = await days(p, 'reykjavik');
  assert.equal(ice[1].at(-1), 'reykjavik-northern-lights', 'an evening beside a day');
  assert.ok(ice[1].length > 1);
  // Outdoor stops fall between sunrise and sunset, a night place after dark.
  const bad = await p.evaluate(() =>
    ['reykjavik', 'tromso'].flatMap((id) =>
      citySchedule(C[id]).bins.flatMap((b, i) => {
        const day = tpShift(tkFirstDay(id), i),
          sun = wnSun(C[id], day);
        return b.items
          .filter((x) => {
            const m = nuAbout(x, day);
            return x.night ? m < sun.dark : wnOutside(x) && (m < sun.rise || m > sun.set);
          })
          .map((x) => x.id);
      }),
    ),
  );
  assert.deepEqual(bad, []);
  // The same places in June sit where they always did, and nobody looks for the lights.
  await p.evaluate(() => {
    S.startDate = '2027-06-12';
    persist();
    route();
  });
  assert.equal(await p.locator('.wn-light').count(), 0);
  assert.ok(!(await days(p, 'reykjavik')).flat().includes('reykjavik-northern-lights'));
  await done(p);
});

test('a rental car is one tick: the cost and the times follow', async () => {
  const p = await phone('2026-12-24T10:00:00Z');
  const cost = () => p.evaluate(() => tripCost().est);
  const was = await cost();
  await p.evaluate(() => document.querySelector('[data-wheels="reykjavik"]').click());
  assert.deepEqual(await p.evaluate(() => S.wheels), ['reykjavik']);
  assert.ok((await cost()) > was + 100, 'the car is in the total');
  await p.reload();
  await drawn(p);
  assert.deepEqual(await p.evaluate(() => S.wheels), ['reykjavik'], 'kept');
  await done(p);
});

test('a winter day out: roads first, light to leave by, and a swap with Undo', async () => {
  const p = await phone('2027-02-13T07:30:00Z', { state: { ...PLAN, wheels: ['reykjavik'] } });
  assert.match(await text(p, '.wn-road'), /Check the roads first .*Road map.*Alerts/);
  assert.match(await text(p, '#nu'), /Golden Circle A day trip · leave by 8:15 am/);
  assert.match(await text(p, '#nu'), /grip for ice/);
  // The lights stay on their evening when the days around them swap.
  const noLights = (d) => d.filter((x) => x !== 'reykjavik-northern-lights');
  const was = await days(p, 'reykjavik');
  await p.evaluate(() => document.querySelector('[data-action="wn-swap"]').click());
  const now = await days(p, 'reykjavik');
  assert.deepEqual([now[1], now[3]].map(noLights), [was[3], was[1]].map(noLights));
  await p.getByRole('button', { name: 'Undo' }).click();
  assert.deepEqual(await days(p, 'reykjavik'), was);
  // Never a swimming tip at a beach where nobody should swim.
  await at(p, '2027-02-14T10:00:00Z');
  assert.match(await text(p, '.rd-now'), /No swimming, stay well back/);
  assert.doesNotMatch(await text(p, '#nu'), /Swimwear/);
  await done(p);
});

test("tonight's sky points to the clearer evening, and a tour moves there", async () => {
  const p = await phone('2027-02-13T15:00:00Z', {
    sky: { city: 'reykjavik', days: { '2027-02-13': 90, '2027-02-14': 15, '2027-02-15': 15 } },
    tickets: [
      ticket(
        'tlights1',
        'Lights tour',
        'sight',
        '2027-02-13',
        '20:30',
        'reykjavik-northern-lights',
      ),
    ],
  });
  assert.match(await text(p, '.ln-today'), /cloudy? Tomorrow looks clearer/);
  await p.evaluate(() => lnOpen('reykjavik'));
  assert.match(await text(p, '.ln-sheet'), /Nobody can promise the lights/);
  await p.evaluate(() => tkShow('tlights1'));
  await p.evaluate(() => (document.querySelector('.wn-moved').open = true));
  await p.locator('[data-action="wn-move"]').first().click();
  assert.equal(await p.evaluate(() => tkList()[0].day), '2027-02-14');
  await done(p);
});

test('a flight change, a late night out, and an evening flight home', async () => {
  const tickets = [
    ticket('tflight2', 'FI318 to Oslo', 'flight', '2027-02-16', '07:50'),
    ticket('tflight3', 'Oslo to Tromso', 'flight', '2027-02-16', '14:00'),
    ticket('tlights1', 'Lights tour', 'sight', '2027-02-17', '17:45', 'tromso-tromso-aurora'),
    ticket('tflight4', 'Flight home', 'flight', '2027-02-20', '11:00'),
  ];
  const p = await phone('2027-02-16T10:30:00+01:00', { tickets, tz: NORWAY });
  assert.match(await text(p, '#nu'), /Oslo to Tromso 2 pm · change planes/);
  await at(p, '2027-02-18T00:40:00+01:00');
  assert.match(await text(p, '#nu'), /Back to Harbour Hotel/);
  await at(p, '2027-02-18T07:30:00+01:00');
  assert.match(await text(p, '#nu'), /About 10 am/, 'a late start the morning after');
  await at(p, '2027-02-19T10:05:00+01:00');
  assert.match(await text(p, '#nu'), /by bus/, 'no trains in Tromsø');
  // Once the plane has gone, the city's evening tips go too.
  await at(p, '2027-02-20T18:30:00+01:00');
  assert.match(await text(p, '#nu'), /Safe travels home/);
  assert.doesNotMatch(await text(p, '.rd-today'), /Back to stay|Shops shut|Icy/);
  await done(p);
});
