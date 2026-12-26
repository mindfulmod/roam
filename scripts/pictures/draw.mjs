// Draws the pictures people see outside the app, from the app's own drawings (skylines, country
// patterns, avatars, the logo), and saves them in images/:
//   images/links/   what a shared link shows in a chat (1200 x 630), each a postage stamp
//   images/mail/    the strip at the top of the sign-in email
//   images/open/    the picture an iPhone shows while the app opens from the home screen
//   npm run build && node scripts/pictures/draw.mjs [links|mail|open] [name]
// Run it again when a country, a skyline or the logo changes. Needs ImageMagick (convert) and the Inter font.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, root, serveDist, openApp } from '../../tests/helpers.mjs';
import { drawAll } from '../patterns/index.mjs';
import { HOME, LINKS, picFile } from './links.mjs';
import { OPEN_SIZES, openFile } from './open.mjs';

const [only, name] = process.argv.slice(2);
const read = (f, enc = 'utf8') => readFile(path.join(root, f), enc);
const INK = '#2a2724',
  CREAM = '#f7f4ee',
  PAPER = '#fbf6ec',
  ORANGE = '#c8501f';
const uri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const lands = drawAll(),
  font = (await read('fonts/familjen-latin.woff2', 'base64')).toString(),
  fontExt = (await read('fonts/familjen-latin-ext.woff2', 'base64')).toString(),
  mark = await read('images/brand/logo.svg'),
  markDark = await read('images/brand/logo-dark.svg');

// The best known city of each country stands on its stamp; where the most visited one is not the
// one people picture, it is named here.
const FACE_OF = {
  Canada: 'banff',
  China: 'beijing',
  Germany: 'berlin',
  Jordan: 'petra',
  Peru: 'cusco',
  'Saudi Arabia': 'riyadh',
  Switzerland: 'lucerne',
  Tanzania: 'serengeti',
  'United States': 'new-york',
};

const { server, origin } = await serveDist(),
  browser = await chromium.launch(),
  app = await openApp(browser, origin, { hash: '#/', viewport: { width: 1200, height: 800 } });
await app.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
await app.evaluate(() => keepsakeLoad().then(() => scriptLoad(SKY_FILE)));
const css = `@font-face{font-family:F;src:url(data:font/woff2;base64,${font});font-weight:400 700}
@font-face{font-family:F;src:url(data:font/woff2;base64,${fontExt});font-weight:400 700;unicode-range:U+0100-02FF,U+1E00-1EFF}
*{box-sizing:border-box;margin:0}.logo{font-family:Inter,sans-serif}.logo i{letter-spacing:-.04em}body{font-family:F;font-weight:700;color:${INK};-webkit-font-smoothing:antialiased}
${(await app.evaluate(() => KS_SKY_CSS)).replaceAll('PAPER', PAPER)}`;

// A city's own skyline, or a line of landmarks from several cities.
const skyline = (id) =>
  app.evaluate(async (id) => {
    await loadCities([id]);
    return skylineSvg(id, C[id].skyline);
  }, id);
const landmarks = JSON.parse(await read('data/landmarks.json'));
const medley = (id, spec) =>
  app.evaluate(({ id, spec }) => skylineSvg(id, spec), {
    id,
    spec: {
      ...spec,
      d: Object.fromEntries(spec.m.filter(([k]) => landmarks[k]).map(([k]) => [k, landmarks[k]])),
    },
  });
const crop = (svg, box) =>
  svg.replace(/^<svg[^>]*>/, `<svg viewBox="${box}" preserveAspectRatio="xMidYMax slice">`);

// The road: two lanes and the orange line, the full width of what it stands in.
const road = (h, paper, ink = INK) =>
  `<svg class="road" width="100%" height="${h}" style="display:block"><rect width="100%" height="${h}" fill="${ink}"/><rect y="${h * 0.38}" width="100%" height="${h * 0.24}" fill="${paper}"/><line x1="0" x2="100%" y1="${h / 2}" y2="${h / 2}" stroke="${ORANGE}" stroke-width="${h * 0.12}" stroke-dasharray="${h * 0.8} ${h * 0.8}"/></svg>`;

