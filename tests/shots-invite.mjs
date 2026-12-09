// Pictures of an invited friend's first five minutes: the invite, the code, the welcome,
// joining the trip and the first look at its plan. Not a test.
// `npm run build`, then `node tests/shots-invite.mjs <folder> [--dark]`.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, serveDist, openApp } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

const out = process.argv[2] || 'invite-shots';
const dark = process.argv.includes('--dark');
const size = process.argv.includes('--small')
  ? { width: 360, height: 740 }
  : { width: 390, height: 844 };
mkdirSync(out, { recursive: true });
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const fake = fakeBackend({ at: () => Date.parse('2027-02-01T10:00:00') });
const am = fake.member('Am'),
  noor = fake.member('Noor');
fake.befriend(am, noor);
const trip = fake.trip('Japan, summer 2027', '2027-07-10', '2027-07-20', [am, noor]);
fake.routes.set(trip, {
  cities: [
    { city: 'tokyo', days: 4 },
    { city: 'fuji-five-lakes', days: 1 },
    { city: 'kyoto', days: 3 },
    { city: 'osaka', days: 2 },
  ],
  starts_on: '2027-07-10',
  rev: 1,
  updated_by: am,
  updated_at: new Date().toISOString(),
});
const code = fake.invite(am, 'Kim', trip);
const k = await openApp(browser, origin, {
  backend: fake,
  hash: `#/join/${code}?from=Am`,
  viewport: size,
});
if (dark) await k.emulateMedia({ colorScheme: 'dark' });
await k.clock.install({ time: new Date('2027-02-01T10:00:00') });
await k.reload();
let n = 0;
const shot = async (name, full = true) => {
  await k.waitForTimeout(500);
  await k.screenshot({
    path: path.join(out, `${String(++n).padStart(2, '0')}-${name}.png`),
    fullPage: full,
  });
};
await k.waitForSelector('#acct-name');
await shot('invite');
await k.fill('#acct-name', 'Kim');
await k.selectOption('#acct-born-m', '4').catch(() => {});
await k.selectOption('#acct-born-y', '1993').catch(() => {});
await k.fill('#acct-email', 'kim@example.test');
await k.click('[data-acct-form="email"] [type="submit"]');
await k.waitForSelector('#acct-code');
await shot('code');
await k.fill('#acct-code', fake.codes.get('kim@example.test'));
await k.waitForFunction(() => location.hash.startsWith('#/welcome'));
await k.waitForSelector('.acct-welcome');
await k.waitForTimeout(1200);
await shot('welcome');
// Noor says yes, so Kim can join: the welcome shows Join.
const kimRow = fake.travellers.find((t) => t.trip_id === trip && t.status === 'invited');
for (const by of [am, noor])
  if (!fake.approvals.some((a) => a.invitee_id === kimRow.account_id && a.traveller_id === by))
    fake.approvals.push({ trip_id: trip, invitee_id: kimRow.account_id, traveller_id: by });
await k.reload();
await k.waitForSelector('.acct-welcome [data-action="tg-join"]');
await shot('welcome-ready');
await k.click('.acct-welcome [data-action="tg-join"]');
await k.waitForFunction(() => location.hash.startsWith('#/plan/'));
await k.waitForTimeout(1500);
await shot('plan-top', false);
await shot('plan');
console.log('errors', k.errors);
await browser.close();
server.close();
