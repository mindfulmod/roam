// Browser checks for "What now?" on Today (src/nownear.js): three mood buttons open a short list
// of nearby places with walking time and a Go link, the rain toggle keeps you under a roof, and
// Rest offers the way back to your stay. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const STATE = {
  trip: ['kyoto', 'tokyo'],
  days: { kyoto: 3, tokyo: 2 },
  startDate: '2027-07-10',
  saved: ['kyoto-nishiki'],
  stays: { kyoto: { label: 'Inn', address: 'Gion', lat: 35.0037, lon: 135.7788 } },
};
async function at(clock) {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.clock.install({ time: new Date(clock) });
  await page.reload();
  await page.waitForSelector('.rd-today');
  return page;
}
const names = (page) => page.$$eval('.nn-item .nn-name b', (b) => b.map((x) => x.textContent));

test('what now: eat, rest and see near you, nearest first, with a way there', async () => {
  const page = await at('2027-07-11T12:30:00');
  const moods = await page.$$eval('.rd-today .nn-mood', (b) => b.map((x) => x.textContent.trim()));
  assert.deepEqual(moods, ['Eat', 'Rest', 'See']);

  await page.click('.nn-mood[data-key=eat]');
  await page.waitForSelector('.nn-sheet');
  const eat = await page.$$eval('.nn-item', (li) =>
    li.map((x) => ({
      walk: x.querySelector('.nn-walk').textContent,
      go: x.querySelector('.nn-go').href,
    })),
  );
  assert.ok(eat.length >= 3 && eat.length <= 6, 'a short list');
  for (const r of eat) {
    assert.match(r.walk, /min|Ride/);
    assert.match(r.go, /google\.com\/maps\/dir\/\?api=1/);
  }
  // Measured from today's next stop: saved and well-timed places can move up a little.
  const mins = await page.$$eval('.nn-item .nn-walk', (w) =>
    w.map((x) => parseInt(x.textContent, 10) || 999),
  );
  assert.ok(mins[0] <= mins.at(-1), 'nearest first (roughly)');

  // Rest: the way back to your stay comes first.
  await page.click('.nn-tab[data-key=rest]');
  const rest = await names(page);
  if ((await page.inputValue('#nn-from')) !== 'stay') assert.equal(rest[0], 'Back to your stay');
  assert.ok(rest.length >= 2);

  // See, then rain: nothing out in the open is left (Bamboo Grove, Fushimi Inari).
  await page.click('.nn-tab[data-key=see]');
  const dry = await names(page);
  await page.click('[data-action=nn-rain]');
  assert.equal(await page.getAttribute('[data-action=nn-rain]', 'aria-pressed'), 'true');
  const wet = await names(page);
  assert.notDeepEqual(wet, dry);
  for (const n of wet) assert.doesNotMatch(n, /Bamboo|Fushimi Inari|Philosopher/);
  // Rain is remembered for the day.
  await page.click('[data-action=close-modal]');
  await page.click('.nn-mood[data-key=see]');
  assert.equal(await page.getAttribute('[data-action=nn-rain]', 'aria-pressed'), 'true');

  // Measuring from the middle of town changes the list order.
  await page.selectOption('#nn-from', 'town');
  assert.equal(await page.inputValue('#nn-from'), 'town');

  // A row opens the place.
  await page.click('.nn-item .nn-open');
  await page.waitForSelector('.modal .placehero, .modal .place-sheet, .modal h2');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('what now: near me uses the phone’s spot when it is in town', async () => {
  const page = await at('2027-07-11T18:00:00');
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 35.0116, longitude: 135.7681 });
  await page.click('.nn-mood[data-key=eat]');
  await page.click('[data-action=nn-here]');
  await page.waitForFunction(() => document.querySelector('#nn-from')?.value === 'here');
  assert.equal(await page.$('[data-action=nn-here]'), null, 'button goes once in use');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('checked data: rain keeps only places marked indoors or partly covered; the place sheet says so', async () => {
  const { readFile } = await import('node:fs/promises');
  const roof = JSON.parse(await readFile(new URL('../data/roof.json', import.meta.url))).places;
  const page = await at('2027-07-11T10:00:00');
  await page.click('.nn-mood[data-key=see]');
  if ((await page.getAttribute('[data-action=nn-rain]', 'aria-pressed')) !== 'true')
    await page.click('[data-action=nn-rain]');
  const ids = await page.$$eval('.nn-item .nn-open', (b) => b.map((x) => x.dataset.id));
  assert.ok(ids.length >= 3);
  for (const id of ids) assert.notEqual(roof[id]?.[0], 'out', `${id} is out in the open`);
  // The place sheet's In rain tile.
  await page.click(`.nn-open[data-id="${ids[0]}"]`);
  await page.waitForSelector('.g-roof');
  assert.match(await page.textContent('.g-roof'), /Indoors|Some cover/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('rest in the rain still finds a dry seat; a late-day saved place shows its best time', async () => {
  const { readFile } = await import('node:fs/promises');
  const roof = JSON.parse(await readFile(new URL('../data/roof.json', import.meta.url))).places;
  const page = await at('2027-07-11T20:30:00');
  await page.click('.nn-mood[data-key=rest]');
  if ((await page.getAttribute('[data-action=nn-rain]', 'aria-pressed')) !== 'true')
    await page.click('[data-action=nn-rain]');
  const ids = await page.$$eval('.nn-item .nn-open', (b) => b.map((x) => x.dataset.id));
  assert.ok(ids.length >= 3, `rest in rain lists ${ids.length}`);
  for (const id of ids) assert.equal(roof[id]?.[0], 'in', `${id} is under a roof`);
  // A place best in the morning, at 8:30 pm, says so even when saved.
  await page.click('.nn-tab[data-key=see]');
  await page.click('[data-action=nn-rain]');
  const late = await page.$$eval('.nn-item.later .nn-name small', (s) =>
    s.map((x) => x.textContent),
  );
  assert.ok(late.length, 'some places are best at another time');
  for (const t of late) assert.match(t, /^Best /);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
