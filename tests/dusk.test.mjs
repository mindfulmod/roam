// Browser checks for Before dark (src/dusk.js): Today's sunset line on a December day in Kyoto
// (leads after noon, sunset about 4:45 pm) and a June day in Tokyo (waits in More).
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

const today = async (state, at) => {
  const page = await openApp(browser, origin, { state, hash: '#/' });
  await page.clock.install({ time: new Date(at) });
  await page.goto(origin + '/#/trip');
  await page.waitForSelector('.rd-today');
  return page;
};

test('Kyoto in December: Sunset about 4:45 pm leads the day after noon', async () => {
  // 1 pm in Kyoto (UTC+9).
  const page = await today(
    { trip: ['kyoto'], days: { kyoto: 4 }, startDate: '2027-12-09' },
    '2027-12-10T04:00:00Z',
  );
  const line = await page.textContent('.rd-now .dusk-today');
  assert.match(line, /Sunset 4:4\d pm/);
  assert.match(line, /Dark by 5:\d\d pm|Back from .* by 3:\d\d pm/);
  assert.deepEqual(page.errors, []);
});

test('Tokyo in June: a long day leads only for a trail, else waits in More', async () => {
  const page = await today(
    { trip: ['tokyo'], days: { tokyo: 4 }, startDate: '2027-06-20' },
    '2027-06-21T04:00:00Z',
  );
  const line = await page.textContent('.dusk-today');
  assert.match(line, /Sunset (6:5\d|7:0\d) pm/);
  const leads = Boolean(await page.$('.rd-now .dusk-today'));
  assert.equal(leads, /Back from/.test(line), line);
  assert.deepEqual(page.errors, []);
});
