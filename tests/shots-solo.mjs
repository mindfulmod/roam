// Pictures of On your own (src/solo.js) on a phone, light and dark:
//   npm run build && node tests/shots-solo.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/solo-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const TRIP = {
  trip: ['tokyo'],
  days: { tokyo: 3 },
  startDate: '2027-07-10',
  stays: { tokyo: { label: 'Hotel', address: 'Shinjuku', lat: 35.69, lon: 139.7 } },
};
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  for (const id of (process.env.SO_IDS || 'tokyo,paris,windhoek').split(',')) {
    const page = await openApp(browser, origin, {
      state: {},
      hash: `#/city/${id}?tab=arrival`,
      viewport: { width: 390, height: 1700 },
    });
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('.solocard');
    await page.addStyleTag({
      content: 'header, nav, .citytabs { position: static !important }',
    });
    await page.$eval('.solocard', (e) => e.scrollIntoView());
    await page
      .waitForFunction(
        () => [...document.querySelectorAll('.so-ph img')].every((i) => i.complete),
        null,
        { timeout: 8000 },
      )
      .catch(() => {});
    await page.waitForTimeout(800);
    await (await page.$('.solocard')).screenshot({ path: `${out}/card-${id}${sfx}.png` });
    if (id === 'tokyo') {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.click('.so-one');
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/just-me-${id}${sfx}.png` });
    }
    await page.context().close();
  }
  const page = await openApp(browser, origin, {
    state: TRIP,
    hash: '#/trip',
    viewport: { width: 390, height: 844 },
  });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.clock.install({ time: new Date('2027-07-11T12:30:00') });
  await page.reload();
  await page.waitForSelector('.nn-mood[data-key=eat]');
  await page.click('.nn-mood[data-key=eat]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/whatnow-eat${sfx}.png` });
  await page.context().close();
}
await browser.close();
server.close();
console.log('pictures in', out);
