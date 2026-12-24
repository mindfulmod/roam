// Browser checks for tricks at the sight (src/traps.js, data/traps.json): the place sheet's
// heads-up with the real ticket site, a quiet sight with none, After dark's "At the sights" chips,
// the Book step's real sites and Today's morning line. Run `npm run build` first.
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

async function at(clock, state) {
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .tripcover');
  return page;
}

test('place sheet: the Colosseum says its tricks and the real site, Kiyomizu says nothing', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/rome' });
  await page.evaluate(() => openPlace('rome-colosseum-and-roman-forum'));
  await page.waitForSelector('.tp-place');
  const t = await page.textContent('.tp-place');
  assert.match(t, /Heads-up here/);
  assert.match(t, /Fake ticket sellers/);
  assert.match(t, /gladiators/);
  assert.match(t, /Real tickets: colosseo\.it/);
  assert.equal(
    await page.getAttribute('.tp-place a.tp-real', 'href'),
    'https://colosseo.it/en/info/opening-times-and-tickets/',
  );
  await page.evaluate(() => openPlace('kyoto-gion'));
  await page.waitForFunction(() =>
    /Local rule/.test(document.querySelector('.tp-place')?.textContent),
  );
  assert.equal(await page.$('.tp-place a.tp-real'), null, 'a rule has no ticket site');
  await page.evaluate(() => openPlace('kyoto-kinkakuji'));
  await page.waitForFunction(() => !document.querySelector('.tp-place'));
  assert.deepEqual(page.errors, []);
});

test('After dark: Bangkok names its sights with a heads-up, and a chip opens one', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/bangkok?tab=arrival&card=all',
  });
  await page.waitForSelector('.safecard .tp-chip');
  const chips = await page.$$eval('.safecard .tp-chip b', (b) => b.map((x) => x.textContent));
  assert.ok(chips.includes('Grand Palace and Wat Phra Kaew'), chips.join(', '));
  await page.click('.safecard .tp-chip[data-id="bangkok-grand-palace-and-wat-phra-kaew"]');
  await page.waitForSelector('.tp-place');
  assert.match(await page.textContent('.tp-place'), /closed/);
  assert.deepEqual(page.errors, []);
});

const EU = {
  trip: ['amsterdam', 'paris', 'rome'],
  days: { amsterdam: 3, paris: 3, rome: 3 },
  startDate: '2027-05-04',
  checklist: ['pl-days'],
};
test('Book step: the trip places with fake ticket sellers get their real site', async () => {
  const page = await at('2027-03-01T10:00:00', EU);
  await page.waitForSelector('.ps-book');
  await page.waitForSelector('.tp-reals', { state: 'attached' });
  const rows = await page.$$eval('.tp-reals li', (l) => l.map((x) => x.textContent));
  assert.ok(
    rows.some((r) => /Louvre Museum.*Real tickets: louvre\.fr/.test(r)),
    rows.join(' | '),
  );
  // One with a set opening day has its real link up there, and is not named twice.
  const links = await page.$$eval('.bw-open a', (l) => l.map((a) => a.href).join(' '));
  assert.match(links, /annefrank\.org/);
  assert.match(links, /colosseo\.it/);
  assert.ok(!rows.some((r) => /Colosseum|Anne Frank/.test(r)), rows.join(' | '));
  assert.deepEqual(page.errors, []);
});

test('Today: a morning with a tricky stop names it, and the line opens the place', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['rome'], days: { rome: 3 }, startDate: '2027-05-04' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-05-04T08:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today');
  const want = await page.evaluate(
    () => rdDayList()[0].items.find((p) => (P[p.id] || p).trap)?.name || '',
  );
  assert.ok(want, 'day 1 in Rome has a sight with a heads-up');
  const line = page.locator('.rd-today .rd-now .tp-today');
  assert.match(await line.textContent(), new RegExp(want.replace(/[()]/g, '.')));
  await line.click();
  await page.waitForSelector('.tp-place');
  assert.deepEqual(page.errors, []);
});
