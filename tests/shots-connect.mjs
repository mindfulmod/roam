// Pictures of Phone and power (src/connect.js) on a phone, light and dark:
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
  for (const id of (process.env.CN_IDS || 'tokyo,london,shanghai,dubai').split(',')) {
    const page = await openApp(browser, origin, { state: HOME, hash: `#/city/${id}?tab=arrival` });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('.connectcard');
    await (await page.$('.connectcard')).screenshot({ path: `${out}/card-${id}${sfx}.png` });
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
