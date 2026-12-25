// Pictures of Ready to go (src/ready.js) for trips of several kinds, months to a day before:
//   npm run build && node tests/shots-ready.mjs [outDir]
// Prints what is out, what waits in Later, and how tall the card is. RD_ONLY=japan,solo narrows it;
// RD_OPEN=1 opens every fold and row; RD_W=320 and RD_DARK=1 change the phone.
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] || '/tmp/ready-shots';
await mkdir(out, { recursive: true });
const width = Number(process.env.RD_W || 390),
  budget = { origin: 'toronto', currency: 'CAD' };
const TRIPS = {
  japan: { trip: ['tokyo', 'kyoto', 'osaka'], days: { tokyo: 5, kyoto: 4, osaka: 2 }, people: 4 },
  asia: {
    trip: ['bangkok', 'chiang-mai', 'hanoi', 'hoi-an', 'siem-reap'],
    days: { bangkok: 3, 'chiang-mai': 3, hanoi: 3, 'hoi-an': 3, 'siem-reap': 3 },
    people: 2,
  },
  solo: { trip: ['lima', 'cusco'], days: { lima: 3, cusco: 5 }, people: 1 },
  kids: { trip: ['banff', 'jasper'], days: { banff: 5, jasper: 3 }, people: 4, kids: 'small' },
  parents: {
    trip: ['lisbon', 'seville', 'marrakech'],
    days: { lisbon: 4, seville: 3, marrakech: 3 },
    people: 4,
    gentle: true,
  },
  safari: { trip: ['nairobi', 'zanzibar'], days: { nairobi: 4, zanzibar: 4 }, people: 2 },
  hajj: { trip: ['mecca', 'medina'], days: { mecca: 5, medina: 3 }, people: 2 },
};
const START = '2027-07-10',
  WHEN = { months: '2027-02-20', weeks: '2027-06-26', eve: '2027-07-09' };
const only = process.env.RD_ONLY?.split(',');
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const jobs = Object.keys(TRIPS)
  .filter((k) => !only || only.includes(k))
  .flatMap((k) => Object.keys(WHEN).map((w) => [k, w]));
const lines = {};
async function shoot([kind, when]) {
  const page = await openApp(browser, origin, {
    state: { ...TRIPS[kind], startDate: START, checklist: ['pl-days'], budget },
    hash: '#/trip',
    viewport: { width, height: 3000 },
    tz: 'America/Toronto',
  });
  if (process.env.RD_DARK) await page.emulateMedia({ colorScheme: 'dark' });
  await page.clock.install({ time: new Date(`${WHEN[when]}T10:00:00-04:00`) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.evaluate(() => loadCities(S.trip).then(() => route()));
  await drawn(page);
  const said = await page.evaluate((all) => {
    const card = document.querySelector('.rd-ready');
    card.open = true;
    if (all) for (const d of card.querySelectorAll('details')) d.open = true;
    const names = (sel) =>
      [...document.querySelectorAll(sel)].map(
        (r) => `${r.querySelector('h4').textContent} (${r.querySelector('.rd-short').textContent})`,
      );
    return {
      tall: card.offsetHeight,
      wide: document.documentElement.scrollWidth - innerWidth,
      now: names('#rd-rows > .rd-row, #rd-rows > .rd-sec .rd-row'),
      later: names('[data-keep="rd-later"] .rd-row'),
      tips: names('[data-keep="rd-tips"] .rd-row'),
      done: names('[data-keep="rd-done"] .rd-row'),
    };
  }, Boolean(process.env.RD_OPEN));
  lines[`${kind} ${when}`] = said;
  await page.addStyleTag({ content: 'header, nav, #minicart, .triptabs, .skip, a[href="#main"] { visibility: hidden !important }' });
  await page.waitForTimeout(300);
  await (await page.$('.rd-ready')).screenshot({ path: `${out}/${kind}-${when}-${width}.png` });
  if (page.errors.length) console.log(kind, when, page.errors);
  await page.context().close();
}
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (jobs.length) await shoot(jobs.shift());
  }),
);
for (const k of Object.keys(lines).sort()) {
  const s = lines[k];
  console.log(`\n## ${k}: ${s.tall}px${s.wide > 0 ? `, ${s.wide}px TOO WIDE` : ''}`);
  for (const g of ['now', 'later', 'tips', 'done'])
    if (s[g].length) console.log(`${g} ${s[g].length}: ${s[g].join(' | ')}`);
}
await browser.close();
server.close();
