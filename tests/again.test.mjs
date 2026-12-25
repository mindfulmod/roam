// Browser checks for coming back (src/again.js): home's "Where you left off" row of the last
// cities and places looked at (a city opens on the tab you had), the same list in the empty
// search box, Clear, the group plan's "wait for you" chip, and words typed into the plan kept
// until sent. Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, go } from './helpers.mjs';
import { fakeBackend } from './fake-backend.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);

test('home: where you left off shows the last looks, newest first, and a city keeps its tab', async () => {
  const page = await openApp(browser, origin, {});
  // A first ever visit has nothing to pick up.
  assert.equal(await page.locator('.ag-row').count(), 0);
  await go(page, '#/city/kyoto?tab=food');
  await go(page, '#/city/lisbon');
  await page.evaluate(() => openPlace('lisbon-pasteis-de-belem'));
  await page.waitForSelector('.modal [data-place]');
  await page.evaluate(() => closeModal());
  await go(page, '#/');
  await page.waitForSelector('.ag-row');
  const tiles = await page.locator('.ag-tile').allInnerTexts();
  assert.equal(tiles.length, 3);
  assert.match(tiles[0], /Belém|Pastéis/i);
  assert.match(tiles[1], /Lisbon/);
  assert.match(tiles[2], /Kyoto\s*Food/);
  // Nothing saved yet, so home still offers the mood pictures, under the row.
  assert.ok(
    await page.evaluate(
      () =>
        document
          .querySelector('.ag-row')
          .compareDocumentPosition(document.querySelector('.home-start')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  );
  // Each tile fits a 390px phone: no row wider than the screen, no words cut to nothing.
  const fit = await page.evaluate(() => {
    const r = document.querySelector('.ag-tiles').getBoundingClientRect();
    return r.right <= innerWidth;
  });
  assert.ok(fit);
  await page.click('.ag-tile[href^="#/city/kyoto"]');
  await page.waitForFunction(() => location.hash === '#/city/kyoto?tab=food');
  await go(page, '#/');
  // The place tile opens its sheet over home.
  await page.click('button.ag-tile');
  await page.waitForSelector('.modal [data-place="lisbon-pasteis-de-belem"]');
  await page.evaluate(() => closeModal());
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('search: the empty box offers what you looked at lately; Clear forgets it', async () => {
  const page = await openApp(browser, origin, {});
  await go(page, '#/city/rome?tab=arrival');
  await go(page, '#/');
  await page.click('#browse-search');
  await page.waitForSelector('#search-suggest:not([hidden]) .ag-sg-h');
  assert.match(
    await page.innerText('#search-suggest'),
    /Looked at lately[\s\S]*Rome[\s\S]*Practical/,
  );
  await page.click('#search-suggest button[data-id="rome"]');
  await page.waitForFunction(() => location.hash === '#/city/rome?tab=arrival');
  await go(page, '#/');
  await page.click('.ag-clear');
  assert.equal(await page.locator('.ag-row').count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem('tr-recent')), null);
  await page.click('#browse-search');
  await page.waitForTimeout(150);
  assert.doesNotMatch(await page.innerText('#search-suggest'), /Looked at lately|Rome/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on the trip, Today leads: no row', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['tokyo', 'kyoto'], days: { tokyo: 3, kyoto: 2 }, startDate: '2027-07-10' },
  });
  await page.clock.install({ time: new Date('2027-07-11T10:00:00') });
  await go(page, '#/city/osaka');
  await go(page, '#/');
  await page.reload();
  await page.waitForSelector('#app .home .hn-ticket');
  assert.equal(await page.locator('.ag-row').count(), 0);
  await page.context().close();
});

function group() {
  const fake = fakeBackend(),
    alex = fake.member('Alex'),
    sam = fake.member('Sam');
  fake.befriend(alex, sam);
  const trip = fake.trip('Japan', '2027-07-10', '2027-07-20', [alex, sam]);
  return { fake, alex, sam, trip };
}

test('plan: words typed into a form stay after closing the app, until sent', async () => {
  const { fake, alex, trip } = group();
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: LATER },
    hash: `#/plan/${trip}`,
  });
  await page.waitForSelector('.pl-form[data-kind="note"]', { state: 'attached' });
  await page.evaluate(() => {
    document.querySelector('.pl-form[data-kind="note"]').closest('details').open = true;
  });
  await page.fill('.pl-form[data-kind="note"] [name="title"]', 'Ask about the onsen rules');
  await page.reload();
  await page.waitForSelector('.pl-form[data-kind="note"]', { state: 'attached' });
  await page.waitForFunction(
    () =>
      document.querySelector('.pl-form[data-kind="note"] [name="title"]').value ===
      'Ask about the onsen rules',
  );
  assert.ok(
    await page.evaluate(
      () => document.querySelector('.pl-form[data-kind="note"]').closest('details').open,
    ),
  );
  await page.click('.pl-form[data-kind="note"] button[type="submit"]');
  for (let i = 0; i < 50 && ![...fake.items.values()].length; i++) await page.waitForTimeout(100);
  assert.equal([...fake.items.values()][0]?.title, 'Ask about the onsen rules');
  assert.equal(await page.evaluate(() => localStorage.getItem('tr-drafts')), null);
  await page.reload();
  await page.waitForSelector('.pl-form[data-kind="note"]', { state: 'attached' });
  await page.waitForTimeout(200);
  assert.equal(await page.inputValue('.pl-form[data-kind="note"] [name="title"]'), '');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('home: a question in the group plan waits for you on every visit until answered', async () => {
  const { fake, alex, sam, trip } = group();
  fake.items.set('9b2c5a1e-0000-4000-8000-0000000000a1', {
    id: '9b2c5a1e-0000-4000-8000-0000000000a1',
    trip_id: trip,
    kind: 'question',
    title: 'Who has a JR pass?',
    added_by: sam,
    body: null,
    done: false,
    per_person: false,
    everyone: false,
    secret: false,
    created_at: '2027-02-01T09:00:00.000Z',
  });
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: LATER },
    state: {
      trip: ['tokyo', 'kyoto'],
      days: { tokyo: 3, kyoto: 2 },
      startDate: '2027-07-10',
      with: trip,
    },
  });
  await page.clock.install({ time: new Date('2027-02-01T10:00:00') });
  // Load the plan once so the phone has it, then come home.
  await go(page, `#/plan/${trip}`);
  await page.waitForSelector('.pl-needs');
  await go(page, '#/');
  await page.waitForSelector('.hn-chip[href^="#/plan/"]');
  assert.match(await page.innerText('.hn-news'), /Waiting on you[\s\S]*One waits for you/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
