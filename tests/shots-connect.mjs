// Pictures of Phone and power (src/connect.js) on phones 320/360/390 wide, light and dark: the
// folded tile on the Practical board, the open card, and Ready to go's rows.
//   npm run build && node tests/shots-connect.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/connect-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const HOME = { budget: { origin: 'toronto' } };
const TRIP = {
  ...HOME,
  trip: ['tokyo', 'kyoto', 'shanghai'],
  days: { tokyo: 4, kyoto: 3, shanghai: 3 },
  startDate: '2027-07-10',
};
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  for (const width of [320, 360, 390])
    for (const id of (process.env.CN_IDS || 'tokyo,london,shanghai,dubai').split(',')) {
      const page = await openApp(browser, origin, {
        state: HOME,
        hash: `#/city/${id}?tab=arrival`,
        viewport: { width, height: 800 },
      });
      if (dark) await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForSelector('#pr-connect');
      const before = await page.$('.pr-phase');
      await before.screenshot({ path: `${out}/board-${id}-${width}${sfx}.png` });
      await page.click('#pr-connect > summary');
      await page.waitForSelector('#pr-connect[open] .connectcard');
      await (
        await page.$('#pr-connect')
      ).screenshot({
        path: `${out}/card-${id}-${width}${sfx}.png`,
      });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 1) console.log('sideways scroll', id, width, sfx, wide);
      await page.context().close();
    }
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.clock.install({ time: new Date('2027-06-20T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => {
    document.querySelector('.rd-ready').open = true;
    for (const k of ['rd-plug', 'rd-data'])
      document.querySelector(`[data-keep="${k}"]`).open = true;
  });
  await (await page.$('.rd-ready')).screenshot({ path: `${out}/ready${sfx}.png` });
  await page.context().close();
}
await browser.close();
server.close();
console.log('pictures in', out);
