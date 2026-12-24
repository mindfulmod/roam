// Ten gentle days in Portugal and Spain with two parents in their seventies, lived through on one
// phone (src/gentle.js): the climbs, the rests, the afternoon two go on while two sit down, the
// medicine, and the messages between. Run `npm run build` first; `npm test` does both.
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
  trip: ['lisbon', 'seville', 'madrid'],
  days: { lisbon: 4, seville: 3, madrid: 3 },
  startDate: '2027-04-20',
  people: 4,
  gentle: true,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
  stays: {
    lisbon: { label: 'Hotel Baixa', lat: 38.711, lon: -9.138 },
    seville: { label: 'Hotel Santa Cruz', lat: 37.387, lon: -5.99 },
    madrid: { label: 'Hotel Atocha', lat: 40.412, lon: -3.696 },
  },
};
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'Europe/Madrid', ...more } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz, ...more });
  await page.clock.install({ time: new Date(iso) });
  await page.evaluate(() => {
    localStorage.setItem('tr-legs-easy', '1');
    localStorage.setItem('tr-pill', '08:00');
  });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const at = async (page, iso) => {
  await page.clock.setSystemTime(new Date(iso));
  await page.evaluate(() => route());
  await drawn(page);
};
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
const has = (page, sel, re) =>
  page
    .waitForFunction(
      ([s, src]) =>
        new RegExp(src).test((document.querySelector(s)?.innerText || '').replace(/\s+/g, ' ')),
      [sel, re.source],
      { timeout: 15e3 },
    )
    .catch(async () =>
      assert.match(await page.evaluate((s) => document.querySelector(s)?.innerText || '', sel), re),
    );
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('asked for in plain words, the plan starts gentle', async () => {
  const p = await phone('2027-01-05T10:00:00-05:00', {
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
    hash: '#/',
    tz: 'America/Toronto',
  });
  const q = 'gentle trip to portugal and spain with older parents';
  await p.evaluate((q) => askGo(searchAsk(plain(q))), q);
  await go(p, '#/country/portugal-and-spain?d=10');
  await has(p, '.cn-slow', /Gentle days/);
  await tap(p, '[data-action="cn-use"]');
  await has(p, '.toast', /with gentle days/);
  assert.equal(await p.evaluate(() => S.gentle), true);
  // The same search without parents leaves the pace alone.
  await p.evaluate(() => askGo(searchAsk(plain('portugal and spain'))));
  assert.equal(await p.evaluate(() => wishSlow), false);
  await done(p);
});

test('one real climb a day, and no riding home from Belém to rest', async () => {
  const p = await phone('2027-02-01T10:00:00+01:00');
  const days = await p.evaluate(() =>
    S.trip.flatMap((id) =>
      citySchedule(C[id]).bins.map((b) => b.items.map((x) => [x.id, x.legs?.[0] === 2])),
    ),
  );
  for (const d of days) assert.ok(d.filter(([, up]) => up).length < 2, JSON.stringify(d));
  // The castle and the steep old quarter are both still there, on days of their own.
  const all = days.flat().map(([id]) => id);
  for (const id of ['lisbon-sao-jorge-castle', 'lisbon-alfama']) assert.ok(all.includes(id), id);
  const rest = await p.evaluate(() =>
    [...document.querySelectorAll('details.daycard')].map((d) =>
      [...d.querySelectorAll('.day-stop, .gn-rest')]
        .map((x) => (x.classList.contains('gn-rest') ? 'rest' : x.querySelector('h4').textContent))
        .join(' > '),
    ),
  );
  assert.ok(
    rest.some((d) => /Belém Tower.*Jerónimos.*> rest$/.test(d)),
    rest.join('\n'),
  );
  assert.ok(rest.some((d) => /Alcázar.*> rest > Seville Cathedral/.test(d)));
  // Ready to go: help on the train in Spain, and what to ask of a room.
  assert.match(
    await p.textContent('.rd-row:has(input[data-checklist="rd-assist"])'),
    /Trains in Spain.*12 hours before/,
  );
  await p.evaluate(() => {
    S.stays = {};
    route();
  });
  await p.waitForSelector('.gn-ask', { state: 'attached' });
  assert.match(await p.textContent('.gn-ask'), /lift.*walk-in shower.*same floor/);
  await done(p);
});

test('a day in Seville: up later, the medicine along, the rest, and two go on', async () => {
  const day = '2027-04-26';
  const p = await phone(`${day}T07:30:00+02:00`);
  await has(p, '#nu', /Plaza de España About 9 am/);
  await has(p, '#nu', /Medicine, for 2 pm/);
  assert.doesNotMatch(await p.textContent('.rd-today'), /before 8/);
  await at(p, `${day}T12:15:00+02:00`);
  await tap(p, '#nu [data-action="nu-done"]');
  await has(p, '#nu', /Rest after lunch Back to Hotel Santa Cruz, until about 3 pm/);
  // Said once: not again further down the card.
  await at(p, `${day}T12:20:00+02:00`);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.gn-today').length), 0);
  await tap(p, '#nu [data-action="gn-part"]');
  await has(p, '.gn-part', /The others rest at Hotel Santa Cruz/);
  // The message still on the screen is a strip, not a block over the sheet.
  await tap(p, '.gn-part [data-key="at"][data-id="930"]');
  await p.evaluate(() => toast('Done.', { label: 'Undo', run() {} }));
  assert.ok((await p.evaluate(() => document.querySelector('.toast').offsetHeight)) < 120);
  assert.match(await p.evaluate(() => gnPartWords()), /back at Hotel Santa Cruz by 3:30 pm/);
  await tap(p, '[data-action="gn-go"]');
  await has(p, '#nu', /then 3:30 pm back with the others/);
  await has(p, '#nu', /A way into the stay/);
  await at(p, `${day}T14:45:00+02:00`);
  await has(p, '#nu', /Back to Hotel Santa Cruz 3:30 pm · leave by/);
  await tap(p, '#nu [data-action="nu-done"]');
  // Together again before 3: the rest, then the afternoon.
  await at(p, `${day}T15:05:00+02:00`);
  await has(p, '#nu', /Barrio Santa Cruz/);
  await done(p);
});

