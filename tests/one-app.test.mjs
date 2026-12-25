// Browser checks that screens built separately still look like one app: every switch marks its
// pick the same way, names stay on paper and off the photo, and rows of cards line up.
import { test, before, after } from 'node:test';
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

const SAVED = {
  trip: ['tokyo'],
  days: { tokyo: 3 },
  saved: ['tokyo-sensoji', 'tokyo-meiji', 'kyoto-fushimi'],
};
const box = (page, sel) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  }, sel);

for (const dark of [false, true])
  test(`every switch marks its pick the same way, ${dark ? 'dark' : 'light'}`, async () => {
    const page = await openApp(browser, origin, { hash: '#/guide' });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    const looks = [];
    for (const [hash, sel] of [
      ['#/calendar', '.cl-mode'],
      ['#/journey/hajj', '.jn-seg'],
      ['#/choose', '.viewtoggle'],
      ['#/story/japan-sample', '.tp-bar'],
    ]) {
      await go(page, hash);
      await page.waitForSelector(sel);
      looks.push(
        await page.evaluate((s) => {
          const on = document.querySelector(s).querySelector('.on, .active, [aria-current]'),
            c = getComputedStyle(on);
          return { s, fill: c.backgroundColor, words: c.color };
        }, sel),
      );
    }
    for (const l of looks) {
      assert.equal(l.fill, looks[0].fill, `${l.s}: same fill`);
      assert.equal(l.words, looks[0].words, `${l.s}: same words colour`);
    }
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

test('days picked on the calendar read as one solid stretch', async () => {
  const page = await openApp(browser, origin, { hash: '#/calendar' });
  await page.waitForSelector('.cl-day');
  await page.locator('[data-action="cl-step"][data-id="1"]').click();
  await page.waitForTimeout(300);
  const days = page.locator('button.cl-day');
  await days.nth(9).click();
  await days.nth(12).click();
  const fills = await page.evaluate(() =>
    [...document.querySelectorAll('button.cl-day')]
      .slice(8, 14)
      .map((el) => getComputedStyle(el).backgroundColor),
  );
  assert.equal(new Set(fills.slice(1, 5)).size, 1, 'the ends and the days between match');
  assert.notEqual(fills[0], fills[1]);
  assert.notEqual(fills[5], fills[1]);
  await page.context().close();
});

test('names sit on paper under or beside the photo, never on it', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto', state: SAVED });
  await page.waitForSelector('.t5card img');
  const photo = await box(page, '.t5card img'),
    name = await box(page, '.t5card strong');
  assert.ok(name.top >= photo.bottom - 1, 'Top 5: the name is under the photo');
  await go(page, '#/saved');
  await page.waitForSelector('.sv-cover img');
  const [pic, title] = [await box(page, '.sv-cover img'), await box(page, '.sv-name strong')];
  assert.ok(title.left >= pic.right - 1, 'Saved: the city is beside its photo');
  await page.context().close();
});

test('city cards line up: no wide page on a phone, one foot line on a wide screen', async () => {
  const phone = await openApp(browser, origin, { hash: '#/' });
  await phone.evaluate(() => document.querySelector('.cont').click());
  await phone.waitForSelector('.citygrid .cp-days');
  assert.ok(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  );
  await phone.context().close();
  const wide = await openApp(browser, origin, {
    hash: '#/',
    viewport: { width: 1280, height: 860 },
  });
  await wide.selectOption('#browse-sort', 'tourism');
  await wide.waitForSelector('.citycard .cardfoot');
  const rows = await wide.evaluate(() => {
    const by = {};
    for (const card of document.querySelectorAll('.citycard')) {
      const top = Math.round(card.getBoundingClientRect().top),
        foot = card.querySelector('.cardfoot');
      if (foot) (by[top] ||= []).push(Math.round(foot.getBoundingClientRect().top));
    }
    return Object.values(by);
  });
  assert.ok(rows.some((r) => r.length > 2));
  for (const r of rows) assert.ok(Math.max(...r) - Math.min(...r) <= 1, `feet at ${r}`);
  await wide.context().close();
});

test('the dots on a story route stay once they have popped in', async () => {
  const page = await openApp(browser, origin, { hash: '#/guide' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await go(page, '#/story/japan-sample');
  await page.waitForSelector('.st-ribbon i');
  const seen = await page.evaluate(async () => {
    const dots = [...document.querySelectorAll('.st-ribbon i')];
    await Promise.all(dots.flatMap((d) => d.getAnimations().map((a) => a.finished)));
    return dots.map((d) => getComputedStyle(d).opacity);
  });
  assert.ok(seen.length > 1);
  assert.ok(
    seen.every((o) => o === '1'),
    seen.join(),
  );
  await page.context().close();
});
