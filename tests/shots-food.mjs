// Pictures of eating abroad (src/food.js) on a phone, light and dark:
//   npm run build && node tests/shots-food.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/food-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const pick = { dont: ['meat', 'fish', 'shell', 'stock'], allergic: ['peanut'] };
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  const page = await openApp(browser, origin, {
    state: { budget: { origin: 'toronto', currency: 'CAD' } },
    hash: '#/city/tokyo?tab=arrival',
  });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForSelector('.eatcard');
  await page.$eval('.eatcard', (e) => e.scrollIntoView());
  await (await page.$('.eatcard')).screenshot({ path: `${out}/eat-card${sfx}.png` });
  await page.click('.eatcard [data-action="food"]');
  await page.click('[data-action="fd-diet"][data-key="veg"]');
  await page.click('[data-action="fd-pick"][data-key="allergic:peanut"]');
  await page.screenshot({ path: `${out}/pick${sfx}.png` });
  await page.click('.fd-pick [data-action="food"]');
  await page.waitForSelector('.fd-card');
  await page.screenshot({ path: `${out}/card-ja${sfx}.png` });
  await page.evaluate((p) => localStorage.setItem('tr-food', JSON.stringify(p)), pick);
  for (const id of ['bangkok', 'rome']) {
    await page.evaluate((id) => {
      location.hash = `#/city/${id}?tab=arrival`;
    }, id);
    await page.waitForSelector(`#fd-h-${id}`);
    await page.evaluate((id) => foodOpen(id), id);
    await page.waitForSelector('.fd-card');
    await page.screenshot({ path: `${out}/card-${id}${sfx}.png` });
    await page.click('[data-action="close-modal"]');
  }
  await page.context().close();
}
await browser.close();
server.close();
console.log('pictures in', out);
