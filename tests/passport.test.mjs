// The passport (src/passport.js): a page for each country in the order you got there, a stamp for each
// city of each trip, pages that turn by tap, swipe, key and list, and what a new one looks like.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const trip = (id, from, ...cities) => ({
  id,
  cities,
  from: `${from}-01`,
  to: `${from}-06`,
  rough: '',
  places: [],
  word: '',
  photos: [],
});
const PAST = [
  trip('a', '2019-06', 'rome', 'florence'),
  trip('b', '2023-04', 'tokyo', 'kyoto'),
  trip('c', '2024-03', 'tokyo'),
  trip('d', '2016-07', 'lisbon'),
];
const now = (page) => page.locator('.psp-now').innerText();
const stamps = (page) =>
  page.$$eval('.psp-r .psp-st svg', (l) => l.map((e) => e.getAttribute('aria-label')));

test('a new passport: blank, with a way to the first stamp, and the stamp then lands in it', async () => {
  const page = await openApp(browser, origin, { hash: '#/passport' });
  assert.match(await page.innerText('.psp-r'), /Every page is still blank/);
  assert.ok(await page.locator('.psp-tolist').isDisabled(), 'no countries to list yet');
  await page.click('.psp-next');
  assert.match(await page.innerText('.psp-r'), /Your first stamp goes here/);
  assert.ok(await page.locator('.psp-next').isDisabled());
  await page.click('.psp-r [data-action="pt-add"]');
  await page.fill('#pt-q', 'Lisbon, July 2016');
  await page.click('#pt-go button, button#pt-go, [data-action="pt-save"]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('.psp-now')?.textContent === 'Portugal');
  assert.deepEqual(await stamps(page), ['Lisbon stamp, Jul 2016']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('countries come in the order you got there, and going back adds a stamp to the page', async () => {
  const page = await openApp(browser, origin, { hash: '#/passport', state: { past: PAST } });
  assert.match(await page.innerText('.psp-sum'), /3 countries\s*5 cities/);
  await page.keyboard.press('ArrowRight');
  assert.equal(await now(page), 'Countries');
  assert.deepEqual(await page.$$eval('.psp-list li span', (l) => l.map((e) => e.textContent)), [
    'Portugal',
    'Italy',
    'Japan',
  ]);
  await page.click('.psp-list li:last-child button');
  assert.equal(await now(page), 'Japan');
  assert.equal((await stamps(page)).length, 3);
  // Two visits, two inks.
  const inks = await page.$$eval('.psp-r .psp-st', (l) => l.map((e) => getComputedStyle(e).color));
  assert.equal(inks[0], inks[1]);
  assert.notEqual(inks[0], inks[2]);
  // Back from a trip opened by its stamp: the same page.
  assert.match(page.url(), /at=japan$/);
  await page.reload();
  await page.waitForSelector('.psp-st');
  assert.equal(await now(page), 'Japan');
  await page.click('.psp-r .psp-st');
  await page.waitForSelector('.pt-trip');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a stamp that came since the last look opens the book at its page, once', async () => {
  const page = await openApp(browser, origin, { hash: '#/passport', state: { past: PAST } });
  assert.equal(await now(page), 'You', 'a first look starts at the front');
  await page.evaluate(
    (t) => {
      S.past = [...S.past, t];
      persist();
    },
    trip('e', '2025-02', 'marrakech'),
  );
  await go(page, '#/calendar/all');
  await go(page, '#/passport');
  assert.equal(await now(page), 'Morocco');
  await go(page, '#/calendar/all');
  await go(page, '#/passport');
  assert.equal(await now(page), 'You');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the next plan has a place kept for its stamp', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/passport?at=south-korea',
    state: { past: PAST, trip: ['seoul'], days: { seoul: 4 }, startDate: '2031-04-02' },
  });
  assert.match(await page.innerText('.psp-r .psp-soon'), /Seoul\s*Apr 2031/);
  assert.equal((await stamps(page)).length, 0);
  await page.click('.psp-prev');
  await page.click('.psp-tolist');
  // Not yet a country you have been to.
  await page.click('.psp-prev');
  assert.match(await page.innerText('.psp-sum'), /3 countries/);
  await page.context().close();
});

test('thirty countries: two a row in the list, a second page for a full country, nothing cut', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.evaluate(() => loadMore?.());
  const past = await page.evaluate(() => {
    const seen = new Set(),
      one = CITIES.filter((c) => !seen.has(c.country) && seen.add(c.country)).slice(0, 30),
      japan = CITIES.filter((c) => c.country === 'Japan').slice(0, 11);
    return [...one.map((c) => [c.id]), japan.map((c) => c.id)].map((cities, i) => ({
      id: 'x' + i,
      cities,
      from: `${1990 + i}-05-01`,
      to: `${1990 + i}-05-20`,
      rough: '',
      places: [],
      word: '',
      photos: [],
    }));
  });
  await page.context().close();
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 1280, height: 900 },
  ]) {
    const p = await openApp(browser, origin, {
      hash: '#/passport?at=me',
      state: { past },
      viewport,
    });
    await p.waitForSelector('.psp-next');
    const seen = [];
    for (let i = 0; i < 45 && !(await p.locator('.psp-next').isDisabled()); i++) {
      await p.click('.psp-next');
      seen.push(await now(p));
      const cut = await p.evaluate(() =>
        [...document.querySelectorAll('.psp-side .psp-page')].flatMap((pg) => {
          const box = pg.getBoundingClientRect();
          return [...pg.querySelectorAll('h2, header p, li button, .psp-st, .btn')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return (
                r.left < box.left - 8 ||
                r.right > box.right + 8 ||
                r.bottom > box.bottom + 2 ||
                (e.tagName !== 'BUTTON' && e.scrollWidth > e.clientWidth + 2 && e.tagName !== 'A')
              );
            })
            .map((e) => `${pg.querySelector('h2')?.textContent}: ${e.textContent.slice(0, 40)}`);
        }),
      );
      assert.deepEqual(cut, [], `${viewport.width} px`);
    }
    assert.ok(seen.join().match(/Japan/g).length >= 2, 'Japan runs on to a second page');
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'the page does not slide sideways',
    );
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
});

