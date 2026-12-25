// Kenya, Tanzania and Zanzibar for two, lived through on one phone: parks instead of cities, small
// planes that weigh every bag, park fees by the month, dawn drives, and an insurance a country sells.
// The trip for two in cities is in italy.test.mjs.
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
  trip: ['nairobi', 'maasai-mara', 'arusha', 'serengeti', 'zanzibar'],
  days: { nairobi: 2, 'maasai-mara': 3, arusha: 2, serengeti: 3, zanzibar: 4 },
  startDate: '2027-07-10',
  people: 2,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'Africa/Nairobi', local } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.clock.install({ time: new Date(iso) });
  if (local) await page.evaluate(([k, v]) => localStorage.setItem(k, v), local);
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
const whole = (page, sel) =>
  page.evaluate(
    (s) => (document.querySelector(s)?.textContent || '').replace(/[\s\u00a0]+/g, ' '),
    sel,
  );
const names = (page, id) =>
  page.evaluate((x) => citySchedule(C[x]).bins.map((b) => b.items.map((p) => p.id)), id);

test('the plan: drives first, crossings in their months, a balloon only if you ask', async () => {
  const july = await phone('2027-01-10T10:00:00+03:00');
  const mara = (await names(july, 'maasai-mara')).flat();
  assert.equal(mara[0], 'maasai-mara-mar-drive');
  assert.ok(mara.includes('maasai-mara-mar-crossing'));
  for (const id of ['maasai-mara', 'serengeti']) {
    const all = (await names(july, id)).flat();
    assert.ok(!all.some((x) => /balloon/.test(x)), 'a balloon is dear: never planned unasked');
    // Meals are the camp's.
    const kinds = await july.evaluate((ids) => ids.map((x) => P[x].kind), all);
    assert.ok(!kinds.includes('eat'));
  }
  // Zanzibar has its beaches now, and the food stalls come after sunset.
  const isle = await names(july, 'zanzibar');
  assert.ok(isle.flat().includes('zanzibar-nungwi-beach'));
  assert.equal(isle[0].at(-1), 'zanzibar-forodhani-gardens');
  await done(july);

  const feb = await phone('2026-12-24T10:00:00+03:00', {
    state: { ...PLAN, startDate: '2027-02-06' },
  });
  for (const id of ['maasai-mara', 'serengeti']) {
    const all = (await names(feb, id)).flat();
    assert.ok(!all.some((x) => /crossing|mara-river/.test(x)), 'no crossings in February');
  }
  // Saved by hand, it stays.
  await feb.evaluate(() => {
    S.saved.push('maasai-mara-mar-crossing');
  });
  assert.ok((await names(feb, 'maasai-mara')).flat().includes('maasai-mara-mar-crossing'));
  await done(feb);
});

test('the cost: the fee of the month, and a car with a guide shared by the party', async () => {
  const page = await phone('2027-01-10T10:00:00+03:00');
  const x = await page.evaluate(() => {
    const mara = (m, people = 2) => cityCost(C['maasai-mara'], 4, people, budgetOrigin(), m, false);
    const day = (m) => mara(m).parts.daily[0] / 2 / 4;
    const t = tripCost();
    return {
      gap: Math.round(day(7) - day(2)),
      two: mara(7).parts.safari,
      six: mara(7, 6).parts.safari,
      seven: mara(7, 7).parts.safari,
      nairobi: cityCost(C.nairobi).parts.safari,
      lines: t.lines.map((l) => l.label),
      sum: t.lines.reduce((n, l) => n + (l.r?.[0] || 0), 0),
      total: t.total[0],
    };
  });
  assert.equal(x.gap, 100, 'US$200 a day in July, US$100 in February');
  assert.deepEqual(x.two, [750, 1050]);
  assert.deepEqual(x.six, x.two);
  assert.deepEqual(x.seven, [1500, 2100]);
  assert.deepEqual(x.nairobi, [0, 0]);
  assert.equal(x.lines.filter((l) => l === 'Safari car and guide').length, 2);
  assert.ok(Math.abs(x.sum - x.total) < 1, 'the lines add up to the total');
  await done(page);
});

test('before you go: the insurance Tanzania sells, from the site for where you land', async () => {
  const page = await phone('2027-06-26T10:00:00-04:00', { tz: 'America/Toronto' });
  const cover = () =>
    page.evaluate(() => {
      const r = rdItems().find((x) => x.id === 'cover');
      return r && [r.title, r.short, /href="([^"]+)"/.exec(r.more)[1]];
    });
  assert.deepEqual(await cover(), [
    'Tanzania’s own insurance',
    'US$44 each, before you land',
    'https://inbound.nicinsurance.co.tz',
  ]);
  const seats = await page.evaluate(() => tvReadyRow());
  assert.equal(seats.title, 'Flights on the way');
  assert.match(seats.short, /Ask your camp/);
  // A soft bag for the small planes, and clothes in the right colours.
  const pack = await page.evaluate(() =>
    pkList()
      .groups.flatMap(([, rows]) => rows)
      .map((r) => r.id),
  );
  for (const id of ['softbag', 'binoculars', 'khaki', 'dawn']) assert.ok(pack.includes(id), id);
  await page.evaluate(() => {
    S.trip = ['nairobi', 'zanzibar'];
  });
  assert.equal((await cover())[2], 'https://inbound.visitzanzibar.go.tz');
  await page.evaluate(() => {
    S.trip = ['nairobi', 'maasai-mara'];
  });
  assert.equal(await cover(), undefined);
  await done(page);
});

