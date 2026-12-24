// Browser checks for "ready for no signal" (src/offline.js + src/sw.js): once a trip is set, its
// cities and photos are kept ahead of time, a quiet mark shows, and with the phone offline the
// Today card, Say it, the stay, call buttons, stop photos and the trip's city pages still work.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, serveDist, openApp, go, root, setOffline } from './helpers.mjs';

let browser, server, origin, jpg;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
  jpg = await readFile(path.join(root, 'tests/fixtures/kyoto-0930.jpg'));
});
after(async () => {
  await browser?.close();
  server?.close();
});

const STATE = {
  trip: ['kyoto', 'osaka'],
  days: { kyoto: 2, osaka: 2 },
  startDate: '2027-07-10',
  stays: { kyoto: { label: 'Gion inn', address: '1 Gion, Kyoto', lat: 35.0, lon: 135.77 } },
};

// A phone on the trip page with the offline helper on; Commons photos come from a local file.
async function phone(clock) {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip', sw: true });
  page.photoHits = 0;
  await page.context().route('https://upload.wikimedia.org/**', (r) => {
    page.photoHits++;
    return r.fulfill({
      status: 200,
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
      body: jpg,
    });
  });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.waitForSelector('.trippage .tripcover');
  return page;
}

test('on the trip: kept ahead of time, then Today, Say it, stay and photos work offline', async () => {
  const page = await phone('2027-07-10T09:00:00');
  await page.waitForSelector('.rd-today .off-ok', { timeout: 30000 });
  const kept = await page.evaluate(async () => ({
    note: JSON.parse(localStorage.getItem('tr-offline-v1')),
    photos: (await (await caches.open('tr-photos')).keys()).length,
  }));
  assert.ok(kept.note.key.includes('kyoto') && kept.note.key.includes('osaka'));
  assert.ok(kept.note.files >= 20, `only ${kept.note.files} files kept`);
  assert.ok(kept.photos >= 3, `only ${kept.photos} Commons photos kept`);
  // The mark has no words, but says what it means to a screen reader and on a tap.
  assert.equal((await page.innerText('.off-ok')).trim(), '');
  assert.equal(await page.getAttribute('.off-ok', 'aria-label'), 'Works with no signal');
  await page.click('.off-ok');
  await page.waitForSelector('.toast:has-text("no signal")');

  await setOffline(page, true);
  await page.reload();
  await page.waitForSelector('.rd-today');
  assert.match(await page.textContent('.rd-today'), /Today · Kyoto/);
  assert.ok(await page.isVisible('.rd-today .off-ok'));
  assert.ok((await page.$$('.rd-call')).length > 0, 'no emergency call buttons offline');
  // The planned stops' photos come from the phone, whatever width the screen asks for.
  await page.waitForFunction(
    () => {
      const imgs = [...document.querySelectorAll('.rd-stop img.photo')];
      return imgs.length && imgs.every((i) => i.complete && i.naturalWidth > 0);
    },
    null,
    { timeout: 10000 },
  );
  await page.click('[data-action="rd-stay"]');
  assert.match(await page.textContent('.rd-address'), /1 Gion, Kyoto/);
  await page.keyboard.press('Escape');
  await page.click('.rd-today [data-action="say"]');
  await page.waitForSelector('.modal-backdrop');
  assert.match(await page.innerText('.modal-backdrop'), /\S{4,}/);
  await page.keyboard.press('Escape');
  // The other trip city, never opened before, opens with its quick guide and money card.
  await go(page, '#/city/osaka');
  await page.waitForSelector('h1');
  assert.doesNotMatch(await page.innerText('#app'), /didn’t load|No signal here/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('before the trip: the Ready to go list ticks its offline row by itself', async () => {
  const page = await phone('2027-06-25T10:00:00');
  await page.waitForSelector('.rd-ready .off-ok', { timeout: 30000 });
  await page.evaluate(() => (document.querySelector('.rd-ready').open = true));
  assert.ok(await page.isChecked('input[data-checklist="rd-offline"]'));
  assert.match(
    await page.textContent('.rd-row:has(input[data-checklist="rd-offline"])'),
    /Kept on this phone/,
  );
  // A new city in the trip is not kept yet: the mark waits until it is.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('roam-atlas-v1'));
    s.trip.push('nara');
    s.days.nara = 1;
    localStorage.setItem('roam-atlas-v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.waitForSelector('.rd-ready .off-ok', { timeout: 30000 });
  assert.match(await page.evaluate(() => localStorage.getItem('tr-offline-v1')), /nara/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a trip that is over is not kept', async () => {
  const page = await phone('2027-09-01T10:00:00');
  await page.waitForTimeout(4000);
  assert.equal(await page.evaluate(() => localStorage.getItem('tr-offline-v1')), null);
  assert.equal(
    await page.evaluate(async () => (await (await caches.open('tr-photos')).keys()).length),
    0,
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