const page = await browser.newPage();
async function shoot(file, w, h, html, colours = 96, on = page) {
  await on.setViewportSize({ width: w, height: h });
  await on.setContent(`<style>${css}</style>${html}`);
  await on.evaluate(() => document.fonts.ready);
  const png = await on.screenshot({ clip: { x: 0, y: 0, width: w, height: h } });
  const to = path.join(root, file);
  await mkdir(path.dirname(to), { recursive: true });
  await writeFile(
    to,
    execFileSync('convert', ['png:-', '-strip', '+dither', '-colors', String(colours), 'png8:-'], {
      input: png,
      maxBuffer: 2 ** 26,
    }),
  );
}

// ------------------------------------------------------------------------------ stamps
// A postage stamp on asphalt: punched all round, a road sign's double line inside, the country's
// pattern pale on the paper, its city along the road, and the postmark.
const W = 1200,
  H = 630;
function perforated(x, y, w, h, pitch = 30, r = 9) {
  const nx = Math.round(w / pitch),
    ny = Math.round(h / pitch);
  let holes = '';
  for (let i = 0; i <= nx; i++)
    for (const cy of [y, y + h]) holes += `<circle cx="${x + (w * i) / nx}" cy="${cy}" r="${r}"/>`;
  for (let i = 1; i < ny; i++)
    for (const cx of [x, x + w]) holes += `<circle cx="${cx}" cy="${y + (h * i) / ny}" r="${r}"/>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PAPER}"/><g fill="${INK}">${holes}</g>`;
}
const postmark = `<svg class="mark" viewBox="0 0 330 150" width="330" height="150"><g fill="none" stroke="${ORANGE}" stroke-width="3.4"><circle cx="75" cy="75" r="66"/><circle cx="75" cy="75" r="45" stroke-width="2"/>${[45, 65, 85, 105].map((y, i) => `<path d="M${i % 3 ? 146 : 138} ${y}q22-12 44 0t44 0t44 0t44 0"/>`).join('')}</g><path id="pm" d="M75 128a53 53 0 1 1 .1 0" fill="none"/><text fill="${ORANGE}" font-size="15" letter-spacing="2.2"><textPath href="#pm" startOffset="50%" text-anchor="middle">Tandem Roads · Tandem Roads ·</textPath></text><svg x="49" y="49" width="52" height="52" viewBox="60 0 400 512">${mark
  .replace(/^<svg[^>]*>|<\/svg>$/g, '')
  .replaceAll('#2a2724', ORANGE)
  .replaceAll('#e7764b', ORANGE)}</svg></svg>`;
function stamp({ title, land, scene, size = 116, top = 112 }) {
  const M = 20,
    I = 46;
  return `<style>
body{width:${W}px;height:${H}px;background:${INK};position:relative;overflow:hidden}
.paper{position:absolute;inset:0}
.in{position:absolute;inset:${I}px;overflow:hidden;border-radius:14px}
.in::after{content:'';position:absolute;inset:0;border:3px solid ${INK};border-radius:14px}
.in::before{content:'';position:absolute;z-index:3;inset:8px;border:1.5px solid ${INK}55;border-radius:8px}
.land{position:absolute;inset:0;opacity:.2;background:${land ? `${uri(land.svg)} center/${land.w * 1.7}px` : 'none'}}
h1{position:absolute;left:60px;right:60px;top:${top}px;text-align:center;font-size:${size}px;line-height:.98;letter-spacing:-.03em;text-wrap:balance}
.scene{position:absolute;left:0;right:0;bottom:0}
.scene>svg{display:block;width:100%}
.lane{position:absolute;left:0;right:0;bottom:0}
.mark{position:absolute;right:-64px;top:30px;transform:rotate(8deg) scale(.86);transform-origin:100% 0;opacity:.92}
.logo{position:absolute;left:30px;top:28px;display:flex;align-items:center;gap:8px;font-size:27px;letter-spacing:-.03em;font-weight:700}
.logo svg{width:42px;height:42px}.logo i{font-style:normal;font-weight:400}
</style><svg class="paper" viewBox="0 0 ${W} ${H}">${perforated(M, M, W - 2 * M, H - 2 * M)}</svg>
<div class="in"><div class="land"></div>${scene}<h1>${title}</h1><div class="logo">${mark}<span>tandem<i>roads</i></span></div>${postmark}</div>
<script>{const h=document.querySelector('h1');let s=${size};while((h.scrollWidth>h.clientWidth||h.offsetHeight>${size * 1.35})&&s>50)h.style.fontSize=(s-=4)+'px';}</script>`;
}
const strip = (svg, tall = 246) =>
  `<div class="scene" style="bottom:34px">${crop(svg, `60 ${246 - tall} 1080 ${tall}`).replace('<svg ', `<svg style="height:${tall + 24}px" `)}</div><div class="lane">${road(34, PAPER)}</div>`;

