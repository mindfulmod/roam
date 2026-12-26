// Browser checks for the Practical tab board (src/practical.js): the topics this trip
// needs show as picture tiles (src/practical-fit.js), serious things sit in "Know first", every
// other card waits in "more topics"; a tap opens a card across the row, links open one, the trip's
// part leads, and facts that used to repeat between cards are said once. Run `npm run build` first.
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
const phases = (page) =>
  page.$$eval('.pr-more .pr-ph', (hs) => hs.map((h) => h.firstChild.textContent));
const shown = (page) => page.$$eval('.pr-main .pr-tile', (t) => t.map((x) => x.dataset.key));

test('Practical tab: a few tiles, the rest in trip order behind one bar', async () => {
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
  // Just looking: the basics, eight tiles, and everything else one tap away.
  assert.deepEqual(await shown(page), [
    'guide',
    'entry',
    'wx',
    'money',
    'stay',
    'around',
    'eat',
    'help',
  ]);
  const tall = (await (await page.$('.pr-board')).boundingBox()).height;
  assert.ok(tall < 1200, String(tall));
  assert.match(await page.textContent('.pr-more > summary'), /25 more topics/);
  assert.equal(await page.isVisible('#pr-drone'), false);
  await page.click('.pr-more > summary');
  assert.equal(await page.isVisible('#pr-drone'), true);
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
  // What a day costs is above the tabs; the tile says how you pay and tip.
  assert.match(await page.textContent('#pr-money .pr-fact'), /Card and cash\s*No tipping/);
  assert.match(await page.textContent('#pr-arrive .pr-fact'), /HND · NRT/);
  // The quick guide tile puts one line a topic. How safe and how much English are in the stamps above.
  assert.deepEqual(await page.$$eval('#pr-guide .pr-line', (l) => l.map((x) => x.textContent)), [
    'Local rules',
    'What to pack',
  ]);
  assert.match(await page.textContent('.qg-stamps'), /Pickpockets: low.*English: some/);
  assert.match(await page.textContent('#pr-connect .pr-fact'), /No adapter needed/);
  // Each folded tile gives an answer, not a count: the visa and stay, the best months, the next
  // festival, the first area, the first "do", when to be at the airport.
  const fact = (k) => page.textContent(`#pr-${k} .pr-fact`);
  assert.match(await fact('entry'), /No visa.*Up to 90 days/);
  assert.match(await fact('wx'), /Highs 9° to 31°/);
  assert.match(await fact('events'), /, [A-Z][a-z]{2}\+\d+ more/);
  assert.match(await fact('stay'), /^Shinjuku \+3$/);
  assert.match(await fact('manners'), /Shoes off/);
  assert.match(await fact('fair'), /Fixed prices.*Taxi: meter on/);
  assert.match(await fact('leave'), /Airport 3 h before.*Tax back: from ¥5,000/);
  // A day runs morning to night: after dark last.
  assert.deepEqual(
    await page.$$eval('#pr-h-days + .pr-grid > .pr-tile', (t) => t.map((x) => x.dataset.key)),
    ['drive', 'loo', 'wash', 'bugs', 'legs', 'smoke', 'drone', 'safe'],
  );
  // Two tiles a row on a phone.
  const [a, b] = await page.$$('.pr-main .pr-tile');
  assert.equal((await a.boundingBox()).y, (await b.boundingBox()).y);
  // A tap opens the card across the row ; its bar says its name once.
  await page.click('#pr-entry > summary');
  await page.waitForSelector('#qg-entry', { state: 'visible' });
  const open = await (await page.$('#pr-entry')).boundingBox();
  assert.ok(open.width > 300);
  assert.equal(await page.locator('#pr-entry .pr-sub').count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  // Open all, then fold all.
  await page.click('[data-action="pr-all"]');
  assert.equal(await page.$('.pr-tile:not([open])'), null);
  await page.click('[data-action="pr-all"]');
  assert.equal(await page.$('.pr-tile[open]'), null);
  assert.equal(await page.isVisible('#pr-drone'), false);
  assert.deepEqual(page.errors, []);
});

test('Practical tab: serious things stay in view, and lead to their cards', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/cairo?tab=arrival' });
  await page.waitForSelector('.kf');
  // The words show before any tap: visa, health, laws and the numbers to call.
  const words = await page.innerText('.kf');
  for (const w of [
    /visa at the airport/,
    /Bottled water only/,
    /Don’t pet animals/,
    /No vapes/,
    /No drones/,
    /Same-sex relations illegal/,
    /Some medicines banned/,
    /Local rules/,
    /122\s*Police/,
  ])
    assert.match(words, w);
  assert.ok(Boolean(await page.$('.kf-calls a[href="tel:123"]')));
  // A chip opens its card, even one waiting in the list, or the quick guide row it came from.
  await page.click('.kf-row:has([data-key="smoke"]) > summary');
  await page.click('.kf-chip[data-key="smoke"]');
  await page.waitForSelector('.pr-more[open] #pr-smoke[open] .smcard', { state: 'visible' });
  await page.click('.kf-chip[data-row="rules"]');
  await page.waitForSelector('#pr-guide[open] #qg-rules[open]', { state: 'visible' });
  // A country Canada says to avoid says so here.
  const words2 = await page.evaluate(() => {
    const c = {
      ...C.cairo,
      countryGuide: { ...C.cairo.countryGuide, advisory: [3, '2026-12-01'] },
    };
    return knowHtml(c, prTiles(c), '');
  });
  assert.match(words2, /Avoid non-essential travel/);
  assert.deepEqual(page.errors, []);
});

