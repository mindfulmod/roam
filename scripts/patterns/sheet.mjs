// Contact sheets for looking the patterns over by eye: node scripts/patterns/sheet.mjs <folder> [Country...]
// Pale, about as strong as on a cover; STRONG=1 prints them darker, to check the drawing.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { drawAll } from './index.mjs';

const [out = 'sheets', ...names] = process.argv.slice(2),
  strong = process.env.STRONG ? 1 : 0,
  all = Object.entries(drawAll()).filter(([n]) => !names.length || names.includes(n));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(),
  page = await browser.newPage({ viewport: { width: 1560, height: 1000 }, deviceScaleFactor: 1 });
const PER = 20;
for (let i = 0; i < all.length; i += PER) {
  await page.setContent(
    `<style>body{margin:8px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;font:13px sans-serif}div{position:relative;height:228px;background:#fff}i{position:absolute;inset:18px 0 0;opacity:${strong ? 0.8 : 0.24}}</style>` +
      all
        .slice(i, i + PER)
        .map(
          ([n, p]) =>
            `<div>${n} · ${(p.svg.length / 1024).toFixed(1)}k<i style="background:url('data:image/svg+xml,${encodeURIComponent(p.svg).replaceAll("'", '%27')}')"></i></div>`,
        )
        .join(''),
  );
  await page.screenshot({ path: `${out}/sheet-${i / PER + 1}.png` });
}
await browser.close();
