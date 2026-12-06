// Pictures of At the border (src/entry.js) on a phone, light and dark:
//   npm run build && node tests/shots-entry.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/entry-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const HOME = { budget: { origin: 'toronto' } };
const TRIP = {
  ...HOME,
  trip: ['bangkok', 'hanoi', 'singapore'],
  days: { bangkok: 3, hanoi: 3, singapore: 2 },
  startDate: '2027-02-10',
};
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  for (const id of (process.env.EN_IDS || 'tokyo,singapore,london,hanoi').split(',')) {
    const page = await openApp(browser, origin, { state: HOME, hash: `#/city/${id}?tab=arrival` });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('.entrycard');
    await (await page.$('.entrycard')).screenshot({ path: `${out}/card-${id}${sfx}.png` });
    await page.context().close();
  }
  const page = await openApp(browser, origin, { state: TRIP, hash: '#/trip' });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.clock.install({ time: new Date('2027-01-05T10:00:00') });
  await page.reload();
  await page.waitForSelector('.rd-ready');
  await page.evaluate(() => {
    document.querySelector('.rd-ready').open = true;
    for (const k of ['rd-passport', 'rd-permit', 'rd-forms'])
      document.querySelector(`[data-keep="${k}"]`).open = true;
  });
  await (await page.$('.rd-ready')).screenshot({ path: `${out}/ready${sfx}.png` });
  await page.context().close();
}
await browser.close();
server.close();
console.log('pictures in', out);
