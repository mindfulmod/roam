// Pictures of "If something goes wrong" (src/help.js) on a phone, light and dark:
//   npm run build && node tests/shots-help.mjs [outDir] [scale]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/help-shots';
const scale = Number(process.argv[3] || 1);
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const INS = { name: 'Blue Cross', phone: '+1 800 555 0100', policy: 'BC-448120' };
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  for (const [id, ins] of [
    ['tokyo', true],
    ['lisbon', false],
  ]) {
    const page = await openApp(browser, origin, {
      state: { budget: { origin: 'toronto', currency: 'CAD' } },
      hash: `#/city/${id}?tab=arrival`,
      deviceScaleFactor: scale,
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    if (ins)
      await page.evaluate((x) => {
        localStorage.setItem('tr-insurer', JSON.stringify(x));
        document.querySelector('#city-help').outerHTML = helpCard(
          C[location.hash.split('/')[2].split('?')[0]],
        );
      }, INS);
    await page.waitForSelector('.helpcard');
    await page.evaluate(() => (document.querySelector('#city-help #help-sick').open = true));
    await (await page.$('.helpcard')).screenshot({ path: `${out}/card-${id}${sfx}.png` });
    await page.click('.helpcard .hp-tile[data-key="stomach"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/big-${id}${sfx}.png` });
    await page.context().close();
  }
}
await browser.close();
server.close();
console.log('pictures in', out);
