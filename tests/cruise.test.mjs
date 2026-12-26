// A week's cruise from Barcelona for two from Toronto, lived through: from the search to the morning
// the ship comes home, with a few hours in each port and a ship that won't wait.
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

const port = (p, go, at, to, back = '') => ({ p, n: '', go, at, to, back });
const CRUISE = {
  on: true,
  ship: 'MSC World Europa',
  city: 'barcelona',
  p: 'barcelona',
  day: '2027-05-08',
  gap: 1,
  board: '',
  sail: '17:00',
  off: '08:00',
  fare: 4000,
  ports: [
    port('marseille', 'marseille', '09:00', '19:00'),
    port('genoa', '', '08:00', '18:00'),
    port('la-spezia', 'cinque-terre', '07:00', '18:00'),
    port('civitavecchia', 'rome', '07:00', '19:00'),
    { sea: true },
    port('palma', 'palma', '09:00', '21:00'),
  ],
};
const PLAN = {
  trip: ['barcelona'],
  days: { barcelona: 9 },
  startDate: '2027-05-07',
  people: 2,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
  cruise: CRUISE,
};
const NOW = '2027-01-10T10:00:00-05:00';
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'Europe/Madrid' } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => loadCities(tripCities()));
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const text = (page, sel) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.textContent || '').replace(/[\s\u00a0]+/g, ' '),
    sel,
  );
const next = (page) =>
  page.evaluate(() => {
    const e = nuPick(rdDates());
    return e && { title: e.title, by: e.by ?? null, at: e.at ?? null, words: nuWords(e) };
  });

test('asked for in one line: there the night before, and a boat trip stays a boat trip', async () => {
  const page = await phone(NOW, { state: {}, hash: '#/' });
  const ask = (q) => page.evaluate((x) => searchSuggest(x), q);
  const [plan] = await ask('cruise from barcelona may 8 7 nights for 2');
  assert.equal(plan.label, 'A cruise from Barcelona, Sat 8 May');
  for (const [q, town] of [
    ['mediterranean cruise', 'Barcelona'],
    ['msc cruise', 'Barcelona'],
    ['7 night cruise from rome', 'Rome'],
    ['cruise from athens', 'Athens'],
    ['greek islands cruise', 'Athens'],
    ['alaska cruise', 'Vancouver'],
    ['caribbean cruise', 'Miami'],
    ['caribbean cruise from orlando', 'Orlando'],
    ['cruise from fort lauderdale', 'Fort Lauderdale'],
    ['cruise from civitavecchia', 'Civitavecchia'],
  ])
    assert.equal((await ask(q))[0].label, `A cruise from ${town}`, q);
  for (const q of ['amsterdam cruise', 'halong bay cruise', 'nile cruise'])
    assert.ok(!(await ask(q)).some((x) => /^A cruise from/.test(x.label)), q);
  await page.evaluate((id) => lmGo(id), plan.id);
  await page.waitForSelector('.trippage .wg-pace');
  assert.deepEqual(
    await page.evaluate(() => [S.startDate, S.days.barcelona, S.people, S.cruise.day]),
    ['2027-05-07', 9, 2, '2027-05-08'],
  );
  // The ports come from the booking, pasted.
  await page.click('.wg-pace');
  await page.fill(
    '#cz-paste',
    `Sat 8 May 2027  Barcelona, Spain  - 17:00
Sun 9 May  Marseille (Provence), France 9:00 AM 7:00 PM
Mon 10 May  Genoa, Italy 08:00 18:00
Tue 11 May  At Sea
Wed 12 May  Rome (Civitavecchia), Italy 7.00 am 7.00 pm
Thu 13 May  Porto Santo Test 10:00 16:00
Fri 14 May  Palma de Mallorca, Spain
09:00 - 21:00
Sat 15 May  Barcelona, Spain 08:00`,
  );
  await page.click('[data-action="cz-read"]');
  await page.waitForSelector('.cz-row');
  assert.deepEqual(
    await page.evaluate(() => [
      S.cruise.day,
      S.cruise.sail,
      S.cruise.off,
      S.cruise.ports.map((x) => (x.sea ? 'sea' : `${x.p || x.n}>${x.go} ${x.at} ${x.to}`)),
      S.days.barcelona,
    ]),
    [
      '2027-05-08',
      '17:00',
      '08:00',
      [
        'marseille>marseille 09:00 19:00',
        'genoa> 08:00 18:00',
        'sea',
        'civitavecchia>rome 07:00 19:00',
        'Porto Santo Test> 10:00 16:00',
        'palma>palma 09:00 21:00',
      ],
      9,
    ],
  );
  // Nonsense changes nothing.
  assert.equal(await page.evaluate(() => czRead('hello\nthere')), null);
  await done(page);
});

