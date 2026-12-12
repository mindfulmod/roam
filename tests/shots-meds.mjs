// Pictures of Medicines across borders (src/meds.js) on a phone, light and dark:
//   npm run build && node tests/shots-meds.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/meds-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const JP = { trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 3 }, startDate: '2027-07-10' };
for (const dark of [false, true])
  for (const width of dark ? [390] : [390, 320]) {
    const sfx = `${width === 320 ? '-320' : ''}${dark ? '-dark' : ''}`;
    const page = await openApp(browser, origin, {
      state: JP,
      hash: '#/trip',
      tz: 'America/Toronto',
      viewport: { width, height: 844 },
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.clock.install({ time: new Date('2027-05-20T09:00:00') });
    await page.evaluate(() => {
      localStorage.setItem('tr-meds', '["adhd","pain","rx"]');
      localStorage.setItem('tr-pill', '08:00');
      localStorage.setItem('tr-home-tz', 'America/Toronto');
    });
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
    await page.setViewportSize({ width, height: 2400 });
    await page.evaluate(() => mdOpen());
    await page.waitForSelector('.md-sheet');
    await page.waitForTimeout(500);
    await (await page.$('.md-sheet')).screenshot({ path: `${out}/sheet${sfx}.png` });
    await page.context().close();
  }
await browser.close();
server.close();
