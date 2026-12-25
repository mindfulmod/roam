// A finished trip as a short film (src/film.js): it plays, pauses and skips, never shows a photo that
// is hidden, keeps the map clear, and is a few still pages when motion is turned down.
// Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveDist, openApp, drawn, go } from './helpers.mjs';

const AXE = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const STORY = '#/story/japan-sample';
let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const film = async (page) => {
  await page.click('.st-film');
  await page.waitForSelector('.fm.ready');
};
const seek = (page, t) =>
  page.evaluate((x) => {
    fmGo(false);
    fmSeek(x);
  }, t);

test('one tap plays it; it pauses, skips a city, and Back closes it', async () => {
  const page = await openApp(browser, origin, { hash: STORY, motion: true });
  await film(page);
  assert.equal(await page.evaluate(() => FM.on), true);
  await page.waitForFunction(() => FM.t > 0.4);
  // A tap on the map holds it.
  await page.click('.fm-map');
  const t = await page.evaluate(() => [FM.on, FM.t]);
  assert.equal(t[0], false);
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => FM.t), t[1], 'the clock stands still');
  assert.equal(await page.getAttribute('[data-action="fm-play"]', 'aria-label'), 'Play');
  // On to the first city, then the second.
  for (const city of ['Tokyo', 'Kyoto']) {
    await page.click('[data-action="fm-next"]');
    assert.equal(await page.innerText('.fm-head h2'), city);
  }
  await page.goBack();
  await page.waitForFunction(() => !document.querySelector('.fm'));
  assert.equal(await page.evaluate(() => location.hash), STORY);
  assert.equal(
    await page.evaluate(() => document.querySelectorAll('[inert], .st-noscroll').length),
    0,
    'the story can be used again',
  );
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('it lasts about half a minute, ends by itself, and plays again', async () => {
  const page = await openApp(browser, origin, { hash: STORY, motion: true });
  await film(page);
  const T = await page.evaluate(() => FM.plan.T);
  assert.ok(T > 25 && T < 35, `${T} seconds`);
  await page.evaluate((x) => {
    fmSeek(x);
    fmGo(true);
  }, T - 0.3);
  await page.waitForFunction(() => !FM.on);
  assert.ok(await page.isVisible('.fm-end [data-action="fm-again"]'));
  await page.click('.fm-end [data-action="fm-again"]');
  assert.ok(await page.evaluate(() => FM.on && FM.t < 2));
  await page.close();
});

test('a photo hidden from viewers is in nobody’s film', async () => {
  const page = await openApp(browser, origin, { hash: '#/', motion: true });
  await page.evaluate(() => loadMore());
  await page.evaluate(() => {
    const st = STORIES['japan-sample'];
    for (const d of st.days)
      for (const s of d.stops)
        for (const x of s.photos || []) if (/kyoto|sensoji/.test(x.id)) x.hidden = true;
  });
  await go(page, STORY);
  await drawn(page);
  await film(page);
  const got = await page.evaluate(() => {
    const T = FM.plan.T;
    for (let t = 0; t <= T; t += 1) fmSeek(t);
    return {
      shots: FM.plan.shots.map((x) => x.id),
      html: document.querySelector('.fm').innerHTML,
    };
  });
  assert.ok(got.shots.length > 4);
  assert.ok(!got.shots.some((x) => /kyoto|sensoji/.test(x)), got.shots.join());
  assert.doesNotMatch(got.html, /photos\/(kyoto-|tokyo-sensoji)/);
  await page.close();
});

test('only a trip that is over has a film', async () => {
  const page = await openApp(browser, origin, { hash: STORY });
  const door = (last) =>
    page.evaluate((date) => {
      const st = { ...storyNow.st, sample: false, shared: true, trip: 'x', me: 'nobody' };
      return stFilmDoor({ ...storyNow, st, days: [{ date }] });
    }, last);
  assert.match(await door('2020-01-01'), /story-film/);
  assert.equal(await door('2999-01-01'), '');
  await page.close();
});

