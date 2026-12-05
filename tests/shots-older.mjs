// Pictures of the older pages (budget, guide, choose, shopping, place sheet, search, profile,
// account) on a phone, light + dark, for polish passes. Not a test. `npm run build`, then
// `node tests/shots-older.mjs <folder> [scene...]`.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, serveDist, openApp } from './helpers.mjs';

const out = process.argv[2] || 'shots';
const only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const report = [];
const scenes = {
  budget: '#/budget',
  guide: '#/guide',
  choose: '#/choose',
  shopping: '#/city/kyoto?tab=shop',
  food: '#/city/kyoto?tab=food',
  me: '#/me',
  account: '#/account',
  saved: '#/saved',
  home: '#/',
};
async function snap(page, name) {
  const m = await page.evaluate(() => ({
    h: document.documentElement.scrollHeight,
    w: document.documentElement.scrollWidth,
    n: document.querySelectorAll('#app *').length,
  }));
  report.push(
    `${name}: ${m.w}x${m.h} ${m.n} elements, errors ${page.errors.length} ${page.errors.join(' | ')}`,
  );
  await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
}
for (const dark of [false, true]) {
  for (const [name, hash] of Object.entries(scenes)) {
    if (only.length && !only.includes(name)) continue;
    const page = await openApp(browser, origin, { hash });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(1200);
    await snap(page, name + (dark ? '-dark' : ''));
    await page.context().close();
  }
  for (const extra of ['place', 'search', 'budget-run', 'dream']) {
    if (only.length && !only.includes(extra)) continue;
    const page = await openApp(browser, origin, {
      hash: extra === 'place' ? '#/city/kyoto' : extra.startsWith('budget') ? '#/budget' : '#/',
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(1200);
    if (extra === 'place') {
      await page.evaluate(() =>
        document.querySelector('[data-place], .placecard, .t5card')?.click(),
      );
    } else if (extra === 'search') {
      const s = await page.$('input[type=search], #search, .hero input');
      if (s) {
        await s.click();
        await s.fill('ky');
      }
    } else if (extra === 'budget-run') {
      await page.evaluate(() =>
        document
          .querySelector(
            '#app form button[type=submit], #app .budget button.primary, #app button.btn',
          )
          ?.click(),
      );
    } else if (extra === 'dream') {
      await page.evaluate(() => document.querySelector('[data-act="soc-dream"]')?.click());
    }
    await page.waitForTimeout(900);
    await snap(page, extra + (dark ? '-dark' : ''));
    await page.context().close();
  }
}
console.log(report.join('\n'));
await browser.close();
server.close();
