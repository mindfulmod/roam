// Browser checks for the Ready to go / Today card on the trip's Route tab (src/ready.js): the
// list made from the trip's countries and places, ticks that stick, the Today card with its
// call buttons and stay, and nothing once the trip is over. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';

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
async function at(clock, state = STATE) {
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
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
  assert.match(await page.textContent('.rd-arrive'), /Getting in/);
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
  assert.match(await page.textContent('.ps-days li:first-child'), /5\+Suits most/);
  await page.click('[data-action="ps-ok"]');
  assert.ok(await page.$('#plan-date'), 'dates step next');
  await page.fill('#plan-date', '2027-07-10');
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
