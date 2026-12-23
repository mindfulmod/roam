// Browser checks for your tickets (src/tickets.js) and the Next up line on Today (src/nextup.js).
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

const STATE = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
  stays: { tokyo: { label: 'Hotel Gracery', address: '', lat: 35.6951, lon: 139.7016 } },
};
async function today(clock, { tickets, more = {}, viewport } = {}) {
  const page = await openApp(browser, origin, {
    state: STATE,
    hash: '#/trip',
    ...(viewport ? { viewport } : {}),
  });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate(
    ([list, extra]) => {
      if (list) localStorage.setItem('tr-tickets', JSON.stringify(list));
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
    },
    [tickets, more],
  );
  await page.reload();
  await page.waitForSelector('.rd-today .nu');
  return page;
}
const line = (page) => page.$eval('#nu', (e) => e.innerText.replace(/\s+/g, ' ').trim());
const ticket = (over) => ({
  id: 'tabcdef1',
  title: 'teamLab',
  kind: 'sight',
  day: '2027-07-11',
  at: '15:30',
  ref: 'AB12',
  place: '',
  imgs: [],
  ...over,
});

test('add a ticket with a picture: kept after a reload, shown big, changed, removed, undone', async () => {
  const page = await today('2027-07-11T10:00:00');
  await page.click('.nu [data-action="tk-pouch"]');
  await page.click('[data-action="tk-new"]');
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 600;
    c.getContext('2d').fillRect(50, 50, 200, 200);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('.tk-file', {
    name: 'qr.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await page.waitForSelector('.tk-pic img[src^="blob:"]');
  await page.click('.tk-kind[data-key="sight"]');
  await page.fill('#tk-title', 'teamLab <b>Planets</b>');
  await page.fill('#tk-at', '12:30');
  await page.fill('#tk-ref', 'QX-7781');
  assert.equal(await page.inputValue('#tk-day'), '2027-07-11', 'today is offered');
  await page.click('.tk-form [type="submit"]');
  await page.waitForSelector('.tk-row');
  assert.match(await page.innerText('.tk-row'), /teamLab <b>Planets<\/b>\s+Today · 12:30 pm/);
  await page.reload();
  await page.waitForSelector('#nu');
  assert.match(await line(page), /Next up teamLab .*12:30 pm/);
  await page.click('#nu .nu-act[data-action="tk-show"]');
  await page.waitForSelector('.tk-big .tk-img[src^="blob:"]');
  const size = await page.$eval('.tk-big .tk-img', async (i) => {
    await i.decode();
    return [i.naturalWidth, i.naturalHeight, i.clientWidth];
  });
  assert.deepEqual(size.slice(0, 2), [300, 600]);
  assert.ok(size[2] > 300, 'fills the phone');
  assert.match(await page.innerText('.tk-ref'), /QX-7781/);
  await page.click('.tk-big [data-action="tk-edit"]');
  assert.equal(await page.inputValue('#tk-ref'), 'QX-7781');
  await page.click('[data-action="tk-remove"]');
  await page.waitForSelector('.tk-empty');
  await page.click('.toast button');
  await page.waitForSelector('.tk-row');
  await page.close();
});

test('the next stop leads until something timed is near; Done moves on, Undo comes back', async () => {
  const page = await today('2027-07-11T09:00:00', { tickets: [ticket()] });
  const first = await page.$eval('#nu', (e) => e.querySelector('b').textContent);
  assert.notEqual(first, 'teamLab');
  assert.match(await line(page), /then 3:30 pm teamLab/);
  await page.click('[data-action="nu-done"]');
  assert.notEqual(await page.$eval('#nu', (e) => e.querySelector('b')?.textContent), first);
  await page.click('.toast button');
  assert.equal(await page.$eval('#nu', (e) => e.querySelector('b').textContent), first);
  // The clock alone brings the ticket up.
  await page.clock.setFixedTime(new Date('2027-07-11T13:00:00'));
  await page.evaluate(() => nuRefresh());
  assert.match(await line(page), /Next up teamLab 3:30 pm/);
  await page.close();
});

test('travel day: the train ticket and the train are one line, with when to leave', async () => {
  const page = await today('2027-07-13T09:00:00', {
    tickets: [ticket({ title: 'Nozomi 21', kind: 'train', day: '2027-07-13', at: '11:00' })],
    more: { 'tr-train:2027-07-13:tokyo>kyoto': '11:00' },
  });
  assert.match(await line(page), /Nozomi 21 11 am · leave by 10:15 am/);
  assert.match(await page.innerText('.tv-today'), /Leave by 10:15 am/i);
  await page.click('#nu [data-action="nu-done"]');
  assert.doesNotMatch(
    await line(page),
    /11 am/,
    'the same train does not come back as another line',
  );
  await page.close();
});

test('evening looks at tomorrow; broken storage is harmless; no sideways scroll at 320', async () => {
  const page = await today('2027-07-11T21:00:00', {
    tickets: [
      ticket({ day: '2027-07-12', at: '09:00' }),
      { id: 'x', title: 5 },
      null,
      ticket({ id: 'tabcdef2', title: 'Old', day: '2027-07-10' }),
    ],
    viewport: { width: 320, height: 640 },
  });
  assert.match(await line(page), /Next up teamLab Tomorrow 9 am/);
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'fits 320px',
  );
  const clipped = await page.$$eval(
    '#nu .nu-act, #nu .nu-pouch',
    (b) => b.filter((x) => x.scrollWidth > x.clientWidth).length,
  );
  assert.equal(clipped, 0);
  await page.evaluate(() => tkPouch());
  assert.match(await page.innerText('.tk-past'), /Used\s*1/);
  await page.close();
});

test('bring: what the next stop asks for; a missing one is flagged on every screen until sorted', async () => {
  const page = await today('2027-07-11T09:00:00');
  await page.waitForSelector('.br-row');
  const rows = await page.$$eval('.br-row', (r) => r.map((x) => x.textContent));
  assert.ok(rows.length >= 2 && rows.length <= 5, `a few things, not a suitcase (${rows.length})`);
  assert.ok(
    rows.some((r) => /^Water/.test(r)),
    'July in Tokyo',
  );
  assert.equal(await page.$$eval('#br-flag', (b) => b.length), 0, 'nothing flagged before a mark');
  const row = page.locator('.br-row', { hasText: 'Water' });
  await row.locator('[data-key="0"]').click();
  await page.waitForSelector('#br-flag');
  assert.match(await page.innerText('#br-flag'), /Missing: Water/);
  assert.match(await page.innerText('.br summary'), /1 missing/);
  // Other screens, and a fresh start, keep saying it.
  for (const hash of ['#/', '#/map', '#/saved', '#/city/tokyo']) {
    await page.evaluate((h) => (location.hash = h), hash);
    await page.waitForFunction(
      () => document.querySelector('#br-flag')?.getBoundingClientRect().height > 40,
    );
  }
  await page.reload();
  await page.waitForSelector('#br-flag');
  // The map still ends at the tab bar with the bar above it.
  await page.evaluate(() => (location.hash = '#/map'));
  await page.waitForSelector('.map-top');
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
  await page.click('#br-flag');
  await page.waitForSelector('.br-sheet');
  assert.match(await page.getAttribute('.br-sheet a', 'href'), /convenience%20store%20near%20me/);
  await page.click('.br-sheet [data-key="1"]');
  await page.waitForSelector('#br-flag', { state: 'detached' });
  await page.waitForSelector('.modal-backdrop', { state: 'detached' });
  await page.close();
});

test('bring: your own thing, going without, and nothing left over the next day', async () => {
  const page = await today('2027-07-11T09:00:00', { viewport: { width: 320, height: 640 } });
  await page.click('[data-action="br-add"]');
  await page.fill('.br-form input', 'Film <i>camera</i>');
  await page.keyboard.press('Enter');
  const own = page.locator('.br-row', { hasText: 'Film <i>camera</i>' });
  await own.locator('[data-key="0"]').click();
  assert.match(await page.innerText('#br-flag'), /Film <i>camera<\/i>/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('#br-flag');
  await page.click('.br-sheet [data-key="2"]');
  await page.waitForSelector('#br-flag', { state: 'detached' });
  await own.locator('[data-key="0"]').click();
  await page.waitForSelector('#br-flag');
  await page.clock.setFixedTime(new Date('2027-07-12T08:00:00'));
  await page.evaluate(() => brFlag());
  await page.waitForSelector('#br-flag', { state: 'detached' });
  await page.close();
});