if (!only || only === 'links') {
  const best = await app.evaluate(
    (names) => {
      const rank = (c) => c.popularity?.tourism?.rank ?? 1e4,
        first = (n) =>
          CITIES.filter((c) => c.country === n).sort(
            (a, b) => rank(a) - rank(b) || cityReaders(b) - cityReaders(a),
          )[0].id;
      return Object.fromEntries(names.map((n) => [n, first(n)]));
    },
    LINKS.map((l) => l.country).filter(Boolean),
  );
  const size = (svg) => Number(/width="([\d.]+)"/.exec(svg)?.[1] || 120);
  const avatar = (code, x, who) =>
    app.evaluate(
      ({ code, x, who }) =>
        `<div class="who" style="left:${x}px;--who:${who}">${fcPic(code)}</div>`,
      { code, x, who },
    );
  const scenes = {
    home: async () => ({
      title: 'Where to next?',
      scene: strip(
        await medley('links-home', {
          b: 'none',
          l: [['hills', 0.5, 70, 1500]],
          m: [
            ['statueliberty', 0.13, 1.35],
            ['eiffelp', 0.32, 1.0],
            ['fushimi', 0.53, 1.6],
            ['gizapyramids', 0.79, 1.3],
          ],
          sun: 0.43,
        }),
      ),
    }),
  };
  // Friends on one road, and a place kept for you: photo corners with a plus.
  scenes.join = async () => ({
    title: 'Come along',
    scene:
      `<style>.who{position:absolute;bottom:34px;width:178px;height:178px;border-radius:50% 50% 3% 3%;background:var(--who);box-shadow:0 0 0 7px ${PAPER},0 0 0 13px var(--who)}.who svg{display:block;width:100%;height:100%;border-radius:50% 50% 3% 3%}.who.free{background:none;box-shadow:none;height:190px;width:190px}.hill{position:absolute;left:0;right:0;bottom:34px}</style>` +
      `<svg class="hill" viewBox="0 0 1108 150"><path d="M0 150V90Q260 10 560 74T1108 60V150Z" fill="#f1dccd"/><path d="M0 150V128Q300 70 620 118T1108 104V150Z" fill="#e9c7ae"/></svg>` +
      (
        await Promise.all([
          avatar('a.0.0.0.0.4.0', 128, '#c8501f'),
          avatar('a.3.0.0.1.5.0', 352, '#4d6b4a'),
          avatar('a.6.0.0.2.1.0', 576, '#3f6d8c'),
        ])
      ).join('') +
      `<div class="who free" style="left:794px"><svg viewBox="0 0 190 190" style="border-radius:0" fill="none" stroke="${INK}" stroke-width="5"><path d="M4 190V95A91 91 0 0 1 186 95V190" stroke-dasharray="3 13" stroke-linecap="round"/><path d="M95 70V126M67 98H123" stroke="${ORANGE}" stroke-width="13"/><path d="M95 70V126M67 98H123" stroke="${PAPER}" stroke-width="3"/></svg></div><div class="lane">${road(34, PAPER)}</div>`,
  });
  // A surprise: a sealed envelope on the road, and nothing of what is in it.
  const sealed = (tilt, x) =>
    `<style>.qt-env{--env:#f1dccd;--env2:#e9c7ae;--env3:#d9ab8b;--envl:#a9431a;position:absolute;left:${x}px;bottom:52px;width:390px;height:260px;transform:rotate(${tilt}deg)}.qt-env svg{position:absolute;inset:0;width:100%;height:100%;fill:none}.qt-back path{fill:var(--env3)}.p1{fill:var(--env)}.p2{fill:var(--env2)}.ln{stroke:var(--envl);stroke-width:2;stroke-dasharray:2 7;stroke-linecap:round;opacity:.55}.rd{stroke:${INK};stroke-width:17}.rl{stroke:${PAPER};stroke-width:2.4;stroke-dasharray:13 10}.qt-env .qt-seal{inset:auto;left:41%;top:40%;width:18%;height:auto}.qt-seal path{fill:${ORANGE}}.qt-seal .in{fill:none;stroke:#fff;stroke-width:2.4}.hill{position:absolute;left:0;right:0;bottom:34px}</style><svg class="hill" viewBox="0 0 1108 150"><path d="M0 150V90Q260 10 560 74T1108 60V150Z" fill="#f1dccd"/><path d="M0 150V128Q300 70 620 118T1108 104V150Z" fill="#e9c7ae"/></svg>`;
  const envelope = await app.evaluate(() => qtEnvelope());
  const lane = `<div class="lane">${road(34, PAPER)}</div>`;
  scenes.note = async () => ({
    title: 'Keep these days free',
    size: 100,
    scene: sealed(-5, 359) + envelope + lane,
  });
  scenes.open = async () => ({ title: 'For you to open', scene: sealed(4, 359) + envelope + lane });
  // One road that parts in three, and what stands at the end of each.
  scenes.choose = async () => {
    const one = async (m, scale, y = 0) =>
      crop(
        await medley('links-' + m, { b: 'none', m: [[m, 0.5, scale]] }),
        `${600 - 120} ${46 + y} 240 ${200 - y}`,
      );
    const cards = await Promise.all([
      one('eiffelp', 1.02),
      one('fushimi', 1.35),
      one('gizapyramids', 0.95),
    ]);
    return {
      title: 'Where should we go?',
      size: 100,
      scene:
        `<style>.pick{position:absolute;bottom:92px;width:236px;height:190px;border-radius:118px 118px 8px 8px;overflow:hidden;background:#f1dccd;box-shadow:0 0 0 6px ${PAPER},0 0 0 10px ${INK}}.pick svg{position:absolute;bottom:0;width:100%;height:172px}.fork{position:absolute;inset:auto 0 0;width:100%}</style>` +
        cards
          .map((c, i) => `<div class="pick" style="left:${112 + i * 324}px">${c}</div>`)
          .join('') +
        `<svg class="fork" viewBox="0 0 1108 92" fill="none">${[
          [INK, 30, ''],
          [PAPER, 7, ''],
          [ORANGE, 3.4, '18 14'],
        ]
          .map(
            ([c, w, d]) =>
              `<g stroke="${c}" stroke-width="${w}" stroke-dasharray="${d}"><path d="M554 110V0M554 110C554 40 230 80 230 0M554 110C554 40 878 80 878 0"/></g>`,
          )
          .join('')}</svg>`,
    };
  };
  scenes.trip = async () => ({
    title: 'Here is the plan',
    scene: strip(
      await medley('links-trip', {
        b: 'none',
        l: [
          ['cone', 0.62, 120, 420],
          ['hills', 0.4, 60, 1300],
        ],
        m: [
          ['louvrepyr', 0.16, 1.2],
          ['corcovado', 0.35, 1.3],
          ['galatatower', 0.54, 1.4],
          ['kiyomizu', 0.8, 1.7],
        ],
        sun: 0.44,
      }),
    ),
  });
  const jobs = [HOME, ...LINKS].filter((l) => !name || l.pic === name || l.pic === 'trip/' + name);
  for (const l of jobs) {
    if (!l.country && !scenes[l.pic]) continue;
    const land = l.country && lands[l.country];
    const s = l.country
      ? {
          title: l.country,
          land: { svg: land.svg, w: size(land.svg) },
          scene: strip(await skyline(FACE_OF[l.country] || best[l.country])),
        }
      : await scenes[l.pic]();
    await shoot(picFile(l.pic), W, H, stamp(s));
  }
  console.log('links', jobs.length);
}

