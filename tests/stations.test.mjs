// Browser checks for big stations (data/moves.json cities[id].big): the Getting around fold in
// Tokyo, and the two station tips on the Tokyo to Kyoto travel day. Run `npm run build` first.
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

test('Getting around in Tokyo folds four big stations; Paris has none', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
    viewport: { width: 320, height: 568 },
  });
  await page.waitForSelector('#qg-around .mv-big');
  assert.equal(await page.locator('#qg-around .mv-big li').count(), 4);
  assert.match(await page.textContent('#qg-around .mv-big'), /Ikebukuro.*wrong way round/);
  await page.goto(`${origin}/#/city/paris?tab=arrival&card=all`);
  await page.waitForSelector('#qg-around');
  assert.ok(!(await page.$('#qg-around .mv-big')));
  assert.deepEqual(page.errors, []);
});

test('Tokyo to Kyoto travel day: Tokyo Station and Kyoto Station tips', async () => {
  const state = {
    trip: ['tokyo', 'kyoto'],
    days: { tokyo: 4, kyoto: 3 },
    startDate: '2027-07-10',
  };
  const page = await openApp(browser, origin, { state, hash: '#/' });
  await page.clock.install({ time: new Date('2027-07-14T08:00:00') });
  await page.goto(origin + '/#/trip');
  await page.waitForSelector('.rd-today .tv-today');
  const tips = await page.$$eval('.tv-today .tv-station', (p) => p.map((x) => x.textContent));
  assert.equal(tips.length, 2);
  assert.match(tips[0], /Tokyo Station.*Yaesu/);
  assert.match(tips[1], /Kyoto Station.*Hachijō/);
  assert.deepEqual(page.errors, []);
});
