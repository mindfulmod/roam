// Browser checks for Hajj and Umrah (src/journey.js). Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';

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
  trip: ['mecca', 'medina'],
  days: { mecca: 10, medina: 3 },
  startDate: '2027-05-10',
  budget: { origin: 'toronto' },
};
const HAJJ = { on: 'hajj', hajj: { year: '2027', at: '2027-05-10' } };
async function open(hash, clock, { journey, state = { budget: { origin: 'toronto' } } } = {}) {
  const page = await openApp(browser, origin, { state, hash });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate((j) => j && localStorage.setItem('tr-journey', JSON.stringify(j)), journey);
  await page.reload();
  await page.waitForSelector(hash.startsWith('#/journey') ? '.jn-page' : '#nu');
  return page;
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tr-journey') || '{}'));
const trip = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')) || {});
const text = (page, sel) => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim());

test('Hajj goes on the trip with its days, and Undo brings the old plan back', async () => {
  const page = await open('#/journey/hajj', '2026-12-23T10:00:00', {
    state: { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-07-10' },
  });
  assert.match(await text(page, '.jn-hero'), /14 May to 19 May 2027, 1448 AH/);
  assert.match(await text(page, '.jn-hero'), /Expected dates/);
  await page.click('[data-action="jn-plan"]');
  assert.match(await text(page, '#modal-heading'), /Tokyo/, 'says whose place it takes');
  await page.click('[data-action="jn-plan-yes"]');
  await page.waitForSelector('.jn-plan a[href="#/trip"]');
  let s = await trip(page);
  assert.deepEqual(s.trip, ['mecca', 'medina']);
  assert.equal(s.startDate, '2027-05-10');
  assert.equal(s.days.mecca, 10, 'to 19 May, the last day of stoning');
  await page.click('.toast button');
  await page.waitForSelector('.jn-plan button[data-action="jn-plan"]');
  s = await trip(page);
  assert.deepEqual(s.trip, ['tokyo']);
  assert.equal(s.startDate, '2027-07-10');
  assert.equal((await saved(page)).on, '');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('no school is picked for you; yours leads and the others stay', async () => {
  const page = await open('#/journey/hajj?step=muz', '2026-12-23T10:00:00');
  await page.waitForSelector('.jn-sheet .jn-diff');
  const all = await text(page, '.jn-sheet .jn-diff');
  for (const s of ['Hanafi', 'Maliki', 'Shafi‘i', 'Hanbali', 'Ja‘fari'])
    assert.ok(all.includes(s), s);
  assert.equal(await page.$('.jn-diff .mine'), null);
  await page.click('.modal-close, [data-action="close-modal"]');
  await page.click('[data-k="school"][data-v="maliki"]');
  await page.click('[data-action="jn-step"][data-id="muz"]');
  assert.match(await text(page, '.jn-sheet .jn-diff .mine'), /^Maliki/);
  assert.ok(await page.$('.jn-sheet .jn-diff .soft-fold'), 'the others are a tap away');
  await page.context().close();
});

test('Ja‘fari: tamattu’, and no umbrella asked of a man on the road to Arafat', async () => {
  const page = await open('#/journey/hajj', '2026-12-23T10:00:00', {
    journey: { school: 'jafari', who: 'man', hajj: { type: 'ifrad' } },
  });
  assert.equal(await page.$('[data-k="type"]'), null);
  await page.click('[data-action="jn-step"][data-id="to-arafat"]');
  assert.doesNotMatch(await text(page, '.jn-kit'), /umbrella/i);
  await page.context().close();
});

test('seven rounds: count, one back, and it is still there after a reload', async () => {
  const page = await open('#/journey/hajj?step=u-tawaf', '2027-05-10T20:00:00', {
    journey: HAJJ,
    state: TRIP,
  });
  for (let i = 0; i < 5; i++) await page.click('.jn-ring');
  await page.click('[data-action="jn-lap"][data-n="-1"]');
  assert.match(await text(page, '.jn-ring'), /^4/);
  await page.reload();
  await page.waitForSelector('.jn-ring');
  assert.match(await text(page, '.jn-ring'), /^4/);
  for (let i = 0; i < 3; i++) await page.click('.jn-ring');
  assert.match(await text(page, '#jn-count'), /Seven done/);
  assert.ok(await page.$eval('.jn-ring', (b) => b.disabled), 'an eighth tap does nothing');
  await page.click('.jn-sheet [data-action="jn-done"]');
  assert.equal((await saved(page)).hajj.done['u-tawaf'], true);
  await page.context().close();
});

test('Today on the day of Arafat: the rite leads, with its own things to bring', async () => {
  const page = await open('#/trip', '2027-05-15T13:00:00', { journey: HAJJ, state: TRIP });
  assert.match(
    await text(page, '#nu'),
    /Standing at Arafat Until sunset · then 6:5\d pm Muzdalifah/,
  );
  assert.match(await text(page, '.rd-today'), /Hajj: Arafat/);
  const rows = (await page.$$eval('.br-row', (r) => r.map((x) => x.textContent))).join(' ');
  assert.match(rows, /Nusuk card/);
  assert.match(rows, /Water/);
  assert.doesNotMatch(rows, /Passport/);
  await page.context().close();
});

test('the moon was seen a day later: every rite moves with it', async () => {
  const page = await open('#/journey/hajj', '2027-05-08T10:00:00', { journey: HAJJ, state: TRIP });
  await page.click('[data-k="moon"][data-v="1"]');
  assert.match(await text(page, '.jn-hero'), /15 May to 20 May 2027/);
  await go(page, '#/trip');
  const label = await page.evaluate(() => rdDayList().map((d) => d.day?.label || ''));
  assert.equal(label[6], 'Hajj: Arafat', '16 May, the seventh day');
  await page.context().close();
});

test('an Umrah in the weeks Mecca is closed says so, and not on a free date', async () => {
  const page = await open('#/journey/umrah', '2026-12-23T10:00:00', {
    journey: { umrah: { at: '2027-05-01' } },
  });
  assert.match(await text(page, '.jn-page'), /Mecca is closed to visitors then/);
  await page.click('.jn-set > summary');
  await page.fill('#jn-at', '2027-02-20');
  await page.waitForFunction(() => /Ramadan\./.test(document.querySelector('.jn-page').innerText));
  assert.doesNotMatch(await text(page, '.jn-page'), /closed to visitors/);
  assert.match(await text(page, '.jn-page'), /avoid non-essential travel/);
  await page.context().close();
});

test('on Hajj the trip never offers a tourist visa', async () => {
  const page = await open('#/trip', '2027-01-05T10:00:00', { journey: HAJJ, state: TRIP }).catch(
    () => null,
  );
  const p = page || (await openApp(browser, origin, { state: TRIP, hash: '#/trip' }));
  await p.evaluate((j) => localStorage.setItem('tr-journey', JSON.stringify(j)), HAJJ);
  const row = await p.evaluate(() => rdItems().find((x) => x.id === 'permit')?.short || '');
  assert.match(row, /Hajj visa/);
  await p.context().close();
});

test('ways in: Mecca’s page, and a search for the word', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/mecca' });
  await page.waitForSelector('.jn-doors a[href="#/journey/hajj"]');
  await go(page, '#/');
  await page.fill('#browse-search', 'umrah');
  await page.waitForSelector('#search-suggest .jn-doors a[href="#/journey/umrah"]');
  await go(page, '#/journey/nonsense');
  await page.waitForFunction(() => location.hash === '#/journey/hajj');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('odd saved words do no harm', async () => {
  const page = await open('#/journey/hajj', '2026-12-23T10:00:00', {
    journey: { on: 'x', school: '<b>', hajj: { at: 'soon', moon: 9, laps: { a: -3 }, done: [1] } },
  });
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
