// Screenshots of the traveller's quick guide: the stamps on a city page and the ticket in its
// Practical tab, on a phone and a desktop. Run after a build: node tests/shots-guide.mjs <dir> [city]
import { chromium, serveDist, openApp, PHONE } from './helpers.mjs';

const out = process.argv[2] || '.',
  city = process.argv[3] || 'tokyo';
const { server, origin } = await serveDist();
const browser = await chromium.launch();
for (const [name, viewport] of [
  ['phone', PHONE],
  ['desktop', { width: 1280, height: 900 }],
]) {
  const page = await openApp(browser, origin, { viewport, hash: `#/city/${city}` });
  await page.waitForSelector('.qg-stamps');
  await page.locator('.qg-stamps').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${out}/${city}-${name}-stamps.png` });
  await page.click('.qg-stamp[data-key="english"]');
  await page.waitForSelector('#qg-english.qg-flash');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${city}-${name}-jump.png` });
  await page.locator('#city-guide').screenshot({ path: `${out}/${city}-${name}-guide.png` });
  if (page.errors.length) console.log(page.errors);
  await page.context().close();
}
await browser.close();
server.close();
