// A first trip with a baby, lived through on one phone: a ten-month-old, two parents, a week in
// Copenhagen from Toronto (src/kids.js, src/baby.js, data/baby.json). Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn, go, openReady } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const HOME = { budget: { origin: 'toronto', currency: 'CAD' } };
const PLAN = {
  ...HOME,
  trip: ['copenhagen'],
  days: { copenhagen: 7 },
  startDate: '2027-05-15',
  people: 2,
  kids: 'baby',
  stays: { copenhagen: { label: 'Hotel Nyhavn', lat: 55.6805, lon: 12.59 } },
};
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'America/Toronto', ...more } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz, ...more });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const words = (page, sel) =>
  page.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' '), sel);
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('said in the search, a baby makes the plan slow', async () => {
  const p = await phone('2027-01-05T10:00:00-05:00', { state: HOME, hash: '#/' });
  const read = (q) =>
    p.evaluate((q) => {
      const x = searchSuggest(q)[0],
        id = new URLSearchParams(x?.kind === 'soon' ? x.id : '');
      return [x?.kind, id.get('c'), id.get('d'), id.get('on'), id.get('k')].join(' ');
    }, q);
  assert.equal(
    await read('copenhagen may 15 7 days with a 10 month old'),
    'soon copenhagen 7 2027-05-15 baby',
  );
  assert.equal(await read('a week in Copenhagen with our baby'), 'soon copenhagen 7  baby');
  assert.equal(await read('two adults and a baby copenhagen 5 days'), 'soon copenhagen 5  baby');
  assert.equal(await read('rome with an 8 year old'), 'soon rome 4  big');
  assert.equal(await read('tokyo 10 days'), 'soon tokyo 10  ');
  // A month away is still a month away.
  assert.deepEqual(
    await p.evaluate(() => {
      const a = searchAsk(plain('denmark with a 10-month-old'));
      return [a.country, a.days, a.ideas];
    }),
    ['Denmark', 0, ['kids']],
  );
  await p.evaluate(() => lmGo(searchSuggest('copenhagen may 15 7 days with a 10 month old')[0].id));
  await p.waitForSelector('#day-plans');
  assert.deepEqual(await p.evaluate(() => [S.kids, S.people]), ['baby', 2]);
  assert.match(await words(p, '.tripcover'), /2 travellers and a baby/);
  // Kept when the app is opened again.
  await p.reload();
  await drawn(p);
  assert.equal(await p.evaluate(() => S.kids), 'baby');
  await done(p);
});

test('the days end before bedtime, and say what a baby changes', async () => {
  const p = await phone('2027-05-01T10:00:00-04:00');
  const days = await p.evaluate(() =>
    citySchedule(C.copenhagen).bins.map((b) => b.items.map((x) => x.id)),
  );
  assert.ok(days.every((d) => d.length <= 2));
  // Not a lunch booked weeks ahead.
  assert.ok(!days.flat().includes('copenhagen-schonnemann'));
  assert.ok(
    await p.evaluate(() => PLACES.every((x) => x.night || timeRank(x) < 4 || kdBedtime(x))),
  );
  const plan = await words(p, '#day-plans');
  assert.match(plan, /After the nap/);
  assert.match(plan, /Carrier, not stroller/);
  assert.match(plan, /Free under 3/);
  assert.doesNotMatch(plan, /when the lights come on/);
  // Without a baby the evening is the evening again.
  await p.evaluate(() => {
    S.kids = '';
    route();
  });
  assert.match(await words(p, '#day-plans'), /when the lights come on/);
  await done(p);
});

test('a baby costs a tenth of a fare, not a third traveller', async () => {
  const p = await phone('2027-01-05T10:00:00-05:00');
  const [none, baby, three] = await p.evaluate(() => {
    const cost = (kids, people) => {
      Object.assign(S, { kids, people });
      dayMemo = null;
      return routeCost([['copenhagen', 7]]).parts;
    };
    return [cost('', 2), cost('baby', 2), cost('', 3)];
  });
  assert.ok(Math.abs(baby.travel[0] / none.travel[0] - 1.05) < 0.001);
  assert.deepEqual(baby.stay, none.stay);
  assert.deepEqual(baby.daily, none.daily);
  assert.ok(three.travel[0] > baby.travel[0]);
  await done(p);
});

