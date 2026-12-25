// Browser checks for the Ready to go / Today card on the trip's Route tab (src/ready.js): the
// list made from the trip's countries and places, ticks that stick, the Today card with its
// call buttons and stay, and nothing once the trip is over. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, openReady, go } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const HOSTILE = `"><img src=x onerror="window.__ran=1"><b data-injected>x</b>`;
const STATE = {
  trip: ['tokyo', 'kyoto', 'paris'],
  days: { tokyo: 3, kyoto: 2, paris: 2 },
  startDate: '2027-07-10',
  stays: { tokyo: { label: HOSTILE, address: HOSTILE, lat: 35.68, lon: 139.76 } },
};
async function at(clock, state = STATE, viewport, tz) {
  const page = await openApp(browser, origin, {
    state,
    hash: '#/trip',
    ...(viewport && { viewport }),
    ...(tz && { tz }),
  });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  return page;
}

test('before the trip: a list made for its countries, ticks kept', async () => {
  const page = await at('2027-06-25T10:00:00');
  const rows = await page.$$eval('.rd-row h4', (h) => h.map((x) => x.textContent));
  assert.ok(rows.includes('Visa'), 'a Visa row, with ETIAS coming for France');
  assert.ok(rows.includes('Plug adapter'));
  assert.ok(rows.includes('Book ahead'), 'teamLab and others need booking');
  assert.match(await page.textContent('.rd-ready summary'), /15 days to go/);
  assert.match(await page.textContent('.rd-row:has(input[data-checklist="rd-permit"])'), /ETIAS/);
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  const was = Number(await page.textContent('.rd-ring b'));
  await page.click('input[data-checklist="rd-passport"]', { force: true });
  assert.equal(await page.textContent('.rd-ring b'), String(was + 1));
  await page.reload();
  await page.waitForSelector('.rd-ready');
  assert.ok(await page.isChecked('input[data-checklist="rd-passport"]'));
  assert.deepEqual(page.errors, []);
});

test('on the trip: today, call buttons, the stay shown as text', async () => {
  const page = await at('2027-07-11T10:00:00');
  assert.equal(await page.$('.rd-ready'), null);
  assert.match(await page.textContent('.rd-today'), /Today · Tokyo/);
  assert.equal(await page.getAttribute('.rd-call', 'href'), 'tel:110');
  assert.ok((await page.$$('.rd-stop')).length > 0);
  await page.click('[data-action="rd-stay"]');
  assert.equal(await page.$('[data-injected]'), null);
  assert.equal(await page.evaluate(() => window.__ran), undefined);
  assert.match(await page.textContent('.rd-address'), /onerror/);
  assert.deepEqual(page.errors, []);
});

test('travel day and after the trip', async () => {
  let page = await at('2027-07-13T10:00:00');
  assert.match(await page.textContent('.rd-today h2'), /Tokyo to Kyoto/);
  page = await at('2027-09-01T10:00:00');
  assert.equal(await page.$('.rd-card'), null);
  assert.deepEqual(page.errors, []);
});

test('no day is planned past your pace: the rest wait as extras', async () => {
  const page = await at('2027-06-25T10:00:00', {
    ...STATE,
    days: { tokyo: 4, kyoto: 3, paris: 2 },
  });
  const hours = await page.$$eval('.daycard .daytitle span', (s) =>
    s.map((x) => Number(x.textContent.match(/About (\d+) h/)?.[1] || 0)),
  );
  assert.ok(Math.max(...hours) <= 7, `days of ${hours.join(', ')} h`);
  assert.ok((await page.$$('.day-extras')).length > 0);
  const kept = await page.$$eval('.daycard', (ds) =>
    ds.some((d) =>
      [...d.querySelectorAll(':scope > .day-stop button')].some((b) =>
        /teamLab/.test(b.textContent),
      ),
    ),
  );
  assert.ok(kept, 'a booked slot is never moved to extras');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(page.errors, []);
});

