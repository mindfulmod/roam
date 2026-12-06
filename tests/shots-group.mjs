// Pictures of easing a trip with friends (src/groupease.js) on a phone, for review:
// node tests/shots-group.mjs <out dir>. Run `npm run build` first.
import { chromium, serveDist, PHONE } from './helpers.mjs';
import { fakeBackend, useBackend } from './fake-backend.mjs';

const out = process.argv[2] || '/tmp/group-shots';
const DAY = '2027-07-12';
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const t0 = Date.now(),
  fake = fakeBackend({ at: () => Date.parse(`${DAY}T09:00:00`) + (Date.now() - t0) }),
  alex = fake.member('Alex'),
  sam = fake.member('Sam'),
  noor = fake.member('Noor');
fake.befriend(alex, sam);
fake.befriend(alex, noor);
const trip = fake.trip('Japan, the three of us', '2027-07-10', '2027-07-20', [alex, sam, noor]);
async function phone(id, dark = false) {
  const context = await browser.newContext({
    viewport: PHONE,
    deviceScaleFactor: 2,
    hasTouch: true,
    reducedMotion: 'reduce',
    colorScheme: dark ? 'dark' : 'light',
    serviceWorkers: 'block',
  });
  await context.route(
    (u) => u.origin !== origin,
    (r) => r.abort(),
  );
  await useBackend(context, fake);
  await context.addInitScript(
    ([s, st]) => {
      if (sessionStorage.getItem('seeded')) return;
      localStorage.setItem('tandem-session-v1', JSON.stringify(s));
      localStorage.setItem('roam-atlas-v1', JSON.stringify(st));
      sessionStorage.setItem('seeded', '1');
    },
    [
      { ...fake.sessionFor(id), expires_at: Math.floor(Date.parse('2031-01-01') / 1000) },
      {
        trip: ['kyoto'],
        days: { kyoto: 6 },
        startDate: '2027-07-10',
        with: trip,
        stays: { kyoto: { label: 'Ryokan Yamato', lat: 34.99, lon: 135.77 } },
      },
    ],
  );
  const page = await context.newPage();
  await page.goto(origin + '/#/trip');
  await page.clock.install({ time: new Date(`${DAY}T09:00:00`) });
  await page.reload();
  await page.waitForSelector('#ge-box .ge-energy');
  return page;
}
const pull = (p) =>
  p.evaluate(async () => {
    await tsPush();
    await plPull(S.with);
    geRefresh();
  });
const click = (p, s) => p.evaluate((x) => document.querySelector(x).click(), s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const a = await phone(alex),
  s = await phone(sam),
  n = await phone(noor);
await click(s, '.ge-level[data-key="1"]');
await click(n, '.ge-level[data-key="2"]');
await click(a, '.ge-level[data-key="3"]');
await wait(800);
// A meeting point, Sam late, and costs.
await a.evaluate(() =>
  geQueue([
    {
      k: 'p:gmeet',
      row: {
        id: tsUuid(),
        day: tlToday(),
        at: '13:30',
        label: 'Ryokan Yamato',
        lat: 34.99,
        lng: 135.77,
      },
    },
  ]),
);
await wait(600);
await pull(s);
await click(s, '[data-action="ge-late"]');
const spend = (p, amount, what, note, who) =>
  p.evaluate(
    ([amount, what, note, who]) => {
      const plan = plView(S.with),
        ids = plActive(plan).map((t) => t.id);
      geQueue([
        {
          k: 'p:gspend',
          row: {
            id: tsUuid(),
            paid_by: plMe(),
            shared_by: who ? ids.slice(0, who) : ids,
            amount,
            currency: 'JPY',
            what,
            note,
            day: tlToday(),
          },
        },
      ]);
    },
    [amount, what, note, who],
  );
await spend(a, 12600, 'food', 'Kaiseki dinner');
await spend(s, 3200, 'ride', 'Taxi to Gion', 2);
await spend(n, 1500, 'ticket', 'Fushimi Inari tea');
await wait(1000);
for (const p of [a, s, n]) await pull(p);
await a.evaluate(() => document.querySelector('#ge-box').scrollIntoView({ block: 'start' }));
await a.evaluate(() => scrollBy(0, -70));
await wait(300);
await a.screenshot({ path: `${out}/today-together.png` });
await click(s, '[data-action="ge-money"]');
await wait(400);
await s.screenshot({ path: `${out}/even-up.png` });
await click(a, '[data-action="ge-unmeet"]');
await wait(300);
await click(a, '[data-action="ge-meet"]');
await wait(400);
await a.screenshot({ path: `${out}/meet-again.png` });
await a.evaluate(() => closeModal());
await click(n, '.nn-mood[data-key="eat"]');
await wait(400);
await n.evaluate(() => document.querySelector('.ge-ask').scrollIntoView({ block: 'center' }));
await click(n, '[data-action="ge-pick"]');
await wait(300);
await n.screenshot({ path: `${out}/what-now-ask.png` });
const d = await phone(sam, true);
await pull(d);
await d.evaluate(() => document.querySelector('#ge-box').scrollIntoView({ block: 'start' }));
await d.evaluate(() => scrollBy(0, -70));
await wait(300);
await d.screenshot({ path: `${out}/today-together-dark.png` });
await browser.close();
server.close();
