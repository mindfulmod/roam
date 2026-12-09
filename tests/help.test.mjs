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
    hash: '#/city/kyoto?tab=arrival&card=all',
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
  const page = await openApp(browser, origin, { hash: '#/city/reykjavik?tab=arrival&card=all' });
  await page.waitForSelector('.helpcard');
  await openSick(page);
  await page.click('.helpcard .hp-tile[data-key="ambulance"]');
  assert.equal(await page.textContent('.hp-big .say-huge'), 'Please call an ambulance');
  assert.ok(Boolean(await page.$('.hp-tr a[href*="tl=is"]')));
  assert.deepEqual(page.errors, []);
});

test('the insurer: kept on this phone, called from the top row, ticks Ready to go', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/paris?tab=arrival&card=all',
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
    hash: '#/city/rome?tab=arrival&card=all',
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

test('phone check: every number a button, long words whole, right-to-left words, plain watch line', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/berlin?tab=arrival&card=all',
    viewport: { width: 360, height: 740 },
  });
  await page.waitForSelector('.helpcard');
  // Five-digit numbers, "a or b" and lists in brackets all become call buttons with a label.
  const calls = await page.evaluate(() =>
    [
      '10111 police · 10177 ambulance · 112 from mobiles',
      '999 or 112',
      '112 (129 police, 127 ambulance)',
    ].map((t) => {
      const d = document.createElement('div');
      d.innerHTML = rdCalls(t);
      return [...d.querySelectorAll('.rd-call')].map(
        (a) => `${a.querySelector('b').textContent} ${a.querySelector('small').textContent}`,
      );
    }),
  );
  assert.deepEqual(calls, [
    ['10111 Police', '10177 Ambulance', '112 From mobiles'],
    ['999 All emergencies', '112 All emergencies'],
    ['112 All emergencies', '129 Police', '127 Ambulance'],
  ]);
  // "Reisekrankenversicherung" shrinks to fit rather than breaking at a random letter.
  await openSick(page);
  await page.click('.helpcard .hp-tile[data-key="ambulance"]');
  const fit = await page.evaluate(() => {
    const b = document.querySelector('.hp-big .say-huge');
    return {
      size: parseFloat(getComputedStyle(b).fontSize),
      wrap: getComputedStyle(b).overflowWrap,
    };
  });
  assert.equal(fit.wrap, 'normal');
  assert.ok(fit.size >= 32);
  assert.deepEqual(page.errors, []);
  // Arabic cards read right to left; a bare "Low." says what is low.
  const ar = await openApp(browser, origin, {
    hash: '#/city/abu-dhabi?tab=arrival&card=all',
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
  });
  await ar.waitForSelector('.helpcard');
  await ar.evaluate(() =>
    document.querySelectorAll('#city-help details').forEach((d) => (d.open = true)),
  );
  assert.equal(
    await ar.$eval('.helpcard .help-word b', (b) => getComputedStyle(b).direction),
    'rtl',
  );
  assert.match(await ar.textContent('.helpcard .help-watch'), /^Pickpockets: /);
  assert.deepEqual(ar.errors, []);
});