test('each port day holds what fits before turning back, and the ship is the hotel', async () => {
  const page = await phone(NOW);
  const days = await page.evaluate(() =>
    rdDayList().map((d) => ({
      city: d.city.id,
      kind: d.day.cz?.kind || '',
      by: d.day.cz?.by ?? null,
      items: d.items.map((p) => [p.cityId, p.currency]),
      fits:
        !d.day.cz?.by ||
        !d.items.length ||
        d.day.cz.in / 60 + plannedHours(d.items) <= d.day.cz.by / 60,
    })),
  );
  assert.deepEqual(
    days.map((d) => `${d.kind}:${d.city}`),
    [
      ':barcelona',
      'on:barcelona',
      'port:marseille',
      'port:cinque-terre',
      'port:cinque-terre',
      'port:rome',
      'sea:barcelona',
      'port:palma',
      'off:barcelona',
    ],
  );
  // Rome: on board 6 pm, 90 minutes back, an hour to spare. Genoa: no city here, so nothing is made up.
  assert.equal(days[5].by, 15 * 60 + 30);
  assert.ok(days[5].items.length && days[5].items.every(([c, cur]) => c === 'rome' && cur));
  assert.equal(days[3].items.length, 0);
  assert.ok(days.every((d) => d.fits));
  const plan = await text(page, '#day-plans');
  assert.match(plan, /Turn back ?Ride time not confirmed/);
  assert.match(plan, /We couldn’t confirm the way into town/);
  assert.ok(!/Travel day|undefined|NaN/.test(plan));
  const cost = await page.evaluate(() => ({
    nights: routeCost([['barcelona', 9]], { people: 2, o: null, month: () => 5 }).cities[0].huts.n,
    lines: tripCost().lines.map((l) => l.label || ''),
  }));
  assert.equal(cost.nights, 7);
  assert.ok(
    cost.lines.includes('MSC World Europa') && cost.lines.includes('Hotel and tips on board'),
  );
  assert.deepEqual(await page.evaluate(() => czWarn()), []);
  // Papers for the countries it calls at.
  assert.deepEqual(await page.evaluate(() => [...rdCountries().keys()].sort()), [
    'France',
    'Italy',
    'Spain',
  ]);
  await done(page);
});

test('moving the trip never moves the ship, and one tap makes it fit again', async () => {
  const page = await phone(NOW, { state: { ...PLAN, startDate: '2027-05-08' } });
  const say = () => page.evaluate(() => czWarn().map((x) => `${x.say}|${x.fix || ''}`));
  assert.deepEqual(await say(), [
    'You land the day it sails. A late flight means missing it|sooner',
  ]);
  await page.click('[data-action="cz-fix"][data-id="sooner"]');
  assert.deepEqual(await say(), []);
  assert.deepEqual(await page.evaluate(() => [S.startDate, S.days.barcelona, S.cruise.day]), [
    '2027-05-07',
    10,
    '2027-05-08',
  ]);
  await page.evaluate(() => {
    S.startDate = '2027-07-01';
    persist();
    rerenderTrip();
  });
  assert.match((await say())[0], /not in Barcelona the day it sails\|fit/);
  await page.click('[data-action="cz-fix"][data-id="fit"]');
  assert.deepEqual(await page.evaluate(() => [S.startDate, czWarn().length]), ['2027-05-07', 0]);
  await done(page);
});

test('Today ashore: the next place, then turning back, then on board', async () => {
  const page = await phone('2027-05-12T09:30:00+02:00');
  assert.match((await next(page)).words, /turn back by 3:30\spm/);
  assert.match(await text(page, '.rd-today'), /In port.*Civitavecchia/);
  await page.clock.setFixedTime(new Date('2027-05-12T14:40:00+02:00'));
  let e = await next(page);
  assert.deepEqual([e.title, e.by], ['Back on board', 15 * 60 + 30]);
  await page.clock.setFixedTime(new Date('2027-05-12T18:20:00+02:00'));
  assert.equal((await next(page)).title.replace(/\s/g, ' '), 'The ship leaves at 7 pm');
  await page.evaluate(() => rerenderTrip());
  await page.click('[data-action="cz-late"]');
  assert.match(await text(page, '.cz-late'), /port agent.*Meet it in Palma ?Friday/);
  await page.clock.setFixedTime(new Date('2027-05-12T20:00:00+02:00'));
  e = await next(page);
  assert.equal(e.title, 'On board');
  assert.match(e.words, /Tomorrow at sea/);
  await done(page);
});

