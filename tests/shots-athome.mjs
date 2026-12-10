// Pictures of Home, far away (src/athome.js): the Home row in Ready to go, the Home line on
// Today in the morning, and "Go easy today", on phones 320, 360 and 390 wide, light and dark:
//   npm run build && node tests/shots-athome.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/athome-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const TRIP = {
  trip: ['tokyo', 'kyoto', 'osaka'],
  days: { tokyo: 4, kyoto: 3, osaka: 3 },
  startDate: '2027-07-10',
  budget: { origin: 'toronto', currency: 'CAD' },
};
const hide = (page) =>
  page.addStyleTag({
    content:
      '.skip-link,header,nav,.tabbar,.bottom-nav,[class*="sticky"]{visibility:hidden!important}',
  });
for (const width of [320, 360, 390])
  for (const dark of [false, true]) {
    const sfx = `${width}${dark ? '-dark' : ''}`;
    let page = await openApp(browser, origin, {
      state: TRIP,
      hash: '#/trip',
      viewport: { width, height: 800 },
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => localStorage.setItem('tr-home-plan', 'day'));
    await page.clock.install({ time: new Date('2027-06-25T10:00:00') });
    await page.reload();
    await page.waitForSelector('.rd-ready');
    await page.evaluate(() => {
      document.querySelector('.rd-ready').open = true;
      document.querySelector('[data-keep="rd-home"]').open = true;
    });
    await hide(page);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
      console.log('TOO WIDE ready', sfx);
    await (await page.$('[data-keep="rd-home"]')).screenshot({ path: `${out}/ready-${sfx}.png` });
    await page.context().close();

    page = await openApp(browser, origin, {
      state: TRIP,
      hash: '#/trip',
      viewport: { width, height: 800 },
      tz: 'Asia/Tokyo',
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.clock.install({ time: new Date('2027-07-15T09:00:00+09:00') });
    await page.reload();
    await page.waitForSelector('.rd-today .hm-today');
    await hide(page);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
      console.log('TOO WIDE today', sfx);
    await (await page.$('.rd-today')).screenshot({ path: `${out}/today-${sfx}.png` });
    await page.click('.hm-face.hm-f-low');
    await page.waitForSelector('.hm-sheet');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/low-${sfx}.png` });
    if (page.errors?.length) console.log(sfx, page.errors);
    await page.context().close();
  }
await browser.close();
server.close();
console.log('pictures in', out);
