// Pictures of gentle days (src/gentle.js) on phones, light and dark: the rest in the day plan,
// the legs card switch, Today at midday and the Good with kids line.
//   npm run build && node tests/shots-gentle.mjs [outDir]
import { chromium, serveDist, openApp } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/gentle-shots';
await mkdir(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const TRIP = {
  trip: ['tokyo'],
  days: { tokyo: 3 },
  startDate: '2027-07-10',
  gentle: true,
  kids: 'small',
  stays: { tokyo: { label: 'Hotel Gracery', lat: 35.6946, lon: 139.7017 } },
};
const shot = async (page, sel, name) => {
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 1) console.log(`${name}: page ${wide}px too wide`);
  await (await page.$(sel)).screenshot({ path: `${out}/${name}.png` });
};
for (const dark of [false, true]) {
  const sfx = dark ? '-dark' : '';
  for (const w of [320, 360, 390]) {
    const open = async (hash, time) => {
      const page = await openApp(browser, origin, {
        state: TRIP,
        hash,
        viewport: { width: w, height: 1600 },
      });
      if (time) {
        await page.clock.install({ time: new Date(time) });
        await page.reload();
      }
      if (dark) await page.emulateMedia({ colorScheme: 'dark' });
      await page.addStyleTag({ content: 'header, nav, .citytabs { position: static !important }' });
      return page;
    };
    let page = await open('#/trip?tab=plan', '2027-06-01T10:00:00');
    await page.waitForSelector('.gn-rest');
    await shot(page, 'details.daycard[open]', `plan-day-${w}${sfx}`);
    await page.context().close();
    page = await open('#/city/tokyo?tab=arrival&card=legs');
    await page.waitForSelector('.gn-set');
    await shot(page, '.legscard', `legs-${w}${sfx}`);
    await page.context().close();
    page = await open('#/trip', '2027-07-11T12:30:00');
    await page.waitForSelector('.rd-today');
    await shot(page, '.rd-today', `today-${w}${sfx}`);
    await page.evaluate(() => openPlace('tokyo-teamlab'));
    await page.waitForSelector('.gn-kidline');
    await page.$eval('.gn-kidline', (e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/place-${w}${sfx}.png` });
    await page.context().close();
  }
}
await browser.close();
server.close();
