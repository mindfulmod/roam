// Browser checks for Going home (src/leave.js, data/leave.json): the card on the Practical tab
// (check-out, airport time, the ride, tax back, last coins, customs at home), and Today on the
// trip's last day (leave-by time from the flight, the tax stop, first days back) and the day
// before. Run `npm run build` first.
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

// Tokyo 4, a travel day, Kyoto 3, a travel day, Osaka 2: eleven days, the last 20 July.
const JAPAN = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 2 },
  startDate: '2027-07-10',
  budget: { origin: 'toronto', currency: 'CAD' },
};
async function at(clock, state = JAPAN) {
  const page = await openApp(browser, origin, { state, hash: '#/trip' });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.trippage .rd-card');
  return page;
}

test('city page: Paris card with the airport, EU tax stamp and Canada customs', async () => {
  const page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto' } },
    hash: '#/city/paris?tab=arrival&card=all',
  });
  await page.waitForSelector('.leavecard');
  const text = await page.textContent('.leavecard');
  assert.match(text, /Going home/);
  assert.match(text, /Usually 10–11 am/);
  assert.match(text, /3 h before/);
  assert.match(text, /To CDG/);
  assert.match(text, /Over €100/);
  assert.match(text, /Stamp where you leave it/);
  assert.match(text, /Back in Canada/);
  assert.match(text, /CA\$800 free/);
  assert.equal(await page.locator('.leavecard .lv-road li').count(), 3);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('city page: no refund in London; at home in Toronto, no customs or coins', async () => {
  let page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto' } },
    hash: '#/city/london?tab=arrival&card=all',
  });
  await page.waitForSelector('.leavecard');
  assert.match(await page.textContent('.leavecard'), /No tax refund for visitors/);
  await page.close();
  page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto' } },
    hash: '#/city/vancouver?tab=arrival&card=all',
  });
  await page.waitForSelector('.leavecard');
  const text = await page.textContent('.leavecard');
  assert.match(text, /2 h before/);
  assert.match(text, /Flying within Canada/);
  assert.doesNotMatch(text, /Back in Canada|Last coins/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Today: the day before says it; the last day has the road home', async () => {
  let page = await at('2027-07-19T10:00:00');
  assert.match(await page.textContent('.rd-today'), /Tomorrow: going home/);
  assert.ok(!(await page.$('.lv-today')));
  await page.close();

  page = await at('2027-07-20T08:00:00');
  await page.waitForSelector('.lv-today');
  const road = () => page.textContent('.lv-today .lv-road');
  assert.match(await road(), /Check out.*h at the airport.*Fly home/);
  // Flight at 6 pm from Osaka (KIX): 3 h + the ride + 15 min spare.
  await page.fill('#lv-fly', '18:00');
  await page.dispatchEvent('#lv-fly', 'change');
  const plain = await road();
  assert.match(plain, /Leave by \d{1,2}(:\d\d)? (am|pm)/);
  assert.match(plain, /Fly home6 pm/);
  // Tax-free buys: half an hour earlier, and a stamp stop.
  await page.click('[data-action="lv-tax"]');
  const taxed = await road();
  assert.match(taxed, /Tax stamp/);
  const t = (s) => {
    const m = s.match(/Leave by (\d{1,2})(?::(\d\d))? (am|pm)/);
    return ((+m[1] % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + +(m[2] || 0);
  };
  assert.equal(t(plain) - t(taxed), 30);
  // Kept on this phone.
  await page.reload();
  await page.waitForSelector('.lv-today');
  assert.equal(await page.inputValue('#lv-fly'), '18:00');
  assert.match(await road(), /Tax stamp/);
  // First days back: Toronto's clock is 13 h behind Osaka's; the body goes the short way, 11 h
  // earlier, so morning light (as src/jetlag.js counts it).
  await page.click('.lv-today details[data-keep="lv-back"] > summary');
  assert.match(
    await page.textContent('.lv-today'),
    /Morning light helps.*Home clock 13 h behind · a week or more to settle/,
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Today: early, after-midnight and no-airport flights read right', async () => {
  // The day before carries the flight time, so a 6 am flight shows its 2 am start a day ahead.
  let page = await at('2027-07-19T20:00:00');
  await page.waitForSelector('.lv-tomorrow #lv-fly');
  await page.fill('#lv-fly', '06:10');
  await page.dispatchEvent('#lv-fly', 'change');
  assert.match(await page.textContent('.lv-tomorrow'), /Tomorrow: going home · leave by 2:10 am/);
  await page.close();
  page = await at('2027-07-20T01:00:00');
  await page.waitForSelector('.lv-today');
  await page.fill('#lv-fly', '06:10');
  await page.dispatchEvent('#lv-fly', 'change');
  assert.match(
    await page.textContent('.lv-today .lv-road'),
    /Pay the bill the night before.*Leave by 2:10 am/,
  );
  // 1:30 am is tonight's red-eye, not last night's: leave in the evening of the last day.
  await page.fill('#lv-fly', '01:30');
  await page.dispatchEvent('#lv-fly', 'change');
  const late = await page.textContent('.lv-today .lv-road');
  assert.match(late, /late check-out.*Leave by 9:30 pm.*1:30 am, just after midnight/);
  assert.doesNotMatch(late, /night before/);
  assert.deepEqual(page.errors, []);
  await page.close();
  // Naoshima has no airport in Getting in: no made-up ride, the time to be at the airport.
  page = await at('2027-07-14T08:00:00', {
    ...JAPAN,
    trip: ['osaka', 'naoshima'],
    days: { osaka: 2, naoshima: 2 },
  });
  await page.waitForSelector('.lv-today');
  await page.fill('#lv-fly', '15:00');
  await page.dispatchEvent('#lv-fly', 'change');
  assert.match(await page.textContent('.lv-today .lv-road'), /At the airport by 12 pm/);
  await page.close();
});
