// The older pages (Help me choose, Budget, Shopping, continents, Account, About): a pick stays in
// sight, a tap shows its answer, nothing runs off the screen and no words are cut short.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';

let browser, server, origin;
const HOME = { budget: { origin: 'toronto' } };
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// The active choice in the row that holds `sel` lies whole inside the row.
const pickInSight = (page, sel) =>
  page.evaluate((s) => {
    const pick = document.querySelector(`${s}.active`),
      row = pick.parentElement.getBoundingClientRect(),
      r = pick.getBoundingClientRect();
    return r.left >= row.left - 1 && r.right <= row.right + 1;
  }, sel);

test('the last choice in a sideways row stays in sight once tapped', async () => {
  const page = await openApp(browser, origin, { hash: '#/choose', state: HOME });
  for (const sel of ['ch-month', 'ch-days', 'ch-band'].map((a) => `[data-action="${a}"]`)) {
    const last = page.locator(sel).last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    assert.ok(await pickInSight(page, sel), sel);
  }
  // Coming back to the page shows the pick too.
  await go(page, '#/saved');
  await go(page, '#/choose');
  assert.ok(await pickInSight(page, '[data-action="ch-days"]'), 'after coming back');
  await go(page, '#/city/kyoto?tab=shop');
  for (const sel of ['shop-tier', 'shop-style'].map((a) => `[data-action="${a}"]`)) {
    const last = page.locator(sel).last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    assert.ok(await pickInSight(page, sel), sel);
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a tap whose answer is further down shows it in a bar that leads there', async () => {
  const page = await openApp(browser, origin, { hash: '#/choose', state: HOME }),
    bar = page.locator('#answer-peek');
  assert.equal(await bar.count(), 0, 'nothing before the first tap');
  await page.locator('[data-action="ch-days"][data-id="5"]').click();
  assert.match(await bar.innerText(), /5 days/i);
  assert.equal(await bar.locator('img').count(), 3);
  await bar.click();
  await page.waitForFunction(() => document.querySelector('#answer-peek').hidden);
  assert.ok((await page.locator('#choose-results').boundingBox()).y < 200);
  await go(page, '#/budget');
  assert.ok(await bar.isHidden(), 'gone on another page');
  await page.fill('#bud-amount', '2000');
  assert.match(await bar.innerText(), /\d+ places fit/);
  await page.fill('#bud-amount', '100');
  assert.match(await bar.innerText(), /Nothing fits yet/);
  assert.equal(await page.locator('#bud-grid .budgetcard').count(), 4, 'the closest are shown');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every continent fits a small phone', async () => {
  const page = await openApp(browser, origin, {
    state: HOME,
    viewport: { width: 320, height: 640 },
  });
  await page.locator('[data-action="region"]').first().click();
  const chips = page.locator('#region-chips .chip');
  for (let i = 1; i < (await chips.count()); i++) {
    await chips.nth(i).evaluate((el) => el.click());
    const name = await chips.nth(i).innerText();
    const wide = await page.evaluate(() => {
      const g = document.querySelector('.citygrid');
      return Math.max(document.documentElement.scrollWidth, g.scrollWidth + g.offsetLeft);
    });
    assert.ok(wide <= 320, `${name}: ${wide}px wide`);
  }
  await page.context().close();
});

test('one row of city tabs at a time', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto', state: HOME });
  await page.locator('.citytabs').waitFor();
  for (const at of [0.2, 0.5, 0.75]) {
    await page.evaluate((f) => {
      const y = document.querySelector('.citytabs').getBoundingClientRect().top + scrollY;
      scrollTo({ top: y - innerHeight * f, behavior: 'instant' });
    }, at);
    await page.waitForTimeout(80);
    assert.ok(await page.locator('.city-jump').isHidden(), `tabs at ${at} of the screen`);
  }
  await page.context().close();
});

test('profile Edit opens at the box, and long answers show whole', async () => {
  const page = await openApp(browser, origin, { hash: '#/me' });
  await page.locator('.soc-style + .soc-fine a').click();
  await page.waitForFunction(() => document.activeElement?.id === 'soc-f-style');
  const box = await page.locator('#soc-f-style').boundingBox();
  assert.ok(box.y > 60 && box.y < 780, `the box is on screen (${box.y})`);
  const cut = await page.$$eval('.grow1', (els) =>
    els.filter((e) => e.scrollHeight > e.clientHeight + 2).map((e) => e.id),
  );
  assert.deepEqual(cut, []);
  // Opening a sheet: its first words are whole as well.
  await page.locator('[data-action="soc-invite"]').first().click();
  assert.ok(await page.$eval('.modalcontent > .lead', (e) => e.scrollHeight <= e.clientHeight + 1));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the year slider on a profile counts up to that year', async () => {
  const page = await openApp(browser, origin, { hash: '#/me' });
  const counts = () => page.locator('.soc-counts').innerText();
  const all = await counts();
  await page.locator('#soc-year').evaluate((e) => {
    e.value = e.min;
    e.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(await counts(), /1 country\s+2 cities\s+1 trip\b/);
  assert.notEqual(await counts(), all);
  await page.context().close();
});

test('All sources comes a page at a time', async () => {
  const page = await openApp(browser, origin, { hash: '#/guide' });
  await page.locator('#sourcebook > summary').click();
  await page.waitForSelector('#source-more', { timeout: 20000 });
  assert.equal(await page.locator('.source-row').count(), 24);
  await page.locator('#source-more').click();
  assert.equal(await page.locator('.source-row').count(), 48);
  await page.selectOption('#source-city', 'kyoto');
  assert.ok((await page.locator('.source-row').count()) <= 24);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
