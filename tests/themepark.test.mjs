// Tokyo DisneySea and Universal Studios Japan for four from Toronto, lived through: when tickets open,
// the day it takes, the hours at the park, meeting again, and the train back.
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
  trip: ['tokyo', 'osaka'],
  days: { tokyo: 5, osaka: 4 },
  startDate: '2027-07-10',
  people: 4,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
  stays: { tokyo: { label: 'Our flat', lat: 35.7105, lon: 139.7745 } },
};
const SEA = { saved: ['tokyo-disneysea'], agreed: { tokyo: { 4: [['tokyo-disneysea', '']] } } };
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'Asia/Tokyo' } = {}) {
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
  page.evaluate(
    (s) => (document.querySelector(s)?.textContent || '').replace(/[\s\u00a0]+/g, ' '),
    sel,
  );
const names = (page, id) =>
  page.evaluate((x) => citySchedule(C[x]).bins.map((b) => b.items.map((p) => p.id)), id);
const NOW = '2026-12-25T10:00:00-05:00';
const HOME = { tz: 'America/Toronto' };

test('found by the names people use', async () => {
  const page = await phone(NOW, { ...HOME, state: {}, hash: '#/' });
  const ask = (q) => page.evaluate((x) => searchSuggest(x).map((e) => e.id), q);
  assert.deepEqual(await ask('usj'), ['osaka-usj']);
  assert.deepEqual(await ask('tokyo disney'), ['tokyo-disneyland', 'tokyo-disneysea']);
  assert.deepEqual(await ask('theme parks in japan'), [
    'tokyo-disneyland',
    'tokyo-disneysea',
    'osaka-usj',
  ]);
  assert.equal((await ask('roller coasters'))[0], 'fuji-five-lakes-fuji-q-highland');
  await done(page);
});

test('a park takes one day, says when its tickets open, and is in the total', async () => {
  const page = await phone(NOW, HOME),
    before = await names(page, 'tokyo'),
    cost = () => page.evaluate(() => Math.round(tripCost().total[0]));
  // Never in a plan by itself, however long the stay.
  assert.ok(
    await page.evaluate(() => {
      S.days = { tokyo: 14, osaka: 10 };
      const none = ['tokyo', 'osaka'].every((c) =>
        citySchedule(C[c]).bins.every((b) => !b.items.some(fwIs)),
      );
      S.days = { tokyo: 5, osaka: 4 };
      return none;
    }),
  );
  const was = await cost();
  await page.evaluate(() => openPlace('tokyo-disneysea'));
  await page.click('.fw-card');
  await page.waitForSelector('.fw-sheet');
  assert.match(await page.getAttribute('.fw-day[data-n="1"]', 'aria-label'), /busy/);
  assert.match(await page.getAttribute('.fw-day[data-n="4"]', 'aria-label'), /quieter/);
  await page.click('.fw-day[data-n="4"]');
  const say = await text(page, '.fw-sheet');
  assert.match(say, /Tickets open 13 May at 1 am \(2 pm in Japan\)/);
  assert.match(say, /may not be out yet/);
  assert.match(say, /Leave your stay/);
  const now = await names(page, 'tokyo');
  assert.deepEqual(now[3], ['tokyo-disneysea']);
  assert.deepEqual(
    now.filter((_, i) => i !== 3),
    before.slice(0, 4),
    'the other days are still full',
  );
  assert.ok((await cost()) > was, 'tickets count');
  await page.click('[data-action="fw-off"]');
  assert.deepEqual(await names(page, 'tokyo'), before);
  assert.deepEqual(await page.evaluate(() => [S.saved, S.agreed]), [[], {}]);
  await done(page);
});

test('a saved park with no day gets a midweek one', async () => {
  const page = await phone(NOW, { ...HOME, state: { ...PLAN, saved: ['tokyo-disneyland'] } });
  const days = await names(page, 'tokyo');
  assert.deepEqual(
    days.map((d) => d.includes('tokyo-disneyland')),
    [false, false, false, true, false],
  );
  assert.ok(days.every((d) => d.length));
  await done(page);
});

test('the days of a list you made by hand stay, but for the one', async () => {
  const mine = [[['tokyo-sensoji', '']], [['tokyo-meiji', '']], [['tokyo-shibuya', '']], [], []];
  const page = await phone(NOW, {
    ...HOME,
    state: { ...PLAN, agreed: { tokyo: Object.fromEntries(mine.map((d, i) => [i + 1, d])) } },
  });
  await page.evaluate(() => dyPut('tokyo-disneysea', 3));
  assert.deepEqual(await names(page, 'tokyo'), [
    ['tokyo-sensoji'],
    ['tokyo-meiji'],
    ['tokyo-disneysea'],
    [],
    [],
  ]);
  await page.click('.toast button');
  assert.deepEqual((await names(page, 'tokyo'))[2], ['tokyo-shibuya']);
  await done(page);
});

test('the day itself: gates, rides, meeting, and the last train', async () => {
  const at = async (time, want, not) => {
    const page = await phone(`2027-07-${time}:00+09:00`, { state: { ...PLAN, ...SEA } });
    const said = await text(page, '#nu .nu-t');
    for (const w of want) assert.match(said, w, time);
    if (not) assert.doesNotMatch(await text(page, '.rd-today'), not, time);
    return page;
  };
  await Promise.all([
    at('12T20:00', [/DisneySea/, /Tomorrow, gates by 8:15 am/, /up by/]).then(async (page) => {
      assert.match(await text(page, '.fw-eve'), /change the date/);
      await done(page);
    }),
    at('13T06:30', [/Gates by 8:15 am · leave by/]).then(async (page) => {
      assert.match(await text(page, '#nu .br'), /Your ticket.*Phone charged/);
      await done(page);
    }),
    at('13T10:00', [/^Now/, /One big ride/], /Beat the crowds|kitchens/).then(async (page) => {
      // Done is for this step, not for the park.
      await page.click('#nu [data-action="nu-done"]');
      assert.match(await text(page, '#nu .nu-t'), /Lunch early/);
      await page.evaluate(() => geShow('meet'));
      assert.match(await text(page, '.ge-spot.on'), /water globe/);
      assert.equal(await page.inputValue('#ge-time'), '15:30');
      await done(page);
    }),
    at('13T21:10', [/Back to Our flat/, /Last train about 12:22 am/], /Last ride/).then(
      async (page) => {
        await page.click('#nu [data-action="nu-done"]');
        assert.match(await text(page, '#nu .nu-t'), /Tomorrow/);
        await done(page);
      },
    ),
  ]);
});

test('the sheet reads well on a small phone, for every park', async () => {
  const page = await phone(NOW, HOME);
  await page.setViewportSize({ width: 320, height: 640 });
  const ids = await page.evaluate(() => Object.values(COSTS.parks).flatMap((x) => Object.keys(x)));
  assert.equal(ids.length, 9);
  for (const id of ids) {
    await page.evaluate(async (x) => {
      await loadCities([P[x].cityId]);
      showModal(fwSheetHtml(x), P[x].name);
      for (const d of document.querySelectorAll('.fw-sheet details')) d.open = true;
    }, id);
    const box = await page.evaluate(() => {
      const m = document.querySelector('.modal');
      return [m.scrollWidth - m.clientWidth, document.querySelector('.fw-sheet').textContent];
    });
    assert.ok(box[0] <= 0, `${id} is too wide`);
    assert.doesNotMatch(box[1], /undefined|NaN|null/, id);
  }
  await done(page);
});
