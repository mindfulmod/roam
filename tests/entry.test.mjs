// Browser checks for At the border (src/entry.js, data/entry.json): the card on the Practical tab
// (visa, stay, passport, the online arrival form, things to leave at home), Ready to go's Passport
// date, Visa and Arrival form rows, and a home outside Canada. Run `npm run build` first.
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
  trip: ['bangkok', 'hanoi', 'singapore'],
  days: { bangkok: 3, hanoi: 3, singapore: 2 },
  startDate: '2027-02-10',
  budget: { origin: 'toronto' },
};
const ready = async (page) => {
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
};
const row = (page, id) => page.textContent(`.rd-row:has(input[data-checklist="rd-${id}"])`);

test('city page: Singapore card with the arrival form and gum left at home', async () => {
  const page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto' } },
    hash: '#/city/singapore?tab=arrival&card=all',
  });
  await page.waitForSelector('.entrycard');
  const text = await page.textContent('.entrycard');
  assert.match(text, /No visa/);
  assert.match(text, /90 days/);
  assert.match(text, /6 months when you land/);
  assert.match(text, /SG Arrival Card/);
  assert.match(text, /Chewing gum/);
  assert.match(text, /For Canadian passports/);
  assert.equal(
    await page.getAttribute('.en-form a', 'href'),
    'https://eservices.ica.gov.sg/sgarrivalcard/',
  );
  // Its tile is one of the shown ones; Getting in waits in the list until Singapore is on a trip.
  assert.ok(Boolean(await page.$('.pr-main:has(#pr-entry) ~ .pr-more #pr-arrive')));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('city page: a permit links its official site; Paris says ETIAS is not open yet', async () => {
  const page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto' } },
    hash: '#/city/london?tab=arrival&card=all',
  });
  await page.waitForSelector('.entrycard');
  assert.match(await page.textContent('.en-need'), /ETA/);
  assert.equal(await page.getAttribute('.entrycard .en-go', 'href'), 'https://www.gov.uk/eta');
  await page.goto(origin + '/#/city/paris?tab=arrival&card=all');
  await page.waitForSelector('.entrycard .en-note');
  assert.match(await page.textContent('.entrycard'), /ETIAS.*not before 2027/s);
  assert.match(await page.textContent('.entrycard'), /3 months after you leave/);
  // Home country: no border card.
  await page.goto(origin + '/#/city/toronto?tab=arrival&card=all');
  await page.waitForSelector('.citypage, .city-page, #city', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  assert.equal(Boolean(await page.$('.entrycard')), false);
  assert.deepEqual(page.errors, []);
});

test('Ready to go: passport date, visa for Vietnam, two arrival forms', async () => {
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await page.reload();
  await ready(page);
  // Vietnam: 6 months after leaving; the trip leaves Vietnam around 16 Feb 2027 -> Aug 2027.
  assert.match(await row(page, 'passport'), /Valid to \d+ Aug 2027 or later/);
  assert.match(await row(page, 'permit'), /e-visa for Vietnam/i);
  assert.match(await row(page, 'permit'), /evisa\.gov\.vn|Official site/);
  assert.match(await row(page, 'forms'), /Digital Arrival Card/);
  assert.match(await row(page, 'forms'), /SG Arrival Card/);
  assert.match(await row(page, 'permit'), /Chewing gum/);

  // A passport that runs out too soon: the row says renew; a later one ticks it.
  const was = Number(await page.textContent('.rd-ring b'));
  await page.evaluate(() => (document.querySelector('[data-keep="rd-passport"]').open = true));
  await page.fill('#en-pass-end', '2027-04-01');
  await page.dispatchEvent('#en-pass-end', 'change');
  await ready(page);
  assert.match(await row(page, 'passport'), /Renew it/);
  await page.evaluate(() => (document.querySelector('[data-keep="rd-passport"]').open = true));
  await page.fill('#en-pass-end', '2030-04-01');
  await page.dispatchEvent('#en-pass-end', 'change');
  await ready(page);
  assert.ok(await page.isChecked('input[data-checklist="rd-passport"]'));
  assert.equal(Number(await page.textContent('.rd-ring b')), was + 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('tr-passport-v1')), '2030-04-01');
  assert.deepEqual(page.errors, []);
});

