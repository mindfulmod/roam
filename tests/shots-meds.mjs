// Pictures of Medicines across borders (src/meds.js) on a phone, light and dark:
//   npm run build && node tests/shots-meds.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/meds-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const JP = { trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 3 }, startDate: '2027-07-10' };
// A trip through several strict countries, every kind picked: the longest sheet.
const MIX = {
  trip: ['tokyo', 'dubai', 'singapore'],
  days: { tokyo: 3, dubai: 3, singapore: 3 },
  startDate: '2027-07-10',
};
const ALL = '["rx","adhd","pain","sleep","cold","needle","cbd"]';
const runs = [];
for (const dark of [false, true])
  for (const width of [320, 390, 1280])
    runs.push({ dark, width, trip: JP, picks: '["adhd","pain","rx"]', tag: '' });
for (const dark of [false, true])
  runs.push({ dark, width: 390, trip: MIX, picks: ALL, tag: '-mix' });
for (const { dark, width, trip, picks, tag } of runs) {
  const sfx = `${tag}${width === 390 ? '' : `-${width}`}${dark ? '-dark' : ''}`;
  const page = await openApp(browser, origin, {
    state: trip,
    hash: '#/trip',
    tz: 'America/Toronto',
    viewport: { width, height: 844 },
  });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.clock.install({ time: new Date('2027-05-20T09:00:00') });
  await page.evaluate((p) => {
    localStorage.setItem('tr-meds', p);
    localStorage.setItem('tr-pill', '08:00');
    localStorage.setItem('tr-home-tz', 'America/Toronto');
  }, picks);
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => {
    document.querySelector('.rd-ready').open = true;
    document.querySelectorAll('.rd-ready .rd-fold').forEach((d) => (d.open = true));
    const r = document.querySelector('[data-keep="rd-medicine"]');
    r.open = true;
    r.scrollIntoView();
    scrollBy(0, -80);
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/ready-row${sfx}.png` });
  const bad = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll('.rd-ready *, .md-sheet *')]
      .filter((e) => {
        for (let a = e.parentElement; a; a = a.parentElement)
          if (getComputedStyle(a).overflowX !== 'visible') return false;
        return true;
      })
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && r.right > w + 1;
      })
      .map(
        (e) =>
          e.tagName +
          '.' +
          e.getAttribute('class') +
          ' in ' +
          e.parentElement.getAttribute('class') +
          ' ' +
          Math.round(e.getBoundingClientRect().right),
      )
      .slice(0, 5);
  });
  if (bad.length) console.log(sfx, 'past the edge:', bad);
  await page.setViewportSize({ width, height: 5200 });
  await page.evaluate(() => mdOpen());
  await page.waitForSelector('.md-sheet');
  await page.waitForTimeout(500);
  await (await page.$('.md-sheet')).screenshot({ path: `${out}/sheet${sfx}.png` });
  await page.context().close();
}
await browser.close();
server.close();
