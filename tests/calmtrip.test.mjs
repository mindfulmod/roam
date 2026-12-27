// The Trip page says each thing once and stays readable on the smallest phones: a solo trip with a
// night bus, a family on the road, older parents. Run `npm run build` first; `npm test` does both.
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

const budget = { origin: 'toronto', currency: 'CAD' };
const SOLO = {
  trip: ['bangkok', 'koh-tao', 'hanoi', 'ninh-binh', 'hue', 'hoi-an'],
  days: { bangkok: 3, 'koh-tao': 3, hanoi: 2, 'ninh-binh': 1, hue: 1, 'hoi-an': 2 },
  startDate: '2027-02-06',
  people: 1,
  checklist: ['pl-days'],
  nights: ['bangkok>koh-tao', 'ninh-binh>hue'],
  budget: { ...budget, style: 'hostel' },
};
const FAMILY = {
  trip: ['banff', 'jasper'],
  days: { banff: 5, jasper: 3 },
  startDate: '2027-07-10',
  people: 4,
  kids: 'small',
  checklist: ['pl-days'],
  budget,
};
const PARENTS = {
  trip: ['lisbon', 'seville'],
  days: { lisbon: 4, seville: 3 },
  startDate: '2027-04-20',
  people: 4,
  gentle: true,
  checklist: ['pl-days'],
  budget,
};
const SMALL = { width: 320, height: 568 };
async function phone(iso, state, tz, viewport) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', tz, viewport });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => loadCities(S.trip).then(() => route()));
  await drawn(page);
  return page;
}
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const count = (page, sel) => page.locator(sel).count();

test('the plan names a country once, and a night ride asks once', async () => {
  const p = await phone('2027-01-10T09:00:00+07:00', SOLO, 'Asia/Bangkok');
  assert.deepEqual(
    await p.$$eval('#day-plans .sectionhead .eyebrow', (x) => x.map((e) => e.textContent)),
    ['Thailand', 'Vietnam'],
  );
  // By day or by night is picked in the route; the day's own card keeps it in its fold.
  assert.equal(await p.locator('.leg .tv-pick').first().isVisible(), true);
  assert.equal(await p.locator('.transferday .tv-pick').first().isVisible(), false);
  // What is left over is offered before the ride, not also counted as left out.
  const card = p.locator('.transferday', { has: p.locator('.tv-left') }).first();
  assert.match(await card.innerText(), /Time for one of these first/);
  assert.equal(await count(p, '[data-keep="unfit-bangkok"]'), 0);
  assert.equal(await count(p, '[data-keep="unfit-hanoi"]'), 1);
  // Every place is still named somewhere.
  const lost = await p.evaluate(() => {
    const words = document.querySelector('#day-plans').textContent;
    return citySchedule(C.bangkok).unplaced.filter((x) => !words.includes(x.name)).length;
  });
  assert.equal(lost, 0);
  // Advice shared by several cities is one line in Ready to go.
  assert.equal(await count(p, '.bb-ready li'), 2);
  // Four weeks out, saving is counted by the week.
  await p.click('.triptabs [data-id="cost"]');
  await p.waitForSelector('.su-big');
  assert.match(await p.innerText('.su-big'), /a week/);
  assert.equal(await count(p, '.su-every [data-id="month"]'), 0);
  await done(p);
});

test('drawn with each city worked out once, the days are the same', async () => {
  const p = await phone('2027-01-10T09:00:00+07:00', SOLO, 'Asia/Bangkok');
  const [plain, kept, off] = await p.evaluate(() => {
    const all = () =>
      JSON.stringify(rdDayList().map((d) => [d.city.id, d.items?.map((x) => x.id)]));
    const plain = all();
    dayMemo = new Map();
    all();
    const kept = all();
    dayMemo = null;
    renderTrip();
    return [plain, kept, dayMemo];
  });
  assert.equal(kept, plain);
  assert.equal(off, null, 'nothing is kept once the page is drawn');
  await done(p);
});

