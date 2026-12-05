// Pictures of every page that shows place photos, on a phone and a desktop, with Wikimedia
// photos stood in by local pictures of mixed shapes (tall, square, wide), so cropping shows.
// Not a test. `npm run build`, then `node tests/shots-photos.mjs <folder> <photo-pool-folder> [scene...]`.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, serveDist, openApp } from './helpers.mjs';

const out = process.argv[2] || 'shots';
const poolDir = process.argv[3];
const only = process.argv.slice(4);
mkdirSync(out, { recursive: true });
const pool = readdirSync(poolDir)
  .sort()
  .map((f) => readFileSync(path.join(poolDir, f)));
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const scenes = {
  home: '#/',
  city: '#/city/kyoto',
  food: '#/city/kyoto?tab=food',
  saved: '#/saved',
  feed: '#/feed',
  me: '#/me',
  story: '#/story',
  trip: '#/trip',
};
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const report = [];
async function open(name, h, viewport) {
  const page = await openApp(browser, origin, { hash: h, viewport });
  await page.context().route(/upload\.wikimedia\.org/, (r) => {
    const u = r.request().url();
    const file = u
      .split('/')
      .filter((x) => !/^\d+px-/.test(x))
      .pop();
    r.fulfill({ status: 200, contentType: 'image/jpeg', body: pool[hash(file) % pool.length] });
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#app')?.children.length > 0);
  await page.waitForTimeout(1500);
  return page;
}
async function audit(page, name) {
  const r = await page.evaluate(() =>
    [...document.querySelectorAll('img')]
      .filter((i) => i.complete && i.naturalWidth > 2 && i.clientWidth > 30 && i.clientHeight > 30)
      .map((i) => {
        const fit = getComputedStyle(i).objectFit;
        const nr = i.naturalWidth / i.naturalHeight,
          br = i.clientWidth / i.clientHeight;
        const lost = fit === 'cover' ? 1 - Math.min(nr / br, br / nr) : 0;
        return { c: i.className || i.parentElement.className, lost: Math.round(lost * 100) };
      })
      .filter((x) => x.lost > 0),
  );
  const nofill = await page.evaluate(() =>
    [...document.querySelectorAll('img.ph-fit:not(.ph-filled)')].map((i) =>
      (i.className + ' < ' + i.parentElement.className).slice(0, 70),
    ),
  );
  if (nofill.length)
    report.push(`  ${name} contained, no fill: ${[...new Set(nofill)].join(' | ')}`);
  const worst = r.sort((a, b) => b.lost - a.lost).slice(0, 4);
  report.push(
    `${name}: ${r.length} cropped imgs; worst ${worst.map((w) => w.c + ' ' + w.lost + '%').join(', ')}; errors ${page.errors.length}`,
  );
}
for (const [vp, viewport] of [
  ['phone', { width: 390, height: 844 }],
  ['desk', { width: 1280, height: 860 }],
]) {
  for (const [name, h] of Object.entries(scenes)) {
    if (only.length && !only.includes(name)) continue;
    const page = await open(name, h, viewport);
    await audit(page, `${vp}-${name}`);
    await page.screenshot({
      path: path.join(out, `${vp}-${name}.png`),
      fullPage: vp === 'phone' && name !== 'home',
      clip: undefined,
    });
    await page.context().close();
  }
}
console.log(report.join('\n'));
await browser.close();
server.close();
