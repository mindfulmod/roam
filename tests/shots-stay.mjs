// Pictures of the Where to stay card (src/wherestay.js) on a phone and a desktop, light and dark.
// node tests/shots-stay.mjs [outdir] after `npm run build`.
import { chromium, serveDist, openApp } from './helpers.mjs';
const out = process.argv[2] || '/tmp/stay-shots';
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const C0 = { tokyo: [35.6935, 139.7005], kyoto: [35.0045, 135.7665], osaka: [34.669, 135.5015] };
const cities = (process.argv[3] || 'tokyo').split(',');
for (const id of cities)
  for (const [name, viewport, theme] of [
    ['phone', { width: 390, height: 844 }, 'light'],
    ['phone-dark', { width: 390, height: 844 }, 'dark'],
    ['desktop', { width: 1280, height: 900 }, 'light'],
  ]) {
    const page = await openApp(browser, origin, {
      viewport,
      hash: `#/city/${id}?tab=arrival`,
      state: {
        theme,
        stays:
          name === 'desktop' && C0[id]
            ? { [id]: { lat: C0[id][0], lon: C0[id][1], label: 'My hotel' } }
            : {},
      },
    });
    if (theme === 'dark') await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForSelector('.staycard');
    await page.$eval('.staycard', (e) => e.scrollIntoView());
    await page.waitForTimeout(700);
    await (await page.$('.staycard')).screenshot({ path: `${out}/${id}-${name}.png` });
    if (page.errors.length) console.log(id, name, page.errors);
    await page.context().close();
  }
await browser.close();
server.close();
