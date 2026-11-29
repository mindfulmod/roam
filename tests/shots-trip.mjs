// Pictures of the trip screens (plan, log, story, sharing), phone + desktop, light + dark,
// filled and empty, for polish passes. Not a test. `npm run build`, then
// `node tests/shots-trip.mjs <folder> [scene...]`.
import { randomUUID } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, serveDist, openApp, root, PHONE } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

const out = process.argv[2] || 'shots';
const only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const NOW = '2027-07-12T15:00:00';
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);
const JPEG = readFileSync(path.join(root, 'tests/fixtures/kyoto-0930.jpg'));
const DESK = { width: 1280, height: 860 };
const { server, origin } = await serveDist();
const browser = await chromium.launch();
const report = [];

async function phone(
  fake,
  id,
  { hash = '#/trip', state, viewport = PHONE, dark, clock = NOW } = {},
) {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(id), expires_at: LATER },
    state,
    hash,
    viewport,
  });
  if (dark) await page.emulateMedia({ colorScheme: 'dark' });
  if (clock) {
    await page.clock.install({ time: new Date(clock) });
    await page.reload();
  }
  await page.waitForFunction(() => document.querySelector('#app')?.children.length > 0);
  await page.waitForTimeout(800);
  return page;
}
const tap = async (page, sel) => {
  await page.evaluate((s) => document.querySelector(s)?.click(), sel);
  await page.waitForTimeout(400);
};
async function snap(page, name, full = true) {
  const m = await page.evaluate(() => ({
    h: document.documentElement.scrollHeight,
    w: document.documentElement.scrollWidth,
    n: document.querySelectorAll('#app *').length,
  }));
  report.push(`${name}: ${m.w}x${m.h} ${m.n} elements, errors ${page.errors.length}`);
  await page.screenshot({ path: path.join(out, name + '.png'), fullPage: full });
}
async function add(page, kind, fields) {
  await page.evaluate(
    ([k, f]) => {
      const form = document.querySelector(`.pl-form[data-kind="${k}"]`);
      form.closest('details').open = true;
      for (const [name, value] of Object.entries(f)) {
        const els = form.querySelectorAll(`[name="${name}"]`);
        if (els[0].type === 'radio') [...els].find((e) => e.value === value).checked = true;
        else if (els[0].type === 'checkbox') els[0].checked = Boolean(value);
        else els[0].value = value;
      }
      form.requestSubmit();
      form.closest('details').open = false;
    },
    [kind, fields],
  );
  await page.waitForTimeout(250);
}
function group(starts = '2027-07-10', ends = '2027-07-20', now = NOW) {
  const t0 = Date.now();
  const fake = fakeBackend({ at: () => Date.parse(now) + (Date.now() - t0) }),
    alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    noor = fake.member('Noor'),
    maya = fake.member('Maya');
  fake.befriend(alex, sam);
  fake.befriend(alex, noor);
  fake.befriend(alex, maya);
  fake.befriend(sam, maya);
  const trip = fake.trip('Japan, the three of us', starts, ends, [alex, sam, noor]);
  return { fake, alex, sam, noor, maya, trip };
}
function logStops(fake, trip, alex, sam) {
  const rows = [
    ['tokyo-sensoji', '2027-07-10', '09:00', alex],
    ['tokyo-meiji', '2027-07-10', '13:00', sam],
    ['kyoto-kiyomizu', '2027-07-12', '09:00', alex],
    ['kyoto-fushimi', '2027-07-12', '13:00', sam],
  ];
  const ids = [];
  for (const [place, day, at, by] of rows) {
    const id = randomUUID();
    ids.push(id);
    fake.stops.set(id, {
      id,
      trip_id: trip,
      place_id: place,
      day,
      arrived_at: at,
      left_at: null,
      est: false,
      note: null,
      logged_by: by,
      created_at: day + 'T00:00:00.000Z',
    });
  }
  const pid = randomUUID();
  fake.photos.set(pid, {
    id: pid,
    trip_id: trip,
    stop_id: ids[2],
    added_by: alex,
    caption: 'Up before the buses',
    taken_at: '2027-07-12T09:30',
    width: 800,
    height: 600,
  });
  fake.files.set(`${trip}/${pid}.jpg`, { body: JPEG, type: 'image/jpeg', owner: alex });
}

