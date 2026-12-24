// A family of four in the Canadian Rockies with a rental car: long drives, no signal, a park pass,
// shuttle seats and an airport hours away (src/roads.js). Run `npm run build` first.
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
  trip: ['banff', 'jasper'],
  days: { banff: 5, jasper: 3 },
  startDate: '2027-07-10',
  people: 4,
  kids: 'small',
  checklist: ['pl-days'],
  stays: {
    banff: stay('Banff Lodge', 51.181, -115.567),
    jasper: stay('Jasper Inn', 52.879, -118.078),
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
async function phone(iso, { state = PLAN, tickets = [] } = {}) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', tz: 'America/Edmonton' });
  await page.clock.install({ time: new Date(iso) });
  await page.evaluate((t) => localStorage.setItem('tr-tickets', JSON.stringify(t)), tickets);
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => loadCities(S.trip).then(() => route()));
  return page;
}
const flat = (s) => s.replace(/\s+/g, ' ');
const nu = async (page, iso) => {
  if (iso) {
    await page.clock.setFixedTime(new Date(iso));
    await page.evaluate(() => route());
  }
  return flat(await page.evaluate(() => document.querySelector('#nu').innerText));
};
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const rows = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      rdItems().map((r) => [
        r.id,
        `${r.title} | ${r.short} | ${(r.more || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')}`,
      ]),
    ),
  );

test('the lakes people come for are in a short stay, and the drive has its sights', async () => {
  const p = await phone('2027-02-10T10:00:00-07:00');
  const ids = (n) =>
    p.evaluate((days) => {
      S.days.banff = days;
      return citySchedule(C.banff).bins.flatMap((b) => b.items.map((x) => x.id));
    }, n);
  assert.ok((await ids(3)).includes('banff-lake-louise'));
  const five = await ids(5);
  for (const id of ['banff-lake-louise', 'banff-moraine-lake', 'banff-johnston-canyon'])
    assert.ok(five.includes(id), id);
  // Seen on the way to Jasper, so not left over and not a day of its own.
  const left = await p.evaluate(() =>
    ['banff', 'jasper'].flatMap((id) => citySchedule(C[id]).unplaced.map((x) => x.id)),
  );
  assert.ok(!left.includes('banff-icefields-parkway') && !left.includes('jasper-jas-icefields'));
  // Without Jasper next, it is a day trip again.
  const alone = await p.evaluate(() => {
    S.trip = ['banff'];
    S.days.banff = 7;
    return citySchedule(C.banff).bins.flatMap((b) => b.items.map((x) => x.id));
  });
  assert.ok(alone.includes('banff-icefields-parkway'));
  await done(p);
});

test('ready to go: a free park pass, no passports, when seats open, the road to the plane', async () => {
  const p = await phone('2027-02-10T10:00:00-07:00');
  const r = await rows(p);
  assert.match(r.pass, /Free on your dates/);
  assert.match(r.kids, /health cards.*No passports needed inside Canada/);
  assert.match(r.flights, /5 h–5 h 30 by road from Jasper to Calgary Airport/);
  assert.match(r.book, /Moraine Lake.*Opens 15 Apr at 8 am, the rest 10 Jul/s);
  // After the free weeks a family pays by the car, and a year's pass is the cheaper one.
  const paid = await p.evaluate(() => {
    S.startDate = '2027-09-10';
    const [x] = parkPasses([
      ['banff', 5],
      ['jasper', 3],
    ]);
    return [x.free, x.daily, x.yearly, x.year];
  });
  assert.deepEqual(paid, [false, 220.5, 167.5, true]);
  await done(p);
});