test('pages follow the finger: a long swipe turns, a short one falls back, a scroll does nothing', async () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 900 },
  ]) {
    const page = await openApp(browser, origin, {
      hash: '#/passport?at=italy',
      state: { past: PAST },
      viewport,
      motion: true,
    });
    const box = await page.locator('.psp-r').boundingBox(),
      x = box.x + box.width - 30,
      y = box.y + 300,
      drag = async (dx, dy) => {
        const was = await now(page);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx / 4, y + dy / 4);
        assert.equal(await page.locator('.psp-leaf').count(), Math.abs(dx) > 40 ? 1 : 0);
        await page.mouse.move(x + dx, y + dy, { steps: 4 });
        await page.mouse.up();
        await page.waitForFunction(() => !document.querySelector('.psp-leaf'));
        return (await now(page)) !== was;
      };
    assert.ok(!(await drag(0, -160)), 'up and down is the page scrolling');
    assert.ok(await drag(-300, 10), 'a long swipe');
    await page.click('.psp-prev');
    // A second tap while a page is on its way over is not lost.
    await page.click('.psp-prev');
    await page.waitForFunction(() => !document.querySelector('.psp-leaf'));
    assert.equal(await now(page), viewport.width < 800 ? 'Portugal' : 'You · Countries');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('left while a page is still turning: nothing breaks, and the book opens again', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/passport?at=italy',
    state: { past: PAST },
    motion: true,
  });
  await page.click('.psp-next');
  await page.waitForSelector('.psp-leaf', { state: 'attached' });
  await go(page, '#/calendar/all');
  await page.waitForTimeout(700);
  await go(page, '#/passport?at=japan');
  assert.equal(await now(page), 'Japan');
  await page.click('.psp-prev');
  await page.waitForFunction(() => document.querySelector('.psp-now')?.textContent === 'Italy');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('with motion off nothing swings, and the page changes at once', async () => {
  const page = await openApp(browser, origin, { hash: '#/passport', state: { past: PAST } });
  assert.equal(await now(page), 'You', 'open already, no cover to wait for');
  const leaves = await page.evaluate(() => {
    document.querySelector('.psp-next').click();
    return [document.querySelectorAll('.psp-leaf').length, document.getAnimations().length];
  });
  assert.deepEqual(leaves, [0, 0]);
  assert.equal(await now(page), 'Countries');
  await page.context().close();
});

test('the shut book: on the sample’s profile, among your trips, never on a friend’s account', async () => {
  const page = await openApp(browser, origin, { hash: '#/people/maya' });
  await page.click('.psp-tile');
  await page.waitForSelector('.psp-book');
  assert.match(page.url(), /#\/passport\/maya/);
  assert.equal(await page.locator('.soc-sample').count(), 1, 'said to be a sample');
  // Counts describe your own travels only.
  assert.equal(await page.locator('.psp-sum').count(), 0);
  await go(page, '#/calendar/all');
  assert.match(await page.innerText('.psp-tile'), /Your passport\s*Blank, for now/);
  await page.context().close();

  const fake = fakeBackend({ at: () => Date.now() }),
    alex = fake.member('Alex'),
    maya = fake.member('Maya');
  fake.befriend(alex, maya);
  const p = await openApp(browser, origin, {
    hash: '#/me',
    state: { past: PAST },
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: Math.floor(Date.now() / 1000) + 9e6 },
  });
  await p.waitForSelector('.acct-profile .psp-tile');
  await p.click('.psp-tile');
  await p.waitForFunction(() => document.querySelector('.psp-me h2')?.textContent === 'Alex');
  await go(p, '#/people/' + (maya.id || maya));
  await p.waitForSelector('.acct-profile');
  assert.equal(await p.locator('.psp-tile').count(), 0);
  await go(p, '#/passport/' + (maya.id || maya));
  assert.match(await p.innerText('#app'), /seen only by the person who carries it/);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
