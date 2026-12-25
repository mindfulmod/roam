// Pictures of Read the menu's safe picks (src/menu.js mnSafeHtml) on phones, light and dark:
//   npm run build && node tests/shots-menu-safe.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/menu-safe-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const cases = [
  ['bangkok', { dont: ['meat', 'fish', 'shell', 'stock'], allergic: [] }],
  ['tokyo', { dont: ['pork', 'alcohol'], allergic: [] }],
  ['athens', { dont: ['meat', 'fish', 'shell', 'stock', 'egg', 'milk'], allergic: [] }],
  ['istanbul', { dont: [], allergic: [] }],
];
for (const [w, h] of [
  [390, 844],
  [320, 640],
]) {
  for (const dark of [false, true]) {
    const sfx = `-${w}${dark ? '-dark' : ''}`;
    for (const [cid, food] of cases) {
      const page = await openApp(browser, origin, {
        state: {},
        viewport: { width: w, height: h },
        deviceScaleFactor: 2,
        hash: `#/city/${cid}?tab=arrival&card=all`,
      });
      if (dark) await page.emulateMedia({ colorScheme: 'dark' });
      await page.evaluate((p) => localStorage.setItem('tr-food', JSON.stringify(p)), food);
      await page.reload();
      await page.waitForSelector('.eatcard');
      await page.waitForFunction(() => ownDone);
      await page.evaluate((id) => mnOpen(id), cid);
      await page.waitForSelector('.mn-safe');
      await page.waitForTimeout(400);
      if (!food.dont.length) await page.$eval('.mn-safe', (e) => e.scrollIntoView());
      await page.screenshot({ path: `${out}/${cid}${sfx}.png` });
      await page.context().close();
    }
  }
}
await browser.close();
server.close();