test('at sea nothing is nearby, and home hears where you are', async () => {
  const page = await phone('2027-05-13T11:00:00+02:00');
  const today = await text(page, '.rd-today');
  assert.match(today, /A day at sea/);
  assert.ok(!/What now\?|All emergencies|Check in from/.test(today));
  assert.match(await page.evaluate(() => sfMessage('barcelona')), /on MSC World Europa, at sea/);
  await done(page);
});

test('it goes with a shared trip, but never what it cost', async () => {
  const page = await phone(NOW);
  const ways = await page.evaluate(() => plWaysClean(plWaysOfPhone()).cruise);
  assert.equal(ways.ports.length, 6);
  assert.equal(ways.fare, undefined);
  // A friend's phone takes it, and keeps its own fare.
  assert.deepEqual(
    await page.evaluate((w) => {
      plWaysTake({ cruise: { ...w, ship: 'Another' } });
      return [S.cruise.on, S.cruise.ship, S.cruise.fare];
    }, ways),
    [true, 'Another', 4000],
  );
  // A state saved by an older app, or a broken one, opens without a cruise.
  assert.deepEqual(await page.evaluate(() => cleanCruise({ on: true, ports: 'x' }).ports), []);
  assert.deepEqual(await page.evaluate(() => cleanCruise(null)), { on: false });
  await done(page);
});

// A cruise asked for in one line, with the real week it offers.
async function week(page, id) {
  await page.evaluate((x) => lmGo(x), id);
  await page.click('.trippage .wg-pace');
  await page.click('[data-action="cz-week"]');
  await page.waitForSelector('.cz-row');
  await page.evaluate(async () => {
    closeModal('user');
    await loadCities(tripCities());
    rerenderTrip();
  });
}

test('Alaska from Vancouver: the US border first, glaciers from the deck, towns we have no page for', async () => {
  const page = await phone(NOW, { state: {}, hash: '#/', tz: 'America/Vancouver' });
  const [ask] = await page.evaluate(() => searchSuggest('alaska cruise may 15 for 2'));
  assert.equal(ask.label, 'A cruise from Vancouver, Sat 15 May');
  await week(page, ask.id);
  assert.deepEqual(
    await page.evaluate(() => czDays().map((d) => (d.kind === 'port' ? d.name : czTitle(d)))),
    [
      'Boarding day',
      'A day at sea',
      'Juneau',
      'Skagway',
      'Glacier Bay',
      'Ketchikan',
      'A day at sea',
      'Off the ship',
    ],
  );
  const plan = await text(page, '#day-plans');
  assert.match(plan, /You pass the US border inside/);
  assert.match(plan, /Glacier Bay.*No stop ashore.*binoculars/);
  // Juneau's walk is published, so it is planned back from; Skagway's far dock is not.
  assert.match(plan, /Juneau.*8:45 pm ?Turn back ?9:30 pm.*Into town, 15 min.*Mount Roberts/);
  assert.match(plan, /Skagway.*Turn back ?Ride time not confirmed/);
  assert.ok(!/undefined|NaN/.test(plan));
  const said = await page.evaluate(() => ({
    ready: czReadyRow().more,
    pack: czPackRows().map((x) => x.id),
    lands: [...rdCountries().keys()],
    tips: tripCost().lines.find((l) => l.part === 'stay').sub,
    // The glacier goes with a shared trip.
    ways: plWaysClean(plWaysOfPhone()).cruise.ports[3],
  }));
  assert.match(said.ready, /US border in the Vancouver terminal/);
  assert.ok(said.pack.includes('cz-deck'));
  assert.deepEqual(said.lands, ['Canada', 'United States']);
  assert.match(said.tips, /US\$18/);
  assert.deepEqual(said.ways, { sea: true, p: 'glacier-bay' });
  // A line's own words for the same days.
  assert.deepEqual(
    await page.evaluate(() =>
      czRead(`May 15 Vancouver, B.C., Canada 3:00 PM
May 16 Inside Passage (Scenic Cruising)
May 17 Icy Strait Point, Alaska 7:00 AM 4:00 PM
May 18 Endicott Arm & Dawes Glacier (cruising)
May 19 Hubbard Glacier 1:00 PM 5:00 PM
May 20 Sitka, Alaska 8:00 AM 4:00 PM
May 22 Vancouver, B.C., Canada 7:00 AM`).ports.map((x) => `${x.sea ? 'sea ' : ''}${x.p}`),
    ),
    ['sea ', 'icy-strait-point', 'sea endicott-arm', 'sea hubbard-glacier', 'sitka'],
  );
  await done(page);
});

