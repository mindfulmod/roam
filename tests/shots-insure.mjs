// Pictures of Travel insurance (src/insure.js) in Ready to go and the care line in Something
// wrong?, on phones 320, 360 and 390 wide, light and dark:
//   npm run build && node tests/shots-insure.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/insure-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const TRIP = {
  trip: ['tokyo', 'kyoto', 'queenstown', 'koh-tao'],
  days: { tokyo: 4, kyoto: 3, queenstown: 3, 'koh-tao': 4 },
  startDate: '2027-02-10',
  budget: { origin: 'toronto' },
};
for (const width of [320, 360, 390])
  for (const dark of [false, true]) {
    const sfx = `${width}${dark ? '-dark' : ''}`;
    const page = await openApp(browser, origin, {
      state: TRIP,
      hash: '#/trip',
      viewport: { width, height: 800 },
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
    await page.reload();
    await page.waitForSelector('.rd-ready');
    await page.evaluate(() => {
      document.querySelector('.rd-ready').open = true;
      document.querySelector('[data-keep="rd-insurance"]').open = true;
      document.querySelector('.is-card').open = true;
    });
    // Bars that stay on screen would sit over a tall element picture.
    const hideBars = () =>
      page.addStyleTag({
        content:
          '.skip-link,header,nav,.tabbar,.bottom-nav,[class*="sticky"]{visibility:hidden!important}',
      });
    await hideBars();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    if (wide) console.log('TOO WIDE', sfx);
    await (
      await page.$('[data-keep="rd-insurance"]')
    ).screenshot({ path: `${out}/ready-${sfx}.png` });
    await page.goto(origin + '/#/city/tokyo?tab=arrival&card=help');
    await page.waitForSelector('#help-sick');
    await hideBars();
    await page.evaluate(() => (document.querySelector('#help-sick').open = true));
    await (await page.$('#help-sick')).screenshot({ path: `${out}/help-${sfx}.png` });
    if (page.errors.length) console.log(sfx, page.errors);
    await page.context().close();
  }
await browser.close();
server.close();
console.log('pictures in', out);
