// Browser checks for one-handed reach on phones (src/reach.css): Today's "What now?" dock rides
// above the tab bar with "I'm here" and Help, a scrolled sheet shows a round Close in the bottom
// corner, and the map's controls sit low on the right. Run `npm run build` first.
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

const STATE = {
  trip: ['kyoto', 'tokyo'],
  days: { kyoto: 3, tokyo: 2 },
  startDate: '2027-07-10',
};
const box = (page, sel) =>
  page.$eval(sel, (e) => {
    const r = e.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, h: innerHeight };
  });

test('today: what now, I am here and help sit in thumb reach above the tab bar', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-today .rd-dock');
  const dock = await box(page, '.rd-dock');
  const nav = await box(page, '.nav');
  assert.ok(dock.bottom <= nav.top, 'dock clears the tab bar');
  assert.ok(dock.top > dock.h * 0.6, `dock is in the lower part of the screen (${dock.top})`);
  const labels = await page.$$eval('.rd-dock .nn-mood, .rd-dock-btn', (b) =>
    b.map((x) => x.textContent.trim()),
  );
  assert.deepEqual(labels, ['Eat', 'Rest', 'See', "I'm here", 'Help']);
  assert.equal(await page.getAttribute('.rd-dock a.rd-dock-btn', 'href'), '#/log');
  await page.click('.rd-dock-help');
  await page.waitForSelector('.modal .help-sheet');
  await page.close();
});

test('sheets: a round Close waits at the bottom once scrolled, and closes the sheet', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.click('.placecard');
  await page.waitForSelector('.modal .modal-down');
  const hidden = await page.$eval('.modal-down', (e) => getComputedStyle(e).opacity);
  assert.equal(hidden, '0');
  await page.evaluate(() => {
    const m = document.querySelector('.modal');
    m.classList.remove('peek');
    m.scrollTop = 900;
    m.dispatchEvent(new Event('scroll'));
  });
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('.modal-down')).opacity === '1',
  );
  const btn = await box(page, '.modal-down');
  const bar = await box(page, '.sheet-actions');
  assert.ok(btn.bottom <= bar.top, 'sits above Save / Google Maps');
  assert.ok(btn.top > btn.h * 0.7, 'low on the screen');
  await page.click('.modal-down');
  await page.waitForSelector('.modal-backdrop', { state: 'detached' });
  await page.close();
});

test('map: overview, street detail and near me sit low on the right', async () => {
  const page = await openApp(browser, origin, { hash: '#/map' });
  await page.waitForSelector('.map-top [data-action="locate"]');
  const near = await box(page, '.map-top [data-action="locate"]');
  const sheet = await box(page, '.map-sheet');
  assert.ok(near.top > near.h / 2, `near me is in the lower half (${near.top})`);
  assert.ok(near.bottom <= sheet.top, 'above the list sheet');
  await page.close();
});

test('today dock: labels fit at 320/360px, a toast clears it, short screens keep it in the card', async () => {
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 360, height: 740 },
  ]) {
    const page = await openApp(browser, origin, { state: STATE, hash: '#/trip', viewport });
    await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
    await page.reload();
    await page.waitForSelector('.rd-today .rd-dock');
    const clipped = await page.$$eval('.rd-dock .nn-mood, .rd-dock-btn', (b) =>
      b.filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent.trim()),
    );
    assert.deepEqual(clipped, [], `labels fit at ${viewport.width}px`);
    const pos = await page.$eval('.rd-dock', (e) => getComputedStyle(e).position);
    assert.equal(pos, viewport.height < 600 ? 'static' : 'sticky');
    if (viewport.height > 600) {
      await page.evaluate(() => toast('Saved to your trip', null, 60000));
      const t = await box(page, '.toast');
      const dock = await box(page, '.rd-dock');
      assert.ok(t.bottom <= dock.top, 'toast sits above the dock');
    }
    await page.close();
  }
});
