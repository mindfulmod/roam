// Every country has a fine-line pattern of its own (scripts/patterns), and words printed over it stay
// easy to read. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, serveDist, openApp, go, root } from './helpers.mjs';
import { drawAll } from '../scripts/patterns/index.mjs';
import { INKS } from '../scripts/patterns/kit.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('each country has its own pattern, small enough to arrive quickly', () => {
  const dir = path.join(root, 'data/cities'),
    countries = new Set(
      readdirSync(dir).map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')).country),
    ),
    lands = drawAll();
  assert.deepEqual(
    [...countries].filter((c) => !lands[c]),
    [],
    'draw these in scripts/patterns',
  );
  assert.equal(new Set(Object.values(lands).map((p) => p.svg)).size, Object.keys(lands).length);
  for (const [name, p] of Object.entries(lands)) {
    assert.doesNotMatch(p.svg, /NaN|undefined|Infinity/, name);
    assert.ok(p.from, name);
    assert.ok(gzipSync(p.svg).length < 12000, `${name} is too heavy`);
  }
});

const rgb = (c) =>
  c[0] === '#'
    ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
    : c
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number);
const light = (c) => {
  const [r, g, b] = c.map((v) =>
    (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test('covers carry their countries, and words keep their contrast over any line', async () => {
  const state = {
    trip: ['tokyo', 'kyoto', 'paris'],
    days: { tokyo: 3, kyoto: 2, paris: 3 },
    startDate: '2027-07-10',
  };
  for (const scheme of ['light', 'dark']) {
    const page = await openApp(browser, origin, { state });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    for (const [hash, want] of [
      ['#/city/istanbul', ['turkiye']],
      ['#/trip', ['japan', 'france']],
      ['#/country/portugal', ['portugal']],
    ]) {
      await go(page, hash);
      await page.waitForSelector('.land i');
      const got = await page.evaluate(async () => {
        const land = document.querySelector('.land'),
          box = land.parentElement,
          urls = [...land.children].map((i) => /url\("(.+)"\)/.exec(i.style.backgroundImage)[1]),
          lit = [...box.querySelectorAll('p, .eyebrow, small')].filter((e) => e.innerText);
        return {
          urls,
          ok: await Promise.all(urls.map((u) => fetch(u).then((r) => r.ok))),
          opacity: Number(getComputedStyle(land).opacity),
          paper: getComputedStyle(document.documentElement).getPropertyValue('--white').trim(),
          words: lit.map((e) => getComputedStyle(e).color),
          hit: land.contains(
            document.elementFromPoint(
              box.getBoundingClientRect().left + 8,
              box.getBoundingClientRect().bottom - 30,
            ),
          ),
        };
      });
      assert.deepEqual(
        got.urls.map((u) => /([^/]+)\.svg$/.exec(u)[1]),
        want,
      );
      assert.ok(got.ok.every(Boolean), hash);
      assert.equal(got.hit, false, 'the pattern takes no taps');
      const white = rgb(got.paper.length === 4 ? got.paper.replace(/[^#]/g, '$&$&') : got.paper);
      for (const ink of Object.values(INKS)) {
        const line = rgb(ink).map((v, i) => v * got.opacity + white[i] * (1 - got.opacity));
        for (const w of got.words)
          assert.ok(
            contrast(rgb(w), line) >= 4.5,
            `${hash} ${scheme}: ${w} over ${ink} is ${contrast(rgb(w), line).toFixed(2)}`,
          );
      }
    }
    await page.close();
  }
});