test('the Caribbean from Miami: a passport, small boats, an island with no page, storms in season', async () => {
  const page = await phone(NOW, { state: {}, hash: '#/', tz: 'America/New_York' });
  const [ask] = await page.evaluate(() => searchSuggest('caribbean cruise feb 14 for 2'));
  await week(page, ask.id);
  const cayman = await page.evaluate(() => {
    const d = czDays().find((x) => x.name === 'Grand Cayman');
    return [d.lost, d.how, d.known, d.by, d.see.length];
  });
  // On board 4 pm; no published ride, so an hour, twice the spare time, and half an hour for the boat.
  assert.deepEqual(cayman, [true, 'tender', false, 13 * 60 + 30, 2]);
  const plan = await text(page, '#day-plans');
  assert.match(plan, /Grand Cayman.*Small boats take you in.*Canada’s advice for Cayman Islands/);
  // Nassau is a city here, with places that fit.
  assert.ok(await page.evaluate(() => rdDayList()[2].items.every((p) => p.cityId === 'nassau')));
  const ready = () => page.evaluate(() => czReadyRow().more);
  assert.match(await ready(), /Canadians need a passport/);
  assert.ok(!/Hurricane/.test(await ready()));
  // The form people fill in to fly to Mexico is not claimed of someone on a ship.
  assert.match(
    await page.evaluate(() => enReadyRows().find((r) => r.id === 'forms').short),
    /ask your cruise line/,
  );
  await page.evaluate(() => {
    S.cruise.day = '2027-09-05';
    S.startDate = '2027-09-04';
  });
  assert.match(await ready(), /Hurricane season/);
  await done(page);
});

