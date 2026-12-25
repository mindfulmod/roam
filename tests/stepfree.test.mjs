// Browser checks for the step-free way in (src/stepfree.js, data/access.json from
// scripts/fetch-access.mjs): the place sheet line with its source, the "Getting in with a chair"
// folds on the Easy on the legs card, and day plan marks only while going easy.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveDist, openApp } from './helpers.mjs';

const ACCESS = JSON.parse(readFileSync(new URL('../data/access.json', import.meta.url))).places;
let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('data: every record is [level 0-2, toilet 0|1, note, source] for a real place', () => {
  for (const [id, v] of Object.entries(ACCESS)) {
    assert.ok([0, 1, 2].includes(v[0]) && [0, 1].includes(v[1]), id);
    assert.equal(typeof v[2], 'string', id);
    assert.match(v[3], /^([nwr]\d+|wd:Q\d+)$/, id);
  }
});

test('place sheet: the Acropolis Museum is step-free with an accessible toilet, from OSM', async () => {
  assert.deepEqual(ACCESS['athens-acropolis-museum'].slice(0, 2), [2, 1]);
  const page = await openApp(browser, origin, { hash: '#/city/athens' });
  await page.evaluate(() => openPlace('athens-acropolis-museum'));
  const line = page.locator('.wc-place');
  await line.waitFor();
  assert.match(
    await line.textContent(),
    /Step-free way in[\s\S]*Accessible toilet[\s\S]*OpenStreetMap/,
  );
  assert.match(await line.locator('a').getAttribute('href'), /openstreetmap\.org\/way\/\d+/);
  assert.deepEqual(page.errors, []);
});

test('legs card lists Istanbul sights by their way in; day plan marks only when going easy', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/istanbul?tab=arrival&card=all',
    state: { trip: ['istanbul'], days: { istanbul: 3 }, startDate: '2027-07-10' },
  });
  await page.waitForSelector('#qg-legs .wc-fold');
  const folds = await page.$$eval('#qg-legs .wc-fold summary', (l) => l.map((s) => s.textContent));
  assert.ok(folds.some((t) => /Steps at the way in \(\d+\)/.test(t)));
  // The city's own rides have a source line too (src/chair.js); the sights' one names the mappers.
  const fine = await page.locator('#qg-legs .wc-fine').allTextContents();
  assert.ok(fine.some((t) => /OpenStreetMap/.test(t)));
  await page.goto(origin + '/#/trip');
  await page.waitForSelector('.day-stop', { state: 'attached' });
  assert.equal(await page.locator('.wc-pill').count(), 0);
  await page.evaluate(() => localStorage.setItem('tr-legs-easy', '1'));
  await page.reload();
  await page.waitForSelector('.day-stop', { state: 'attached' });
  await page.evaluate(() => {
    for (const d of document.querySelectorAll('details')) d.open = true;
  });
  assert.ok((await page.locator('.wc-pill').count()) > 0);
  assert.deepEqual(page.errors, []);
});
