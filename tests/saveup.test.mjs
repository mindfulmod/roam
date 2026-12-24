// Browser checks for saving up (src/saveup.js): a small amount at a time on the Cost tab, flights
// first, one tap to add and to undo, a slider when there are no dates, and a pot nobody else sees.
// Run `npm run build` first.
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

const TRIP = {
  budget: { origin: 'toronto', currency: 'CAD' },
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
  people: 4,
};
async function cost(state, clock = '2026-12-24T10:00:00', viewport) {
  const page = await openApp(browser, origin, { state, hash: '#/trip', viewport });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  await page.click('.triptabs [data-id="cost"]');
  await page.waitForSelector('.triptab .receipt');
  return page;
}
const big = (page) => page.textContent('.su-big');
const amount = (s) => Number(s.match(/\$([\d,]+)/)[1].replace(/,/g, ''));

test('an amount a month that pays for flights in time and the rest by the first day', async () => {
  // Flights are most of a short trip, so they set the pace until they are booked.
  const page = await cost({ ...TRIP, trip: ['tokyo'], days: { tokyo: 4 } });
  assert.match(await big(page), /^CA\$[\d,]+ a monthuntil 1 Apr for flights, then CA\$[\d,]+$/);
  assert.match(await page.textContent('.su-of'), /^CA\$0 of about CA\$[\d,]+, your share$/);
  const p = await page.evaluate(() => {
    const x = suPlan(),
      n = (day) => 1 + Math.floor(tpDays(tlToday(), day) / 30.44);
    return {
      flights: x.now * n(x.until) - x.part.travel,
      all: x.now * n(x.until) + x.then * (n(S.startDate) - n(x.until)) - x.goal,
      share: x.goal - tripCost().est / 4,
      parts: Object.values(x.part).reduce((a, b) => a + b, 0) - x.goal,
    };
  });
  for (const [k, v] of Object.entries(p)) assert.ok(Math.abs(v) < 0.01, `${k} adds up: ${v}`);
  assert.match(await page.textContent('.su-when'), /Flights\s*By 1 Apr · busy season/);
  assert.match(await page.textContent('.su-fine'), /rough estimate/i);
  assert.deepEqual(page.errors, []);
});

test('one tap puts it aside, the next amount stays the same, and Undo takes it back', async () => {
  const page = await cost(TRIP);
  const first = await big(page);
  await page.click('[data-action="su-add"]');
  await page.waitForFunction(() => S.saveup.have > 0);
  const have = await page.evaluate(() => S.saveup.have);
  assert.equal(have, amount(first));
  assert.ok(Math.abs(amount(await big(page)) - amount(first)) <= 20, 'no jump after a payment');
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  assert.equal(await page.evaluate(() => S.saveup.have), have, 'kept');
  await page.click('.tc-total');
  await page.click('[data-action="su-add"]');
  await page.click('.toast button');
  assert.equal(await page.evaluate(() => S.saveup.have), have);
  assert.deepEqual(page.errors, []);
});

test('months without a payment are only shared out again', async () => {
  const saveup = { have: 500, cur: 'CAD', by: 'month', last: '2026-12-24' };
  const page = await cost({ ...TRIP, saveup }, '2027-03-05T10:00:00');
  assert.match(await big(page), /a month/);
  assert.doesNotMatch(await page.textContent('.su-card'), /miss|behind|late|overdue|streak/i);
  assert.deepEqual(page.errors, []);
});

test('booked flights count as paid; enough says so; nothing once the trip starts', async () => {
  let page = await cost({ ...TRIP, checklist: ['rd-flights'] });
  assert.match(await page.textContent('.su-when .done'), /Flights\s*Booked/);
  assert.match(await big(page), /until you go, 10 Jul$/);
  assert.doesNotMatch(await page.textContent('.su-card'), /Go in /, 'dates stay once booked');
  page = await cost({ ...TRIP, saveup: { have: 90000, cur: 'CAD' } });
  assert.match(await big(page), /You have enough/);
  page = await cost(TRIP, '2027-07-12T10:00:00');
  assert.equal(Boolean(await page.$('.su-card')), false);
});

test('your own total, everyone or just you, another currency', async () => {
  const page = await cost(TRIP);
  await page.click('[data-action="su-edit"]');
  await page.fill('#su-have', '300');
  await page.fill('#su-goal', '3000');
  await page.click('.su-form [type="submit"]');
  await page.waitForFunction(() => S.saveup.goal === 3000);
  assert.match(await page.textContent('.su-of'), /^CA\$300 of about CA\$3,000/);
  await page.evaluate(() => {
    B().currency = 'EUR';
    budgetChanged();
  });
  assert.match(await page.textContent('.su-of'), /^€\d+ of about €[\d,]+/);
  await page.click('[data-action="su-edit"]');
  await page.fill('#su-goal', '');
  await page.click('.su-who label:last-child');
  await page.click('.su-form [type="submit"]');
  await page.waitForFunction(() => S.saveup.all);
  assert.match(await page.textContent('.su-of'), /for all 4$/);
  assert.deepEqual(page.errors, []);
});

