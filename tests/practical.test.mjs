// Browser checks for the Practical tab board (src/practical.js): every card folds into a picture
// tile, a tap opens it across the row, links open one tile, the trip's part leads, and facts that
// used to repeat between cards are said once. Run `npm run build` first.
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

const TRIP = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 3, kyoto: 2, osaka: 2 },
  startDate: '2027-07-10',
};
const phases = (page) => page.$$eval('.pr-ph', (hs) => hs.map((h) => h.firstChild.textContent));

test('Practical tab: picture tiles in trip order, all folded, short', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/tokyo?tab=arrival',
    viewport: { width: 360, height: 740 },
  });
  await page.waitForSelector('.pr-board');
  assert.deepEqual(await phases(page), [
    'Before you go',
    'Arriving',
    'Out and about',
    'Food and people',
    'Help and going home',
  ]);
  const keys = await page.$$eval('.pr-tile', (t) => t.map((x) => x.dataset.key));
  for (const k of [
    'guide',
    'entry',
    'wx',
    'money',
    'connect',
    'arrive',
    'stay',
    'around',
    'eat',
    'help',
    'leave',
  ])
    assert.ok(keys.includes(k), k);
  // Nothing open; each tile has a picture, a name and a fact, and is a big enough tap.
  assert.equal(await page.$('.pr-tile[open]'), null);
  for (const t of await page.$$('.pr-tile')) {
    assert.ok(await t.$('.pr-pic > *'));
    assert.ok((await t.$eval('.pr-words b', (b) => b.textContent.trim())).length);
    const box = await (await t.$('summary')).boundingBox();
    assert.ok(box.height >= 44 && box.width >= 120, JSON.stringify(box));
  }
  assert.match(await page.textContent('#pr-money .pr-fact'), /¥8,700–19,000 a day/);
  assert.match(await page.textContent('#pr-arrive .pr-fact'), /HND · NRT/);
  // The quick guide tile puts one fact a line, no dot left at the start of a line.
  assert.deepEqual(await page.$$eval('#pr-guide .pr-line', (l) => l.map((x) => x.textContent)), [
    'Pickpockets: low',
    'English: some',
  ]);
  assert.match(await page.textContent('#pr-connect .pr-fact'), /No adapter needed/);
  // Each folded tile gives an answer, not a count: the visa and stay, the best months, the next
  // festival, the first area, the first "do", when to be at the airport.
  const fact = (k) => page.textContent(`#pr-${k} .pr-fact`);
  assert.match(await fact('entry'), /No visa.*Up to 90 days/);
  assert.match(await fact('wx'), /Best Mar to May/);
  assert.match(await fact('events'), /, [A-Z][a-z]{2}\+\d+ more/);
  assert.match(await fact('stay'), /^Shinjuku \+3$/);
  assert.match(await fact('manners'), /Shoes off/);
  assert.match(await fact('fair'), /Fixed prices.*Taxi: meter on/);
  assert.match(await fact('leave'), /Airport 3 h before.*Tax back: from ¥5,000/);
  // A day runs morning to night: getting around first, after dark last.
  assert.deepEqual(
    await page.$$eval('#pr-h-days + .pr-grid > .pr-tile', (t) => t.map((x) => x.dataset.key)),
    ['around', 'drive', 'loo', 'wash', 'bugs', 'legs', 'smoke', 'drone', 'safe'],
  );
  // Two tiles a row on a phone; the whole board is far shorter than the cards were.
  const [a, b] = await page.$$('#pr-h-before + .pr-grid > .pr-tile');
  assert.equal((await a.boundingBox()).y, (await b.boundingBox()).y);
  // (1,800: Sleeping well added a row under Arriving, #374; 1,950: Driving here a row under Out
  // and about; 2,100: Clean clothes and Bites and bugs a row there too; 2,250: If the ground
  // shakes, a row under Help and going home in quake countries; 2,400: LGBTQ+ travellers, a row
  // under Food and people; 2,550: A drink here and Smoking and vapes, a row under Out and
  // about; 2,700: Food in your bag, a row under Arriving; 2,850: Holidays and days off, a row
  // under Before you go; 3,000: When things open, a row under Food and people; 3,150: Flying a
  // drone, a row under Out and about.)
  const tall = (await (await page.$('.pr-board')).boundingBox()).height;
  assert.ok(tall < 3150, String(tall));
  // A tap opens the card across the row with its own subtitle on the bar.
  await page.click('#pr-entry > summary');
  await page.waitForSelector('#qg-entry', { state: 'visible' });
  const open = await (await page.$('#pr-entry')).boundingBox();
  assert.ok(open.width > 300);
  assert.match(await page.textContent('#pr-entry .pr-sub'), /Getting into Japan/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  // Open all, then fold all.
  await page.click('[data-action="pr-all"]');
  assert.equal(await page.$('.pr-tile:not([open])'), null);
  await page.click('[data-action="pr-all"]');
  assert.equal(await page.$('.pr-tile[open]'), null);
  assert.deepEqual(page.errors, []);
});

test('Practical tab: each fact said once across the cards', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo?tab=arrival&card=all' });
  await page.waitForSelector('#city-help', { state: 'visible' });
  // Something feels off points to After dark's tricks instead of listing them again.
  assert.equal(await page.$('#city-help .sf-list'), null);
  assert.match(
    await page.textContent('#city-help #help-scam'),
    /Pickpockets: low\.\s*Tricks to know \(1\)/,
  );
  // Money leaves "which money to pick" to Fair prices and tax back to Going home.
  const tips = await page.textContent('#city-money .mn-tips');
  assert.doesNotMatch(tips, /pick the local currency|Tax-free/);
  assert.match(await page.textContent('.fr-dcc'), /Japanese yen/);
  assert.match(await page.textContent('.leavecard'), /Tax back/);
  assert.deepEqual(page.errors, []);
});

