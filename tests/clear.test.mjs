// Browser checks that a first visit never has to guess what a button does (src/clear.css): every
// visible control on the main phone screens shows a word, except a short list of icons people
// already know (heart, close, arrows, plus/minus, the theme switch). Run `npm run build` first.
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

const TRIP = {
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 3, kyoto: 2 },
  startDate: '2027-07-10',
  saved: ['tokyo-sensoji', 'kyoto-fushimi'],
};
// Icons everyone reads without a word: save hearts, close, steps, +/-, move, remove, the theme
// switch, the profile face, and the small (+) on city cards (labelled in its own PR). A photo
// gallery's arrows and its photo thumbnails show what they do too. (Tests block outside photos, so
// a gallery drops away once its photos fail; whether it is still there when this looks depended on
// the runner's speed, which kept main red since #382.)
const KNOWN =
  /^(save|close-modal|map-card-close|modal-down|place-step|map-card-step|days|move|trip-toggle|trip-out|tf-want|ch-people|bud-people|theme|cp-drop|soc-heart|soc-send|soc-more|soc-person-more|story-love|bud-month-pick|say-show|hp-feel|so-by|ws-pin|soc-peek-ok|gal-step|gal-thumb)$/;
const KNOWN_CLASS =
  /cardlink|leaflet-|addcity|me-link|st-brand|soc-map|fc-photo|cp-photo|alsoimage|gexpand|vw-/;

async function iconOnly(page) {
  return page.evaluate(
    ({ known, knownClass }) => {
      const k = new RegExp(known),
        kc = new RegExp(knownClass),
        out = [];
      for (const el of document.querySelectorAll('button, a[href], [role=button], summary')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || el.closest('[hidden]')) continue;
        if (getComputedStyle(el).visibility === 'hidden') continue;
        if (kc.test(el.className?.toString() || '') || k.test(el.dataset.action || '')) continue;
        // Words a person can see: the text, or text drawn by the stylesheet after it.
        const words = (el.textContent || '').replace(/[\s©]+/g, '');
        const after = getComputedStyle(el, '::after').content.replace(/^none$|["'\s]/g, '');
        if (words.length > 1 || after.length > 1) continue;
        // Photo credits are a © badge: they say what they are.
        if (el.matches('.hero-credit, .photo-caption, .credit-btn, .soc-photo-credit summary'))
          continue;
        out.push(`${el.tagName} ${el.className} [${el.dataset.action || ''}]`);
      }
      return [...new Set(out)];
    },
    { known: KNOWN.source, knownClass: KNOWN_CLASS.source },
  );
}

for (const [name, hash, state, click] of [
  ['home', '#/'],
  ['map', '#/map'],
  ['city map', '#/map/kyoto'],
  ['city', '#/city/kyoto'],
  ['place sheet', '#/city/kyoto', undefined, '.placecard'],
  ['saved', '#/saved', TRIP],
  ['trip', '#/trip', TRIP],
  ['feed', '#/feed'],
  ['profile', '#/me'],
]) {
  test(`${name}: every control shows a word, or is an icon everyone knows`, async () => {
    const page = await openApp(browser, origin, { hash, state });
    await page.waitForTimeout(400);
    if (click) {
      await page.locator(click).first().click();
      await page.waitForSelector('.modal .sheet-actions');
    }
    assert.deepEqual(await iconOnly(page), []);
    await page.context().close();
  });
}

test('home: when and order are two pills, and the order explains itself by its row', async () => {
  const page = await openApp(browser, origin);
  await page.waitForSelector('#browse-results .rowhead');
  assert.equal(await page.locator('.browse-tools .iconbtn').count(), 0, 'no lone (i)');
  assert.equal(await page.locator('.browse-tools .pill-pick').count(), 2);
  const why = page.locator('#browse-results .rowhead [data-action="ranking-method"]');
  assert.equal((await why.textContent()).trim(), 'Why this order?');
  await why.click();
  await page.waitForSelector('.modal .method-sheet, .modal h2');
  await page.context().close();
});

test('map: World, Streets and Near me carry their names on phones', async () => {
  const page = await openApp(browser, origin, { hash: '#/map' });
  await page.waitForSelector('.map-top .lbl-s');
  const words = await page.$$eval('.map-top .btn', (b) => b.map((x) => x.innerText.trim()));
  assert.deepEqual(words, ['World', 'Streets', 'Near me']);
  await page.click('#tile-toggle');
  assert.equal((await page.locator('#tile-toggle').innerText()).trim(), 'Streets');
  await page.context().close();
});
