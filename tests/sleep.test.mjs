// Browser checks for Sleep well (src/sleep.js, data/sleep.json): sun times worked out for a
// city and date, the Practical tile, Ready to go's row, the pack list row, Today's evening line
// and the sheet. Run `npm run build` first.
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

const JAPAN = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 3 },
  startDate: '2027-07-10',
};
const TURKEY = { trip: ['istanbul'], days: { istanbul: 3 }, startDate: '2027-06-20' };

test('sun times: Tokyo midsummer, Madrid, Tromsø light all night and dark all day', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo?tab=arrival' });
  await page.waitForSelector('.pr-board');
  const t = await page.evaluate(async () => {
    await Promise.all(['madrid', 'tromso', 'istanbul'].map(loadCity));
    const at = (id, date) => {
      const c = C[id],
        r = slSun(date, c.lat, c.lon, 90.833, true),
        s = slSun(date, c.lat, c.lon, 90.833, false);
      return Number.isFinite(r) ? [slClock(slMins(c, r)), slClock(slMins(c, s))] : r;
    };
    return {
      tokyo: at('tokyo', '2027-06-21'),
      madrid: at('madrid', '2027-06-21'),
      tromsoJune: at('tromso', '2027-06-21'),
      tromsoDec: at('tromso', '2027-12-21'),
      // Istanbul's dawn call (Diyanet, 18° below) in June is a little after 3:20 am.
      dawn: slClock(
        slMins(C.istanbul, slSun('2027-06-21', C.istanbul.lat, C.istanbul.lon, 108, true)),
      ),
    };
  });
  // Tokyo has no summer time: light by 4:25 am (timeanddate: 4:25 / 7:00 pm).
  assert.match(t.tokyo[0], /^4:2\d am$/);
  assert.match(t.tokyo[1], /^(6:5\d|7:0\d) pm$/);
  assert.match(t.madrid[1], /^9:4\d pm$/);
  assert.equal(t.tromsoJune, Infinity);
  assert.equal(t.tromsoDec, -Infinity);
  assert.match(t.dawn, /^3:[12]\d am$/);
  assert.deepEqual(page.errors, []);
});

test('Practical tile: Tokyo on the trip has early light, warm nights and quieter areas', async () => {
  const page = await openApp(browser, origin, {
    state: JAPAN,
    hash: '#/city/tokyo?tab=arrival',
  });
  await page.waitForSelector('#pr-sleep', { state: 'attached' });
  assert.match(await page.textContent('#pr-sleep summary'), /Light 4:3\d am to 7 pm/);
  await page.click('.pr-more > summary');
  await page.click('#pr-sleep summary');
  await page.waitForSelector('#qg-sleep', { state: 'visible' });
  const t = await page.textContent('#qg-sleep');
  assert.match(t, /Your first night here/);
  assert.match(t, /Early light: shut the curtains/);
  assert.match(t, /Nights about 2\d°.*air con/);
  assert.match(t, /A high floor/);
  assert.ok(await page.$('#qg-sleep .sl-areas [data-action="qg-jump"]'));
  await page.click('#qg-sleep [data-action="sl-open"]');
  await page.waitForFunction(() => /Kyoto/.test(document.querySelector('.sl-sheet')?.textContent));
  const s = await page.textContent('.sl-sheet');
  assert.match(s, /Tokyo.*Kyoto/s);
  assert.match(s, /Lighter sleep the first night is normal/);
  assert.match(s, /Earplugs/);
  assert.deepEqual(page.errors, []);
});

test('Practical tile: the dawn call in Istanbul, none in Ubud, no air con check in Paris in July', async () => {
  const page = await openApp(browser, origin, {
    state: TURKEY,
    hash: '#/city/istanbul?tab=arrival&card=sleep',
  });
  await page.waitForSelector('#qg-sleep', { state: 'visible' });
  assert.match(await page.textContent('#qg-sleep'), /Dawn call to prayer, about 3:[12]\d am/);
  const other = await page.evaluate(async () => {
    await Promise.all(['ubud', 'paris', 'madrid'].map(loadCity));
    const keys = (id, date) => slInfo(C[id], date)?.rows.map((r) => r.k + ':' + r.s);
    return {
      ubud: keys('ubud', '2027-07-15'),
      paris: keys('paris', '2027-07-15'),
      madrid: keys('madrid', '2027-07-15'),
    };
  });
  assert.ok(!other.ubud.some((k) => k.startsWith('call')));
  assert.ok(other.ubud.some((k) => /Roosters/.test(k) || k.startsWith('city')));
  assert.ok(other.paris.some((k) => /no air con/.test(k)));
  assert.ok(other.madrid.some((k) => k.startsWith('late')));
  assert.deepEqual(page.errors, []);
});

test('Ready to go: Sleep well row, earplugs and mask in the pack list, inside a 320 px phone', async () => {
  const page = await openApp(browser, origin, {
    state: TURKEY,
    hash: '#/trip',
    viewport: { width: 320, height: 568 },
  });
  await page.clock.install({ time: new Date('2027-06-01T09:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  const row = page.locator('details[data-keep="rd-sleep"]');
  assert.match(await row.locator('.rd-short').textContent(), /Istanbul: dawn call 3:[12]\d am/);
  assert.match(
    JSON.stringify(await page.evaluate(() => pkList().groups)),
    /"title":"Earplugs","why":\["Istanbul"\]/,
  );
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.rd-ready details.rd-row')]
      .filter((d) => d.getBoundingClientRect().right > innerWidth + 1)
      .map((d) => d.dataset.keep),
  );
  assert.deepEqual(wide, []);
  await row.locator('[data-action="sl-open"]').click();
  await page.waitForSelector('.sl-sheet');
  assert.deepEqual(page.errors, []);
});

test('Today: the first evening says tonight’s light and that lighter sleep is normal', async () => {
  const page = await openApp(browser, origin, { state: TURKEY, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-06-20T20:30:00') });
  await page.reload();
  await page.waitForSelector('.sl-today');
  const t = await page.textContent('.sl-today');
  assert.match(t, /Tonight: dawn call 3:[12]\d am/);
  assert.match(t, /Lighter sleep the first night is normal/);
  await page.click('.sl-today');
  await page.waitForSelector('.sl-sheet');
  assert.deepEqual(page.errors, []);
});