test('Practical tab: who is going and when brings topics up', async () => {
  const page = await openApp(browser, origin, {
    state: { ...TRIP, startDate: '2027-08-11', kids: 'small' },
    hash: '#/city/tokyo?tab=arrival',
  });
  await page.waitForSelector('.pr-board');
  const keys = await shown(page);
  // Kids along, Mountain Day and festivals on these dates; no drone.
  for (const k of ['kids', 'legs', 'hol', 'events', 'connect', 'arrive'])
    assert.ok(keys.includes(k), k);
  assert.ok(!keys.includes('drone'));
  // Every topic is in one place or the other, never both, never lost.
  const [all, unique, want] = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('.pr-tile')].map((t) => t.dataset.key);
    return [ids.length, new Set(ids).size, prTiles(C.tokyo).length];
  });
  assert.equal(all, unique);
  assert.equal(all, want);
  assert.deepEqual(page.errors, []);
});

test('Practical tab: picking a month brings its festivals up, and keeps an open card open', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo?tab=arrival' });
  await page.waitForSelector('.pr-board');
  assert.ok(!(await shown(page)).includes('events'));
  await page.click('#pr-money > summary');
  await page.evaluate(() => setMonth(5));
  assert.ok((await shown(page)).includes('events'));
  assert.ok(Boolean(await page.$('#pr-money[open]')));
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
    const r = [await shown(page), await page.textContent('.pr-main .pr-nowtag')];
    await page.context().close();
    return r;
  };
  let [p, tag] = await at('#/city/tokyo?tab=arrival', '2027-07-11T10:00:00');
  assert.equal(p[0], 'around');
  assert.ok(p.includes('hours') && !p.includes('entry'), String(p));
  assert.match(tag, /You are here/);
  [p, tag] = await at('#/city/kyoto?tab=arrival', '2027-07-11T10:00:00');
  assert.equal(p[0], 'arrive');
  assert.match(tag, /You arrive soon/);
  [p, tag] = await at('#/city/osaka?tab=arrival', '2027-07-18T10:00:00');
  assert.deepEqual(p.slice(0, 2), ['help', 'leave']);
  assert.match(tag, /Your last day/);
  [p, tag] = await at('#/city/osaka?tab=arrival', '2027-06-01T10:00:00');
  assert.equal(p[0], 'guide');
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
  // The number to call is a button in Know first; the tile says what it helps with.
  const calls = () => page.textContent('.kf-calls');
  assert.match(await calls(), /112/);
  assert.doesNotMatch(await fact(page, 'help'), /\d/);
  // Every city says when to be at the airport, as its card does.
  assert.match(await fact(page, 'leave'), /^Airport \d h before/);
  for (const [cid, check] of [
    ['melbourne', (f) => assert.match(f.leave, /from A\$300/)],
    ['springdale', (f) => assert.doesNotMatch(f.manners, /^Tip/)],
    ['karbala', (f) => assert.match(f.calls, /911/)],
  ]) {
    await page.goto(`${origin}/#/city/${cid}?tab=arrival`);
    await page.reload();
    await page.waitForSelector('.pr-board');
    check({
      leave: await fact(page, 'leave'),
      manners: await fact(page, 'manners'),
      calls: await calls(),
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
