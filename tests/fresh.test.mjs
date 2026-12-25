// Browser checks for finding ideas with no plan (src/fresh.js): home's six cities change by day, say
// why they are there and are mostly not the famous ones; "Six others" deals again; the big picture
// opens its city; the empty search box offers things to ask for. Run `npm run build` first.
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
async function at(time, state, motion = false) {
  const page = await openApp(browser, origin, { state, motion });
  await page.clock.setFixedTime(new Date(time));
  // The first load, at the real date, dealt a deck of its own.
  await page.evaluate(() => localStorage.removeItem('tr-fresh'));
  await page.reload();
  await page.waitForSelector('.freshcard');
  return page;
}
const six = (page) => page.$$eval('.freshcard', (l) => l.map((x) => x.dataset.id));

test('six for today: another six tomorrow, the same six today, each with its reason', async () => {
  const page = await at('2027-03-02T10:00:00');
  const today = await six(page);
  assert.equal(today.length, 6);
  for (const why of await page.locator('.fr-why').allInnerTexts()) assert.match(why, /\w{3}/);
  await page.reload();
  await page.waitForSelector('.freshcard');
  assert.deepEqual(await six(page), today, 'changed within the day');
  await page.clock.setFixedTime(new Date('2027-03-03T10:00:00'));
  await page.reload();
  await page.waitForSelector('.freshcard');
  const next = await six(page);
  assert.ok(next.filter((id) => today.includes(id)).length <= 2, 'the same cities again');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the deck keeps its rules on every month and many days', async () => {
  const page = await at('2027-03-02T10:00:00');
  const bad = await page.evaluate(() => {
    const out = [];
    const real = Date;
    for (let m = 1; m <= 12; m++)
      for (let d = 1; d < 28; d += 5) {
        const at = new real(2027, m - 1, d, 12);
        window.Date = class extends real {
          constructor(...a) {
            super(...(a.length ? a : [at]));
          }
        };
        const hand = freshDeck(m).slice(0, 6),
          say = (t) => out.push(`${m}/${d} ${t}: ${hand.map((x) => x.c.id)}`);
        if (hand.length !== 6) say('not six');
        if (hand.filter((x) => x.known).length > 1) say('famous');
        if (new Set(hand.map((x) => x.c.country)).size < 6) say('country twice');
        if (new Set(hand.map((x) => x.tag || x.text)).size < 6) say('same reason twice');
        if (hand.some((x) => x.c.warned)) say('advised against');
        if (
          hand.some(
            (x) => !bestIn(x.c, m) && !x.c.feel.some((t) => feelSeason(x.c, t)?.includes(m)),
          )
        )
          say('out of season');
        if (hand.some((x) => /undefined|null/.test(x.text))) say(hand.map((x) => x.text).join());
      }
    window.Date = real;
    return out;
  });
  assert.deepEqual(bad, []);
  await page.context().close();
});

test('a saved city brings a few like it, never itself', async () => {
  const page = await at('2027-04-02T10:00:00', { saved: ['kyoto-fushimi'] });
  const texts = (await page.locator('.fr-why').allInnerTexts()).filter((t) => /Like Kyoto/.test(t));
  assert.ok(texts.length >= 1 && texts.length <= 2, texts.join(' / '));
  assert.ok(!(await six(page)).includes('kyoto'));
  await page.context().close();
});

for (const motion of [false, true])
  test(`six others: new cities, said aloud, and Back keeps them${motion ? ' (cards turning)' : ''}`, async () => {
    const page = await openApp(browser, origin, { motion });
    await page.waitForSelector('.freshcard');
    const was = await six(page);
    await page.locator('.fr-deal').click();
    await page.waitForFunction(() => document.querySelector('.freshrow [role=status]').textContent);
    const now = await six(page);
    assert.equal(now.length, 6);
    assert.ok(!now.some((id) => was.includes(id)));
    assert.equal(await page.locator('.fr-back').count(), 0);
    await page.locator('.freshcard .cardlink').first().click();
    await page.waitForFunction(() => location.hash.startsWith('#/city/'));
    await page.goBack();
    await page.waitForSelector('.freshcard');
    assert.deepEqual(await six(page), now);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

test('a month moves the six and the feels together; Most loved is one pick away', async () => {
  const page = await openApp(browser, origin);
  await page.waitForSelector('.freshcard');
  await page.selectOption('#month-pick', '5');
  await page.waitForFunction(() => /May/.test(document.querySelector('.feelrow h2').textContent));
  // textContent, not innerText: a row below the screen has no drawn text for its first frames
  // (content-visibility in src/styles.css).
  assert.equal((await page.textContent('.freshrow h2')).trim(), 'Six for May');
  await page.selectOption('#browse-sort', 'tourism');
  await page.waitForFunction(() => !document.querySelector('.freshrow'));
  // textContent: a row the browser has not painted yet (content-visibility) has no innerText.
  assert.match(await page.textContent('#browse-results'), /Most loved worldwide/);
  await page.context().close();
});

test('the home picture names its city and opens it', async () => {
  const page = await openApp(browser, origin);
  assert.equal((await page.innerText('.hero-where')).trim(), 'Kyoto');
  await page.click('.hero-where');
  await page.waitForFunction(() => location.hash === '#/city/kyoto');
  await page.context().close();
});

test('an empty search box offers things to ask for, and each opens picks', async () => {
  const page = await openApp(browser, origin);
  await page.waitForFunction(() => codeDone);
  await page.click('#browse-search');
  const asks = page.locator('#search-suggest [data-asked]');
  await asks.first().waitFor();
  assert.equal(await asks.count(), 3);
  await asks.last().click();
  await page.waitForSelector('#choose-results .pickcard');
  assert.equal(await page.evaluate(() => location.hash), '#/choose');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