test('the price is for one car and one family room, with no train between', async () => {
  const p = await phone('2027-02-10T10:00:00-07:00');
  const lines = await p.evaluate(() => tripCost().lines.map((l) => `${l.label} ${l.sub}`));
  assert.ok(!lines.some((l) => /Between cities/.test(l)));
  assert.equal(lines.filter((l) => /1 family room/.test(l)).length, 2);
  assert.ok(lines.some((l) => /Park pass free/.test(l)));
  // Two couples still take two rooms.
  assert.equal(
    await p.evaluate(() => {
      S.kids = '';
      return cityCost(C.banff, 5, 4).rooms;
    }),
    2,
  );
  // A city's own card counts the pass too, and a flight is called one.
  assert.match(await p.evaluate(() => costRows(cityCost(C.banff, 5))), /Flights/);
  assert.ok(
    await p.evaluate(() => costRows(cityCost(C['west-yellowstone'], 4)).includes('Park pass')),
  );
  await done(p);
});

test('Moraine Lake: the car goes to the shuttle, never up the closed road', async () => {
  const shuttle = ticket(
    'tabcdef1',
    'Moraine Lake shuttle',
    'sight',
    '2027-07-12',
    '10:00',
    'banff-moraine-lake',
  );
  const p = await phone('2027-07-12T07:00:00-06:00', { tickets: [shuttle] });
  assert.match(await nu(p), /leave by 9:05 am · park at Lake Louise Park and Ride/);
  const go = await p.locator('#nu a.nu-act').first().getAttribute('href');
  assert.match(decodeURIComponent(go), /destination=51\.44\d*,-116\.16.*travelmode=driving/);
  await done(p);
  // No ticket yet: two days before, the hour the last seats go on sale.
  const q = await phone('2027-07-10T07:30:00-06:00');
  assert.match(
    flat(await q.locator('.rd-today').innerText()),
    /Moraine Lake seats open|Lake Louise seats open/,
  );
  await done(q);
});

test('Banff to Jasper: a day with stops, fuel and no signal, told by the clock', async () => {
  const p = await phone('2027-07-15T07:00:00-06:00');
  assert.match(await nu(p), /Drive to Jasper 3 h 30 min and 6 stops · leave by 9:30 am/);
  const card = flat(await p.locator('.tv-today').innerText());
  assert.match(card, /No phone signal.*Fill up before you go.*Bow Lake.*Athabasca Falls/);
  await p.clock.setFixedTime(new Date('2027-07-15T09:00:00-06:00'));
  await p.click('#nu [data-action="nu-done"]');
  assert.match(await nu(p, '2027-07-15T09:05:00-06:00'), /Bow Lake about 10:10 am · there with/);
  assert.match(await nu(p, '2027-07-15T14:00:00-06:00'), /Sunwapta Falls about/);
  // The other way round the stops come in the other order.
  const back = await p.evaluate(() => C.jasper.scenic.banff.stops.map((s) => s[1]));
  assert.equal(back[0], 'Athabasca Falls');
  assert.equal(back.at(-1), 'Bow Lake');
  await done(p);
});

test('the flight home: five hours of road first, back to the airport the car came from', async () => {
  const fly = ticket('tabcdef2', 'Flight home', 'flight', '2027-07-18', '17:00');
  const p = await phone('2027-07-17T21:00:00-06:00', { tickets: [fly] });
  assert.match(await nu(p), /Flight home Tomorrow 5 pm · leave by 9:15 am/);
  const day = await nu(p, '2027-07-18T07:00:00-06:00');
  assert.match(day, /leave by 9:15 am/);
  assert.match(day, /Photo ID/);
  assert.doesNotMatch(day, /Passport/);
  assert.match(
    flat(await p.evaluate(() => document.querySelector('.rd-today').textContent)),
    /By road to YYC/,
  );
  // Jasper on its own is nearer Edmonton.
  assert.equal(
    await p.evaluate(() => {
      S.trip = ['jasper'];
      return lvRide(C.jasper).hub.code;
    }),
    'YEG',
  );
  await done(p);
});

test('people type the airport or the town next door', async () => {
  const p = await phone('2027-02-10T10:00:00-07:00');
  assert.deepEqual(
    await p.evaluate(() => ['calgary', 'canmore', 'edmonton'].map((q) => searchSuggest(q)[0]?.id)),
    ['banff', 'banff', 'jasper'],
  );
  await done(p);
});
