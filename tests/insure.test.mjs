// Checks for Travel insurance (src/insure.js): the place and country lists match the data, and the
// Ready to go row speaks to this trip (home plan, care costs, risky things, advice level, a home
// in the US, a trip at home), plus the care line in Something wrong?. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { chromium, serveDist, openApp, root } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('data: every listed place and country exists', () => {
  const code = readFileSync(root + '/src/insure.js', 'utf8');
  const { IS_ACTS, IS_COST, IS_PROV, IS_HOME_PROV } = vm.runInNewContext(
    code + ';({ IS_ACTS, IS_COST, IS_PROV, IS_HOME_PROV })',
    {},
  );
  const ids = new Set();
  for (const f of readdirSync(root + '/data/cities')) {
    const c = JSON.parse(readFileSync(root + '/data/cities/' + f, 'utf8'));
    for (const p of c.items || []) ids.add(p.id);
  }
  for (const a of IS_ACTS) for (const id of a.ids) assert.ok(ids.has(id), `${a.key}: ${id}`);
  const guide = JSON.parse(readFileSync(root + '/data/guide.json', 'utf8'));
  const countries = new Set(Object.keys(guide.countries || guide));
  for (const n of [...IS_COST[1], ...IS_COST[3]]) assert.ok(countries.has(n), n);
  const costs = JSON.parse(readFileSync(root + '/data/costs.json', 'utf8'));
  for (const o of costs.origins.filter((o) => o.country === 'Canada'))
    assert.ok(IS_PROV[IS_HOME_PROV[o.id]], `province for ${o.id}`);
});

const open = async (page) => {
  await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => {
    document.querySelector('.rd-ready').open = true;
    document.querySelector('details[data-keep="rd-insurance"]').open = true;
  });
  return page.textContent('details[data-keep="rd-insurance"]');
};
const trip = (trip, origin) => ({
  trip,
  days: Object.fromEntries(trip.map((id) => [id, 3])),
  startDate: '2027-02-10',
  budget: { origin },
});

test('Ready to go: B.C. pays $75, care costs, bungee in Queenstown, all the days', async () => {
  const page = await openApp(browser, origin, {
    state: { ...trip(['queenstown', 'tokyo', 'kyoto', 'osaka', 'singapore'], 'vancouver') },
    hash: '#/trip',
  });
  const text = await open(page);
  assert.match(text, /Check it covers bungee or paragliding/);
  assert.match(text, /B\.C\. pays at most \$75 a day in hospital abroad/);
  // Costliest first: Singapore, then Japan and New Zealand.
  const tiles = await page.$$eval('.is-cost', (t) => t.map((x) => x.textContent));
  assert.match(tiles[0], /Singapore.*Very costly/);
  assert.ok(tiles.some((t) => /Japan.*Costly/.test(t)));
  assert.match(text, /Care for a visitor/);
  assert.match(await page.textContent('.is-act'), /Kawarau Bridge Bungy/);
  assert.match(text, /All 1\d days/);
  assert.match(text, /Bungee or paragliding\?/);
  assert.equal(
    await page.getAttribute('.is-wrap .mv-fine a:last-child', 'href'),
    'https://www2.gov.bc.ca/gov/content/health/health-drug-coverage/msp/bc-residents/managing-your-msp-account/leaving-bc-temporarily',
  );
  // The insurer's number can still be saved from here.
  assert.ok(Boolean(await page.$('.is-wrap [data-action="hp-ins"]')));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Ready to go: Cuba warns about the advice level; Nova Scotia pays nothing for a clinic', async () => {
  const page = await openApp(browser, origin, {
    state: trip(['havana'], 'halifax'),
    hash: '#/trip',
  });
  const text = await open(page);
  assert.match(text, /\$525 a day.*nothing for a clinic visit/);
  assert.match(await page.textContent('.is-wrap .en-warn'), /Cuba/);
  // Too short to be a line of its own; the question for a card plan still names the days.
  assert.doesNotMatch(text, /All \d+ days(?!\?)/);
  assert.deepEqual(page.errors, []);
});

test('Ready to go: a US home points to Medicare; a trip at home talks about provinces', async () => {
  let page = await openApp(browser, origin, { state: trip(['tokyo'], 'new-york'), hash: '#/trip' });
  assert.match(await open(page), /Medicare usually doesn’t pay abroad/);
  assert.equal(
    await page.getAttribute('.is-wrap .mv-fine a:last-child', 'href'),
    'https://www.medicare.gov/coverage/travel-outside-the-u-s',
  );
  page = await openApp(browser, origin, { state: trip(['vancouver'], 'toronto'), hash: '#/trip' });
  const text = await open(page);
  assert.match(text, /Check cover outside your province/);
  assert.equal(Boolean(await page.$('.is-cost')), false);
  assert.deepEqual(page.errors, []);
});

test('Something wrong?: care costs for visitors and the receipts tip', async () => {
  const page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto' } },
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('#help-sick');
  await page.evaluate(() => (document.querySelector('#help-sick').open = true));
  assert.match(await page.textContent('#help-sick .is-chip'), /Care for visitors: Costly/);
  assert.match(await page.textContent('#help-sick'), /doctor’s report/);
  assert.deepEqual(page.errors, []);
});