test('uphill is a ride, with the easy way up; a pill time reads like every other time', async () => {
  const p = await phone('2027-04-22T10:30:00+01:00', { tz: 'Europe/Lisbon' });
  await has(p, '#nu', /São Jorge Castle About 10 min by .*Bus 737/);
  await at(p, '2027-04-22T12:30:00+01:00');
  await has(p, '.md-today', /Medicine at 1 pm here 8 am at home/);
  // Lisbon to Seville crosses no border: two hours at the airport, not three.
  assert.equal(await p.evaluate(() => nuAir(690, C.lisbon, C.seville).by), 690 - 120 - 35 - 15);
  await done(p);
});

test('the new pieces hold together in large text on a small phone', async () => {
  const p = await phone('2027-04-26T13:10:00+02:00', {
    viewport: { width: 320, height: 640 },
    textScale: 200,
  });
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth - 320);
  await has(p, '#nu', /Some go on/);
  assert.ok((await wide()) <= 1);
  await tap(p, '#nu [data-action="gn-part"]');
  await p.waitForSelector('.gn-part');
  const cut = await p.evaluate(() =>
    [...document.querySelectorAll('.gn-part, .gn-part *')]
      .filter((e) => e.getBoundingClientRect().right > 321)
      .map((e) => e.className || e.tagName),
  );
  assert.deepEqual(cut, []);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await done(p);
});

test('over-65 prices, who gets them, and help at the station', async () => {
  const p = await phone('2027-04-01T10:00:00-04:00', { tz: 'America/Toronto' });
  const text = (row, on = true) =>
    p.evaluate(
      ([id, gentle]) => {
        S.gentle = gentle;
        const r = rdItems().find((x) => x.id === id);
        S.gentle = true;
        const d = document.createElement('div');
        d.innerHTML = r ? [r.title, r.short, r.more].join(' ') : '';
        return d.textContent;
      },
      [row, on],
    );
  const low = await text('senior');
  assert.match(low, /Prado Museum\s*Over 65: €7\.50, not €15/);
  assert.match(low, /Trains in Spain\s*25% off/);
  assert.equal(await text('senior', false), '');
  assert.match(await text('assist'), /and stations.*Adif Acerca.*at least 12 hours before/s);

  // On the sheet: the price, or that most visitors do not get it. Only with older travellers along.
  const sheet = (id, on = true) =>
    p.evaluate(
      ([id, gentle]) => {
        S.gentle = gentle;
        const html = snPlaceHtml(P[id]);
        const need = snNeedsId(P[id]);
        S.gentle = true;
        return [html, need];
      },
      [id, on],
    );
  assert.match((await sheet('madrid-prado-museum'))[0], /€7\.50, not €15/);
  assert.equal((await sheet('madrid-prado-museum'))[1], true);
  assert.deepEqual(await sheet('madrid-prado-museum', false), ['', false]);
  // Half price at the Acropolis is for EU citizens, and the park pass for US ones: say so.
  await p.evaluate(() => Promise.all([loadCity('athens'), loadCity('flagstaff')]));
  const [html, need] = await sheet('athens-acropolis-and-parthenon');
  assert.match(html, /lower price for EU citizens only/);
  assert.equal(need, false);
  assert.match(await p.evaluate(() => snParkHtml('United States')), /only for US citizens/);
  await done(p);
});

test('the prices row keeps inside a small phone in large text', async () => {
  const p = await phone('2027-02-28T10:00:00-05:00', {
    tz: 'America/Toronto',
    viewport: { width: 320, height: 640 },
    textScale: 200,
  });
  await p.waitForSelector('.sn-list', { state: 'attached' });
  const cut = await p.evaluate(() => {
    for (let e = document.querySelector('.sn-list'); e; e = e.parentElement)
      if (e.tagName === 'DETAILS') e.open = true;
    return [...document.querySelectorAll('.sn-list, .sn-list *')]
      .filter((e) => e.getBoundingClientRect().right > 321)
      .map((e) => e.className || e.tagName);
  });
  assert.ok(await p.locator('.sn-list').first().isVisible());
  assert.deepEqual(cut, []);
  if (process.env.SHOT2) {
    await p.locator('.sn-list').first().scrollIntoViewIfNeeded();
    await p.screenshot({ path: process.env.SHOT2 });
  }
  await done(p);
});
