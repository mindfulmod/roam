// Browser checks for Flight late, bag lost (src/delay.js): the rules worked out from where a flight
// leaves and lands, from the Airport sheet and from the "If something goes wrong" card, the bag
// tab's deadlines and limit, and the pack list's carry-on rows. Run `npm run build` first.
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

const HOME = { budget: { origin: 'toronto', currency: 'CAD' } };
const TRIP = {
  ...HOME,
  trip: ['tokyo', 'kyoto', 'osaka', 'paris'],
  days: { tokyo: 3, kyoto: 2, osaka: 2, paris: 2 },
  startDate: '2027-07-10',
};
async function ready(page) {
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.waitForFunction(() => tapDone);
  return page;
}
const sheet = (page) => page.textContent('.dl-sheet');

test('Airport sheet: Toronto to Tokyo is under Canada rules, and Back returns', async () => {
  const page = await ready(await openApp(browser, origin, { state: TRIP, hash: '#/trip' }));
  await page.evaluate(() => flOpen('out', 'tokyo', '', '2027-07-10'));
  await page.click('[data-keep="fl-late"] > summary');
  await page.click('[data-keep="fl-late"] [data-action="dl-open"]');
  await page.waitForSelector('.dl-sheet');
  const text = await sheet(page);
  assert.match(text, /Toronto → Tokyo/);
  assert.match(text, /Canada rules/);
  assert.match(text, /Up to \$1,000 CAD/);
  assert.match(text, /within a year/);
  assert.doesNotMatch(text, /EU rules|UK rules|US rules/);
  await page.click('[data-action="dl-back"]');
  await page.waitForSelector('.fl-sheet [data-keep="fl-late"]');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Landing: bag not there points to the bag rules with deadlines and the limit', async () => {
  const page = await ready(await openApp(browser, origin, { state: TRIP, hash: '#/trip' }));
  await page.evaluate(() => flOpen('in', 'tokyo', '', '2027-07-10'));
  await page.click('[data-keep="fl-lost"] > summary');
  assert.match(await page.textContent('[data-keep="fl-lost"]'), /Write within 21 days/);
  await page.click('[data-keep="fl-lost"] [data-action="dl-open"]');
  await page.waitForSelector('.dl-sheet');
  const text = await sheet(page);
  assert.match(text, /Get a file number/);
  assert.match(text, /Broken: 7 days/);
  assert.match(text, /Up to about \$2,780 CAD/);
  assert.match(text, /Bag fees back if lost or broken/);
  assert.ok(
    await page.evaluate(() => document.querySelector('.dl-sheet').scrollWidth <= innerWidth),
  );
  await page.close();
});

test('help card: Paris home to Toronto shows EU (long flight, €600) and Canada, one claim', async () => {
  const page = await ready(
    await openApp(browser, origin, { state: HOME, hash: '#/city/paris?tab=arrival&card=all' }),
  );
  await page.waitForSelector('.helpcard #help-late');
  await page.evaluate(() => (document.querySelector('#help-late').open = true));
  await page.click('#help-late [data-tab="flight"]');
  await page.waitForSelector('.dl-sheet');
  const text = await sheet(page);
  assert.match(text, /Paris → Toronto/);
  assert.match(text, /EU rules/);
  assert.match(text, /€600/);
  assert.match(text, /4 h late/);
  assert.match(text, /Canada rules/);
  assert.match(text, /not both/);
  // Tabs switch in place.
  await page.click('[data-action="dl-tab"][data-id="bag"]');
  assert.match(await sheet(page), /Before you leave the hall/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('rules by route: UK short hop, US refunds, a flight inside Japan', async () => {
  const page = await ready(await openApp(browser, origin, { state: HOME, hash: '#/' }));
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => dlOpen('flight', 'london', 'paris'));
  let text = await sheet(page);
  assert.match(text, /UK rules/);
  assert.match(text, /£220/);
  assert.match(text, /EU rules/);
  assert.match(text, /On a European airline/);
  assert.doesNotMatch(text, /Canada rules/);
  await page.evaluate(() => dlOpen('flight', 'new-york', 'london'));
  text = await sheet(page);
  assert.match(text, /US rules/);
  assert.match(text, /Cash back if you don’t fly/);
  assert.match(text, /On a UK or EU airline/);
  await page.evaluate(() => dlOpen('flight', 'tokyo', 'osaka'));
  text = await sheet(page);
  assert.match(text, /No set rules here/);
  await page.click('[data-action="dl-tab"][data-id="bag"]');
  assert.match(await sheet(page), /Inside one country/);
  assert.doesNotMatch(await sheet(page), /Up to about/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('rules by route: inside the EU, US at home and abroad, who pays only once', async () => {
  const page = await ready(await openApp(browser, origin, { state: HOME, hash: '#/' }));
  // Dublin to Paphos is over 3,500 km but stays inside the EU: 3 h care and €400, never €600.
  await page.evaluate(() => dlOpen('flight', 'dublin', 'paphos'));
  let text = await sheet(page);
  assert.match(text, /€400/);
  assert.match(text, /3 h late\s*Food/);
  assert.doesNotMatch(text, /€600|On a European airline/);
  // EU money hangs on the airline's doing (its own staff striking still pays).
  assert.match(text, /if the airline caused it/);
  assert.doesNotMatch(text, /strikes/);
  // US law pays no cash, so London to New York needs no "not both" line; abroad is 6 h.
  await page.evaluate(() => dlOpen('flight', 'london', 'new-york'));
  text = await sheet(page);
  assert.match(text, /£520/);
  assert.match(text, /6 h late/);
  assert.doesNotMatch(text, /not both/);
  // Inside the US: 3 h.
  await page.evaluate(() => dlOpen('flight', 'honolulu', 'san-juan'));
  text = await sheet(page);
  assert.match(text, /US rules/);
  assert.match(text, /3 h late\s*Cash back/);
  assert.doesNotMatch(text, /6 h late/);
  // Canada care is not owed for weather.
  await page.evaluate(() => dlOpen('flight', 'toronto', 'new-york'));
  text = await sheet(page);
  assert.match(text, /Food, drink, wifi\. Not for weather/);
  assert.doesNotMatch(text, /not both/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('pack list: hand bag and bag photo rows for a trip abroad', async () => {
  const page = await ready(await openApp(browser, origin, { state: TRIP, hash: '#/trip' }));
  await page.waitForFunction(() => typeof pkList === 'function');
  const ids = await page.evaluate(() => pkList().groups.flatMap(([, r]) => r.map((x) => x.id)));
  assert.ok(ids.includes('carryon'));
  assert.ok(ids.includes('bagphoto'));
  await page.close();
});
