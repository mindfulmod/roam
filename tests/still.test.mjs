// Quiet moments: nothing here, nothing found, a slow wait, no signal, a page or photo that failed.
// Each shows one of our own drawings (scene(), src/scenes.js), a few words and one next step.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, openApp, root, serveDist, setOffline } from './helpers.mjs';

let server, origin, browser;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const TRIP = { trip: ['tokyo'], days: { tokyo: 5 }, startDate: '2027-07-10', saved: [] };

test('every drawing that is asked for exists, and no empty page is written without one', () => {
  const files = [
      ...readdirSync(path.join(root, 'src'))
        .filter((f) => f.endsWith('.js'))
        .map((f) => 'src/' + f),
      ...readdirSync(path.join(root, 'src/app')).map((f) => 'src/app/' + f),
    ],
    text = Object.fromEntries(files.map((f) => [f, readFileSync(path.join(root, f), 'utf8')])),
    kinds = new Function(
      text['src/app/00-icons.js'] + text['src/scenes.js'] + ';return Object.keys(SCENES)',
    )();
  for (const [f, t] of Object.entries(text)) {
    for (const [, k] of t.matchAll(/\b(?:scene|stillBox|stillPage|stillNote)\(\s*'(\w+)'/g))
      assert.ok(kinds.includes(k), `${f}: no drawing called ${k}`);
    if (f !== 'src/app/00-icons.js')
      assert.ok(!/class="empty[ "]/.test(t), `${f}: use stillBox() or stillPage()`);
  }
});

test('pages that are not there: a drawing, few words, one way on', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/nope' });
  for (const hash of ['#/story/nope', '#/people/nope', '#/passport/nope', '#/t/zzz']) {
    await page.evaluate((h) => (location.hash = h), hash);
    await page.waitForFunction(
      (h) => location.hash === h && document.querySelector('#app .empty'),
      hash,
    );
    await page.waitForTimeout(100);
    const got = await page.evaluate(() => {
      const e = document.querySelector('#app .empty');
      return {
        drawn: e.querySelector('.scene')?.childElementCount > 3,
        steps: e.querySelectorAll('.btn').length,
        words: e.querySelector('p').textContent.split(' ').length,
        heads: e.querySelectorAll('h1').length,
      };
    });
    assert.ok(got.drawn, hash);
    assert.equal(got.steps, 1, hash);
    assert.equal(got.heads, 1, hash);
    assert.ok(got.words <= 14, `${hash}: ${got.words} words`);
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('nothing found, and a free day, are drawn too', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto', state: TRIP });
  await page.fill('#place-search', 'zzzqqq');
  await page.waitForSelector('#city-places .no-results .scene');
  await page.evaluate(() => {
    location.hash = '#/trip';
  });
  await page.waitForSelector('.trippage');
  await page.evaluate(() => openQuickPlaces('tokyo'));
  await page.fill('#qp-search', 'zzzqqq');
  await page.waitForSelector('.qp-empty .scene');
  assert.match(await page.innerText('.qp-empty'), /Nothing in Tokyo matches “zzzqqq”/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a slow page: the riders come by after a few seconds, and nothing moves for them', async () => {
  const page = await openApp(browser, origin, { hash: '#/saved' });
  let let_go;
  const held = new Promise((r) => (let_go = r));
  await page.context().route(/lisbon/, async (r) => {
    await held;
    await r.continue().catch(() => {});
  });
  await page.evaluate(() => (location.hash = '#/city/lisbon'));
  await page.waitForSelector('.skel-page');
  assert.equal(await page.locator('.skel-slow').count(), 0, 'not at once');
  const tall = () => page.evaluate(() => document.querySelector('.skel-page').offsetHeight);
  const was = await tall();
  await page.waitForSelector('.skel-slow .scene', { timeout: 9000 });
  assert.equal(await tall(), was);
  assert.match(await page.innerText('.skel-slow'), /Still on its way/);
  let_go();
  await page.waitForSelector('.cityhero');
  await page.waitForFunction(() => !document.querySelector('.skel-slow'));
  await page.context().close();
});

test('no signal: the page says so, then opens by itself when the signal is back', async () => {
  const page = await openApp(browser, origin, { hash: '#/saved' });
  await page.waitForTimeout(300);
  await setOffline(page, true);
  await page.evaluate(() => (location.hash = '#/city/lisbon'));
  await page.waitForSelector('.empty .scene');
  assert.match(await page.innerText('.empty'), /No signal here/);
  await setOffline(page, false);
  await page.waitForSelector('.cityhero');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