test('one way from Vancouver to Seward: a night in Anchorage after, the coach and its price, home from there', async () => {
  const page = await phone(NOW, {
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
    hash: '#/',
    tz: 'America/Vancouver',
  });
  const ask = (q) => page.evaluate((x) => searchSuggest(x)?.[0], q);
  for (const [q, label] of [
    ['vancouver to seward cruise', 'A cruise from Vancouver to Seward'],
    ['cruise from barcelona to rome', 'A cruise from Barcelona to Rome'],
    ['cruise from fort lauderdale to miami', 'A cruise from Fort Lauderdale'],
    ['cruise to santorini', 'Santorini'],
  ])
    assert.equal((await ask(q)).label, label, q);
  const plan = await ask('cruise from vancouver to seward may 14 for 2');
  assert.equal(plan.label, 'A cruise from Vancouver to Seward, Fri 14 May');
  await page.evaluate((id) => lmGo(id), plan.id);
  await page.waitForSelector('.trippage .wg-pace');
  await page.click('.wg-pace');
  await page.click('[data-action="cz-week"][data-n="1"]');
  await page.waitForSelector('.cz-row');
  const now = () =>
    page.evaluate(() => [
      S.trip,
      S.days,
      S.startDate,
      S.cruise.end || '',
      czWarn().map((x) => x.fix || x.say),
    ]);
  const fits = [
    ['vancouver', 'anchorage'],
    { vancouver: 8, anchorage: 1 },
    '2027-05-13',
    'seward',
    [],
  ];
  assert.deepEqual(await now(), fits);
  await page.click('[data-action="close-modal"]');
  // The day off the ship is the move: Seward to Anchorage, no train to book.
  const days = await page.evaluate(() =>
    rdDayList().map((d) => `${d.city.id} ${d.day?.rite || ''}${d.to ? ' to' : ''}`),
  );
  assert.equal(days.length, 10);
  assert.deepEqual(days.slice(-3), [
    'vancouver Hubbard Glacier',
    'anchorage Off the ship',
    'anchorage ',
  ]);
  assert.match(await text(page, '.leg'), /Cruise to Seward/);
  assert.match(
    await text(page, '.cz-end'),
    /Day 9 · 21 May · Off the ship.*Seward → Anchorage.*In at 5 am.*To Anchorage, about 2 h 30 min.*US\$99 each/,
  );
  const cost = await page.evaluate(() => {
    const c = tripCost(),
      with_ = c.lines.find((l) => /US\$99/.test(l.sub)).r[0],
      was = S.cruise.end;
    // The same days without a price for the coach.
    const ride = C.anchorage.ports.seward.go.anchorage,
      off = ride.off;
    ride.off = { ...off, usd: 0 };
    const without = tripCost().lines.find((l) => /half a day/.test(l.sub)).r[0];
    ride.off = off;
    return {
      coach: Math.round(with_ - without),
      hops: c.lines.some((l) => l.part === 'hops'),
      fly: c.lines.find((l) => l.part === 'travel').sub,
      beds: stopNights(0, new Date('2027-05-13T12:00:00')).map((d) => d.getDate()),
      ways: plWaysClean(plWaysOfPhone()).cruise.end === was,
    };
  });
  assert.deepEqual(cost, {
    coach: 198,
    hops: false,
    fly: 'Toronto → Vancouver, home from Anchorage',
    beds: [13, 14],
    ways: true,
  });
  // Without the last city the plan says so, and one tap brings it back.
  await page.evaluate(() => toggleTrip('anchorage'));
  assert.deepEqual((await now())[4], ['fit', 'fit']);
  await page.click('[data-action="cz-fix"]');
  assert.deepEqual(await now(), fits);
  // Longer in Vancouver than the ship waits.
  await page.evaluate(() => {
    S.days.vancouver = 10;
    rerenderTrip();
  });
  assert.match(await text(page, '.wg-warn'), /still in Vancouver after it sails/);
  await page.click('[data-action="cz-fix"]');
  assert.deepEqual(await now(), fits);
  // Pasted from a booking, and the other way round: from Whittier, with the coach to the ship.
  const read = await page.evaluate(() =>
    czRead(`May 19 Whittier, Alaska 8:30 PM
May 20 Hubbard Glacier
May 21 At sea
May 26 Vancouver, Canada 7:30 AM`),
  );
  assert.deepEqual(
    [read.p, read.end, read.sail, read.off],
    ['whittier', 'vancouver', '20:30', '07:30'],
  );
  assert.deepEqual(
    await page.evaluate(() =>
      [
        'May 19 Whittier',
        'Day 2 Marseille 09:00',
        'Sat 8 May 2027',
        'Sept. 5, 2027',
        '3rd June',
      ].map(czReadDay),
    ),
    ['2027-05-19', '', '2027-05-08', '2027-09-05', '2027-06-03'],
  );
  const south = await page.evaluate(async (r) => {
    Object.assign(S, { trip: ['anchorage'], days: { anchorage: 3 }, startDate: '2027-05-18' });
    S.cruise = cleanCruise({ ...r, on: true, city: 'anchorage' });
    czFit();
    await loadCities(tripCities());
    return [S.trip, S.days, czEvents('2027-05-19')[0].way, czCoach(), czWarn()];
  }, read);
  assert.deepEqual(south, [
    ['anchorage', 'vancouver'],
    { anchorage: 4, vancouver: 1 },
    'Coach from downtown at noon, from the airport at 12:45 pm',
    { on: 90, off: 0 },
    [],
  ]);
  await done(page);
});

test('one way back to where the trip began: the last night is there', async () => {
  const page = await phone(NOW);
  const got = await page.evaluate(async () => {
    Object.assign(S, {
      trip: ['rome', 'barcelona'],
      days: { rome: 3, barcelona: 2 },
      startDate: '2027-05-03',
      back: '',
    });
    S.cruise = cleanCruise({
      on: true,
      city: 'barcelona',
      p: 'barcelona',
      end: 'civitavecchia',
      day: '2027-05-08',
      ports: [{ sea: true }, { sea: true }],
    });
    const before = czWarn().map((x) => x.fix);
    czFit();
    await loadCities(tripCities());
    return [before, S.back, S.days, czWarn(), rdDayList().map((d) => d.city.id)];
  });
  assert.deepEqual(got, [
    ['fit', 'fit'],
    'rome',
    { rome: 3, barcelona: 4 },
    [],
    [...Array(4).fill('rome'), ...Array(4).fill('barcelona'), 'rome', 'rome'],
  ]);
  await done(page);
});