test('say it: local words from the Today card and the quick guide', async () => {
  const page = await at('2027-07-13T10:00:00');
  // A train day: the road says where it lands, so no airports (Getting in) here.
  assert.match(await page.textContent('.rd-today h2'), /Tokyo to Kyoto/);
  assert.equal(await page.locator('.rd-today .rd-arrive').count(), 0);
  await page.click('.rd-today [data-action="say"]');
  assert.match(await page.textContent('.say-sheet h2'), /Japanese/);
  assert.equal((await page.$$('.say-card')).length, 7);
  await page.click('.say-main[data-key="ja:toilet"]');
  assert.match(await page.textContent('.say-huge'), /トイレ/);
  await page.click('.say-big [data-action="say"]');
  assert.equal((await page.$$('.say-card')).length, 7);
  const city = await openApp(browser, origin, { hash: '#/city/brussels?tab=arrival&card=all' });
  await city.waitForSelector('#qg-english');
  await city.evaluate(() => document.querySelector('#qg-english [data-action="say"]').click());
  await city.click('.say-langs [data-key="nl"]');
  assert.match(await city.textContent('.say-sheet'), /Dank u wel/);
  assert.deepEqual([...page.errors, ...city.errors], []);
});

test('if something goes wrong: help card on the Practical tab and a sheet from Today', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/kyoto?tab=arrival&card=all',
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
  });
  await page.waitForSelector('.helpcard');
  const card = await page.textContent('.helpcard');
  assert.match(card, /Feeling unwell/);
  assert.match(card, /Lost passport/);
  assert.match(card, /\+1 613 996 8885/, 'a Canadian gets Canada’s 24/7 line');
  assert.ok(await page.$('.helpcard a[href="tel:119"]'), 'local ambulance number');
  // The local word, shown big, and back.
  await page.evaluate(() => (document.querySelector('#help-sick').open = true));
  await page.click('.help-word');
  assert.equal(await page.textContent('.say-huge'), '薬局');
  await page.click('.say-big .btn');
  assert.equal(await page.$('.modal-backdrop'), null);
  assert.deepEqual(page.errors, []);
});

test('plan in four steps: days, dates, then a booking order', async () => {
  const state = { trip: ['tokyo', 'kyoto'], days: { tokyo: 4, kyoto: 3 } };
  const page = await at('2027-03-01T10:00:00', state);
  await page.waitForSelector('.ps-card');
  assert.ok(await page.$('.ps-road li.done'), 'cities step done');
  assert.match(await page.textContent('.ps-panel'), /Tokyo/);
  await page.click('.ps-days [data-action="days"][data-id="tokyo"][data-dir="1"]');
  assert.match(await page.textContent('.ps-days li:first-child'), /5Most stay 5/);
  // Off what most stay, "Most stay 5" is one tap back to it.
  await page.click('.ps-days [data-action="days"][data-id="tokyo"][data-dir="-1"]');
  assert.match(await page.textContent('.ps-days li:first-child .ps-most'), /Most stay 5/);
  await page.click('.ps-days li:first-child .ps-most');
  assert.match(await page.textContent('.ps-days li:first-child'), /5Most stay 5/);
  // While the Days step is open its rows are the one place to change days: no second − / +
  // on each city card below. Once it is done, the city cards have theirs back.
  assert.equal(await page.locator('.tripcities .stepper').count(), 0);
  await page.click('[data-action="ps-ok"]');
  assert.ok(await page.$('#plan-date'), 'dates step next');
  assert.equal(await page.locator('.tripcities .stepper').count(), 2);
  // Twelve month tickets from this month: Tokyo and Kyoto at their best in April, storms in
  // August; one tap gives a Saturday in that month and the trip's last day.
  const months = await page.$$eval('.ps-mo', (b) => b.map((x) => x.getAttribute('aria-label')));
  assert.equal(months.length, 12);
  assert.match(months[0], /^Mar 2027/);
  assert.match(months[1], /^Apr 2027: best time/);
  assert.match(months[5], /^Aug 2027: .*storm season/);
  assert.match(months[10], /^Jan 2028/);
  assert.match(await page.textContent('.ps-mo-key'), /Storms/);
  await page.click('.ps-mo[data-id="2027-04"]');
  assert.equal(await page.inputValue('#plan-date'), '2027-04-03', 'first Saturday in April');
  assert.ok(await page.$('.ps-mo[data-id="2027-04"].on'));
  assert.match(await page.textContent('.ps-span'), /Sat,? 3 Apr → Sun,? 11 Apr\s*9 days/);
  await page.fill('#plan-date', '2027-07-10');
  assert.match(await page.textContent('.ps-span'), /Sat,? 10 Jul/);
  await page.click('.ps-panel [data-action="ps-step"][data-id="book"]');
  await page.waitForSelector('.ps-book');
  const book = await page.$$eval('.ps-book b', (b) => b.map((x) => x.textContent));
  assert.equal(book[0], 'Flights');
  assert.equal(book[1], 'Stays');
  await page.click('.ps-book input[data-checklist="rd-flights"]', { force: true });
  assert.ok(await page.isChecked('.ps-book input[data-checklist="rd-flights"]'));
  await page.reload();
  await page.waitForSelector('.ps-card');
  assert.ok(await page.isChecked('.ps-book input[data-checklist="rd-flights"]'), 'tick kept');
  assert.deepEqual(page.errors, []);
});