test('with reduced motion nothing plays: still pages, turned by hand', async () => {
  const page = await openApp(browser, origin, { hash: STORY + '/film' });
  await page.waitForSelector('.fm.ready');
  assert.equal(await page.evaluate(() => location.hash), STORY);
  const seen = [];
  for (let i = 0; i < 6; i++) {
    seen.push(await page.innerText('.fm-head h2'));
    const before = await page.evaluate(() => FM.t);
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => FM.t), before);
    const shown = await page.evaluate(
      () => [...document.querySelectorAll('.fm-shot')].filter((x) => !x.hidden).length,
    );
    assert.equal(shown, 1, `page ${i} shows one thing`);
    if (i < 5) await page.click('[data-action="fm-next"]');
  }
  assert.deepEqual(seen.slice(1, 5), ['Tokyo', 'Kyoto', 'Nara', 'Osaka']);
  assert.equal(seen[0], seen[5]);
  assert.ok(await page.isDisabled('[data-action="fm-next"]'));
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('.fm'))), false);
  assert.deepEqual(page.errors, []);
  await page.close();
});

for (const [name, viewport] of [
  ['phone', { width: 390, height: 844 }],
  ['short phone', { width: 320, height: 568 }],
  ['phone on its side', { width: 844, height: 390 }],
  ['laptop', { width: 1280, height: 800 }],
])
  test(`on a ${name} the map stays large and clear, and each photo whole`, async () => {
    const page = await openApp(browser, origin, { hash: STORY, viewport, motion: true });
    await film(page);
    for (const t of [1, 5, 14, 29.9]) {
      await seek(page, t);
      const got = await page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect(),
          map = box(document.querySelector('.fm-map')),
          over = (r) =>
            r.left < map.right - 1 &&
            r.right > map.left + 1 &&
            r.top < map.bottom - 1 &&
            r.bottom > map.top + 1,
          prints = [...document.querySelectorAll('.fm-shot:not([hidden]) .st-lay')].map(box);
        return {
          map: (map.width * map.height) / (innerWidth * innerHeight),
          onMap: [
            ...document.querySelectorAll('.fm button, .fm-words, .fm-shot:not([hidden]) .st-lay'),
          ]
            .filter((e) => over(box(e)))
            .map((e) => e.className),
          out: prints.filter(
            (r) => r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight,
          ).length,
          small: prints.filter((r) => r.width < 60).length,
          prints: prints.length,
        };
      });
      assert.ok(got.map > 0.28, `the map is ${got.map} of the screen`);
      assert.deepEqual(got.onMap, [], `at ${t} s`);
      assert.ok(got.prints > 0, `a photo at ${t} s`);
      assert.equal(got.out + got.small, 0, JSON.stringify(got));
    }
    await page.close();
  });

for (const colorScheme of ['light', 'dark'])
  test(`the film passes axe (${colorScheme})`, async () => {
    const page = await openApp(browser, origin, { hash: STORY, motion: true });
    await page.emulateMedia({ colorScheme });
    await film(page);
    await page.evaluate(AXE);
    for (const t of [1, 5, 29.9]) {
      await seek(page, t);
      const bad = await page.evaluate(async () =>
        (await window.axe.run('.fm')).violations.flatMap((v) =>
          v.nodes.map((n) => `${v.id} ${n.target.join(' ')}`),
        ),
      );
      assert.deepEqual(bad, [], `at ${t} s`);
    }
    await page.close();
  });

// Safari's engine never paints a drawing again once visibility has hidden it: every city after the
// first rode past empty ground there. What the film puts away, it puts away with opacity.
test('each city has its skyline when the film gets there, in Safari too', async () => {
  const page = await openApp(browser, origin, { hash: STORY, motion: true });
  await film(page);
  const got = await page.evaluate(() => {
    fmGo(false);
    return FM.plan.runs.map((r) => {
      fmSeek((r.a + r.b) / 2);
      const strips = [...document.querySelectorAll('.fm-world > .skyline-strip')],
        city = document.querySelectorAll('.fm-city')[r.i];
      return [
        getComputedStyle(city).opacity,
        strips.filter((x) => getComputedStyle(x).visibility === 'hidden').length,
      ];
    });
  });
  assert.ok(got.length > 2);
  for (const x of got) assert.deepEqual(x, ['1', 0]);
  await page.close();
});
