// Winter roads (src/winroads.js): Canada by province, Finland, Sweden. The tire rule and the
// official map on the city's Practical tab, in Ready to go and on the day of a drive.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

const ROCKIES = {
  trip: ['banff', 'jasper'],
  days: { banff: 3, jasper: 2 },
  startDate: '2027-01-10',
  people: 2,
  checklist: ['pl-days'],
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function phone(state, hash, { iso = '2026-12-24T17:00:00Z', tz = 'America/Edmonton' } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => loadCities(S.trip).then(() => route()));
  return page;
}
const text = (page, sel) =>
  page.evaluate((s) => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' '), sel);
const at = async (page, iso) => {
  await page.clock.setFixedTime(new Date(iso));
  await page.evaluate(() => route());
};
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('every city in Canada, Finland and Sweden has its winter roads', async () => {
  const read = async (f) => JSON.parse(await readFile(new URL(`../${f}`, import.meta.url), 'utf8')),
    { cityOrder } = await read('data/meta.json'),
    { cities } = await read('data/winter-roads.json'),
    all = await Promise.all(cityOrder.map((id) => read(`data/cities/${id}.json`)));
  const missing = all
    .filter((c) => ['Canada', 'Finland', 'Sweden'].includes(c.country) && !cities[c.id])
    .map((c) => c.id);
  assert.deepEqual(missing, []);
});

test('the Practical tab: each place its own rule, map and source', async () => {
  const p = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
    hash: '#/city/montreal?tab=arrival&card=drive',
  });
  await p.waitForSelector('#qg-winroads');
  // At home in Canada there is no Driving here card, only the winter part.
  assert.equal(await p.locator('#pr-drive .drivecard').count(), 1);
  assert.match(await text(p, '#pr-drive > summary'), /Winter roads/);
  assert.match(await text(p, '#qg-winroads'), /1 December to 15 March.*Québec 511/);
  for (const [id, rule, map] of [
    ['whistler', /Sea to Sky, 1 October to 31 March/, 'drivebc.ca'],
    ['banff', /Icefields Parkway, 1 November to 31 March.*no phone signal/i, '511.alberta.ca'],
    ['toronto', /Not required across Ontario/, '511on.ca'],
    ['rovaniemi', /1 November to 31 March.*Reindeer/, 'fintraffic.fi'],
    ['stockholm', /1 December to 31 March.*in Swedish/, 'trafikverket.se'],
  ]) {
    await p.evaluate((x) => (location.hash = `#/city/${x}?tab=arrival&card=drive`), id);
    await p.waitForSelector(`#wr-h-${id}`, { state: 'attached' });
    assert.match(await text(p, '#qg-winroads'), rule, id);
    assert.ok(await p.locator(`#qg-winroads a[href*="${map}"]`).count(), `${id}: ${map}`);
  }
  // Abroad it follows the licence and the side of the road.
  assert.equal(await p.locator('#pr-drive .drivecard').count(), 2);
  await done(p);
});

test('a winter road trip: tires before booking, the roads on every drive', async () => {
  const p = await phone(ROCKIES, '#/trip');
  const row = await p.evaluate(() => wrReadyRow());
  assert.equal(row.title, 'Winter tires');
  assert.match(row.short, /By law in the mountain parks/);
  // The evening before, and the day of, the drive from Banff to Jasper.
  const move = await p.evaluate(() =>
    tpShift(
      S.startDate,
      rdDayList().findIndex((d) => d.to),
    ),
  );
  await at(p, `${move}T15:30:00Z`);
  assert.match(await text(p, '.wn-road'), /Check the roads first.*511 Alberta.*Alerts/);
  assert.equal(await p.locator('.wn-road a[href*="511.alberta.ca"]').count(), 1, 'said once');
  await p.locator('.wn-road [data-action="wr-shut"]').click();
  assert.match(
    await text(p, '.wr-sheet'),
    /Never drive past the barrier.*Stay another night.*Call 911.*Highway 2/,
  );
  await done(p);
});

test('no winter words in summer, or for a trip without a car', async () => {
  const p = await phone({ ...ROCKIES, startDate: '2027-07-10' }, '#/trip');
  assert.equal(await p.evaluate(() => wrReadyRow()), null);
  await at(p, '2027-07-13T15:00:00Z');
  assert.equal(await p.locator('.wn-road').count(), 0);
  await done(p);
  const q = await phone({ ...ROCKIES, trip: ['stockholm'], days: { stockholm: 3 } }, '#/trip', {
    tz: 'Europe/Stockholm',
  });
  assert.equal(await q.evaluate(() => wrReadyRow()), null);
  await done(q);
});