const scenes = {
  // The plan page, empty and filled, phone/desktop, light/dark.
  async plan() {
    for (const [tag, opts] of [
      ['phone', {}],
      ['phone-dark', { dark: true }],
      ['desk', { viewport: DESK }],
    ]) {
      const { fake, alex, trip } = group('2027-07-10', '2027-07-20', '2027-02-01T10:00:00');
      const a = await phone(fake, alex, {
        hash: `#/plan/${trip}`,
        state: { trip: [], saved: ['kyoto-fushimi', 'kyoto-kiyomizu', 'tokyo-sensoji'] },
        clock: '2027-02-01T10:00:00',
        ...opts,
      });
      await a
        .waitForSelector('.pl-form[data-kind="idea"]', { state: 'attached', timeout: 8000 })
        .catch(() => {});
      await snap(a, `plan-empty-${tag}`);
      await add(a, 'idea', { place: 'kyoto-fushimi', title: 'At dawn, before the crowds' });
      await add(a, 'idea', { title: 'A night in a capsule hotel' });
      await add(a, 'poll', {
        title: 'Budget per night for stays',
        options: 'Under 100\n100 to 200\nOver 200',
        secret: true,
      });
      await add(a, 'poll', { title: 'Osaka or Nara for the last day?', options: 'Osaka\nNara' });
      await add(a, 'booking', {
        title: 'Ryokan in Kyoto',
        type: 'stay',
        due: '2027-03-01',
        amount: '1200',
        currency: 'CAD',
        per: 'all',
      });
      await add(a, 'booking', {
        title: 'Flights YYZ to HND',
        type: 'flight',
        due: '2027-02-15',
        amount: '1450',
        currency: 'CAD',
        per: 'each',
      });
      await add(a, 'todo', { title: 'Look into the JR pass', due: '2027-04-01' });
      await add(a, 'pack', { title: 'Plug adapter', who: 'each' });
      await add(a, 'pack', { title: 'First aid kit', who: 'one' });
      await add(a, 'note', { kind: 'question', title: 'Does anyone need a visa?', body: '' });
      await add(a, 'note', {
        kind: 'note',
        title: 'Sam is vegetarian',
        body: 'Pick restaurants with options.',
      });
      await a.waitForTimeout(1200);
      await snap(a, `plan-full-${tag}`);
      await a.context().close();
    }
  },
  // The Trip tab for a shared trip planned on this phone, with the Together tab.
  async triptab() {
    for (const [tag, opts] of [
      ['phone', {}],
      ['phone-dark', { dark: true }],
      ['desk', { viewport: DESK }],
    ]) {
      const { fake, alex, trip } = group('2027-07-10', '2027-07-20', '2027-02-01T10:00:00');
      const a = await phone(fake, alex, {
        state: {
          trip: ['tokyo', 'kyoto', 'osaka'],
          days: { tokyo: 4, kyoto: 3, osaka: 3 },
          startDate: '2027-07-10',
          with: trip,
        },
        clock: '2027-02-01T10:00:00',
        ...opts,
      });
      await snap(a, `trip-${tag}`);
      await tap(a, '[data-action="trip-tab"][data-id="together"]');
      await a.waitForTimeout(800);
      await snap(a, `trip-together-${tag}`);
      await a.context().close();
    }
  },
  // On the trip: the shared log.
  async log() {
    for (const [tag, opts] of [
      ['phone', {}],
      ['phone-dark', { dark: true }],
      ['desk', { viewport: DESK }],
    ]) {
      const { fake, alex, sam, trip } = group();
      logStops(fake, trip, alex, sam);
      const a = await phone(fake, alex, { hash: `#/log?trip=${trip}`, ...opts });
      await a.waitForTimeout(1500);
      await snap(a, `log-${tag}`);
      await a.evaluate(() => (location.hash = '#/trip'));
      await a.waitForTimeout(1000);
      await snap(a, `log-triptab-${tag}`);
      await a.context().close();
    }
  },
  // After the trip: the story, share sheet, Feed and Needs you.
  async story() {
    for (const [tag, opts] of [
      ['phone', {}],
      ['phone-dark', { dark: true }],
      ['desk', { viewport: DESK }],
    ]) {
      const { fake, alex, sam, maya, trip } = group(
        '2027-07-10',
        '2027-07-12',
        '2027-07-20T10:00:00',
      );
      logStops(fake, trip, alex, sam);
      const a = await phone(fake, alex, {
        hash: `#/story/t-${trip}`,
        clock: '2027-07-20T10:00:00',
        ...opts,
      });
      await a.waitForSelector('#story-timeline .st-stop', { timeout: 8000 }).catch(() => {});
      await a.waitForTimeout(800);
      await snap(a, `story-top-${tag}`, false);
      await snap(a, `story-${tag}`);
      await tap(a, '.st-lock');
      await a.waitForTimeout(600);
      await snap(a, `share-${tag}`, false);
      await tap(a, `[data-action="vw-suggest"][data-id="${maya}"]`);
      await a.waitForTimeout(800);
      await snap(a, `share-suggested-${tag}`, false);
      await a.context().close();
      const s = await phone(fake, sam, { hash: '#/feed', clock: '2027-07-20T10:00:00', ...opts });
      await s.waitForTimeout(1500);
      await snap(s, `feed-needs-${tag}`, false);
      await s.context().close();
    }
  },
  // Loading: the plan page while the trip is still on its way.
  async loading() {
    const { fake, alex, trip } = group();
    const a = await openApp(browser, origin, {
      backend: fake,
      session: { ...fake.sessionFor(alex), expires_at: LATER },
      hash: `#/plan/${trip}`,
    });
    await a.context().route('https://backend.test/**', async (r) => {
      await new Promise((res) => setTimeout(res, 4000));
      r.fallback();
    });
    await a.reload();
    await a.waitForTimeout(1200);
    await snap(a, 'plan-loading-phone', false);
    await a.evaluate(() => (location.hash = '#/feed'));
    await a.waitForTimeout(800);
    await snap(a, 'feed-loading-phone', false);
    await a.context().close();
  },
};
for (const [name, fn] of Object.entries(scenes)) {
  if (only.length && !only.includes(name)) continue;
  try {
    await fn();
  } catch (e) {
    report.push(`${name} FAILED ${e.message.split('\n')[0]}`);
  }
}
console.log(report.join('\n'));
await browser.close();
server.close();
