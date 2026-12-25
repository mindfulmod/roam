// Pictures of Read the menu (src/menu.js) on phones, light and dark:
//   npm run build && node tests/shots-menu.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/menu-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const veg = { dont: ['meat', 'fish', 'shell', 'stock'], allergic: [] };
for (const [w, h] of [
  [390, 844],
  [320, 640],
]) {
  for (const dark of [false, true]) {
    const sfx = `-${w}${dark ? '-dark' : ''}`;
    const page = await openApp(browser, origin, {
      state: {},
      viewport: { width: w, height: h },
      hash: '#/city/tokyo?tab=arrival&card=all',
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('.eatcard');
    await page.waitForFunction(() => tapDone);
    await page.evaluate(() => mnOpen('tokyo'));
    await page.waitForSelector('.mn-sheet');
    await page.screenshot({ path: `${out}/tokyo${sfx}.png` });
    await page.screenshot({ path: `${out}/tokyo-full${sfx}.png`, fullPage: true });
    await page.$eval('.mn-steps', (e) => e.scrollIntoView());
    await page.screenshot({ path: `${out}/tokyo-machine${sfx}.png` });
    await page.evaluate((p) => localStorage.setItem('tr-food', JSON.stringify(p)), veg);
    await page.evaluate(() => {
      location.hash = '#/city/bangkok?tab=arrival&card=all';
    });
    await page.waitForSelector('#fd-h-bangkok', { state: 'attached' });
    await page.waitForFunction(() => tapDone);
    await page.evaluate(() => mnOpen('bangkok'));
    await page.waitForSelector('.mn-sheet');
    await page.screenshot({ path: `${out}/bangkok-veg${sfx}.png` });
    await page.$eval('.mn-dishes', (e) => e.scrollIntoView());
    await page.screenshot({ path: `${out}/bangkok-veg-dishes${sfx}.png` });
    await page.context().close();
  }
}
await browser.close();
server.close();
