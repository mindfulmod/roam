// Browser checks for ideas by feel (src/ideas.js): the home row of feel pictures for a month, a
// path page ordered by that month, its month row and fold, a city's own feels and "More like".
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('ideas: home shows feel pictures for the chosen month, each opens its path', async () => {
  const page = await openApp(browser, origin, { state: { budget: { month: 7 } } });
  await page.waitForSelector('.feelrow .feeltile');
  assert.equal(await page.locator('#feel-h').innerText(), 'Ideas for July');
  const tiles = page.locator('.feelrow .feeltile');
  const n = await tiles.count();
  assert.ok(n >= 6 && n <= 12, `${n} feel tiles`);
  // No picture twice in the row.
  const pics = await tiles.locator('img').evaluateAll((im) => im.map((i) => i.getAttribute('src')));
  assert.equal(new Set(pics).size, pics.length, 'a picture repeats');
  const href = await tiles.first().getAttribute('href');
  assert.match(href, /^#\/feel\/[\w-]+\?m=7$/);
  await tiles.first().click();
  await page.waitForSelector('.feelpage .feelcard');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('ideas: a path puts cities at their best that month first, and the month row reorders it', async () => {
  const page = await openApp(browser, origin, { hash: '#/feel/temples?m=4' });
  await page.waitForSelector('.feelpage .feelcard');
  assert.equal(await page.locator('.fp-head h1').innerText(), 'Temples');
  const firstGroup = await page.$$eval('.fp-grid:not(.fp-grid-later) .fc-city', (a) =>
    a.map((x) => x.getAttribute('href').slice(7)),
  );
  const best = await page.evaluate(
    (ids) => ids.every((id) => C[id].bestMonths.includes(4) && C[id].feel.includes('temples')),
    firstGroup,
  );
  assert.ok(best, 'a city not at its best in April leads');
  assert.equal(await page.locator('.fp-grid-later').count(), 1);
  // Cities in the "another time" group say when they are best.
  assert.ok((await page.locator('.fp-grid-later .city-rankpill').count()) > 0);
  // Folded to 12 a group; Show more opens the rest and keeps the place.
  assert.ok((await page.locator('.fp-grid:not(.fp-grid-later) .feelcard').count()) <= 12);
  // A place link opens its sheet.
  await page.locator('.fc-place').first().click();
  await page.waitForSelector('.modal [data-place]');
  await page.keyboard.press('Escape');
  await page.locator('[data-action="feel-month"][data-id="11"]').click();
  await page.waitForFunction(() => location.hash === '#/feel/temples?m=11');
  assert.match(await page.locator('.fp-head p').innerText(), /November/);
  assert.equal(
    await page.locator('[data-action="feel-month"][aria-pressed="true"]').innerText(),
    'Nov',
  );
  assert.ok((await page.locator('.fp-near .feeltile').count()) >= 3, 'no nearby feels');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('ideas: a long path folds and Show more adds the rest', async () => {
  const page = await openApp(browser, origin, { hash: '#/feel/beaches?m=1' });
  await page.waitForSelector('.fp-more');
  const before = await page.locator('.feelcard').count();
  await page.locator('.fp-more').first().click();
  await page.waitForFunction((n) => document.querySelectorAll('.feelcard').length > n, before);
  // A feel with its own season (northern lights) is never "at its best" in July.
  await go(page, '#/feel/northern-lights?m=7');
  await page.waitForSelector('.feelpage .feelcard');
  assert.equal(await page.locator('.fp-grid-later').count(), 0);
  assert.match(
    await page.locator('.fp-head p').innerText(),
    /Not the season in July, best Sep–Mar/,
  );
  assert.match(await page.locator('.feelcard .city-rankpill').first().innerText(), /Sep–Mar/);
  await go(page, '#/feel/no-such-feel');
  await page.waitForFunction(() => location.hash === '#/');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('ideas: a city page links its three feels and shows cities like it', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('.cityfeels a');
  const feels = await page.$$eval('.cityfeels a', (a) => a.map((x) => x.getAttribute('href')));
  assert.equal(feels.length, 3);
  assert.ok(feels.every((h) => /^#\/feel\/[\w-]+\?m=\d+$/.test(h)));
  const like = await page.$$eval('.likerow .feeltile', (a) =>
    a.map((x) => x.getAttribute('href').slice(7)),
  );
  assert.ok(like.length >= 3 && !like.includes('kyoto'));
  const shares = await page.evaluate(
    (ids) => ids.every((id) => C[id].feel.some((t) => C.kyoto.feel.includes(t))),
    like,
  );
  assert.ok(shares, 'a "More like" city shares no feel');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('ideas: a feel with its own season per city (whales) leads with cities in season that month', async () => {
  const page = await openApp(browser, origin, { hash: '#/feel/whales?m=2' });
  await page.waitForSelector('.feelpage .feelcard');
  const good = await page.$$eval('.fp-grid:not(.fp-grid-later) .fc-city', (a) =>
    a.map((x) => x.getAttribute('href').slice(7)),
  );
  const later = await page.$$eval('.fp-grid-later .fc-city', (a) =>
    a.map((x) => x.getAttribute('href').slice(7)),
  );
  assert.ok(good.includes('maui') && good.includes('los-cabos'), good.join());
  assert.ok(later.includes('hermanus') && later.includes('reykjavik'), later.join());
  // The season is the point, so every seasonal card says it, runs joined across the new year.
  const maui = page.locator('.feelcard', { has: page.locator('a[href="#/city/maui"].fc-city') });
  assert.match(await maui.locator('.bestmark').innerText(), /Dec–Apr/);
  // A season in two parts reads as two runs, not one long one.
  const runs = await page.evaluate(() => [seasonShort([2, 12]), seasonShort([11, 12, 1])]);
  assert.deepEqual(runs, ['Feb · Dec', 'Nov–Jan']);
  // In August it turns around.
  await page.locator('[data-action="feel-month"][data-id="8"]').click();
  await page.waitForFunction(() => location.hash === '#/feel/whales?m=8');
  const goodAug = await page.$$eval('.fp-grid:not(.fp-grid-later) .fc-city', (a) =>
    a.map((x) => x.getAttribute('href').slice(7)),
  );
  assert.ok(goodAug.includes('hermanus') && !goodAug.includes('maui'), goodAug.join());
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('ideas: Surprise me picks a city for the feel, and Another picks a different one', async () => {
  const page = await openApp(browser, origin, { hash: '#/feel/snow?m=1' });
  await page.waitForSelector('.fp-surprise');
  await page.locator('.fp-surprise').click();
  await page.waitForSelector('.modal .feelsurprise');
  const first = await page.locator('.modal h2').innerText();
  const city = await page.evaluate((n) => CITIES.find((c) => c.name === n), first);
  assert.ok(city.feel.includes('snow'), first);
  assert.equal(await page.locator('.modal .fs-tag').innerText(), 'Snow');
  assert.equal(await page.locator('.modal .sp-row figure').count(), 2);
  await page.locator('.modal [data-action="feel-surprise"]').click();
  await page.waitForFunction((n) => document.querySelector('.modal h2')?.innerText !== n, first);
  // A feel's own picture (sapporo~snow) shows on the path and is credited on the city's Sources.
  await page.keyboard.press('Escape');
  await go(page, '#/feel/snow?m=1');
  await page.waitForSelector('.feelpage .feelcard');
  assert.equal(await page.evaluate(() => feelPic(C.sapporo, 'snow')), 'sapporo~snow');
  await go(page, '#/city/sapporo?tab=sources');
  await page.waitForSelector('#photo-credits-list', { state: 'attached' });
  assert.match(
    await page.locator('#photo-credits-list').textContent(),
    /Snow.*Sapporo Snow Festival/,
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('ideas: Help me choose offers feel paths that fit the picks', async () => {
  const page = await openApp(browser, origin, { hash: '#/choose' });
  await page.waitForSelector('.choosefeels .feeltile');
  const n = await page.locator('.choosefeels .feeltile').count();
  assert.ok(n >= 3 && n <= 6, `${n} feel tiles`);
  const tags = await page.$$eval('.choosefeels .feeltile', (a) =>
    a.map((x) => x.getAttribute('href').match(/feel\/([\w-]+)/)[1]),
  );
  // Each is a feel of one of the top picks' neighbours, never a dead path.
  assert.ok(await page.evaluate((ts) => ts.every((t) => DATA.feel[t]), tags));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('ideas: each feel picture shows the thing, never a food stop, shop or checked-wrong photo', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const { feelPics, FOOD_FEELS, SHOP_FEELS } = await import('../scripts/feel-pics.mjs');
  const json = async (f) => JSON.parse(await readFile(new URL('../' + f, import.meta.url)));
  const moods = await json('data/moods.json'),
    photos = await json('data/photos.json'),
    pick = {};
  for (const f of await readdir(new URL('../data/cities', import.meta.url))) {
    const c = await json('data/cities/' + f),
      feel = moods.cities[c.id].feel;
    feelPics(c, feel, photos, moods).fp.forEach((k, i) => {
      const p = c.items[k];
      pick[feel[i] + ' ' + c.id] = p?.id;
      if (!p) return;
      assert.ok(photos[p.id], `${p.id} has no photo`);
      assert.ok(!moods.notPic?.[feel[i]]?.includes(p.id), `${p.id} is marked not ${feel[i]}`);
      if (p.kind === 'eat')
        assert.ok(FOOD_FEELS.has(feel[i]), `${p.id}, a food stop, as ${feel[i]}`);
      if (p.kind === 'shop') assert.ok(SHOP_FEELS.has(feel[i]), `${p.id}, a shop, as ${feel[i]}`);
    });
  }
  // The landmark wins over a lesser place further down; a lake named Bear is no wildlife.
  assert.equal(pick['churches cologne'], 'cologne-cologne-cathedral');
  assert.equal(pick['beaches playa-del-carmen'], 'playa-del-carmen-pdc-beach');
  assert.notEqual(pick['wildlife estes-park'], 'estes-park-est-bearlake');
  assert.notEqual(pick['wildlife jackson'], 'jackson-wildlife-art');
});

test('ideas: a feel with its own season leads the home row while it is on', async () => {
  const page = await openApp(browser, origin, { state: { budget: { month: 1 } } });
  await page.waitForSelector('.feelrow .feeltile');
  const tags = await page.$$eval('.feelrow .feeltile', (a) =>
    a.map((x) => x.getAttribute('href').split('?')[0].slice(7)),
  );
  assert.deepEqual(tags.slice(0, 2).sort(), ['northern-lights', 'snow']);
  await page.context().close();
});

test('ideas: back from a city, then back again, keeps your place on each page', async () => {
  const page = await openApp(browser, origin, { viewport: { width: 360, height: 740 } });
  await page.waitForSelector('.feelrow .feeltile');
  const homeY = await page.evaluate(() => {
    scrollTo(0, document.querySelector('.feelrow').offsetTop - 80);
    return Math.round(scrollY);
  });
  await page.evaluate(() => {
    location.hash = '#/feel/beaches?m=1';
  });
  await page.waitForSelector('.fp-more');
  await page.locator('.fp-more').first().click();
  await page.waitForFunction(() => document.querySelectorAll('.feelcard').length > 24);
  const shown = await page.locator('.feelcard').count();
  await page.evaluate(() => scrollTo(0, 6000));
  await page.waitForTimeout(200);
  const y = await page.evaluate(() => Math.round(scrollY));
  await page.evaluate(() => {
    [...document.querySelectorAll('.fc-city')]
      .find((a) => a.getBoundingClientRect().top > 0)
      .click();
  });
  await page.waitForFunction(() => location.hash.startsWith('#/city/'));
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#/feel/beaches?m=1');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.feelcard').count(), shown, 'Show more was undone');
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'path lost its place');
  await page.goBack();
  await page.waitForFunction(() => location.hash === '#/' || location.hash === '');
  await page.waitForTimeout(300);
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - homeY) < 5, 'home lost its place');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
