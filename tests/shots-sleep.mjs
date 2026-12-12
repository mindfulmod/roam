// Pictures of Sleep well (src/sleep.js) on a phone, light and dark: the Practical tile, the sheet,
// Ready to go's row and Today's evening line. `npm run build`, then `node tests/shots-sleep.mjs`.
import { mkdirSync } from 'node:fs';
import { chromium, serveDist, openApp } from './helpers.mjs';

const OUT = process.argv[2] || '/mnt/project-files/polish/sleep/';
mkdirSync(OUT, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const JAPAN = { trip: ['tokyo', 'kyoto'], days: { tokyo: 4, kyoto: 3 }, startDate: '2027-07-10' };
const bad = [];
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  const open = async (hash, time, width = 390) => {
    const page = await openApp(browser, origin, {
      state: JAPAN,
      hash,
      viewport: { width, height: 844 },
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    if (time) {
      await page.clock.install({ time: new Date(time) });
      await page.reload();
    }
    return page;
  };
  let page = await open('#/city/tokyo?tab=arrival&card=sleep');
  await page.waitForSelector('#qg-sleep', { state: 'visible' });
  await page.locator('#pr-sleep').screenshot({ path: `${OUT}tile${sfx}.png` });
  await page.click('#qg-sleep [data-action="sl-open"]');
  await page.waitForFunction(() => /Kyoto/.test(document.querySelector('.sl-sheet')?.textContent));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}sheet${sfx}.png` });
  bad.push(...page.errors);
  await page.context().close();
  page = await open('#/trip', '2027-06-25T09:00:00', 320);
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => {
    document.querySelector('.rd-ready').open = true;
    const r = document.querySelector('details[data-keep="rd-sleep"]');
    r.open = true;
    r.scrollIntoView({ block: 'center' });
  });
  await page
    .locator('details[data-keep="rd-sleep"]')
    .screenshot({ path: `${OUT}ready-320${sfx}.png` });
  bad.push(...page.errors);
  await page.context().close();
  page = await open('#/trip', '2027-07-10T20:30:00');
  await page.waitForSelector('.sl-today');
  await page.locator('.sl-today').scrollIntoViewIfNeeded();
  await page
    .locator('.rd-today, .sl-today')
    .first()
    .screenshot({ path: `${OUT}today${sfx}.png` });
  bad.push(...page.errors);
  await page.context().close();
}
console.log(bad.length ? bad : 'no errors');
await browser.close();
server.close();
