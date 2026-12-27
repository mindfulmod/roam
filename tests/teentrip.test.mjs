// A week in London with a 13 and a 16 year old, lived through on one phone: later starts, fewer
// museums, an hour apart and who pays the child price (src/teens.js, data/teen.json).
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, drawn } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const HOME = { budget: { origin: 'toronto', currency: 'CAD' } };
const PLAN = {
  ...HOME,
  trip: ['london'],
  days: { london: 7 },
  startDate: '2027-07-10',
  people: 4,
  kids: 'teen',
  stays: { london: { label: 'Hotel in Bloomsbury', lat: 51.5205, lon: -0.1245 } },
};
async function phone(iso, { state = PLAN, hash = '#/trip', tz = 'Europe/London', ...more } = {}) {
  const page = await openApp(browser, origin, { state, hash, tz, ...more });
  await page.clock.install({ time: new Date(iso) });
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}
const EARLY = '2027-01-05T10:00:00-05:00';
const words = (page, sel) =>
  page.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' '), sel);
const done = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('the search hears teenagers, both ages, and the whole family', async () => {
  const p = await phone(EARLY, { state: HOME, hash: '#/', tz: 'America/Toronto' });
  const read = (q) =>
    p.evaluate((q) => {
      const x = searchSuggest(q)[0],
        id = new URLSearchParams(x?.kind === 'soon' ? x.id : '');
      return [id.get('c'), id.get('d'), id.get('k'), id.get('p')].join(' ');
    }, q);
  assert.equal(await read('a week in london with two teenagers'), 'london 7 teen 4');
  assert.equal(await read('london 7 days with a 13 and 16 year old'), 'london 7 teen 4');
  assert.equal(await read('london 5 days family of four with teens'), 'london 5 teen 4');
  // The youngest decides, and a baby still has no seat.
  assert.match(await read('rome with an 8 year old and a 15 year old'), /^rome \d+ big 4$/);
  assert.match(await read('a week in copenhagen with our baby'), /^copenhagen 7 baby/);
  await p.evaluate(() => lmGo(searchSuggest('a week in london with two teenagers')[0].id));
  await p.waitForSelector('#day-plans');
  assert.deepEqual(await p.evaluate(() => [S.kids, S.people]), ['teen', 4]);
  // Kept when the app is opened again.
  await p.reload();
  await drawn(p);
  assert.equal(await p.evaluate(() => S.kids), 'teen');
  await done(p);
});

test('a week has something every day, and never two museums in one', async () => {
  const p = await phone(EARLY);
  const days = await p.evaluate(() =>
    cityAuto(C.london, 7).bins.map((d) => ({
      quiet: d.items.filter(tnQuiet).length,
      sights: d.items.filter((x) => x.kind !== 'eat').length,
      meals: d.items.filter((x) => x.kind === 'eat').length,
      treat: d.items.some((x) => x.treat),
      ids: d.items.map((x) => x.id),
    })),
  );
  assert.equal(days.length, 7);
  for (const d of days) {
    assert.ok(d.quiet <= 1, `two quiet sights in a day: ${d.ids}`);
    assert.ok(d.sights >= 1, `a day of only restaurants: ${d.ids}`);
    assert.ok(d.meals <= 1, `two lunches: ${d.ids}`);
    // A dear or far-off treat is offered, never slipped into the plan.
    assert.ok(!d.treat, `a treat nobody asked for: ${d.ids}`);
  }
  const all = days.flatMap((d) => d.ids);
  for (const id of ['london-camden-market', 'london-greenwich', 'london-shoreditch'])
    assert.ok(all.includes(id), id);
  await done(p);
});

test('ready to go says who still counts as a child, with the page it comes from', async () => {
  const p = await phone(EARLY);
  const row = await p.evaluate(() => tnReadyRow());
  assert.equal(row.short, 'Up to 15 or 17, by sight');
  assert.match(row.more, /Up to 17: £19, not £38/);
  assert.match(row.more, /hrp\.org\.uk/);
  assert.match(row.more, /Not taken off your trip cost/);
  // Every price has an official page behind it.
  assert.ok(
    await p.evaluate(() =>
      Object.values(P)
        .filter((x) => x.teen)
        .every((x) => /^https:/.test(x.teen.url)),
    ),
  );
  // Nobody else sees it.
  assert.equal(
    await p.evaluate(() => {
      S.kids = '';
      return [tnReadyRow(), tnPlaceHtml(P['london-tower-of-london']), tnSplitHtml()].join('');
    }),
    '',
  );
  await done(p);
});

test('an hour apart: where, when, and Next up says it', async () => {
  let p = await phone('2027-07-13T08:00:00+01:00');
  // No first stop before ten.
  assert.match(await words(p, '#nu'), /About 10/);
  // Folded away until late morning.
  assert.ok(!(await p.locator('[data-action="tn-part"]').isVisible()));
  await done(p);

  p = await phone('2027-07-13T12:30:00+01:00');
  await p.click('[data-action="tn-part"]');
  await p.waitForSelector('.gn-part');
  assert.match(await words(p, '.gn-part'), /Meet where\?.*Hotel in Bloomsbury.*Meet when\?/);
  await p.click('[data-action="gn-go"]');
  await p.waitForFunction(() =>
    /Hotel in Bloomsbury/.test(document.querySelector('#nu')?.innerText),
  );
  assert.match(await words(p, '#nu'), /2 pm/);
  assert.equal(await p.locator('[data-action="tn-part"]').count(), 0);
  // Still set after the phone was put away.
  await p.reload();
  await drawn(p);
  await p.waitForFunction(() =>
    /Hotel in Bloomsbury/.test(document.querySelector('#nu')?.innerText),
  );
  await done(p);
});