test('plan steps hide once the trip has begun', async () => {
  const page = await at('2027-07-11T10:00:00');
  assert.equal(await page.$('.ps-card'), null);
});

test('Today sorts its small lines by the hour, the rest folded in More for today', async () => {
  const am = await at('2027-07-11T08:00:00');
  await am.waitForSelector('.rd-today .rd-now');
  // Morning: the weather (heat and usual temperatures as one row) and the body clock lead.
  assert.equal(await am.locator('.rd-now .wx-today .pk-today').count(), 1);
  assert.equal(await am.locator('.rd-today .pk-today').count(), 1);
  assert.equal((await am.locator('.rd-now .jl-today').count()) <= 1, true);
  assert.equal(await am.locator('.rd-now .sf-today').count(), 0);
  assert.equal(await am.locator('.rd-more:not([open]) .sf-today').count(), 1);
  // The fold shows what is inside as icons, each once.
  const ic = await am.$$eval('.rd-more-ic .icon g', (l) => l.map((x) => x.getAttribute('mask')));
  assert.equal(new Set(ic).size, ic.length);
  const eve = await at('2027-07-11T20:30:00');
  await eve.waitForSelector('.rd-today .rd-now');
  // Evening: the night chip, the way back and the last ride; the weather waits.
  assert.equal((await eve.locator('.rd-now .sf-today .sf-home').count()) <= 1, true);
  assert.equal(await eve.locator('.rd-now .sf-today').count(), 1);
  assert.equal(await eve.locator('.rd-now .mv-today').count(), 1);
  assert.equal(await eve.locator('.rd-now .pk-today').count(), 0);
  assert.deepEqual([...am.errors, ...eve.errors], []);
  await am.close();
  await eve.close();
});

test('Today on the first day: Getting in opens until the evening', async () => {
  const day = await at('2027-07-10T15:00:00');
  assert.ok(await day.$eval('.rd-today .rd-arrive', (d) => d.open));
  // Getting in already tells the tap card and the taxis, so those lines wait in More.
  assert.equal(await day.locator('.rd-now .mv-today, .rd-now .fr-today').count(), 0);
  const late = await at('2027-07-10T21:00:00');
  assert.equal(await late.$eval('.rd-today .rd-arrive', (d) => d.open), false);
  assert.deepEqual([...day.errors, ...late.errors], []);
  await day.close();
  await late.close();
});

