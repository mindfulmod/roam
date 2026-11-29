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
import { smallTargets } from './a11y-tap.mjs';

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

// Every control on these phone screens has at least a 44px square to touch. Left out on
// purpose: the twelve month bars on a city page (24px wide each, spaced), a card's title (the
// whole card is the target), text links inside a sentence or list, and the story page, whose
// sticky map overlaps the list while it scrolls.
const TOUCH = [
  '#/',
  '#/map',
  '#/city/kyoto',
  '#/feed',
  '#/me',
  '#/budget',
  '#/choose',
  '#/guide',
  '#/trip',
];
const EXEMPT =
  /^(button\.ybar|button\.cardlink|button\.inline-link\[(place|ranking-method)\]|a (?=\d))/;
test('controls on phone screens have a 44px touch area', async () => {
  const found = [];
  for (const hash of TOUCH) {
    const page = await openApp(browser, origin, { hash });
    await page.waitForTimeout(900);
    for (const t of await smallTargets(page)) if (!EXEMPT.test(t)) found.push(`${hash}: ${t}`);
    await page.context().close();
  }
  for (const hash of ['#/plan/TRIP', '#/log', '#/account']) {
    const s = signedIn();
    const page = await openApp(browser, origin, { ...s, hash: hash.replace('TRIP', s.trip) });
    await page.waitForTimeout(900);
    for (const t of await smallTargets(page)) if (!EXEMPT.test(t)) found.push(`${hash}: ${t}`);
    await page.context().close();
  }
  assert.deepEqual(found, []);
});
