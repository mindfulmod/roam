// The app's own movements (src/moves.js, src/motion.css) follow a tap and never hold it up: what
// was tapped has already happened, nothing left on the screen is in the way, all of it clears
// itself, and none of it shows on a device that asks for less motion.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';

let browser, server, origin;
const state = { trip: ['tokyo'], days: { tokyo: 3 }, saved: ['tokyo-sensoji'] };
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const LEFT = '.mv-ghost, .modal-gone, html[data-slide], .toast.gone, .toast.torn';
const open = async (hash, motion = true) => {
  const page = await openApp(browser, origin, { hash, state, motion });
  await page.waitForFunction(() => moreDone && tapDone);
  // Keeps the name of every piece that moves, however briefly it is there.
  await page.evaluate((left) => {
    window.moved = [];
    new MutationObserver((ms) => {
      for (const m of ms)
        for (const n of [...m.addedNodes, m.target])
          if (n.matches?.(left)) window.moved.push(n.className);
    }).observe(document.body, { childList: true, subtree: true, attributeFilter: ['class'] });
  }, LEFT);
  return page;
};
const clear = (page) => page.waitForFunction((l) => !document.querySelector(l), LEFT);
const end = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('saving a place sends a stub to Saved, and the place is saved before it moves', async () => {
  const page = await open('#/city/kyoto');
  const saved = await page.evaluate(() => {
    document.querySelector('.placecard [data-action="save"]').click();
    return S.saved.length;
  });
  assert.equal(saved, 2);
  await page.waitForFunction(() => moved.some((c) => c.includes('mv-stub')));
  await clear(page);
  await end(page);
});

test('a closed sheet is closed at once, and what folds away is out of reach', async () => {
  const page = await open('#/city/kyoto');
  await page.evaluate(() => document.querySelector('.placecard .cardlink').click());
  await page.waitForSelector('.modal-backdrop .placesheet');
  const now = await page.evaluate(() => {
    closeModal('user');
    const x = document.querySelector('.modal-gone');
    return {
      open: Boolean(document.querySelector('.modal-backdrop, [role="dialog"]')),
      inert: x.inert,
      taps: getComputedStyle(x).pointerEvents,
    };
  });
  assert.deepEqual(now, { open: false, inert: true, taps: 'none' });
  // A place opened again while the last one still folds is one sheet, not two.
  const sheets = await page.evaluate(() => {
    document.querySelector('.placecard .cardlink').click();
    return document.querySelectorAll('.modal').length;
  });
  assert.equal(sheets, 1);
  await end(page);
});

test('tabs tapped quickly, one after another, end on the last one', async () => {
  const page = await open('#/');
  for (const t of ['saved', 'trip', 'explore', 'saved']) {
    await page.evaluate((n) => document.querySelector(`.nav a[data-nav="${n}"]`).click(), t);
    await page.waitForTimeout(90);
  }
  await page.waitForFunction(() => document.querySelector('.savedpage'));
  await clear(page);
  await page.waitForFunction(() => !('slide' in document.documentElement.dataset));
  await end(page);
});

test('the action on a message works as its stub tears off', async () => {
  const page = await open('#/city/kyoto');
  const trip = await page.evaluate(() => {
    toggleSave('kyoto-fushimi');
    document.querySelector('.toast button').click();
    return S.trip.includes('kyoto');
  });
  assert.equal(trip, true);
  await clear(page);
  await end(page);
});

test('nothing moves for people who ask for less motion', async () => {
  const page = await open('#/city/kyoto', false);
  await page.evaluate(async () => {
    const wait = () => new Promise((r) => setTimeout(r, 60));
    document.querySelector('.placecard [data-action="save"]').click();
    await wait();
    document.querySelector('.toast button').click();
    await wait();
    document.querySelector('.placecard .cardlink').click();
    await wait();
    closeModal('user');
    await wait();
    location.hash = '#/trip';
    await wait();
    document.querySelector('.nav a[data-nav="saved"]').click();
    await wait();
  });
  assert.deepEqual(await page.evaluate(() => moved), []);
  const running = () =>
    document
      .getAnimations()
      .map((a) => a.animationName)
      .filter(Boolean);
  assert.deepEqual(await page.evaluate(running), []);
  // Waiting shapes stay still too: their road is drawn, not rolling.
  await page.evaluate(() => {
    document.querySelector('#app').innerHTML = loadingPage();
  });
  assert.deepEqual(await page.evaluate(running), []);
  await end(page);
});