test('Today on a 320 px phone: fares keep clear of times, help tiles in even rows', async () => {
  const small = { width: 320, height: 568 };
  const day = await at('2027-07-10T10:00:00', STATE, small);
  await day.waitForSelector('.rd-today .rd-arrive .ar-way');
  // Long times and fare ranges ("35 min–1 h 15", "¥1,300–1,400") never sit on top of each other.
  const hits = await day.$$eval(
    '.rd-today .ar-way',
    (ls) =>
      ls.filter((li) => {
        const t = li.querySelector('.ar-time').getBoundingClientRect(),
          c = li.querySelector('.ar-cost').getBoundingClientRect(),
          l = li.getBoundingClientRect();
        const meet =
          t.right > c.left + 1 && t.left < c.right && t.bottom > c.top + 1 && t.top < c.bottom;
        return meet || c.right > l.right + 1;
      }).length,
  );
  assert.equal(hits, 0);
  // A travel day has four help tiles: two rows of two, never three and a lone one.
  const move = await at('2027-07-13T10:00:00', STATE, small);
  await move.waitForSelector('.rd-tools');
  const tops = await move.$$eval('.rd-tools > *', (l) =>
    l.map((x) => Math.round(x.getBoundingClientRect().top)),
  );
  if (tops.length === 4) assert.equal(new Set(tops).size, 2);
  assert.deepEqual([...day.errors, ...move.errors], []);
  await day.close();
  await move.close();
});

