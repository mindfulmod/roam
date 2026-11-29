// Accessibility scan of the main screens on a phone, light + dark: axe-core rules plus small
// tap targets (under 44px). Not a test. `npm run build`, then `node tests/a11y-scan.mjs [scene...]`.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { chromium, serveDist, openApp } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';
const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const { server, origin } = await serveDist();
const browser = await chromium.launch();
function group() {
  const fake = fakeBackend({ at: () => Date.parse('2027-02-01T10:00:00') });
  const alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    noor = fake.member('Noor');
  fake.befriend(alex, sam);
  fake.befriend(alex, noor);
  const trip = fake.trip('Japan, the three of us', '2027-07-10', '2027-07-20', [alex, sam, noor]);
  return { fake, alex, trip };
}
const plain = (hash) => ({ hash });
const signed = (hash) => () => {
  const { fake, alex, trip } = group();
  return {
    hash: hash.replace('TRIP', trip),
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: LATER },
  };
};
const scenes = {
  home: plain('#/'),
  map: plain('#/map'),
  city: plain('#/city/kyoto'),
  food: plain('#/city/kyoto?tab=food'),
  saved: plain('#/saved'),
  feed: plain('#/feed'),
  me: plain('#/me'),
  account: plain('#/account'),
  budget: plain('#/budget'),
  choose: plain('#/choose'),
  guide: plain('#/guide'),
  trip: plain('#/trip'),
  story: plain('#/story/japan-sample'),
  storylog: plain('#/story/japan-sample/log'),
  signin: plain('#/signin'),
  place: { hash: '#/city/kyoto', click: '.placecard' },
  'acct-in': signed('#/account'),
  'trips-in': signed('#/trip'),
  plan: signed('#/plan/TRIP'),
  'log-in': signed('#/log'),
};
const all = {};
const hit = (k, impact, help, line) => (all[k] ||= { impact, help, hits: [] }).hits.push(line);
for (const dark of [false, true])
  for (const [name, sc] of Object.entries(scenes)) {
    if (only.length && !only.includes(name)) continue;
    const opts = typeof sc === 'function' ? sc() : sc;
    const page = await openApp(browser, origin, opts);
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(1400);
    if (opts.click) {
      await page.evaluate((s) => document.querySelector(s)?.click(), opts.click);
      await page.waitForTimeout(700);
    }
    const tag = name + (dark ? '/dark' : '');
    await page.evaluate(AXE);
    const r = await page.evaluate(() =>
      axe.run(document, {
        resultTypes: ['violations'],
        rules: { 'target-size': { enabled: false } },
      }),
    );
    for (const v of r.violations)
      for (const n of v.nodes)
        hit(
          v.id,
          v.impact,
          v.help,
          `${tag}: ${n.target.join(' ')} ${n.any?.[0]?.message?.slice(0, 120) || ''}`,
        );
    if (!dark) {
      const small = await page.evaluate(() => {
        const out = [];
        const sel =
          'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[tabindex="0"],label:has(input)';
        for (const el of document.querySelectorAll(sel)) {
          if (el.matches('label:has(input) input')) continue;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          const cs = getComputedStyle(el);
          if (
            cs.visibility === 'hidden' ||
            el.closest('[hidden],[aria-hidden=true],.leaflet-control-attribution')
          )
            continue;
          // Links inside a run of text are exempt.
          if (el.tagName === 'A' && cs.display === 'inline' && el.parentElement.closest('p,li'))
            continue;
          if (r.width >= 44 && r.height >= 44) continue;
          // A wrapper label that is itself big enough counts.
          const lab = el.closest('label');
          if (lab && lab !== el) {
            const lr = lab.getBoundingClientRect();
            if (lr.width >= 44 && lr.height >= 44) continue;
          }
          const name = (
            el.getAttribute('aria-label') ||
            el.textContent ||
            el.getAttribute('placeholder') ||
            ''
          )
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 30);
          const cls =
            el.className && typeof el.className === 'string'
              ? '.' + el.className.trim().split(/\s+/).join('.')
              : '';
          out.push(
            `${el.tagName.toLowerCase()}${cls}${el.dataset.action ? '[' + el.dataset.action + ']' : ''} ${Math.round(r.width)}x${Math.round(r.height)} "${name}"`,
          );
        }
        return out;
      });
      for (const s of small)
        hit('tap-44', 'serious', 'Tap targets under 44px on a 390px phone', `${tag}: ${s}`);
    }
    if (page.errors.length)
      hit('page-errors', 'info', 'errors', `${tag}: ${page.errors.join(' | ').slice(0, 200)}`);
    await page.context().close();
  }
const verbose = process.argv.includes('-v');
for (const [k, v] of Object.entries(all)) {
  console.log(`\n## ${k} (${v.impact}) ${v.help}: ${v.hits.length}`);
  const seen = new Set();
  for (const h of v.hits) {
    const key = h.replace(/^[^:]+: /, '').replace(/\[[^\]]*\]|"[^"]*"|\d+/g, '#');
    if (!verbose && seen.has(key)) continue;
    seen.add(key);
    console.log('  ' + h);
  }
}
await browser.close();
server.close();
