// Accessibility checks on the built app (run `npm run build` first; `npm test` does both).
// axe-core runs on the main screens of a phone, light and dark, signed out and signed in:
// readable contrast, names on every button, link and field, one control never inside another,
// and a sensible heading outline. tests/a11y-scan.mjs prints the same findings for a pass by hand.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, serveDist, openApp } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const SIGNED_OUT = [
  '#/',
  '#/city/kyoto',
  '#/city/kyoto?tab=food',
  '#/map',
  '#/saved',
  '#/feed',
  '#/me',
  '#/budget',
  '#/choose',
  '#/trip',
  '#/story/japan-sample',
  '#/story/japan-sample/log',
  '#/signin',
];
const SIGNED_IN = ['#/account', '#/trip', '#/plan/TRIP', '#/log'];

function signedIn() {
  const fake = fakeBackend({ at: () => Date.parse('2027-02-01T10:00:00') });
  const alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-20', [alex, sam]);
  return { trip, backend: fake, session: { ...fake.sessionFor(alex), expires_at: LATER } };
}

async function scan(opts, dark, open) {
  const page = await openApp(browser, origin, opts);
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(900);
  if (open) {
    await page.evaluate((s) => document.querySelector(s)?.click(), open);
    await page.waitForTimeout(600);
  }
  await page.evaluate(AXE);
  const r = await page.evaluate(() =>
    // Touch sizes are checked by tests/a11y-scan.mjs against 44px instead of axe's 24px.
    window.axe.run(document, {
      resultTypes: ['violations'],
      rules: { 'target-size': { enabled: false } },
    }),
  );
  await page.context().close();
  return r.violations.flatMap((v) =>
    v.nodes.map(
      (n) =>
        `${opts.hash}${dark ? ' (dark)' : ''}${open ? ' ' + open : ''}: ${v.id}: ${n.target.join(' ')}: ${n.failureSummary.split('\n')[1]?.trim()}`,
    ),
  );
}

for (const dark of [false, true]) {
  const theme = dark ? 'dark' : 'light';
  test(`main screens pass axe on a phone (${theme})`, async () => {
    const found = [];
    for (const hash of SIGNED_OUT) found.push(...(await scan({ hash }, dark)));
    found.push(...(await scan({ hash: '#/city/kyoto' }, dark, '.placecard')));
    assert.deepEqual(found, []);
  });
  test(`signed-in screens pass axe on a phone (${theme})`, async () => {
    const found = [];
    for (const hash of SIGNED_IN) {
      const s = signedIn();
      found.push(...(await scan({ ...s, hash: hash.replace('TRIP', s.trip) }, dark)));
    }
    assert.deepEqual(found, []);
  });
}