test('a small plane: the ticket sets the day, with the airstrip, the scales and the soft bag', async () => {
  const ticket = {
    id: 'tsafari01',
    kind: 'flight',
    title: 'To the Mara',
    day: '2027-07-12',
    at: '10:00',
  };
  const page = await phone('2027-07-12T07:00:00+03:00', {
    local: ['tr-tickets', JSON.stringify([ticket])],
  });
  const up = await text(page, '#nu');
  assert.match(up, /To the Mara/);
  // An hour to Wilson, an hour there.
  assert.match(up, /leave by 8 am/);
  assert.match(up, /Bags under 15 kg/);
  const road = await whole(page, '.tv-roadbox');
  assert.match(road, /Wilson Airport, not the big one/);
  assert.match(road, /15 kg each/);
  assert.match(road, /Your camp meets the plane/);
  assert.ok(!/station/i.test(road), 'no station on a flying day');
  await done(page);

  // Over the border: the passport comes along, by bus too.
  const bus = await phone('2027-07-12T07:00:00+03:00', {
    state: { ...PLAN, trip: ['nairobi', 'arusha'], days: { nairobi: 2, arusha: 2 } },
  });
  assert.match(await text(bus, '#nu'), /Passport, for the border/);
  assert.ok(!/kg/.test(await text(bus, '#nu')));
  await done(bus);
});

test('a safari day: the guide drives, dawn is cold, and nobody walks alone after dark', async () => {
  const dawn = await phone('2027-07-13T05:00:00+03:00');
  const today = await whole(dawn, '.rd-today');
  assert.match(await text(dawn, '.sr-today'), /Dawn drive.*Rest in camp.*Late drive/);
  assert.match(await text(dawn, '#nu'), /warm layer.*Binoculars/i);
  for (const not of [
    /min walk/i,
    /Use a car app/,
    /Look right first/,
    /Shoes for trails/,
    /Lunch 12/,
  ])
    assert.ok(!not.test(today), `${not} has no place on safari`);
  assert.ok(!(await dawn.evaluate(() => Boolean(document.querySelector('.rd-today .mv-leg')))));
  await done(dawn);

  const night = await phone('2027-07-13T20:00:00+03:00');
  assert.match(await text(night, '.sr-today'), /After dark, don’t walk alone/);
  // Tomorrow's drive goes out as the sun comes up.
  const up = await night.evaluate(() => nuAbout(P['maasai-mara-mar-crossing']));
  assert.equal(up, 360);
  await done(night);

  // Back in town everything is as it was.
  const town = await phone('2027-07-24T09:00:00+03:00');
  assert.equal(await text(town, '.sr-today'), '');
  assert.match(await whole(town, '.rd-today'), /Look right first/);
  await done(town);
});

test('home search: several places in one breath are one trip', async () => {
  const page = await phone('2027-01-10T10:00:00-05:00', {
    state: { budget: PLAN.budget },
    hash: '#/',
    tz: 'America/Toronto',
  });
  const ask = (q) => page.evaluate((x) => searchAsk(plain(x)), q);
  for (const q of ['kenya tanzania zanzibar', 'Serengeti and Zanzibar', 'safari and beach'])
    assert.equal((await ask(q))?.country, 'East Africa', q);
  assert.equal((await ask('serengeti and zanzibar for two weeks')).days, 14);
  // One country, or a beach somewhere else, stays what it was.
  assert.equal((await ask('kenya')).country, 'Kenya');
  assert.notEqual((await ask('safari and beach in south africa'))?.country, 'East Africa');
  assert.deepEqual((await ask('great migration')).ideas, ['safari']);
  await done(page);
});

test('the story: two parks side by side keep their own days on the map', async () => {
  const page = await phone('2027-07-29T10:00:00-04:00', { tz: 'America/Toronto' });
  const words = await page.evaluate(() => {
    const g = (...d) => ({ mine: d.map((dayNo) => ({ dayNo })) });
    const parks = g(4, 5, 6, 11, 12),
      town = g(9);
    return [
      stGroupDays(parks, [parks, town]),
      stGroupDays(town, [parks, town]),
      stGroupDays(g(1, 3), []),
    ];
  });
  assert.deepEqual(words, ['Days 4–6, 11–12', 'Day 9', 'Days 1–3']);
  await done(page);
});
