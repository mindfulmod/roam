// The drawn year on a city's cover (src/year.js): slide along it with a finger, the arrow keys or a
// tap, and the skyline, the facts and the rest of the page follow; scrolling past it changes nothing.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, IPHONE } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const kyoto = async (more = {}) => {
  const page = await openApp(browser, origin, {
    hash: '#/city/kyoto',
    state: { budget: { origin: 'toronto' } },
    ...more,
  });
  await page.waitForSelector('.yr .skyline');
  await page.$eval('.yr-road', (e) => e.scrollIntoView({ block: 'center' }));
  return page;
};
const month = (page) => page.$eval('.yr-head strong', (e) => e.textContent);
const saved = (page) => page.evaluate(() => S.budget.month || 0);
const at = async (page, m) => {
  const r = await page.locator('.yr-road').boundingBox();
  return [r.x + ((m - 0.5) / 12) * r.width, r.y + r.height / 2];
};

test('sliding along the year changes the drawing on the way and the page when you let go', async () => {
  const page = await kyoto();
  assert.equal(await page.locator('.yr [data-id="0"]').count(), 0, 'nothing picked yet');
  const height = () => page.$eval('.yr', (e) => e.offsetHeight),
    rest = await height();
  await page.mouse.move(...(await at(page, 2)));
  await page.mouse.down();
  for (const m of [3, 4]) await page.mouse.move(...(await at(page, m)), { steps: 3 });
  assert.equal(await month(page), 'April');
  assert.match(await page.locator('.yr-facts').innerText(), /°.*Very busy.*\$/s);
  assert.equal(await saved(page), 0, 'the rest of the page waits');
  // The drawing is right the moment you let go, not a little later.
  await page.evaluate(() =>
    document.addEventListener('pointerup', () => {
      window.atLetGo = document.querySelector('.yr .skyline').getAttribute('aria-label');
    }),
  );
  await page.mouse.up();
  assert.match(await page.evaluate(() => window.atLetGo), /in April, cherry blossom/);
  assert.equal(await saved(page), 4);
  assert.match(await page.locator('.citycost h3').innerText(), /in April$/);
  assert.match(
    await page.$eval('.yr .skyline', (e) => e.getAttribute('aria-label')),
    /in April, cherry blossom/,
  );
  assert.equal(await page.locator('.yr-letters .on').innerText(), 'Apr');
  // Every month takes the same room, so nothing moves under the finger.
  for (let m = 1; m <= 12; m++) {
    await page.evaluate((n) => yrShow(n), m);
    assert.equal(await height(), rest, `month ${m}`);
  }
  await page.click('.yr [data-id="0"]');
  assert.equal(await saved(page), 0);
  assert.doesNotMatch(await page.locator('.citycost h3').innerText(), / in /);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('arrow keys move through the year, and a screen reader hears each month whole', async () => {
  const page = await kyoto({ state: { budget: { origin: 'toronto', month: 6 } } });
  await page.focus('.yr-range');
  await page.keyboard.press('ArrowRight');
  assert.equal(await month(page), 'July');
  assert.match(
    await page.$eval('.yr-range', (e) => e.getAttribute('aria-valuetext')),
    /^July, .*moderate, highs about 30°, .*about CA\$[\d,]+, Gion Matsuri$/,
  );
  await page.waitForFunction(() => S.budget.month === 7);
  assert.ok(await page.evaluate(() => document.activeElement.matches('.yr-range')), 'focus stays');
  // Prices change with the days: the road is drawn again, and the keyboard keeps its place.
  await page.evaluate(() => ((S.days.kyoto = 9), budgetChanged()));
  assert.ok(await page.evaluate(() => document.activeElement.matches('.yr-range')));
  assert.match(await page.locator('.yr-facts').innerText(), /9 days/);
  await page.focus('.yr [data-id="0"]');
  await page.keyboard.press('Enter');
  assert.equal(await saved(page), 0);
  assert.ok(await page.evaluate(() => document.activeElement.matches('.yr-range')));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a finger scrolling past the year leaves the month alone', { skip: IPHONE }, async () => {
  const page = await kyoto(),
    cdp = await page.context().newCDPSession(page),
    touch = (type, x, y) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] });
  const was = await month(page),
    from = await page.evaluate(() => scrollY),
    [x, y] = await at(page, 3);
  await touch('touchStart', x, y);
  for (let i = 1; i <= 12; i++) await touch('touchMove', x, y - i * 12);
  await touch('touchEnd');
  await page.waitForFunction((n) => scrollY > n + 40, from);
  assert.equal(await month(page), was);
  assert.equal(await saved(page), 0);
  // Along the road, the same finger picks.
  const [a, b] = await at(page, 3),
    [c] = await at(page, 10);
  await touch('touchStart', a, b);
  for (let i = 1; i <= 10; i++) await touch('touchMove', a + ((c - a) * i) / 10, b);
  await touch('touchEnd');
  assert.equal(await month(page), 'October');
  assert.equal(await saved(page), 10);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every city has a year to show, with or without a home city', async () => {
  const page = await kyoto();
  const bad = await page.evaluate(async () => {
    await loadCities(CITIES.map((c) => c.id));
    const out = [];
    for (const origin of ['toronto', '']) {
      S.budget.origin = origin;
      for (const c of CITIES) {
        const html = yearHtml(c);
        if (/NaN|undefined|null|Infinity/.test(html)) out.push(`${c.id} (${origin || 'no home'})`);
      }
    }
    return out;
  });
  assert.deepEqual(bad, []);
  await page.context().close();
});

test('the month shown never covers the letters beside it', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/kyoto',
    viewport: { width: 320, height: 640 },
  });
  await page.waitForSelector('.yr-letters .on');
  const clash = await page.evaluate(() => {
    const out = [];
    for (let m = 1; m <= 12; m++) {
      yrShow(m);
      const all = [...document.querySelectorAll('.yr-letters span')].map((x) => {
          const r = document.createRange();
          r.selectNodeContents(x);
          return x.matches('.on') ? x.getBoundingClientRect() : r.getBoundingClientRect();
        }),
        on = all[m - 1];
      for (const r of [all[m - 2], all[m]])
        if (r && r.left < on.right && r.right > on.left) out.push(m);
      if (on.right > innerWidth || on.left < 0) out.push(m);
    }
    return out;
  });
  assert.deepEqual(clash, []);
  await page.context().close();
});
