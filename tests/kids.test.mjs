// Browser checks for With kids (src/kids.js, data/kids.json): the card on the Practical tab, the
// Kids along switch, lighter days in the plan, Kids' papers in Ready to go and the packing list.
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

test('city page: With kids for Tokyo', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/tokyo?tab=arrival&card=all',
  });
  await page.waitForSelector('.kidscard');
  assert.ok(Boolean(await page.$('#pr-solo + #pr-kids')) || Boolean(await page.$('#pr-kids')));
  assert.match(await page.textContent('.kd-wel'), /Kids welcome almost everywhere/);
  assert.equal((await page.$$('.kd-wel .kd-faces i.on')).length, 3);
  const facts = await page.textContent('.kd-facts');
  assert.match(facts, /conveyor sushi/);
  assert.match(facts, /under 6 free/);
  const pics = await page.$$eval('.kd-pics .so-pic', (b) => b.map((x) => x.dataset.id));
  assert.equal(pics.length, 4);
  assert.ok(pics.includes('tokyo-teamlab'));
  const links = await page.$$eval('.kidscard .so-meet', (a) => a.map((x) => x.href));
  assert.equal(links.length, 3);
  assert.match(links[0], /google\.com\/maps\/search\/\?api=1&query=playground%20Tokyo/);
  // Not on the trip: no Kids along switch here.
  assert.ok(!(await page.$('.kd-along')));
  await page.click('.kd-apart > summary');
  assert.match(await page.textContent('.kd-apart'), /A photo of them each morning/);
  assert.ok(Boolean(await page.$('.kd-apart [data-action="help"]')));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(page.errors, []);
});

test('a country without fare facts shows two facts; a city with one kid sight shows it', async () => {
  const page = await openApp(browser, origin, {
    state: {},
    hash: '#/city/kathmandu?tab=arrival&card=all',
  });
  await page.waitForSelector('.kidscard');
  assert.equal((await page.$$('.kd-facts li')).length, 2);
  assert.equal((await page.$$('.kd-wel .kd-faces i.on')).length, 2);
  assert.equal((await page.$$('.kd-pics .so-pic')).length, 1);
  assert.deepEqual(page.errors, []);
});

test('Kids along: lighter days, papers in Ready to go, kid things to pack', async () => {
  const state = { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-07-10', pace: 'full' };
  const page = await openApp(browser, origin, { state, hash: '#/city/tokyo?tab=arrival&card=all' });
  await page.clock.install({ time: new Date('2027-06-01T10:00:00') });
  await page.reload();
  await page.waitForSelector('.kd-along');
  await page.click('.kd-set[data-v="small"]');
  assert.equal(await page.getAttribute('.kd-set[data-v="small"]', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => S.kids), 'small');
  await page.evaluate(() => (location.hash = '#/trip'));
  await page.waitForSelector('.trippage .tripcover');
  await page.evaluate(() => (location.hash = '#/trip?tab=plan'));
  await page.waitForSelector('#day-plans');
  assert.match(await page.textContent('.kd-pace'), /two big things/);
  const most = await page.$$eval('details.daycard', (d) =>
    Math.max(
      ...d.map(
        (x) => [...x.querySelectorAll('.day-stop')].filter((e) => !e.closest('.day-extras')).length,
      ),
    ),
  );
  assert.ok(most <= 2, `at most two stops a day, got ${most}`);
  assert.equal(await page.inputValue('#trip-kids'), 'small');
  await page.evaluate(() => (location.hash = '#/trip'));
  await page.waitForSelector('.rd-ready');
  assert.match(
    await page.textContent('.rd-row:has(input[data-checklist="rd-kids"])'),
    /A passport for each child/,
  );
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  await page.evaluate(() => document.querySelector('[data-action="pk-open"]').click());
  await page.waitForSelector('.pk-sheet');
  assert.match(await page.textContent('.pk-sheet'), /Snacks that don’t squash or spill/);
  assert.deepEqual(page.errors, []);
});

test('no kids: the plan keeps its pace and no kid rows', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-07-10', pace: 'full' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-06-01T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  assert.ok(!(await page.$('input[data-checklist="rd-kids"]')));
  assert.ok(!(await page.$('.kd-pace')));
  assert.deepEqual(page.errors, []);
});
