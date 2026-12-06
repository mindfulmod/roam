// Browser checks for "If something goes wrong" round 2 (src/help.js): show how you feel in local
// words, the insurer kept on this phone, missed connections, more home lines, and no signal.
// Run `npm run build` first.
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

const openSick = (page) =>
  page.evaluate(() => (document.querySelector('#city-help #help-sick').open = true));

test('feeling unwell: eight cards in local words, English small', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/kyoto?tab=arrival',
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
  });
  await page.waitForSelector('.helpcard');
  await openSick(page);
  assert.equal((await page.$$('.helpcard .hp-tile')).length, 8);
  await page.click('.helpcard .hp-tile[data-key="fever"]');
  assert.equal(await page.textContent('.hp-big .say-huge'), '熱があります');
  assert.match(await page.textContent('.hp-big .say-en'), /fever/);
  await page.click('.hp-big .btn');
  assert.equal(Boolean(await page.$('.modal-backdrop')), false);
  assert.match(await page.textContent('.helpcard'), /Missed a train or flight/);
  assert.deepEqual(page.errors, []);
});

test('a language without the words shows English big and a translate link', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/reykjavik?tab=arrival' });
  await page.waitForSelector('.helpcard');
  await openSick(page);
  await page.click('.helpcard .hp-tile[data-key="ambulance"]');
  assert.equal(await page.textContent('.hp-big .say-huge'), 'Please call an ambulance');
  assert.ok(Boolean(await page.$('.hp-tr a[href*="tl=is"]')));
  assert.deepEqual(page.errors, []);
});

test('the insurer: kept on this phone, called from the top row, ticks Ready to go', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/paris?tab=arrival',
    state: { budget: { origin: 'new-york', currency: 'USD' } },
  });
  await page.waitForSelector('.helpcard');
  await openSick(page);
  await page.click('.helpcard .hp-ins-add');
  await page.fill('#hp-name', 'Safe Trip <b>Co</b>');
  await page.fill('#hp-phone', '+1 800 555 0100');
  await page.fill('#hp-policy', 'ST-12345');
  await page.click('[data-action="hp-ins-save"]');
  await page.waitForSelector('.helpcard .hp-call');
  assert.equal(await page.getAttribute('.helpcard .hp-call', 'href'), 'tel:+18005550100');
  assert.match(await page.textContent('.helpcard .hp-ins'), /ST-12345/);
  assert.equal(Boolean(await page.$('.helpcard .hp-ins b b')), false, 'name is text, not markup');
  const kept = await page.evaluate(() => ({
    ins: JSON.parse(localStorage.getItem('tr-insurer')),
    list: JSON.parse(localStorage.getItem('roam-atlas-v1')).checklist,
  }));
  assert.equal(kept.ins.policy, 'ST-12345');
  assert.ok(kept.list.includes('rd-insurance'));
  // "I have travel insurance" shows the policy number with it.
  await openSick(page);
  await page.click('.helpcard .hp-tile[data-key="insured"]');
  assert.match(await page.textContent('.hp-big'), /ST-12345/);
  assert.deepEqual(page.errors, []);
});

test('a US traveller gets the US line; with no signal the map links become a hint', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/rome?tab=arrival',
    state: { budget: { origin: 'new-york', currency: 'USD' } },
  });
  await page.waitForSelector('.helpcard');
  assert.match(await page.textContent('.helpcard #help-passport'), /\+1 202 501 4444/);
  await page.context().setOffline(true);
  await page.evaluate(() => {
    document.querySelector('#city-help').outerHTML = helpCard(C.rome);
  });
  assert.ok(Boolean(await page.$('.helpcard .hp-nosignal')));
  assert.equal(Boolean(await page.$('.helpcard a[href*="maps/search/pharmacy"]')), false);
  await page.context().setOffline(false);
  assert.deepEqual(page.errors, []);
});
