// Browser checks for the forgiving search boxes (forgive() in src/choose.js): accents, word order
// and small slips all find the place, names lead, close spellings say so, and a search that finds
// nothing in a city offers the same words elsewhere. Run `npm run build` first.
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

const names = (page, sel) => page.$$eval(sel, (els) => els.map((e) => e.textContent.trim()));

test('city page search: word order, slips, other tabs, other cities', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
  const search = async (q) => {
    await page.fill('#place-search', q);
    await page.waitForTimeout(120);
  };
  await search('tower tokyo');
  assert.equal((await names(page, '#city-places .placecard h3'))[0], 'Tokyo Tower');
  assert.equal(await page.locator('#city-places .close-note').count(), 0);

  await search('skytre');
  assert.ok((await names(page, '#city-places .placecard h3')).includes('Tokyo Skytree'));

  await search('tokio towr');
  assert.match(await page.locator('#city-places .close-note').innerText(), /Closest to/);
  assert.equal((await names(page, '#city-places .placecard h3'))[0], 'Tokyo Tower');
  assert.equal(await page.locator('#place-result-count').innerText(), '');

  // Ramen is on the Food tab: the Sights tab points there instead of saying nothing.
  await search('ramen');
  assert.match(await page.locator('.not-here h3').innerText(), /Not with these filters/);
  assert.ok((await page.locator('.nh-list button[data-action="place"]').count()) > 0);

  // Not in Tokyo at all: the Eiffel Tower in Paris, one tap away.
  await search('eiffel');
  assert.match(await page.locator('.not-here h3').innerText(), /Not in Tokyo/);
  assert.match(await page.locator('.nh-list').innerText(), /Eiffel Tower/);
  await page.click('.nh-list button');
  await page.waitForSelector('.modal');
  assert.match(await page.locator('.modal').innerText(), /Eiffel Tower/);
  await page.keyboard.press('Escape');

  await page.click('[data-action="clear-place-search"]');
  assert.equal(await page.inputValue('#place-search'), '');
  assert.ok((await page.locator('#city-places .placecard').count()) > 5);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('trip city picker: accents, slips, sights and nothing found', async () => {
  const page = await openApp(browser, origin, { hash: '#/trip' });
  await page.getByRole('button', { name: /Choose my own cities/ }).click();
  await page.waitForSelector('#choose-city-search');
  const pick = async (q) => {
    await page.fill('#choose-city-search', q);
    await page.waitForTimeout(120);
    return names(page, '#choose-city-list .compactcity h4');
  };
  assert.equal((await pick('malaga'))[0], 'Málaga · Costa del Sol');
  assert.equal((await pick('sao paulo'))[0], 'São Paulo');
  assert.equal((await pick('kyotto'))[0], 'Kyoto');
  assert.match(await page.locator('#choose-city-list .close-note').innerText(), /kyotto/);
  // A sight finds its city, named under it.
  assert.equal((await pick('eiffel'))[0], 'Paris');
  assert.match(
    await page.locator('#choose-city-list .compactcity p').first().innerText(),
    /Eiffel Tower is here/,
  );
  // A country's own cities come before a city with a place that has the word in its name.
  assert.equal((await pick('japan'))[0], 'Tokyo');
  assert.deepEqual(await pick('qqqzzx'), []);
  assert.equal(await page.locator('.pick-none a[href="#/choose"]').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('map search forgives accents and slips', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/map',
    viewport: { width: 1280, height: 860 },
  });
  await page.waitForSelector('#map-search');
  await page.fill('#map-search', 'sagrada famlia');
  await page.waitForSelector('#map-list .close-note');
  // Not innerText: it leaves out rows the browser has not painted yet (content-visibility), so on
  // a busy machine the list read as empty under its note.
  const list = await page.locator('#map-list').textContent();
  assert.match(list, /Closest to/);
  assert.match(list, /Sagrada Fam[ií]lia/);
  await page.fill('#map-search', 'cafe paris');
  await page.waitForTimeout(200);
  assert.ok(Number((await page.locator('#map-count').innerText()).match(/\d+/)[0]) > 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('trip city picker opens on what you liked, then a part of the world at a time', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: { saved: ['kyoto-fushimi'] },
  });
  await page.evaluate(() =>
    localStorage.setItem(
      'tr-recent',
      JSON.stringify([{ k: 'city', id: 'lisbon', at: Date.now() }]),
    ),
  );
  await page.getByRole('button', { name: /Choose my own cities/ }).click();
  await page.waitForSelector('#choose-city-list .compactcity');
  const heads = await names(page, '#choose-city-list .compact-head');
  assert.deepEqual(heads, ['From what you liked', 'Most loved first']);
  const rows = await names(page, '#choose-city-list .compactcity h4');
  assert.deepEqual(rows.slice(0, 2), ['Lisbon', 'Kyoto']);
  assert.equal(rows.filter((r) => r === 'Kyoto').length, 1, 'a liked city is not listed twice');

  await page.click('[data-action="pick-region"][data-id="Asia"]');
  const asia = await names(page, '#choose-city-list .compactcity h4');
  assert.equal(asia[0], 'Kyoto');
  assert.ok(!asia.includes('Lisbon'));
  assert.deepEqual(await names(page, '#choose-city-list .compact-head'), [
    'From what you liked',
    'Asia, most loved first',
  ]);
  await page.fill('#choose-city-search', 'paris');
  await page.waitForTimeout(120);
  assert.match(await page.locator('.pick-none').innerText(), /Not in Asia/);
  await page.click('.pick-none [data-action="pick-region"]');
  assert.equal((await names(page, '#choose-city-list .compactcity h4'))[0], 'Paris');

  await page.click('#choose-city-list .compactcity .tripadd');
  assert.match(await page.locator('#pick-finish').innerText(), /See my trip · 1 city/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('home search: a thing and a place in one line', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  const sugg = async (q) => {
    await page.fill('#browse-search', q);
    await page.waitForTimeout(300);
    return names(page, '#search-suggest [role=option] strong');
  };
  // A city narrows the places, the other words pick among them; plurals are forgiven.
  const temples = await sugg('temples kyoto');
  assert.ok(temples.length >= 3, temples.join());
  assert.ok(temples.includes('Tenryū-ji'), temples.join());
  assert.ok(
    (await page.$$eval('#search-suggest small', (s) => s.map((x) => x.textContent))).every((t) =>
      /in Kyoto$/.test(t),
    ),
  );
  assert.ok((await sugg('pizza naples')).some((n) => /pizz/i.test(n)));
  assert.ok((await sugg('museum paris')).includes('Louvre Museum'));
  // A country works too.
  assert.ok((await sugg('castle japan')).includes('Himeji Castle'));
  assert.ok((await sugg('beach thailand')).includes('Railay Beach'));
  // A city with nothing that fits is offered itself, not "Nothing matches".
  assert.deepEqual(await sugg('nightlife lisbon'), ['Lisbon']);
  assert.deepEqual(page.errors, []);
});

test('home search: one activity word finds places about it, not close spellings', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  const sugg = async (q) => {
    await page.fill('#browse-search', q);
    await page.waitForTimeout(300);
    return {
      names: await names(page, '#search-suggest [role=option] strong'),
      subs: await page.$$eval('#search-suggest small', (s) => s.map((x) => x.textContent)),
    };
  };
  // "hiking" used to show one hike, then Hemingway as "Did you mean".
  const hiking = await sugg('hiking');
  assert.ok(hiking.names.length >= 3, hiking.names.join());
  assert.ok(!hiking.names.some((n) => /hemingway/i.test(n)), hiking.names.join());
  assert.ok(!hiking.subs.some((t) => /did you mean/i.test(t)), hiking.subs.join());
  // Shortened forms take only usual endings: jumping finds ski jumps, and skiing never skink soup.
  const jumping = await sugg('jumping');
  assert.ok(
    jumping.names.some((n) => /ski jump/i.test(n)),
    jumping.names.join(),
  );
  const skiing = await sugg('skiing');
  assert.ok(
    skiing.names.some((n) => /^skiing/i.test(n)),
    skiing.names.join(),
  );
  assert.ok(!skiing.names.some((n) => /skink/i.test(n)), skiing.names.join());
  assert.ok(!(await sugg('diving')).subs.some((t) => /did you mean/i.test(t)));
  // A real slip still gets its best guess.
  const kyotto = await sugg('kyotto');
  assert.equal(kyotto.names[0], 'Kyoto');
  assert.ok(kyotto.subs.every((t) => /did you mean/i.test(t)));
  assert.deepEqual(page.errors, []);
});

test('home search: a kind of trip offers picks for that mood first', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.fill('#browse-search', 'beach holiday');
  await page.waitForTimeout(300);
  const first = page.locator('#search-suggest [role=option]').first();
  assert.match(await first.innerText(), /Trips for beaches/);
  // "nightlife" leans big city; a name search never gets the mood row.
  await page.fill('#browse-search', 'nightlife');
  await page.waitForTimeout(300);
  assert.match(await first.innerText(), /big-city energy/);
  await page.fill('#browse-search', 'kyoto');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#search-suggest [data-kind=mood]').count(), 0);
  // One tap: the same three picks home's mood pictures give.
  await page.fill('#browse-search', 'quiet');
  await page.waitForTimeout(300);
  await first.click();
  await page.waitForSelector('#choose-results .pickcard');
  assert.equal(await page.evaluate(() => location.hash), '#/choose');
  assert.deepEqual(await page.evaluate(() => S.moods), ['quiet']);
  assert.deepEqual(page.errors, []);
});

test('home search: arrow keys move through the suggestions, Escape closes them', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.fill('#browse-search', 'kyoto');
  await page.waitForTimeout(300);
  const focused = () =>
    page.evaluate(
      () => document.activeElement.id || document.activeElement.innerText.split('\n')[0],
    );
  await page.keyboard.press('ArrowDown');
  assert.equal(await focused(), 'Kyoto');
  await page.keyboard.press('ArrowDown');
  const second = await focused();
  assert.notEqual(second, 'Kyoto');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  assert.equal(await focused(), 'browse-search');
  // Escape closes the list and keeps what was typed.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  assert.equal(await focused(), 'browse-search');
  assert.ok(await page.$eval('#search-suggest', (e) => e.hidden));
  assert.equal(await page.inputValue('#browse-search'), 'kyoto');
  // Enter on a focused row opens it.
  await page.fill('#browse-search', 'kyoto');
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.hash.startsWith('#/city/kyoto'));
  assert.deepEqual(page.errors, []);
});
