// A weekend away (src/weekend.js): the free weekends at home, the places close enough for them with
// a sourced way there, and one tap to plan it beside the big trip. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, serveDist, openApp, go, root } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const JAPAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 3 },
  startDate: '2027-07-10',
  people: 4,
};
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')));
async function open(state, now, hash, opts = {}) {
  const page = await openApp(browser, origin, { state, hash: '#/guide', ...opts });
  await page.clock.setFixedTime(new Date(now));
  await go(page, hash);
  return page;
}
const tap = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached' });
  await page.evaluate((s) => document.querySelector(s).click(), sel);
};
const names = (page) => page.$$eval('.gw-card', (l) => l.map((x) => x.dataset.id));

test('from Toronto: the long weekend coming up, places by train and car, and the plan beside Japan', async () => {
  const page = await open(
    { ...JAPAN, budget: { origin: 'toronto' } },
    '2027-01-20T10:00:00',
    '#/weekend',
  );
  assert.match(await page.innerText('.gw-leaf.on'), /Feb[\s\S]*13–15[\s\S]*Family Day/);
  assert.match(await page.innerText('.gw-note'), /No days off/);
  const near = await names(page);
  assert.deepEqual(near.slice(0, 3), ['niagara-falls', 'niagara-on-the-lake', 'stratford-ontario']);
  // Every place in reach shows without another tap while there are only a few.
  for (const id of ['kingston-ontario', 'tobermory', 'ottawa', 'montreal'])
    assert.ok(near.includes(id), near.join());
  assert.match(
    await page.getAttribute('.gw-card[data-id="montreal"]', 'aria-label'),
    /5 h 15 min by train/,
  );
  // Staying in Canada leaves out the United States.
  await tap(page, '.gw-home');
  assert.ok(!(await names(page)).includes('new-york'));
  await tap(page, '.gw-card[data-id="montreal"]');
  assert.match(await page.innerText('.gw-sheet'), /13 to 15 Feb[\s\S]*Family Day[\s\S]*by train/);
  await tap(page, '[data-action="gw-plan"]');
  await page.waitForSelector('.trippage');
  const s = await stored(page);
  assert.deepEqual(s.trip, ['montreal']);
  assert.equal(s.days.montreal, 3);
  assert.equal(s.startDate, '2027-02-13');
  assert.deepEqual(s.aside[0].trip, ['tokyo', 'kyoto']);
  // It goes by train: nothing here talks of flights, airports or passports.
  assert.match(await page.innerText('.ps-book'), /Train/);
  assert.doesNotMatch(await page.innerText('.ps-book'), /Flight/);
  const ready = await page.textContent('.rd-ready');
  assert.doesNotMatch(ready, /Flights|Airport steps|Valid 6\+ months/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every home city opens at every length, and every weekend is as long as asked', async () => {
  const page = await open({}, '2026-12-23T10:00:00', '#/weekend');
  const bad = await page.evaluate(() => {
    const out = [];
    for (const o of ORIGINS)
      for (const n of [2, 3, 4])
        for (const today of ['2026-12-23', '2027-04-28', '2027-09-30']) {
          const list = gwDates(o, n, today);
          if (!list.length) out.push([o.id, n, today, 'no dates']);
          for (const w of list) {
            const sat = [0, 1, 2, 3].map((i) => tpShift(w.from, i)).slice(0, n);
            if (tpDays(w.from, w.to) + 1 !== n) out.push([o.id, n, w.from, w.to]);
            if (!sat.some((d) => new Date(d + 'T12:00:00Z').getUTCDay() === 6)) out.push([o.id, w]);
          }
          const { ground, fly } = gwPlaces(o, n);
          for (const x of [...ground, ...fly])
            if (!x.c || x.c.id === gwSelf(o) || ADVISED[x.c.country]) out.push([o.id, x.c?.id]);
        }
    return out;
  });
  assert.deepEqual(bad, []);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('with no home city the page asks for one, and the pick is kept', async () => {
  const page = await open({}, '2027-01-20T10:00:00', '#/weekend', { tz: 'Asia/Kathmandu' });
  assert.equal(await page.locator('.gw-card').count(), 0);
  await page.selectOption('#gw-from', 'london');
  await page.waitForSelector('.gw-card');
  assert.equal((await stored(page)).budget.origin, 'london');
  assert.ok((await names(page)).includes('bath'));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('search and home lead there', async () => {
  const page = await open(
    { budget: { origin: 'toronto' }, saved: ['kyoto-fushimi-inari-taisha'] },
    '2027-01-20T10:00:00',
    '#/',
  );
  // On a first visit it is one of the kinds of trip (src/kinds.js); later home has its own door.
  await page.waitForSelector('a[href="#/kinds"]');
  const doors = await page.evaluate(() => {
    S.trip = ['rome'];
    renderExplore();
    const n = $$('a[href="#/weekend"]').length;
    S.trip = [];
    renderExplore();
    return n;
  });
  assert.equal(doors, 1);
  await page.fill('#browse-search', 'long weekend');
  await page.waitForSelector('#search-suggest [data-kind="weekend"]');
  assert.match(await page.innerText('#search-suggest'), /A weekend away[\s\S]*Toronto/);
  await page.fill('#browse-search', 'weekend from lond');
  assert.match(await page.innerText('#search-suggest'), /London/);
  await tap(page, '#search-suggest [data-kind="weekend"]');
  await page.waitForSelector('.gw-card');
  assert.ok((await names(page)).includes('oxford'));
  // A weekend somewhere named is still about that place.
  const kinds = await page.evaluate(() =>
    ['weekend in paris', 'paris', 'weekend beach'].map((q) => gwAsk(plain(q))),
  );
  assert.deepEqual(kinds, [null, null, null]);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every train and ferry time has a source, and every home city its long weekends', async () => {
  const read = async (f) => JSON.parse(await readFile(`${root}/data/${f}`, 'utf8'));
  const { rides } = await read('weekend-rides.json'),
    { long, drives } = await read('weekend.json'),
    { origins } = await read('costs.json');
  for (const [k, r] of Object.entries(rides)) {
    assert.match(r.src, /^https:\/\//, k);
    assert.ok(r.min >= 10 && r.min <= 420, k);
    assert.equal(k, k.split('|').sort().join('|'));
  }
  for (const o of origins) {
    assert.ok(long[o.id]?.length >= 4, o.id);
    assert.ok(drives[o.id], o.id);
  }
});