test('Today on a drive: one tap for a packed bag, no second copy of the road', async () => {
  const p = await phone('2027-07-15T09:00:00-06:00', FAMILY, 'America/Edmonton');
  assert.equal(await count(p, '#day-plans > .transferday .tv-fold'), 0);
  assert.equal(await count(p, '.kd-pace'), 0);
  assert.ok((await count(p, '.br-row')) > 2);
  await p.locator('[data-action="br-all"]').evaluate((b) => b.click());
  await p.waitForSelector('.br.ok');
  assert.match(await p.innerText('.br summary'), /All set/);
  assert.equal(await count(p, '.br-row:not(.have)'), 0);
  await done(p);
});

test('a gentle trip does not ask on Today whether to go easy', async () => {
  const p = await phone('2027-04-22T08:30:00+01:00', PARENTS, 'Europe/Lisbon');
  await p.evaluate(() => {
    localStorage.setItem('tr-legs-easy', '1');
    route();
  });
  assert.match(await p.innerText('.rd-today'), /on foot between stops/);
  assert.equal(await count(p, '.rd-today .ez-easy'), 0);
  await done(p);
});

test('on a 320 px phone names stay whole and clear of the buttons', async () => {
  const p = await phone('2027-01-10T09:00:00+07:00', SOLO, 'Asia/Bangkok', SMALL);
  const cut = await p.evaluate(() => {
    const out = [];
    // A one-word name on two lines was cut mid-word.
    for (const h of document.querySelectorAll('.routecard h3')) {
      const r = document.createRange();
      r.selectNodeContents(h);
      if (!/\s/.test(h.textContent) && r.getClientRects().length > 1) out.push(h.textContent);
    }
    for (const s of document.querySelectorAll('.daycard[open] .day-stop')) {
      const name = s.querySelector('h4 .inline-link'),
        r = document.createRange();
      r.selectNodeContents(name);
      const a = r.getBoundingClientRect(),
        b = s.querySelector(':scope > a').getBoundingClientRect();
      if (a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom)
        out.push(name.textContent);
    }
    return out;
  });
  assert.deepEqual(cut, []);
  await done(p);
});

const JAPAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 5 },
  startDate: '2027-07-10',
  people: 4,
  checklist: ['pl-days'],
  budget,
};
const ICELAND = {
  trip: ['reykjavik', 'tromso'],
  days: { reykjavik: 4, tromso: 4 },
  startDate: '2027-02-12',
  people: 2,
  checklist: ['pl-days'],
  budget,
};

test('Today says a sight once, and nothing whose hour has gone', async () => {
  const p = await phone('2027-07-16T08:30:00+09:00', JAPAN, 'Asia/Tokyo');
  const now = await p.innerText('.rd-now');
  assert.match(now, /A real climb/);
  assert.equal(now.match(/Fushimi Inari/g).length, 1);
  assert.doesNotMatch(now, /before\s8\sam/);
  assert.equal(await count(p, '.rd-now .ez-easy'), 0);
  assert.equal(await count(p, '.rd-more .ez-easy'), 1);
  // Under way, the route no longer explains the month you are in.
  assert.equal(await count(p, '.season-warning'), 0);
  await done(p);
});

test('a day with one stop is named by it, and a long day out folds what to bring', async () => {
  const p = await phone('2027-02-14T07:30:00Z', ICELAND, 'Atlantic/Reykjavik');
  assert.equal(
    await p.innerText('.daycard[data-keep="day-3"] .day-peek'),
    'South Coast waterfalls and black sand beach',
  );
  assert.equal(await count(p, '.br[open]'), 1);
  // The body clock leads for two days, then waits.
  assert.equal(await count(p, '.rd-now .jl-today'), 0);
  await done(p);
  const late = await phone('2027-02-14T18:00:00Z', ICELAND, 'Atlantic/Reykjavik');
  assert.equal(await count(late, '.br'), 1);
  assert.equal(await count(late, '.br[open]'), 0);
  await done(late);
});

