// Nothing on the page wears a stock outline: every box with a border in the styles says which of
// the app's own edges it takes (scripts/edges.mjs), and the drawings are up to date.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, openApp, root, serveDist } from './helpers.mjs';

const src = path.join(root, 'src');
const files = readdirSync(src).filter(
  (f) => f.endsWith('.css') && !/^(edges|print-edge)\.css$/.test(f),
);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = (f) =>
  [...strip(readFileSync(path.join(src, f), 'utf8')).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [
    m[1].trim(),
    m[2],
  ]);
const craft = rules('craft.css')
  .map(([s]) => s)
  .join(',');

let server, origin, browser;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test('a box with a plain grey outline takes one of our edges', () => {
  // Shapes with a drawing of their own: calendar leaves, tags on the map, round marks.
  const own = /leaf|cl-stack|tooltip|::|50%|\.pk-tile|\.dl-law|zoom|soc-sample|\.nav\b|\bli$/;
  const plain = [];
  for (const f of files)
    for (const [sel, body] of rules(f)) {
      if (!/border: 1(\.5)?px (solid|dashed) var\(--(line|perf)/.test(body)) continue;
      if (/border-image|border-radius: (50|100)%/.test(body) || own.test(sel)) continue;
      const last = sel.split(',')[0].trim();
      if (!craft.includes(last)) plain.push(`${f}: ${last}`);
    }
  assert.deepEqual(plain, [], 'add border-image: var(--edge-card | --edge-plate | ...) to these');
});

test('no rule makes the whole page restyle for one small change', () => {
  // A subject that fits every element, behind :has(), is worked out again for the whole page each
  // time a message, sheet or menu is put in; a bare ::selection, each time <html> changes. On a
  // slow phone that was 0.1 to 0.2 s for every tab.
  const wide = [];
  for (const f of files)
    for (const [sel] of rules(f)) {
      if (/(^|[,\s])::selection/.test(sel)) wide.push(`${f}: ${sel}`);
      // Everything inside brackets goes, so what is left ends in the subject itself.
      let flat = sel;
      while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, '');
      if (
        flat
          .split(',')
          .some((s) => /:has\b.*[\s>+~]+(\*|:(?!is\b|where\b))[^\s>+~]*$/.test(s.trim()))
      )
        wide.push(`${f}: ${sel}`);
    }
  assert.deepEqual(wide, [], 'name the elements instead');
});

test('the drawn edges match their script', () => {
  const read = () =>
      ['edges.css', 'print-edge.css'].map((f) => readFileSync(path.join(src, f), 'utf8')),
    was = read();
  execFileSync(process.execPath, [path.join(root, 'scripts/edges.mjs')]);
  assert.deepEqual(read(), was, 'run node scripts/edges.mjs');
});

const TRIP = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 3 },
  startDate: '2027-07-10',
  saved: ['fushimi-inari-taisha'],
};
test('the road never bends behind a photo, an avatar or a filled corner', async () => {
  // The corner that opens into two lanes needs an empty corner: anything there takes a ticket edge.
  for (const hash of [
    '#/',
    '#/trip',
    '#/saved',
    '#/story/japan-sample',
    '#/feed',
    '#/me',
    '#/passport',
    '#/city/kyoto',
  ]) {
    const page = await openApp(browser, origin, {
      hash,
      viewport: { width: 390, height: 844 },
      state: TRIP,
    });
    await page.waitForTimeout(400);
    const clash = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('div'));
      probe.style.cssText = 'border:1px solid;border-image:var(--edge-card)';
      const road = getComputedStyle(probe).borderImageSource;
      probe.remove();
      const out = [];
      for (const box of document.querySelectorAll('#app *')) {
        if (getComputedStyle(box).borderImageSource !== road) continue;
        const b = box.getBoundingClientRect();
        if (!b.width) continue;
        for (const x of box.querySelectorAll('img, .nophoto, .st-avatar')) {
          const r = x.getBoundingClientRect();
          if (r.width && r.left - b.left < 9 && r.top - b.top < 9)
            out.push(`${box.className} > ${x.className || x.tagName}`);
        }
      }
      return out;
    });
    assert.deepEqual(clash, [], `on ${hash}, use --edge-ticket`);
    await page.context().close();
  }
});

test('every map on screen follows the phone when it turns dark', async () => {
  for (const [hash, at] of [
    ['#/story/japan-sample', '#story-map'],
    ['#/me', '#soc-pmap'],
    ['#/trip', '#trip-map'],
  ]) {
    const page = await openApp(browser, origin, {
      hash,
      viewport: { width: 390, height: 844 },
      state: TRIP,
    });
    await page.waitForFunction(() => outlinesLive.size && WORLD);
    // The countries drawn in the plain land colour (a profile keeps its visited ones orange).
    const land = () =>
      page.evaluate(() => {
        const seen = new Set();
        for (const layer of outlinesLive.keys())
          layer.eachLayer((l) => seen.add(l.options.fillColor));
        return [...seen];
      });
    const want = () => page.evaluate(() => outlineStyle().fillColor);
    await page.evaluate(() => applyTheme('light'));
    const day = await want();
    assert.ok((await land()).includes(day), `${at} by day`);
    await page.evaluate(() => applyTheme('dark'));
    const night = await want();
    assert.notEqual(night, day);
    const now = await land();
    assert.ok(now.includes(night) && !now.includes(day), `${at} at night: ${now}`);
    await page.context().close();
  }
});
