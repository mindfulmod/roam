// Browser checks for Easy on the legs (src/legs.js, data/legs.json): the Practical card's tags,
// easier ways and sights by effort, the climb row in a place sheet, Today's walking line and the
// "Go easy on my legs" switch that turns long walks between stops into rides. Run `npm run build`
// first.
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

test('Kyoto card: hills, underfoot, lifts, easier ways, Fushimi Inari as a real climb', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto?tab=arrival&card=all' });
  await page.waitForSelector('#qg-legs');
  const tags = await page.$$eval('#qg-legs .ez-tags b', (l) => l.map((x) => x.textContent));
  assert.deepEqual(tags.slice(0, 2), ['Some hills', 'Some gravel or cobbles']);
  assert.match(tags[2], /Subway has lifts/);
  assert.match(await page.textContent('#pr-legs .pr-fact'), /Some hills · lifts at most stations/);
  // The real climbs are open first, with their easier way.
  const hard = page.locator('#qg-legs .ez-fold[open] .ez-row');
  assert.match(await hard.first().textContent(), /Fushimi Inari.*Yotsutsuji/);
  assert.match(await page.textContent('#qg-legs .ez-more summary'), /Where to sit/);
  assert.match(await page.textContent('#qg-legs .mv-fine'), /JNTO/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('Paris says only line 14 is step-free; Venice has no lift tag; Jiufen has no card', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/paris?tab=arrival&card=all' });
  await page.waitForSelector('#qg-legs');
  assert.match(await page.textContent('#qg-legs .ez-tags'), /Only metro line 14/);
  await page.evaluate(() => (location.hash = '#/city/venice?tab=arrival&card=all'));
  await page.waitForFunction(() => document.querySelector('#qg-legs h3')?.id === 'ez-h-venice');
  assert.equal(await page.locator('#qg-legs .ez-tags .en-tag').count(), 2);
  assert.match(await page.textContent('#qg-legs'), /Waterbuses are the step-free way/);
  await page.evaluate(() => (location.hash = '#/city/jiufen?tab=arrival&card=all'));
  await page.waitForFunction(() => document.querySelector('.pr-board')?.dataset.city === 'jiufen');
  assert.ok(!(await page.$('#qg-legs')));
  assert.ok(!(await page.$('#pr-legs')));
  assert.deepEqual(page.errors, []);
});

test('place sheet: a climb and its easier way; an easy sight says so', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.click('[data-id="kyoto-fushimi"]');
  await page.waitForSelector('.ez-place');
  assert.match(await page.textContent('.ez-place'), /A real climb.*Yotsutsuji/);
  await page.evaluate(() => openPlace('kyoto-philosophers-path'));
  await page.waitForFunction(() =>
    /Easy on the legs/.test(document.querySelector('.ez-place')?.textContent),
  );
  assert.deepEqual(page.errors, []);
});

const KYOTO = {
  trip: ['kyoto'],
  days: { kyoto: 3 },
  startDate: '2027-07-10',
  stays: { kyoto: { label: 'Inn', lat: 34.9765, lon: 135.77 } },
};
async function at(clock) {
  const page = await openApp(browser, origin, { state: KYOTO, hash: '#/trip' });
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.rd-today');
  return page;
}

test('Today: the Fushimi day leads with the climb; going easy turns long walks into rides', async () => {
  const page = await at('2027-07-11T08:00:00');
  await page.waitForSelector('.rd-now .ez-today');
  assert.match(await page.textContent('.rd-now .ez-climb'), /Fushimi Inari Taisha.*A real climb/);
  const walks = () =>
    page.$$eval('.rd-today .mv-leg.mv-walk b', (l) => l.map((x) => Number(x.textContent)));
  const before = await walks();
  assert.ok(
    before.some((m) => m > 10),
    `walks before: ${before}`,
  );
  // The switch waits in More for today: the morning only says what the day asks.
  assert.equal(await page.locator('.rd-now .ez-easy').count(), 0);
  await page.click('.rd-more > summary');
  await page.click('.rd-more .ez-easy');
  await page.waitForSelector('.rd-today .ez-easy[aria-pressed="true"]');
  const after = await walks();
  assert.ok(
    after.every((m) => m <= 10),
    `walks after: ${after}`,
  );
  assert.ok(after.length <= before.length);
  assert.match(await page.textContent('.rd-now .ez-walk'), /going easy/);
  // The switch is the same one on the city's card, and it stays on after a reload.
  await page.reload();
  await page.waitForSelector('.rd-today .ez-easy[aria-pressed="true"]', { state: 'attached' });
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Today in the evening: the walking line waits in More for today', async () => {
  const page = await at('2027-07-11T19:00:00');
  assert.equal(await page.locator('.rd-now .ez-today').count(), 0);
  assert.equal(await page.locator('.rd-more .ez-today').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a sit-down on the way: one of our places near the middle, else cafés in Maps', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForFunction(() => typeof ezRestPick === 'function' && P['kyoto-gion-tokuya']);
  const pick = await page.evaluate(() => {
    const r = ezRestPick(
      C.kyoto,
      ['kyoto-kiyomizu', 'kyoto-gion', 'kyoto-sanjusangen-do'].map((id) => P[id]),
    );
    return r && [r.p.id, r.near.id, r.min];
  });
  assert.equal(pick?.[0], 'kyoto-gion-tokuya');
  // Not a heavy day (no climb, short walks, not going easy): nothing to add.
  assert.equal(
    await page.evaluate(() => ezRestHtml(C.kyoto, [P['kyoto-gion'], P['kyoto-gion-tokuya']])),
    '',
  );
  assert.deepEqual(page.errors, []);
});

test('Today and the day plan offer a sit-down on a heavy day', async () => {
  const page = await at('2027-07-11T08:00:00');
  const rest = page.locator('.rd-now .ez-today .ez-rest');
  assert.match(await rest.textContent(), /A sit-down on the way.*Cafés nearby/);
  assert.match(await rest.getAttribute('href'), /google\.com\/maps\/search\/cafe\/@34\.96/);
  // The day plan shows it on the Fushimi day too.
  assert.equal((await page.locator('.daycard .ez-rest').count()) >= 1, true);
  assert.deepEqual(page.errors, []);
  await page.close();
});