test('Practical: the festival on your dates, and no fact twice', async () => {
  const p = await phone('2027-07-01T10:00:00+09:00', JAPAN, 'Asia/Tokyo');
  const board = async (id) => {
    await p.evaluate((x) => (location.hash = `#/city/${x}?tab=arrival`), id);
    await p.waitForSelector('#pr-money', { state: 'attached' });
    await drawn(p);
    return p.locator('.practical, main').first().innerText();
  };
  await board('kyoto');
  assert.match(await p.textContent('#pr-events'), /Gion Matsuri/);
  const paris = await board('paris');
  assert.match(paris, /Know first[\s\S]*Pickpockets: high/);
  assert.doesNotMatch(await p.textContent('#pr-guide .pr-line'), /Pickpockets/);
  await done(p);
});

const ASIA = {
  trip: ['bangkok', 'hanoi', 'hoi-an'],
  days: { bangkok: 4, hanoi: 3, 'hoi-an': 3 },
  startDate: '2027-07-10',
  people: 2,
  checklist: ['pl-days'],
  budget,
};

test('a city on your trip has one price, for its month, and offers no other city instead', async () => {
  const p = await phone('2027-06-26T09:00:00-04:00', ASIA, 'America/Toronto');
  await p.evaluate(() => (location.hash = '#/city/bangkok'));
  await p.waitForSelector('.citycost');
  const both = async () => [
    (await p.innerText('.yr-facts')).match(/≈ CA\$[\d,]+/)[0],
    (await p.innerText('.citycost-total b')).trim(),
    await p.innerText('.citycost h3'),
  ];
  const [year, cost, title] = await both();
  assert.equal(year, cost);
  assert.match(title, /in July/);
  // A month picked on the page moves both; one day more keeps the month.
  await p.evaluate(() => setMonth(1));
  const jan = await both();
  assert.equal(jan[0], jan[1]);
  assert.match(jan[2], /in January/);
  await p.click('.citycost [data-dir="1"]');
  const more = await both();
  assert.equal(more[0], more[1]);
  assert.match(more[2], /in January/);
  // The maths sheet adds up to the same.
  await p.click('.citycost .mathlink');
  await p.waitForSelector('.budget-math');
  assert.match(await p.innerText('.budget-math'), /for 5 days[\s\S]*Priced for January/);
  await p.evaluate(() => closeModal());
  assert.equal(await count(p, '.cp-torn, .likerow'), 0);
  assert.doesNotMatch(await p.innerText('.alsofrom'), /Hanoi|Hoi An/);
  // Not on the trip: both are there, and share no city.
  await p.evaluate(() => (location.hash = '#/city/kyoto'));
  await p.waitForSelector('.likerow');
  const twice = await p.evaluate(() => {
    const ids = (q) => [...document.querySelectorAll(q)].map((a) => a.hash.split(/[/,]/).at(-1));
    const torn = ids('.cp-torn a');
    return torn.length ? ids('.likerow a').filter((x) => torn.includes(x)) : ['no torn'];
  });
  assert.deepEqual(twice, []);
  await done(p);
});

test('Ready to go says what is true for every country once', async () => {
  const p = await phone('2027-06-26T09:00:00-04:00', ASIA, 'America/Toronto');
  const t = await p.evaluate(() => document.querySelector('.rd-ready').textContent);
  const times = (re) => (t.match(re) || []).length;
  // The ban itself stays, with both countries.
  assert.match(t, /Vapes are banned in Thailand and Vietnam/);
  assert.equal(times(/Against the law/g), 1);
  assert.equal(times(/Vapes/g), 1);
  assert.equal(times(/In 2 pm · out noon/g), 1);
  assert.equal(times(/Hair tools/g), 1);
  assert.equal(times(/Less costly/g), 1);
  assert.equal(times(/No holidays on your dates/g), 0);
  await done(p);
});
