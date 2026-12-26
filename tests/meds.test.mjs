// Browser checks for Medicines across borders (src/meds.js, data/meds.json): Ready to go's
// Medicines row before and after picking, the sheet's stamps and apply-by date for Japan, the
// pack list papers, pill times across time zones and Today's medicine line. Run `npm run build`.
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

const JP = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 3 },
  startDate: '2027-07-10',
};
async function ready(page) {
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() =>
    document.querySelectorAll('.rd-ready details, .rd-ready').forEach((d) => (d.open = true)),
  );
  return page.locator('details[data-keep="rd-medicine"]');
}

test('Ready to go: Japan needs a permit for some; picking ADHD says some are not allowed', async () => {
  const page = await openApp(browser, origin, { state: JP, hash: '#/trip', tz: 'America/Toronto' });
  await page.clock.install({ time: new Date('2027-05-20T09:00:00') });
  await page.reload();
  const row = await ready(page);
  assert.match(await row.locator('.rd-short').textContent(), /Some need a permit in Japan/);
  await row.locator('[data-action="md-open"]').click();
  await page.waitForSelector('.md-sheet');
  assert.match(await page.textContent('.md-sheet'), /Most medicines travel fine/);
  await page.click('.md-pick[data-id="adhd"]');
  await page.waitForSelector('.md-kind.md-l4');
  const t = await page.textContent('.md-kinds');
  assert.match(t, /Leave home/);
  assert.match(t, /Adderall and other amphetamines: never allowed/);
  assert.match(t, /Ask your doctor about one allowed there/);
  assert.match(await page.textContent('.md-sheet .soft-fold .pk-foot'), /MHLW/);
  // The row behind the sheet already says it.
  assert.match(
    await page.textContent('details[data-keep="rd-medicine"] .rd-short'),
    /ADHD: some not allowed in Japan/,
  );
  assert.match(
    await page.textContent('.md-sheet'),
    /Japan: confirm with the embassy before you fly/,
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Sheet: codeine needs a permit, with the apply-by date; papers go in the pack list', async () => {
  const page = await openApp(browser, origin, { state: JP, hash: '#/trip', tz: 'America/Toronto' });
  await page.clock.install({ time: new Date('2027-05-20T09:00:00') });
  await page.evaluate(() => localStorage.setItem('tr-meds', '["pain","rx"]'));
  await page.reload();
  const row = await ready(page);
  assert.match(await row.locator('.rd-short').textContent(), /Permit for Japan by 26 Jun/);
  await row.locator('[data-action="md-open"]').click();
  await page.waitForSelector('.md-sheet .md-apply');
  const t = await page.textContent('.md-sheet .md-kinds');
  assert.match(t, /Permit first/);
  assert.match(t, /Tramadol: fine up to a month/);
  assert.match(t, /Apply by 26 Jun/);
  assert.match(t, /Up to a month is fine/);
  assert.match(
    JSON.stringify(await page.evaluate(() => pkList().groups)),
    /Doctor’s note and prescription copies/,
  );
  assert.deepEqual(page.errors, []);
});

test('A plain trip: daily pills are fine, CBD stays home (Canada’s border)', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['lisbon'], days: { lisbon: 3 }, startDate: '2027-05-01' },
    hash: '#/trip',
    tz: 'America/Toronto',
  });
  await page.clock.install({ time: new Date('2027-04-01T09:00:00') });
  await page.evaluate(() => localStorage.setItem('tr-meds', '["rx","cbd"]'));
  await page.reload();
  const row = await ready(page);
  assert.match(await row.locator('.rd-short').textContent(), /CBD or cannabis: leave home/);
  await row.locator('[data-action="md-open"]').click();
  await page.waitForSelector('.md-sheet .md-kind');
  const t = await page.textContent('.md-sheet .md-kinds');
  assert.match(t, /Fine/);
  assert.match(t, /across Canada's border is illegal/);
  assert.doesNotMatch(t, /Ask your doctor/);
  // Only Canada's own rule here: no other embassy to ask.
  assert.doesNotMatch(await page.textContent('.md-sheet'), /embassy/);
  assert.deepEqual(page.errors, []);
});

test('CBD and cold pills in Japan: leave home, with no permit link under them', async () => {
  const page = await openApp(browser, origin, { state: JP, hash: '#/trip', tz: 'America/Toronto' });
  await page.clock.install({ time: new Date('2027-05-20T09:00:00') });
  await page.evaluate(() => localStorage.setItem('tr-meds', '["cold","cbd"]'));
  await page.reload();
  const row = await ready(page);
  assert.match(
    await row.locator('.rd-short').textContent(),
    /Cold and sinus: leave home for Japan/,
  );
  await row.locator('[data-action="md-open"]').click();
  await page.waitForSelector('.md-sheet .md-kind.md-l4');
  assert.equal(await page.locator('.md-sheet .md-apply').count(), 0);
  // Nothing to apply for, so the row has no early due date.
  assert.equal(await page.evaluate(() => mdReadyRow().due), undefined);
  assert.deepEqual(page.errors, []);
});

test('Pill times: 8:00 at home in Toronto is 21:00 in Tokyo; Today leads before it', async () => {
  const page = await openApp(browser, origin, { state: JP, hash: '#/trip', tz: 'America/Toronto' });
  await page.clock.install({ time: new Date('2027-05-20T09:00:00') });
  await page.reload();
  await ready(page);
  await page.evaluate(() => localStorage.setItem('tr-home-tz', 'America/Toronto'));
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => mdOpen());
  await page.click('.md-fold summary');
  await page.fill('#md-pill', '08:00');
  await page.dispatchEvent('#md-pill', 'change');
  await page.waitForSelector('.md-times');
  assert.match(await page.textContent('.md-times'), /Home\s*08:00.*Tokyo\s*21:00/s);
  assert.deepEqual(page.errors, []);

  // On the trip, the phone in Tokyo at 19:30: the medicine line leads Today.
  const there = await openApp(browser, origin, { state: JP, hash: '#/trip', tz: 'Asia/Tokyo' });
  await there.evaluate(() => {
    localStorage.setItem('tr-home-tz', 'America/Toronto');
    localStorage.setItem('tr-pill', '08:00');
  });
  await there.clock.install({ time: new Date('2027-07-11T19:30:00+09:00') });
  await there.reload();
  await there.waitForSelector('.rd-today');
  await there.waitForFunction(() => typeof mdTodayHtml === 'function' && moreDone);
  assert.match(await there.textContent('.rd-today .rd-now'), /Medicine at 9 pm here 8 am at home/);
  assert.deepEqual(there.errors, []);
});