// ------------------------------------------------------------------------------ the email's head
const three = (id, more = {}) =>
  medley(id, {
    b: 'none',
    l: [['hills', 0.5, 64, 1500]],
    m: [
      ['eiffelp', 0.36, 1.0],
      ['fushimi', 0.5, 1.4],
      ['gizapyramids', 0.655, 1.1],
    ],
    sun: 0.43,
    ...more,
  });
const wordmark = (dark) => `${dark ? markDark : mark}<span>tandem<i>roads</i></span>`;
if (!only || only === 'mail') {
  const [w, h] = [1140, 372];
  await shoot(
    'images/mail/road.png',
    w,
    h,
    `<style>body{width:${w}px;height:${h}px;background:${PAPER};position:relative;overflow:hidden}
.logo{position:absolute;left:0;right:0;top:34px;display:flex;justify-content:center;align-items:center;gap:12px;font-size:46px;letter-spacing:-.02em}.logo svg{width:70px;height:70px}.logo i{font-style:normal;font-weight:400}
.s{position:absolute;left:0;right:0;bottom:30px}.s svg{display:block;width:100%;height:236px}.lane{position:absolute;inset:auto 0 0}</style><div class="logo">${wordmark()}</div><div class="s">${crop(await three('mail'), '170 50 860 178')}</div><div class="lane">${road(32, PAPER)}</div>`,
    64,
  );
}