test('lighter ideas are real savings, and can be undone', async () => {
  const page = await cost({ ...TRIP, budget: { ...TRIP.budget, style: 'comfort' } });
  await page.click('.su-ideas summary');
  const ideas = await page.$$eval('.su-ideas li', (l) => l.map((x) => x.textContent));
  assert.ok(ideas.length >= 2, ideas.join(' | '));
  const est = () => page.evaluate(() => tripCost().est);
  const was = await est();
  for (const a of await page.$$eval('.su-ideas button', (l) => l.map((x) => x.dataset.action))) {
    await page.evaluate((x) => document.querySelector(`.su-ideas [data-action="${x}"]`).click(), a);
    assert.ok((await est()) < was, a);
    await page.click('.toast button');
    assert.equal(await est(), was, `${a} undone`);
  }
  assert.deepEqual(page.errors, []);
});

test('no dates: pick what feels easy, see when you could go', async () => {
  const page = await cost({ ...TRIP, startDate: '' });
  assert.match(await big(page), /a month\s*You could go in [A-Z][a-z]+ 20\d\d/);
  const when = async () => Date.parse('1 ' + (await big(page)).match(/in (\w+ \d+)/)[1]);
  const slide = (k) =>
    page.$eval(
      '#su-range',
      (r, k) => {
        r.value = r[k];
        r.dispatchEvent(new Event('input', { bubbles: true }));
      },
      k,
    );
  const mid = await when();
  await slide('max');
  assert.ok((await when()) < mid, 'more a month, sooner');
  await page.click('[data-action="su-month"]');
  assert.match(await page.evaluate(() => S.startDate), /^\d{4}-\d\d-\d\d$/);
  assert.match(await big(page), /a month/);
  assert.deepEqual(page.errors, []);
});

test('private: not in the link, and on a trip with friends only your share', async () => {
  const saveup = { have: 1237, cur: 'CAD', all: true };
  const page = await cost({ ...TRIP, saveup, with: '11111111-1111-4111-8111-111111111111' });
  assert.match(await page.textContent('.su-of'), /your share$/);
  const seen = await page.evaluate(() => ({
    link: JSON.stringify(tripPayload()),
    route: JSON.stringify(plRouteOfPhone()),
    ideas: document.querySelector('.su-ideas')?.textContent || '',
  }));
  assert.doesNotMatch(seen.link + seen.route, /1237|saveup/);
  assert.match(seen.ideas, /Ask the group/);
  await page.click('[data-action="trip-tab"][data-id="share"]');
  await page.waitForSelector('.sharepanel');
  assert.equal(Boolean(await page.$('.su-card')), false);
});

test('money left from a past trip is asked about, never dropped', async () => {
  const saveup = { have: 900, cur: 'CAD', end: '2026-08-01', last: '2026-07-01' };
  const page = await cost({ ...TRIP, saveup });
  assert.match(await page.textContent('.su-old'), /CA\$900 is here from your last trip/);
  await page.click('[data-action="su-keep"]');
  assert.match(await page.textContent('.su-of'), /^CA\$900 of/);
});

test('each plan keeps its own savings while another is open', async () => {
  const page = await cost({ ...TRIP, saveup: { have: 700, cur: 'CAD' } });
  const pots = await page.evaluate(() => {
    asStart({ trip: ['montreal'], days: { montreal: 3 }, startDate: '2027-02-13' }, 'Montreal.');
    const weekend = S.saveup.have,
      land = suCardHtml();
    asTake(S.aside[0].id);
    return { weekend, big: S.saveup.have, land };
  });
  assert.deepEqual([pots.weekend, pots.big], [0, 700]);
  assert.doesNotMatch(pots.land, /undefined|NaN/);
  assert.deepEqual(page.errors, []);
});

test('fits a small phone; the city page and the Book step say it too', async () => {
  const page = await cost(TRIP, undefined, { width: 320, height: 568 });
  await page.click('.su-ideas summary').catch(() => {});
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('[data-action="trip-tab"][data-id="plan"]');
  await page.click('[data-action="ps-step"][data-id="book"]');
  await page.click('[data-action="su-open"]');
  await page.waitForSelector('.su-card');
  await page.evaluate(() => (location.hash = '#/city/kyoto'));
  await page.waitForSelector('.su-city');
  assert.match(await page.textContent('.su-city'), /About CA\$\d+ a month for a year, each/);
  assert.deepEqual(page.errors, []);
});
