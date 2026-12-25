// The season in a city's drawn skyline (src/seasons.js): the month you tap, or when your trip gets
// there, written in its sky; and nothing falls for someone who asked for less motion.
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

const when = (page) =>
  page.$eval('.yr-head', (e) =>
    [e.querySelector('strong'), e.querySelector('.yr-line > span')]
      .filter(Boolean)
      .map((x) => x.textContent)
      .join(' · '),
  );
const drawn = (page) => page.waitForSelector('.cityherotext .skyline');

test('the skyline follows the month you tap and goes back with Any time', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await drawn(page);
  const tap = async (n) => {
    await page.evaluate((m) => setMonth(m), n);
  };
  const now = await when(page);
  await tap(4);
  assert.equal(await when(page), 'April · Cherry blossom');
  assert.ok(
    await page.$eval('.cityherotext .skyline', (e) => Boolean(e.querySelector('.sk-pink'))),
  );
  assert.match(
    await page.$eval('.cityherotext .skyline', (e) => e.getAttribute('aria-label')),
    /Kyoto skyline in April, cherry blossom/,
  );
  await tap(11);
  assert.equal(await when(page), 'November · Autumn leaves');
  assert.equal(
    await page.$eval('.cityherotext .sk-fall', (e) => getComputedStyle(e).animationName),
    'none',
    'still with reduced motion',
  );
  await page.click('.yr [data-id="0"]');
  assert.equal(await when(page), now);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a city on a dated trip shows the month you get there', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/montreal',
    state: { trip: ['montreal'], startDate: '2028-01-10', budget: { month: 7 } },
  });
  await drawn(page);
  assert.equal(await when(page), 'January · Snow');
  await page.context().close();
});