test('Ready to go shows only what is worth doing now; the rest waits in Later and Done', async () => {
  // 15 days out: passport, flights, stays, bookings are due; pack, airport, offline are not.
  const page = await at(
    '2027-06-25T10:00:00',
    { ...STATE, checklist: ['rd-flights'] },
    {
      width: 360,
      height: 740,
    },
  );
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  const out = await page.$$eval('#rd-rows > .rd-row h4', (h) => h.map((x) => x.textContent));
  assert.ok(out.includes('Passport') && out.includes('Places to sleep'));
  assert.ok(!out.includes('Pack') && !out.includes('Airport steps') && !out.includes('Flights'));
  const later = page.locator('details.rd-fold[data-keep="rd-later"]');
  assert.match(await later.locator(':scope > summary').textContent(), /Later · \d+/);
  assert.equal(
    await later.locator(':scope > summary .rd-more-ic .icon').count(),
    await later.locator('.rd-row').count(),
  );
  assert.ok(await later.locator('[data-keep="rd-pack"]').count());
  assert.equal(await later.evaluate((d) => d.open), false);
  assert.ok(
    await page.locator('.rd-fold[data-keep="rd-done"] [data-checklist="rd-flights"]').count(),
  );
  // No "Now" pill on rows that are simply due: being out of the fold says it.
  assert.equal(await page.locator('#rd-rows > .rd-row:not(.warn) .rd-soon').count(), 0);
  // A row opened from elsewhere opens its fold, so it never opens out of sight.
  await page.evaluate(() => (document.querySelector('[data-keep="rd-pack"]').open = true));
  await page.waitForFunction(() => document.querySelector('[data-keep="rd-later"]').open);
  // The card stays short on a phone.
  await page.evaluate(() => (document.querySelector('[data-keep="rd-later"]').open = false));
  const h = await page.evaluate(() => document.querySelector('.rd-ready').offsetHeight);
  assert.ok(h < 800, `Ready to go is ${h}px tall`);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Ready to go three days out: almost everything is due, so nothing is folded away', async () => {
  const page = await at('2027-07-07T10:00:00');
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  // Only rows not due yet go in Later; a fold of one or two is not worth it.
  const later = await page.locator('.rd-fold[data-keep="rd-later"] .rd-row').count();
  assert.ok(later === 0 || later >= 3);
  assert.ok(await page.locator('#rd-rows > .rd-row [data-checklist="rd-pack"]').count());
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('when to book: real dates, ticket opening days, what can wait', async () => {
  const state = {
    trip: ['amsterdam', 'paris', 'rome'],
    days: { amsterdam: 3, paris: 3, rome: 3 },
    startDate: '2027-05-04',
    checklist: ['pl-days'],
  };
  const page = await at('2027-03-01T10:00:00', state);
  await page.waitForSelector('.ps-book');
  const when = await page.$$eval('.ps-book .ps-what small', (s) => s.map((x) => x.textContent));
  assert.equal(when[0], 'Now is a good time', 'flights: 64 days out is past the 75-day mark');
  assert.equal(when[1], 'By 20 Mar', 'stays: 45 days before');
  // Anne Frank House: the Tuesday that sells its week, 10 am there (9 am on a UTC phone).
  const open = await page.textContent('.bw-open');
  assert.match(open, /Anne Frank House.*Opens 23 Mar at 9 am \(10 am in Amsterdam\)/);
  assert.match(open, /Colosseum and Roman Forum.*Opens 12 Apr/);
  assert.match(await page.textContent('.bw-free'), /\d+ of \d+ places: just turn up/);
  assert.equal(await page.locator('.bw-fold').count(), 2);
  assert.deepEqual(page.errors, []);
});

test('when to book: Japan trains follow each line sale day, busy summer books sooner', async () => {
  const state = {
    trip: ['tokyo', 'kyoto'],
    days: { tokyo: 4, kyoto: 3 },
    startDate: '2027-07-10',
    checklist: ['pl-days'],
  };
  const page = await at('2027-03-01T10:00:00', state);
  await page.waitForSelector('.ps-book');
  const when = await page.$$eval('.ps-book .ps-what small', (s) => s.map((x) => x.textContent));
  assert.equal(when[0], 'By 1 Apr · busy season');
  assert.equal(when.at(-1), 'Open to book now', 'Tokyo to Kyoto: Smart EX sells a year ahead');
  assert.match(await page.textContent('.bw-calm'), /Japan trains/);
  assert.deepEqual(page.errors, []);
});

test('when to book: release hours in the phone time, far dates keep their year', async () => {
  // From Toronto, the Ghibli Museum's 10 am Japan release is 9 pm the evening before.
  const japan = {
    trip: ['tokyo', 'kyoto'],
    days: { tokyo: 8, kyoto: 3 },
    startDate: '2027-07-10',
    checklist: ['pl-days'],
  };
  let page = await at('2027-03-01T15:00:00Z', japan, undefined, 'America/Toronto');
  await page.waitForSelector('.bw-open');
  assert.match(
    await page.textContent('.bw-open'),
    /Ghibli Museum.*Opens 9 Jun at 9 pm \(10 am in Japan\)/,
  );
  await page.close();
  // A Monday at the Anne Frank House is sold by the Tuesday before its week, not a week sooner.
  const ams = {
    trip: ['amsterdam'],
    days: { amsterdam: 3 },
    startDate: '2027-05-03', // its first day, a Monday
    checklist: ['pl-days'],
  };
  page = await at('2027-03-01T10:00:00Z', ams);
  await page.waitForSelector('.bw-open');
  assert.match(await page.textContent('.bw-open'), /Opens 23 Mar/);
  await page.close();
  // A trip more than a year off: "By 14 Jan 2028", not a January that reads as next month.
  const far = {
    trip: ['tokyo', 'rome'],
    days: { tokyo: 4, rome: 3 },
    startDate: '2028-03-29',
    checklist: ['pl-days'],
  };
  page = await at('2026-12-10T15:00:00Z', far, undefined, 'America/Toronto');
  await page.waitForSelector('.ps-book');
  const when = await page.$$eval('.ps-book .ps-what small', (s) => s.map((x) => x.textContent));
  assert.equal(when[0], 'By 14 Jan 2028');
  assert.deepEqual(page.errors, []);
  await page.close();
  // Kyoto to Osaka has no seats to book.
  const kansai = {
    trip: ['kyoto', 'osaka'],
    days: { kyoto: 3, osaka: 3 },
    startDate: '2027-04-01',
    checklist: ['pl-days'],
  };
  page = await at('2027-01-10T10:00:00Z', kansai);
  await page.waitForSelector('.ps-book');
  assert.match(await page.textContent('.ps-book'), /No seats to book/);
  await page.close();
});

test('before the trip: Log and Story say when they open and lead back to the plan', async () => {
  const page = await at('2027-03-01T10:00:00');
  await go(page, '#/log');
  await page.waitForSelector('.tl-soon');
  assert.match(await page.textContent('.tl-soon .lg-kicker'), /Opens Sat 10 Jul/);
  assert.match(await page.textContent('.tl-soon h2'), /4 months to go/);
  assert.equal(await page.locator('.lg-clock').count(), 0, 'no clock in a city you are not in');
  assert.ok(await page.locator('.tl-early').count(), 'logging anyway is one tap away');
  assert.ok(await page.locator('.tl-early:not([open])').count(), 'folded');
  assert.equal(
    await page.$eval('.tl-early > summary', (s) => getComputedStyle(s).display),
    'list-item',
    'the fold keeps its triangle, so it reads as something to open',
  );
  // The map shows the road ahead: the trip's cities, named, not an empty close-up.
  assert.ok((await page.$eval('#tl-map', (m) => m.offsetHeight)) > 150, 'the log map has a size');
  // Seen from this far, Tokyo and Kyoto are too close to tell apart and share a stone.
  await page.waitForFunction(() => document.querySelectorAll('.trip-pin').length === 2);
  assert.deepEqual(
    await page.$$eval('.trip-pin', (t) => t.map((x) => [...x.children].map((y) => y.textContent))),
    [
      ['1–2', 'Tokyo +1'],
      ['3', 'Paris'],
    ],
  );
  assert.ok(await page.locator('.lg-head > p.muted[hidden]').count(), 'no "Tap I\'m here" yet');
  await go(page, '#/story/my-trip-next');
  await page.waitForSelector('.empty h1');
  assert.match(await page.textContent('.empty h1'), /Your story starts Sat 10 Jul/);
  assert.equal(await page.getAttribute('.empty .btn', 'href'), '#/trip');
  // On the trip, the log is the usual one.
  const on = await at('2027-07-11T10:00:00');
  await go(on, '#/log');
  await on.waitForSelector('.lg-here, .lg-card');
  assert.equal(await on.locator('.tl-soon').count(), 0);
  assert.deepEqual(page.errors, []);
});

test('before the trip: Saved offers the trip’s own places, the trip bar says its cities and days', async () => {
  const page = await at('2027-03-01T10:00:00');
  // The bar counts days the way the trip's cover does (travel days between cities included).
  const days = (await page.textContent('.tripcover')).match(/(\d+) days/)[1];
  await go(page, '#/saved');
  await page.waitForSelector('.savedpage .rowhead h2');
  assert.equal(await page.textContent('.savedpage .rowhead h2'), 'For Tokyo, Kyoto and Paris');
  assert.equal(await page.locator('.savedpage .placecard').count(), 4);
  const names = await page.$$eval('.savedpage .placecard h3', (h) => h.map((x) => x.textContent));
  assert.ok(names.includes('Tokyo Skytree'), names.join());
  assert.ok(!names.includes('Gyeongbokgung Palace'), 'no sights from countries off the trip');
  assert.equal(await page.textContent('#minicart strong'), 'Tokyo, Kyoto and Paris');
  assert.match(await page.textContent('#minicart small'), new RegExp(`^${days} days · about`));
  assert.deepEqual(page.errors, []);
});

test('trip cost says when flights are not in the total yet', async () => {
  const page = await at('2027-03-01T10:00:00');
  await page.click('.triptabs [data-id="cost"]');
  await page.waitForSelector('.tripcost');
  assert.match(await page.textContent('.tripcost'), /Flights not in yet/);
  assert.match(await page.textContent('.receipt .rc-note'), /Not included: flights there and back/);
  assert.match(await page.textContent('.receipt'), /Add flights from your city/);
  // The other end of the range is named, not a bare "range $a–$b".
  assert.match(await page.textContent('.receipt .rc-sub'), /^Comfortable: about \$[\d,]+$/);
  const home = await at('2027-03-01T10:00:00', { ...STATE, budget: { origin: 'toronto' } });
  await home.click('.triptabs [data-id="cost"]');
  await home.waitForSelector('.tripcost');
  assert.doesNotMatch(await home.textContent('.tripcost'), /Flights not in yet/);
  assert.doesNotMatch(await home.textContent('.receipt .rc-note'), /flights/);
  assert.deepEqual(page.errors, []);
});

test('before there are dates, a row can still be ticked', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: { trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 2 } },
  });
  await openReady(page);
  const row = await page.evaluate(() => {
    const tick =
      document.querySelector('.rd-ready .rd-idle') &&
      document.querySelector('.rd-tick input:not(:checked)');
    tick.click();
    return tick.closest('.rd-row').classList.contains('done');
  });
  assert.equal(row, true);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