test('Ready to go: a stay longer than allowed is flagged', async () => {
  const page = await openApp(browser, origin, {
    state: { ...TRIP, trip: ['bangkok', 'chiang-mai'], days: { bangkok: 20, 'chiang-mai': 14 } },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await page.reload();
  await ready(page);
  assert.match(await row(page, 'permit'), /\d+ days planned, 30 allowed/);
  assert.ok(Boolean(await page.$('.rd-row.warn')));
  assert.deepEqual(page.errors, []);
});

test('home outside Canada: visa rules point to your own government', async () => {
  const page = await openApp(browser, origin, {
    state: { ...TRIP, budget: { origin: 'london' } },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await page.reload();
  await ready(page);
  assert.match(await row(page, 'permit'), /Check for your passport/);
  assert.match(await row(page, 'forms'), /SG Arrival Card/);
  await page.goto(origin + '/#/city/hanoi?tab=arrival&card=all');
  await page.waitForSelector('.entrycard');
  const text = await page.textContent('.entrycard');
  assert.match(text, /Check for your passport/);
  assert.doesNotMatch(text, /For Canadian passports/);
  assert.equal(
    await page.getAttribute('.entrycard .en-form a', 'href'),
    'https://www.gov.uk/foreign-travel-advice',
  );
  assert.deepEqual(page.errors, []);
});

test('Ready to go: Schengen days add up across countries; one line for countries alike', async () => {
  const page = await openApp(browser, origin, {
    state: {
      ...TRIP,
      trip: ['paris', 'rome', 'florence', 'barcelona', 'reykjavik'],
      days: { paris: 21, rome: 21, florence: 21, barcelona: 21, reykjavik: 10 },
      startDate: '2027-08-31',
    },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await page.reload();
  await ready(page);
  const visa = await row(page, 'permit');
  // Every country alone is under 90 days; together they are not.
  assert.match(visa, /Schengen countries: \d+ days planned, 90 allowed in all of them together/);
  assert.match(visa, /Too many days in Schengen countries/);
  assert.match(visa, /France, Italy, Spain, Iceland/);
  assert.match(await row(page, 'passport'), /France, Italy, Spain, Iceland/);
  // 31 Aug plus 6 months lands on 29 Feb (a leap year), not 2 Mar.
  assert.equal(
    await page.evaluate(() => enIso(enAddMonths(new Date('2027-08-31T12:00:00Z'), 6))),
    '2028-02-29',
  );
  assert.deepEqual(page.errors, []);
});

test('home outside Canada: a trip into Canada still gets a card', async () => {
  const page = await openApp(browser, origin, {
    state: { budget: { origin: 'london' } },
    hash: '#/city/toronto?tab=arrival&card=all',
  });
  await page.waitForSelector('.entrycard');
  assert.match(await page.textContent('.entrycard'), /Getting into Canada/);
  assert.match(await page.textContent('.entrycard'), /Check for your passport/);
  await page.goto(origin + '/#/city/toronto?tab=arrival&card=all');
  await page.evaluate(() => {
    S.budget.origin = 'toronto';
    route();
  });
  await page.waitForTimeout(300);
  assert.ok(!(await page.$('.entrycard')));
  assert.deepEqual(page.errors, []);
});

test('Ready to go: a yellow fever card only where the route asks for one', async () => {
  const page = await openApp(browser, origin, {
    state: { ...TRIP, trip: ['lima', 'san-jose-cr'], days: { lima: 3, 'san-jose-cr': 3 } },
    hash: '#/trip',
  });
  await ready(page);
  assert.match(await row(page, 'yfcard'), /Needed for Costa Rica/);
  assert.match(await row(page, 'yfcard'), /coming from Peru/);
  await page.goto(origin + '/#/city/san-jose-cr?tab=arrival&card=all');
  await page.waitForSelector('.entrycard');
  assert.match(await page.textContent('.entrycard'), /Yellow fever card needed, coming from Peru/);
  assert.deepEqual(page.errors, []);
  // The other way round, nothing to carry.
  const back = await openApp(browser, origin, {
    state: { ...TRIP, trip: ['san-jose-cr', 'lima'], days: { lima: 3, 'san-jose-cr': 3 } },
    hash: '#/trip',
  });
  await ready(back);
  assert.equal(await back.$('input[data-checklist="rd-yfcard"]'), null);
  assert.deepEqual(back.errors, []);
});

test('Uganda: the quarantine back in Canada shows until the rule ends', async () => {
  const state = { ...TRIP, trip: ['kampala'], days: { kampala: 5 }, startDate: '2027-02-01' };
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await page.reload();
  await ready(page);
  assert.match(await row(page, 'back'), /21 days of quarantine in Canada/);
  assert.match(await row(page, 'yfcard'), /Needed for Uganda/);
  await page.goto(origin + '/#/city/kampala?tab=arrival&card=all');
  await page.waitForSelector('.entrycard .en-warn');
  assert.match(await page.textContent('.entrycard .en-warn'), /until 25 Feb 2027/);
  // Home after the last day of the rule: no row.
  const later = await openApp(browser, origin, {
    state: { ...state, startDate: '2027-04-01' },
    hash: '#/trip',
  });
  await later.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await later.reload();
  await ready(later);
  assert.equal(await later.$('input[data-checklist="rd-back"]'), null);
  assert.deepEqual([...page.errors, ...later.errors], []);
});