test('Ready to go asks for the passport, the doctor, the bassinet and the cot', async () => {
  const p = await phone('2027-01-05T10:00:00-05:00');
  await p.waitForSelector('.rd-ready');
  await openReady(p);
  const row = (id) => words(p, `.rd-row:has(input[data-checklist="rd-${id}"])`);
  assert.match(await row('kids'), /Baby’s passport.*10 to 20 business days.*consent letter/);
  assert.match(await row('babyjab'), /From 6 months.*travel clinic/);
  assert.match(await row('askbaby'), /bassinet on board, a cot in the room/);
  await p.evaluate(() => document.querySelector('.rd-ready [data-action="by-open"]').click());
  await p.waitForSelector('.by-sheet');
  const sheet = await words(p, '.by-sheet');
  assert.match(sheet, /More than 100 ml is fine/);
  assert.match(sheet, /In Copenhagen.*Free on the metro.*A taxi needs no child seat/);
  assert.match(sheet, /borger\.dk/);
  await p.evaluate(() => document.querySelector('[data-action="close-modal"]').click());
  await p.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await p.waitForSelector('.pk-sheet');
  assert.match(await words(p, '.pk-sheet'), /nappies for the way/);
  await done(p);
});

test('where nothing was checked, the sheet says so; at home nobody asks for a passport', async () => {
  const p = await phone('2027-01-05T10:00:00-05:00', {
    state: { ...PLAN, trip: ['rome'], days: { rome: 4 }, stays: {} },
  });
  await p.evaluate(() => showModal(bySheet(C.rome), 'With a baby'));
  assert.match(await words(p, '.by-sheet'), /Taxi ?Not checked for Italy yet/);
  await p.evaluate(() => {
    closeModal();
    Object.assign(S, { trip: ['vancouver'], days: { vancouver: 4 } });
  });
  assert.deepEqual(await p.evaluate(() => [kdReadyRow().title, kdBabyRows().map((r) => r.id)]), [
    'Baby’s papers',
    ['askbaby'],
  ]);
  await done(p);
});

test('on the day: a carrier for the castle, and feeding and changing one tap away', async () => {
  for (const width of [320, 360, 390]) {
    const p = await phone('2027-05-17T08:30:00+02:00', {
      tz: 'Europe/Copenhagen',
      viewport: { width, height: 844 },
    });
    await p.waitForSelector('.nn-four');
    assert.match(await words(p, '.br'), /Baby carrier.*Baby bag/);
    // The four buttons share a row, and no word is cut.
    const row = await p.$$eval('.nn-four button', (b) => ({
      tops: new Set(b.map((x) => Math.round(x.getBoundingClientRect().top))).size,
      cut: b.filter((x) => x.scrollWidth > x.clientWidth + 1).length,
    }));
    assert.deepEqual(row, { tops: 1, cut: 0 }, `at ${width} px`);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.evaluate(() => document.querySelector('.kd-now').click());
    await p.waitForSelector('.by-sheet');
    // There, the city comes first.
    assert.match(await words(p, '.by-part'), /In Copenhagen.*Rasmus Klump/);
    await done(p);
  }
  // Going home, the baby's things are on the list too.
  const p = await phone('2027-05-21T08:00:00+02:00', { tz: 'Europe/Copenhagen' });
  await p.waitForSelector('.br');
  assert.match(await words(p, '.br'), /Passports, the baby’s too.*Milk and nappies/);
  await go(p, '#/city/copenhagen?tab=arrival&card=all');
  assert.equal(await p.getAttribute('.kd-set[data-v="baby"]', 'aria-pressed'), 'true');
  await done(p);
});