// ------------------------------------------------------------------------------ opening
if (!only || only === 'open') {
  const art = crop(await three('open'), '350 40 560 206');
  // The skylines' night colours, as in src/look.css.
  const look = await read('src/look.css'),
    night = /:root\[data-theme='dark'\] \.skyline-strip \{([^}]*)\}/.exec(look)[1],
    nightCss = [...look.matchAll(/^(\.sk-[^{]*)\{([^}]*)\}/gm)].map((m) => m[0]).join('');
  await Promise.all(
    [false, true].map(async (dark) => {
      const p = await browser.newPage();
      for (const s of OPEN_SIZES) {
        const [w, h, k] = s,
          bg = dark ? '#131313' : CREAM;
        await shoot(
          openFile(s, dark),
          w * k,
          h * k,
          `<style>${dark ? nightCss : ''}body{width:${w * k}px;height:${h * k}px;background:${bg};color:${dark ? '#e9e4dc' : INK};position:relative;overflow:hidden;${dark ? night : ''}--sk-sun:${ORANGE};--white:${bg};--paper:${bg}}
.in{zoom:${k};width:${w}px;height:${h}px;position:relative}
.logo{position:absolute;left:0;right:0;top:${Math.round(h * 0.33)}px;text-align:center;font-size:31px;letter-spacing:-.03em}.logo svg{display:block;width:104px;height:104px;margin:0 auto 12px}.logo i{font-style:normal;font-weight:400}
.s{position:absolute;left:0;right:0;bottom:93px}.s svg{display:block;width:100%;height:${Math.round((w * 206) / 560)}px}
.lane{position:absolute;left:0;right:0;bottom:78px}</style><div class="in"><div class="logo">${wordmark(dark)}</div><div class="s">${art}</div><div class="lane">${road(16, bg, dark ? '#57514b' : INK)}</div></div>`,
          32,
          p,
        );
      }
    }),
  );
}
await browser.close();
server.close();
