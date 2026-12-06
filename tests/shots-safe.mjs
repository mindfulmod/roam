// Pictures of After dark (src/safe.js) on a phone, light and dark:
//   npm run build && node tests/shots-safe.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/safe-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const TRIP = {
  trip: ['bangkok'],
  days: { bangkok: 3 },
  startDate: '2027-02-10',
  saved: ['bangkok-grand-palace', 'bangkok-wat-pho'],
  stays: {
    bangkok: { label: 'Riva Hotel', address: '12 Soi Rambuttri', lat: 13.76, lon: 100.497 },
  },
};
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  for (const id of (process.env.SF_IDS || 'bangkok,naples,oslo').split(',')) {
    const page = await openApp(browser, origin, { state: {}, hash: `#/city/${id}?tab=arrival` });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('.safecard');
    if (id === 'bangkok') await page.click('.sf-trick > summary');
    await (await page.$('.safecard')).screenshot({ path: `${out}/card-${id}${sfx}.png` });
    await page.context().close();
  }
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.clock.install({ time: new Date('2027-02-11T19:30:00') });
  await page.reload();
  await page.waitForSelector('.rd-today .sf-today');
  await (await page.$('.rd-today')).screenshot({ path: `${out}/today${sfx}.png` });
  await page.context().close();
}
await browser.close();
server.close();
console.log('pictures in', out);