test('Practical tab: a link opens one tile; a quick guide stamp opens the tile holding its row', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo?tab=arrival&card=money' });
  await page.waitForSelector('#city-money', { state: 'visible' });
  assert.equal(await page.$$eval('.pr-tile[open]', (t) => t.length), 1);
  await page.evaluate(() => (location.hash = '#/city/tokyo'));
  await page.waitForSelector('.qg-stamp.qg-transit-5');
  await page.click('.qg-stamp.qg-transit-5');
  await page.waitForSelector('#pr-around[open] #qg-transit[open].qg-flash');
  assert.deepEqual(page.errors, []);
});

test('Practical tab: the part of the trip you are in comes first', async () => {
  const at = async (hash, time) => {
    const page = await openApp(browser, origin, { state: TRIP, hash });
    await page.clock.install({ time: new Date(time) });
    await page.reload();
    await page.waitForSelector('.pr-board');
    const r = [await phases(page), await page.textContent('.pr-phase.now .pr-nowtag')];
    await page.context().close();
    return r;
  };
  let [p, tag] = await at('#/city/tokyo?tab=arrival', '2027-07-11T10:00:00');
  assert.deepEqual(p.slice(0, 2), ['Out and about', 'Food and people']);
  assert.match(tag, /You are here/);
  [p, tag] = await at('#/city/kyoto?tab=arrival', '2027-07-11T10:00:00');
  assert.equal(p[0], 'Arriving');
  assert.match(tag, /You arrive soon/);
  [p, tag] = await at('#/city/osaka?tab=arrival', '2027-07-18T10:00:00');
  assert.equal(p[0], 'Help and going home');
  assert.match(tag, /Your last day/);
  [p, tag] = await at('#/city/osaka?tab=arrival', '2027-06-01T10:00:00');
  assert.equal(p[0], 'Before you go');
  assert.match(tag, /Your trip is coming/);
});

test('Practical tab: facts once each across the cards', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo?tab=arrival&card=all' });
  await page.waitForSelector('.moneycard');
  // Tipping, cash or card: only in Money (the full words in its tips).
  assert.equal(await page.$('#qg-tip'), null);
  assert.equal(await page.$('#qg-pay'), null);
  assert.match(await page.textContent('.mn-tips'), /tip/i);
  // Emergency numbers: only as call buttons in Something wrong?
  assert.doesNotMatch(
    (await page.$$eval('#city-guide .qg-tag', (t) => t.map((x) => x.textContent))).join(' '),
    /Emergency/,
  );
  // The side of the road: only in Driving here (src/drive.js), drawn.
  assert.match(await page.textContent('.drivecard .dv-side'), /Keep left/);
  assert.equal(await page.$('#city-guide .qg-tags'), null);
  assert.match(await page.textContent('.helpcard'), /110/);
  // "Without a car" lives in Getting around, What to eat in How eating works.
  assert.equal(await page.$('#city-guide #qg-transit'), null);
  assert.ok(await page.$('.aroundcard #qg-transit'));
  assert.equal(await page.$('#city-guide #qg-food'), null);
  // The When to go note sits in the weather tile.
  assert.ok(await page.$('#pr-wx .pr-when'));
  assert.deepEqual(page.errors, []);
});

test('Practical tab: tile facts answer, with no bracket left open or sign lowered', async () => {
  const fact = async (page, key) =>
    (await page.textContent(`#pr-${key} .pr-fact`).catch(() => '')) || '';
  const page = await openApp(browser, origin, { hash: '#/city/delhi?tab=arrival' });
  await page.waitForSelector('.pr-board');
  // "112 (100 police, 102 ambulance)" shows as 112, not "112 (100 police".
  assert.equal(await fact(page, 'help'), '112');
  // Every city says when to be at the airport, as its card does.
  assert.match(await fact(page, 'leave'), /^Airport \d h before/);
  for (const [cid, check] of [
    ['melbourne', (f) => assert.match(f.leave, /from A\$300/)],
    ['springdale', (f) => assert.doesNotMatch(f.manners, /^Tip/)],
    ['karbala', (f) => assert.equal(f.help, 'Call your insurer first')],
  ]) {
    await page.goto(`${origin}/#/city/${cid}?tab=arrival`);
    await page.reload();
    await page.waitForSelector('.pr-board');
    check({
      leave: await fact(page, 'leave'),
      manners: await fact(page, 'manners'),
      help: await fact(page, 'help'),
    });
  }
  assert.deepEqual(page.errors, []);
});

test('Practical tab: a city with no quick guide keeps its notes as tiles', async () => {
  const id = await (async () => {
    const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
    await page.waitForFunction(() => typeof C !== 'undefined' && C.tokyo?.items?.length);
    const r = await page.evaluate(
      () => Object.values(C).find((c) => !c.guide && !c.countryGuide && c.gettingAround)?.id || '',
    );
    await page.context().close();
    return r;
  })();
  if (!id) return; // every city has a guide now
  const page = await openApp(browser, origin, { hash: `#/city/${id}?tab=arrival` });
  await page.waitForSelector('#pr-oldaround');
  assert.deepEqual(page.errors, []);
});
