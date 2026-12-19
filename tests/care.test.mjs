// Browser checks for Pharmacy and doctor (src/care.js): Rome's green-cross Farmacia with the duty
// rota, Berlin's red A, Tokyo's word sign; the small sign in Today's help sheet.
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

test('Rome: Farmacia under a green cross, the duty rota, a doctor; fits 320 px', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/rome?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('.phcard');
  assert.ok(await page.$('.phcard .ph-sign .ph-cross'));
  assert.match(await page.textContent('.phcard .ph-look'), /Look for\s*Farmacia/);
  const tiles = await page.$$eval('.phcard .ph-tile', (t) => t.map((x) => x.textContent));
  assert.equal(tiles.length, 4);
  assert.match(tiles[0], /Advises and sells most pills/);
  assert.match(tiles[1], /For fever or pain\s*Ask for Tachipirina/);
  assert.match(tiles[2], /Farmacia di turno/);
  assert.match(await page.textContent('#pr-care .pr-fact'), /Look for “Farmacia”/);
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.phcard *')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.getAttribute('class')),
  );
  assert.deepEqual(wide, []);
  assert.deepEqual(page.errors, []);
});

test('Berlin has the red A; Tokyo the word sign', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/berlin?tab=arrival&card=all',
  });
  await page.waitForSelector('.phcard');
  assert.ok(await page.$('.phcard .ph-a'));
  await page.goto(`${origin}/#/city/tokyo?tab=arrival&card=all`);
  await page.waitForSelector('.phcard .ph-mini');
  assert.match(await page.textContent('.phcard .ph-word'), /薬局/);
  assert.deepEqual(page.errors, []);
});

test('Today help sheet in Tokyo shows the small sign and the late line', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['tokyo'], days: { tokyo: 4 }, startDate: '2027-06-20' },
    hash: '#/',
  });
  await page.clock.install({ time: new Date('2027-06-21T03:00:00Z') });
  await page.goto(origin + '/#/trip');
  await page.waitForSelector('.rd-today');
  await page.click('.rd-today [data-action="help"]');
  await page.waitForSelector('.ph-mini-row', { state: 'attached' });
  assert.match(
    await page.$eval('.ph-mini-row', (e) => e.textContent),
    /look for\s*薬局\s*Helps with small things · Drugstores.*Fever or pain: ask for Tylenol A/,
  );
  assert.deepEqual(page.errors, []);
});
