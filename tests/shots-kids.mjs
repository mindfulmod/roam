// Pictures of With kids (src/kids.js) on phones, light and dark:
//   npm run build && node tests/shots-kids.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/kids-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const TRIP = { trip: ['tokyo'], days: { tokyo: 3 }, startDate: '2027-07-10', kids: 'small' };
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  for (const w of [320, 360, 390]) {
    for (const id of (process.env.KD_IDS || 'tokyo,kathmandu').split(',')) {
      const page = await openApp(browser, origin, {
        state: id === 'tokyo' ? TRIP : {},
        hash: `#/city/${id}?tab=arrival&card=kids`,
        viewport: { width: w, height: 1800 },
      });
      if (dark) await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForSelector('.kidscard');
      await page.addStyleTag({ content: 'header, nav, .citytabs { position: static !important }' });
      await page.evaluate(() => (document.querySelector('.kd-apart').open = true));
      await page.$eval('#pr-kids', (e) => e.scrollIntoView());
      await page
        .waitForFunction(
          () =>
            [...document.querySelectorAll('.kidscard img, #pr-kids summary img')].every(
              (i) => i.complete,
            ),
          null,
          { timeout: 8000 },
        )
        .catch(() => {});
      await page.waitForTimeout(800);
      await (await page.$('#pr-kids')).screenshot({ path: `${out}/card-${id}-${w}${sfx}.png` });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 1) console.log(`${id} ${w}${sfx}: page ${wide}px too wide`);
      await page.context().close();
    }
    const page = await openApp(browser, origin, {
      state: TRIP,
      hash: '#/trip',
      viewport: { width: w, height: 1400 },
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('#day-plans');
    await page.evaluate(() => (document.querySelector('.trip-settings').open = true));
    await page.$eval('.trip-settings', (e) => e.scrollIntoView());
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/plan-${w}${sfx}.png` });
    await page.context().close();
  }
}
await browser.close();
server.close();
