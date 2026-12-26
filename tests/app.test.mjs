// Browser checks on the built app (run `npm run build` first; `npm test` does both).
// 1. Every screen opens without an error and fits a phone.
// 2. The main journey works: open a city, save a place, find it in Saved, add the city to the trip.
// 3. Text that a person typed, or that arrives in a link or a backup file, is always shown as
//    text and never runs as code. This matters more once friends' comments and names arrive.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import test from './part.mjs';
import { chromium, serveDist, openApp, go, PHONE, root, setOffline } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const SCREENS = [
  '#/',
  '#/city/tokyo',
  '#/city/tokyo?tab=food',
  '#/city/tokyo?tab=shop',
  '#/city/tokyo?tab=practical',
  '#/city/tokyo?tab=arrival&card=all',
  '#/city/paris?tab=arrival&card=all',
  '#/city/tokyo?tab=sources',
  '#/map',
  '#/map/kyoto',
  '#/saved',
  '#/trip',
  '#/budget',
  '#/choose',
  '#/country/italy',
  '#/guide',
  '#/story/japan-sample',
  '#/story/japan-sample/log',
  '#/story/japan-sample/log/catchup',
  '#/story/japan-sample/log/edit',
  '#/log',
  '#/my-trips',
  '#/calendar',
  '#/journey/hajj',
  '#/journey/umrah',
  '#/journey/camino',
  '#/journey/kumano',
  '#/journey/shikoku',
  '#/journey/buddha',
  '#/journey/nonsense',
  '#/calendar/2026-09?who=friends',
  '#/calendar/2026',
  '#/calendar/nonsense',
  '#/story/my-trip',
  '#/story/my-trip-next',
  '#/story/my-trip-2027-07-01',
  '#/log/2027-07-01',
  '#/story/japan-sample/edit',
  '#/story/istanbul-sample/edit',
  '#/story/istanbul-sample',
  '#/feed',
  '#/me',
  '#/passport',
  '#/passport/alex',
  '#/people/sam',
  '#/people/not-a-person',
  '#/account',
  '#/city/not-a-city',
  '#/story/not-a-story',
  '#/t/not-a-link',
  '#/nowhere',
];

test('every screen opens on a phone without errors or sideways scrolling', async () => {
  const page = await openApp(browser, origin);
  for (const hash of SCREENS) {
    await go(page, hash);
    assert.deepEqual(page.errors, [], 'error on ' + hash);
    const text = await page.evaluate(() => document.querySelector('#app').innerText.trim().length);
    assert.ok(text > 20, 'blank screen at ' + hash);
    // innerWidth grows with the overflow on emulated phones, so compare with the set width.
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= PHONE.width, `${hash} is ${width}px wide on a ${PHONE.width}px phone`);
  }
  await page.context().close();
});

test('every screen opens on a desktop without errors', async () => {
  const page = await openApp(browser, origin, { viewport: { width: 1280, height: 800 } });
  for (const hash of SCREENS) {
    await go(page, hash);
    assert.deepEqual(page.errors, [], 'error on ' + hash);
  }
  await page.context().close();
});

test('a first visit opens on six mood pictures; one tap shows cities that fit, and no made-up count waits', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  assert.equal(await page.locator('.home-start .moodtile').count(), 6);
  assert.equal(await page.locator('.hq-choose').count(), 0, 'two doors to the same place');
  // The sample feed's things to do are not shown as a count to someone who has not seen it.
  assert.equal(await page.locator('.feed-count').first().textContent(), '0');
  await page.locator('.home-start [data-id="beach"]').click();
  await page.waitForSelector('#choose-results .pickcard');
  assert.equal(await page.evaluate(() => location.hash), '#/choose');
  const top = await page.$eval('#choose-results', (e) => e.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 120, `picks not in view (top ${top})`);
  assert.match(await page.innerText('#choose-results h2'), /Three picks for you/);
  // Back home, the pictures step aside for the usual door; the feed count shows once seen.
  await go(page, '#/feed');
  await go(page, '#/');
  assert.equal(await page.locator('.home-start').count(), 0);
  assert.equal(await page.locator('.hq-choose').count(), 1);
  assert.notEqual(await page.locator('.feed-count').first().textContent(), '0');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('save a place, see it in Saved, add its city to the trip, and it survives a reload', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  const stored = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1') || '{}'));
  await page.locator('#app [data-action="save"]').first().click();
  const one = await stored();
  assert.equal(one.saved?.length, 1, 'the first heart did not save a place');

  await go(page, '#/saved');
  const savedText = await page.evaluate(() => document.querySelector('#app').innerText);
  assert.match(savedText, /Kyoto/);

  await go(page, '#/city/kyoto');
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('#app button')].find(
      (x) =>
        /add kyoto to (your )?trip/i.test(x.getAttribute('aria-label') || x.innerText) &&
        x.offsetParent,
    );
    b?.click();
  });
  const two = await stored();
  assert.ok(two.trip?.includes('kyoto'), '"Add Kyoto to trip" did not add the city');

  await page.reload();
  await go(page, '#/trip');
  const tripText = await page.evaluate(() => document.querySelector('#app').innerText);
  assert.match(tripText, /Kyoto/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('"Add places" on a trip stop opens a quick list of the city in place, and saving there fills the stop', async () => {
  const page = await openApp(browser, origin, { state: { trip: ['kyoto'] }, hash: '#/trip' });
  await page.locator('.routecard [data-action="trip-pick"]').click();
  await page.waitForSelector('.qp-list .qp-row');
  assert.equal(await page.evaluate(() => location.hash), '#/trip', 'the trip page was left');
  assert.ok((await page.locator('.qp-row').count()) >= 5, 'the list is nearly empty');
  assert.ok(await page.locator('.qp-row').first().locator('img, .nophoto').count());
  await page.locator('.qp-row').first().locator('[data-action="save"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')).saved);
  assert.equal(saved.length, 1);
  assert.match(await page.locator('#qp-chips').innerText(), /Saved\s*1/);
  // A row opens the place, which leads back to the list.
  await page.locator('.qp-row').nth(1).locator('.qp-open').click();
  await page.waitForSelector('.modal [data-place] ~ .placesheet .qp-back, .modal .qp-back');
  await page.locator('.qp-back').click();
  await page.waitForSelector('.qp-list');
  // Food and search narrow the list.
  await page.locator('[data-action="qp-filter"][data-id="eat"]').click();
  await page.fill('#qp-search', 'zzzz-nothing');
  assert.match(await page.locator('#qp-results').innerText(), /Nothing in Kyoto matches/);
  await page.locator('[data-action="close-modal"]').click();
  assert.equal(await page.locator('.routecard .rc-place:not(.add)').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

// Strings that would run code or add elements if any screen pasted them in unescaped.
const HOSTILE = [
  `"><img src=x onerror="window.__ran=1"><b data-injected>`,
  `</textarea><script>window.__ran=1</script><i data-injected>`,
  `'onmouseover='window.__ran=1' data-injected='`,
].join(' ');
const injected = (page) =>
  page.evaluate(() => ({
    ran: window.__ran === 1,
    elements: document.querySelectorAll('[data-injected]').length,
  }));
const clean = { ran: false, elements: 0 };

test('hostile text in saved notes, stays and lists is shown as text on every screen', async () => {
  const state = {
    saved: ['kyoto-fushimi', HOSTILE],
    shops: [HOSTILE],
    moods: [HOSTILE],
    trip: ['kyoto', 'tokyo', HOSTILE],
    visited: [HOSTILE],
    days: { kyoto: 3, [HOSTILE]: 2 },
    notes: { kyoto: HOSTILE, tokyo: HOSTILE, 'kyoto-fushimi': HOSTILE, [HOSTILE]: HOSTILE },
    stays: {
      kyoto: { label: HOSTILE, address: HOSTILE, lat: 35.0, lon: 135.76 },
    },
    startDate: HOSTILE,
    pace: HOSTILE,
    people: HOSTILE,
    checklist: [HOSTILE.slice(0, 70), `<b data-injected>x</b>`],
    budget: { origin: HOSTILE, currency: HOSTILE, amount: HOSTILE, month: HOSTILE, days: HOSTILE },
  };
  const page = await openApp(browser, origin, { state });
  for (const hash of SCREENS) {
    await go(page, hash);
    assert.deepEqual(await injected(page), clean, 'hostile saved text ran on ' + hash);
    assert.deepEqual(page.errors, [], 'error on ' + hash);
  }
  // The note really is on screen, as text.
  await go(page, '#/city/kyoto');
  const note = await page.evaluate(
    () => document.querySelector('textarea[data-note="kyoto"]')?.value || '',
  );
  assert.ok(note.includes('data-injected'), 'the city note should be shown back as plain text');
  await page.context().close();
});

test('unreadable saved data falls back to a fresh start', async () => {
  for (const state of [
    '{not json',
    '[]',
    '"text"',
    'null',
    '{"saved":{"a":1},"trip":"x","notes":[]}',
  ]) {
    const page = await openApp(browser, origin, { state });
    for (const hash of ['#/', '#/saved', '#/trip']) await go(page, hash);
    assert.deepEqual(page.errors, [], 'error with saved data ' + state);
    await page.context().close();
  }
});

test('hostile text in the address bar is shown as text', async () => {
  const page = await openApp(browser, origin);
  const h = encodeURIComponent(HOSTILE);
  for (const hash of [
    `#/city/${h}`,
    `#/city/${HOSTILE}`,
    `#/city/tokyo?tab=${h}`,
    `#/map/${h}`,
    `#/story/${h}`,
    `#/story/japan-sample/${h}`,
    `#/story/japan-sample/log/${h}`,
    `#/story/${h}/log`,
    `#/story/istanbul-sample/log`,
    `#/choose?${h}=${h}&when=${h}&mood=${h}&budget=${h}`,
    `#/t/${h}`,
    `#/${HOSTILE}`,
  ]) {
    await go(page, hash);
    assert.deepEqual(await injected(page), clean, 'hostile link text ran on ' + hash);
    assert.deepEqual(page.errors, [], 'error on ' + hash);
  }
  await page.context().close();
});

test('hostile text inside a shared trip link is shown as text', async () => {
  const page = await openApp(browser, origin);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const links = [
    {
      v: 1,
      t: ['kyoto', HOSTILE],
      d: { kyoto: HOSTILE },
      s: [HOSTILE],
      sd: HOSTILE,
      p: HOSTILE,
      pc: HOSTILE,
    },
    { v: 1, t: [HOSTILE], d: {}, s: [] },
    { v: HOSTILE, t: HOSTILE },
    HOSTILE,
  ];
  for (const link of links) {
    await go(page, '#/t/j' + b64(link));
    await page.waitForTimeout(200);
    assert.deepEqual(await injected(page), clean, 'hostile shared link ran');
    assert.deepEqual(page.errors, []);
  }
  await page.context().close();
});

test('hostile text typed into search boxes is shown as text', async () => {
  const page = await openApp(browser, origin);
  for (const [hash, selector] of [
    ['#/', '#browse-search'],
    ['#/map', '#map-search'],
  ]) {
    await go(page, hash);
    const box = page.locator(selector).first();
    assert.equal(await box.count(), 1, 'no search box ' + selector);
    await box.fill(HOSTILE);
    await page.waitForTimeout(250);
    await box.press('Enter');
    await page.waitForTimeout(250);
    assert.deepEqual(await injected(page), clean, 'hostile search text ran on ' + hash);
    assert.deepEqual(page.errors, [], 'error on ' + hash);
  }
  await page.context().close();
});

test('hostile text in a trip backup file is shown as text after import', async () => {
  // Something here already, so the copy asks before it comes in.
  const page = await openApp(browser, origin, { hash: '#/trip', state: { trip: ['rome'] } });
  const backup = {
    app: 'Tandem Roads',
    schema: 1,
    state: {
      trip: ['kyoto'],
      saved: [],
      notes: { kyoto: HOSTILE },
      stays: { kyoto: { label: HOSTILE, address: HOSTILE, lat: 35, lon: 135.76 } },
      checklist: [`<b data-injected>x</b>`],
    },
  };
  const input = page.locator('#import-file');
  assert.equal(await input.count(), 1, 'no backup file input');
  {
    await input.setInputFiles({
      name: `${HOSTILE.replaceAll('/', '')}.json`,
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await page.waitForTimeout(300);
    assert.deepEqual(await injected(page), clean, 'hostile backup ran in the import prompt');
    await page.evaluate(() => (window.before = true));
    await page.click('[data-action="kp-swap"]');
    await page.waitForFunction(() => !window.before && document.querySelector('.tripcover'));
    for (const hash of ['#/trip', '#/city/kyoto', '#/saved', '#/map/kyoto']) {
      await go(page, hash);
      assert.deepEqual(await injected(page), clean, 'hostile backup ran on ' + hash);
    }
    assert.deepEqual(page.errors, []);
  }
  await page.context().close();
});

// The logging mock is the first screen where a traveller types text that others will read
// (a place name, a note, a caption), so it gets the same hostile-text check from the start.
test('logging a trip: the three flows work and typed text is shown as text', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample/log' });
  const tap = async (sel) => {
    await page.$eval(sel, (el) => el.click());
    await page.waitForTimeout(150);
  };
  const count = (sel) => page.locator(sel).count();
  // "I'm here", then undo, then a place the guide does not have, logged with no signal.
  await tap('[data-action="lg-here"]');
  assert.equal(await count('.lg-list li'), 1, 'the tap did not log a place');
  await tap('.toast button');
  assert.equal(await count('.lg-list li'), 0, 'undo did not remove the place');
  await tap('[data-action="lg-signal"]');
  await tap('[data-action="lg-else"]');
  await page.fill('#lg-newplace', HOSTILE);
  await tap('.lg-add .btn');
  assert.equal(await count('.lg-wait'), 1, 'an offline tap is not marked as waiting');
  await tap('[data-action="lg-signal"]');
  assert.equal(await count('.lg-wait'), 0, 'coming back online did not send the place');
  assert.deepEqual(await injected(page), clean, 'a typed place name ran as code');
  // Catch up: six photos at one place is one too many, and a photo with no location asks where.
  await tap('#lg-tabs [data-id="catchup"]');
  await tap('[data-action="lg-build"]');
  assert.equal(await page.locator('[data-action="lg-commit"]').isDisabled(), true);
  await tap('.lg-group.needs [data-action="lg-unpick"]');
  await tap('.btn[data-action="lg-where"]');
  await tap('.lg-pick button');
  await tap('[data-action="lg-commit"]');
  assert.equal(await count('.lg-list li'), 5, 'the day was not built from the photos');
  // The story: it opens the editor on the story page, and is finished only when all four say yes.
  await tap('#lg-tabs [data-id="edit"]');
  assert.equal(await count('.ed-door'), 1, 'no way into the story editor');
  await tap('[data-action="lg-week"]');
  await tap('[data-action="lg-ok"]');
  assert.equal(await count('.lg-done'), 0, 'the story finished without everyone');
  await tap('[data-action="lg-jo"]');
  assert.equal(await count('.lg-done'), 1, 'the story did not finish with four yeses');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('logging your own trip: I am here, location, a place of your own, fix, undo, reload', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'], saved: ['kyoto-kiyomizu'] },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-12T09:00:00') });
  await page.context().grantPermissions(['geolocation']);
  await page.reload();
  const tap = async (sel) => {
    await page.$eval(sel, (el) => el.click());
    await page.waitForTimeout(150);
  };
  const count = (sel) => page.locator(sel).count();
  const rows = () => page.$$eval('.tl-list li', (l) => l.map((x) => x.innerText));
  await page.waitForSelector('.tp-bar a[href="#/log"]');
  await tap('.tp-bar a[href="#/log"]');
  await page.waitForTimeout(300);
  // With no location, the next saved place in today's city is offered.
  assert.match(await page.innerText('.lg-here'), /Next on your plan[\s\S]*Kiyomizu/i);
  await tap('[data-action="tl-here"]');
  assert.equal(await count('.tl-list li'), 1, 'the tap did not log a place');
  assert.match((await rows())[0], /9:0\d am, here now/);
  // Half an hour later, near Fushimi Inari: the location suggests it, and the first stop closes.
  await page.clock.fastForward('30:00');
  await page.context().setGeolocation({ latitude: 34.9672, longitude: 135.7726 });
  await tap('[data-action="tl-left"]');
  await tap('[data-action="tl-locate"]');
  await page.waitForTimeout(300);
  assert.match(await page.innerText('.lg-here'), /You look close to[\s\S]*Fushimi/i);
  await tap('[data-action="tl-here"]');
  assert.equal(await count('.tl-list li'), 2);
  assert.match((await rows())[0], /9:0\d am to 9:3\d am/);
  // Undo takes the last tap back.
  await tap('.toast button');
  assert.equal(await count('.tl-list li'), 1, 'undo did not remove the place');
  // A place the guide does not have, with a typed name, then a typed note.
  await page.clock.fastForward('05:00');
  await tap('[data-action="tl-else"]');
  await page.fill('.tl-search', 'zzzz no such place');
  assert.equal(await count('.tl-none'), 1, 'search did not narrow the list');
  await page.fill('#tl-newplace', HOSTILE);
  await tap('.tl-add .btn');
  assert.equal(await count('.tl-list li'), 2);
  await tap('.tl-list li:last-child [data-action="tl-fix"]');
  await page.fill('.tl-fix textarea', HOSTILE);
  await tap('.tl-fix .btn');
  assert.deepEqual(await injected(page), clean, 'typed text ran as code');
  assert.ok((await rows())[1].includes(HOSTILE.slice(0, 12)), 'the note was not shown as text');
  // A leaving time before the arrival is refused.
  await tap('.tl-list li:first-child [data-action="tl-fix"]');
  await page.fill('.tl-fix input[name="out"]', '08:00');
  await tap('.tl-fix .btn');
  assert.equal(await count('.tl-fix'), 1, 'a leaving time before arrival was saved');
  // Everything is on the phone: it survives a reload, and the next day closes the open stop.
  await page.clock.fastForward('24:00:00');
  await page.reload();
  await page.waitForTimeout(400);
  assert.equal(await count('#tl-days .chip'), 2, 'yesterday is not listed');
  await tap('#tl-days .chip:nth-child(2)');
  assert.equal(await count('.tl-list li'), 2, 'the log did not survive a reload');
  assert.match((await rows())[1], /about/, 'yesterday’s open stop was not closed');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('logging photos: picked photos are shrunk on the phone, location dropped, five per stop', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'], saved: ['kyoto-kiyomizu'] },
    hash: '#/log',
  });
  const fx = (n) => path.join(root, 'tests/fixtures', n);
  const shots = ['kyoto-0930.jpg', 'kyoto-0942.jpg', 'kyoto-1410.jpg'].map(fx);
  await page.$eval('[data-action="tl-here"]', (el) => el.click());
  await page.waitForTimeout(200);
  await page.setInputFiles('.lg-card .tl-addphoto input', shots);
  await page.waitForFunction(
    () => document.querySelectorAll('.lg-card img.tl-photo[src]').length === 3,
  );
  // What is kept is a fresh JPEG: no EXIF block, so no location; the taken time was read first.
  const kept = await page.evaluate(async () => {
    const log = JSON.parse(localStorage.getItem('roam-trip-log'));
    const ph = log.stops[0].photos;
    const rec = await tlpGet(ph[0].id);
    const bytes = new Uint8Array(await rec.blob.arrayBuffer());
    const text = String.fromCharCode(...bytes.slice(0, 4096));
    return { times: ph.map((x) => x.t), exif: text.includes('Exif'), type: rec.blob.type };
  });
  assert.deepEqual(kept.times, ['09:30', '09:42', '14:10']);
  assert.equal(kept.exif, false, 'the kept photo still carries EXIF (and so location)');
  assert.equal(kept.type, 'image/jpeg');
  // Three more: only two fit, and the person is told.
  await page.setInputFiles('.lg-card .tl-addphoto input', shots);
  await page.waitForFunction(
    () => document.querySelectorAll('.lg-card img.tl-photo[src]').length === 5,
  );
  assert.match(await page.innerText('.toast'), /holds 5, so 1 was left out/);
  // Full: the button offers to swap one in the fix sheet instead of going grey.
  assert.equal(await page.locator('.lg-card .tl-addphoto input').count(), 0);
  assert.match(await page.innerText('.lg-card .tl-addphoto'), /5 of 5 · swap one/);
  // Remove one from the fix sheet, and the photos survive a reload.
  await page.$eval('.tl-list [data-action="tl-fix"]', (el) => el.click());
  await page.waitForTimeout(200);
  await page.$eval('[data-action="tl-unphoto"]', (el) => el.click());
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForFunction(
    () => document.querySelectorAll('.lg-card img.tl-photo[src]').length === 4,
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('catching up from photos: groups by time, joins a logged stop, asks where for the rest', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'], saved: ['kyoto-kiyomizu'], startDate: '2027-07-10' },
    hash: '#/trip',
  });
  await page.clock.install({ time: new Date('2027-07-14T20:00:00') });
  await page.evaluate(() =>
    localStorage.setItem(
      'roam-trip-log',
      JSON.stringify({
        v: 1,
        stops: [
          { uid: 'a1', date: '2027-07-12', in: '09:20', out: '10:30', place: 'kyoto-kiyomizu' },
        ],
      }),
    ),
  );
  await page.goto(origin + '/#/log');
  await page.waitForTimeout(400);
  const tap = async (sel) => {
    await page.$eval(sel, (el) => el.click());
    await page.waitForTimeout(150);
  };
  await tap('[data-action="tl-c-start"]');
  const shots = ['kyoto-0930.jpg', 'kyoto-0942.jpg', 'kyoto-1410.jpg'].map((n) =>
    path.join(root, 'tests/fixtures', n),
  );
  await page.setInputFiles('.tl-catchpick input', shots);
  await page.waitForSelector('.lg-group');
  assert.equal(await page.locator('.lg-group').count(), 2, 'photos did not fall into two places');
  assert.match(await page.innerText('.lg-group:nth-of-type(2)'), /Kiyomizu[\s\S]*join it/);
  assert.equal(await page.locator('[data-action="tl-c-commit"]').isDisabled(), true);
  await tap('.btn[data-action="tl-c-where"]');
  await page.fill('.tl-search', 'fushimi');
  await tap('#tl-pick [data-action="tl-choose"]');
  await tap('[data-action="tl-c-commit"]');
  const day = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('roam-trip-log')).stops.map((s) => [
      s.place,
      s.in,
      s.out,
      s.photos.length,
    ]),
  );
  assert.deepEqual(day, [
    ['kyoto-kiyomizu', '09:20', '10:30', 2],
    ['kyoto-fushimi', '13:55', '14:40', 1],
  ]);
  assert.equal(await page.locator('.tl-list li').count(), 2);
  await tap('.toast button');
  assert.equal(await page.locator('.tl-list li').count(), 1, 'undo did not take the catch-up back');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('your log becomes a story only you can see, with your photos and typed text as text', async () => {
  const page = await openApp(browser, origin, { state: { trip: ['kyoto'] }, hash: '#/trip' });
  await page.evaluate(
    (h) =>
      localStorage.setItem(
        'roam-trip-log',
        JSON.stringify({
          v: 1,
          stops: [
            { uid: 'a1', date: '2027-07-12', in: '09:20', out: '10:30', place: 'kyoto-kiyomizu' },
            {
              uid: 'a2',
              date: '2027-07-12',
              in: '11:00',
              out: '12:00',
              name: h,
              city: 'kyoto',
              lat: 35,
              lon: 135.77,
              note: h,
            },
            { uid: 'a3', date: '2027-07-13', in: '10:00', out: '11:30', place: 'kyoto-fushimi' },
          ],
        }),
      ),
    HOSTILE,
  );
  await go(page, '#/log/2027-07-12');
  await page.$eval('.tl-list li:first-child [data-action="tl-fix"]', (el) => el.click());
  await page.waitForTimeout(200);
  await page.setInputFiles(
    '.tl-modal .tl-addphoto input',
    path.join(root, 'tests/fixtures/kyoto-0930.jpg'),
  );
  await page.waitForFunction(() =>
    /photo added/.test(document.querySelector('.toast')?.innerText || ''),
  );
  await page.$eval('.tl-storydoor', (el) => el.click());
  await page.waitForSelector('#story-timeline');
  await page.waitForTimeout(300);
  assert.match(await page.innerText('.story-hero h1'), /Kyoto/);
  assert.equal(await page.locator('.st-day').count(), 2, 'not one day per logged date');
  assert.match(await page.innerText('.st-lock'), /Only you can see this/);
  assert.equal(
    await page.locator('.st-facts a[href$="/edit"]').count(),
    0,
    'a local story offers the shared editor',
  );
  assert.ok(
    await page.$$eval('#story-timeline img', (l) => l.some((i) => i.src.startsWith('blob:'))),
    'your photo is not in the story',
  );
  assert.deepEqual(await injected(page), clean, 'typed text ran as code in the story');
  await go(page, '#/story/my-trip/edit');
  assert.equal(
    await page.locator('.ed-banner, body.st-editing').count(),
    0,
    'the edit route opened the editor',
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('with no signal the app still opens, and the log and the trip’s cities still work', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'] },
    hash: '#/log',
    sw: true,
  });
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first visit installs the helper; from the next one it answers, and gets the trip ready.
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.waitForSelector('.tl-ready', { timeout: 15000 });
  await setOffline(page, true);
  await page.reload();
  await page.waitForSelector('[data-action="tl-else"], [data-action="tl-here"]');
  await page.$eval('[data-action="tl-else"]', (el) => el.click());
  await page.waitForTimeout(200);
  await page.$eval('#tl-pick [data-action="tl-choose"]', (el) => el.click());
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.tl-list li').count(), 1, 'could not log with no signal');
  await go(page, '#/city/kyoto');
  await page.waitForSelector('.citypage, .city-page, h1');
  assert.doesNotMatch(
    await page.innerText('#app'),
    /didn’t load|No signal here/,
    'the trip city did not open offline',
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the feed clears what needs you, and profile text a person typed is shown as text', async () => {
  const page = await openApp(browser, origin, { hash: '#/feed' });
  const needs = () => page.locator('.soc-need').count();
  const before = await needs();
  assert.ok(before > 0, 'nothing under Needs you');
  // One shows at a time; the rest wait behind one button.
  assert.equal(
    await page.locator('.soc-need:visible').count(),
    1,
    'more than one need shows at once',
  );
  if (before > 1) {
    await page.locator('[data-action="soc-needs-all"]').click();
    assert.equal(await page.locator('.soc-need:visible').count(), before);
  }
  await page.locator('[data-action="soc-vote"]').first().click();
  assert.equal(await needs(), before - 1, 'answering a poll did not clear it');
  assert.equal(await page.locator('.feed-count').first().textContent(), String(before - 1));
  // People are never ranked: no item may show a heart total.
  assert.equal(await page.locator('.soc-heart span').count(), 0, 'a heart shows a number');
  await page.evaluate((text) => {
    localStorage.setItem(
      'tandem-social-v1',
      JSON.stringify({
        profile: { name: text, home: text, line: text, style: [text] },
        muted: [text],
        blocked: [text],
        hidden: [text],
        done: { [text]: text },
        next: { [text]: text },
      }),
    );
  }, HOSTILE);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#app')?.children.length > 0);
  for (const hash of ['#/me', '#/account', '#/feed', '#/people/sam']) {
    await go(page, hash);
    assert.deepEqual(await injected(page), clean, 'hostile profile text ran on ' + hash);
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

// The ripple has to be plain to see: on the story, on its stops and on the map.
test('the ripple shows where a story led, and saving from a friend says so', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample' });
  assert.equal(await page.locator('.st-ripples .st-rip-card').count(), 4, 'ripple strip missing');
  assert.equal(await page.locator('.st-stop.has-rip').count(), 4, 'ripple missing on stops');
  assert.ok((await page.locator('.st-pin.rip[data-pin]').count()) >= 4, 'no ring on the map');
  await page.$eval('.st-rip-card.went', (el) => el.click());
  await page.waitForTimeout(200);
  // A place two friends went to opens as one ripple: the spread, then each visit as a post.
  assert.equal(await page.locator('.st-sheet .st-spread').count(), 1, 'the ripple did not open');
  assert.equal(await page.locator('.st-sheet .st-spread-face').count(), 2, 'faces missing');
  assert.equal(await page.locator('.st-sheet .st-rip-post.went').count(), 2, 'visits missing');
  assert.match(await page.locator('.st-sheet').textContent(), /through Maya’s photos/);
  // From the stop, the ripple is one tap away too.
  await page.$eval('.st-sheet [data-action="story-stop"]', (el) => el.click());
  await page.waitForTimeout(200);
  assert.equal(
    await page.locator('.st-sheet .st-sheet-pair').count(),
    2,
    'no then-and-later photos',
  );
  assert.equal(await page.locator('.st-sheet [data-action="story-ripple"]').count(), 1);
  await page.context().close();
  // A viewer saving a place from someone else's story is told the travellers will see it.
  const viewer = await openApp(browser, origin, { hash: '#/story/istanbul-sample' });
  assert.equal(await viewer.locator('.ed-open').count(), 0, 'a viewer was offered the editor');
  await viewer.$eval('[data-action="story-want"]', (el) => el.click());
  await viewer.waitForTimeout(150);
  assert.match(await viewer.locator('.toast').textContent(), /story sent you here/);
  assert.deepEqual(viewer.errors, []);
  await viewer.context().close();
});

// Closing a place opened from "Where this trip led" leaves the reader where they were; only
// "Show in trip log", or stepping on to another stop from a log card, moves the page.
test('closing a place from the ripple strip keeps the scroll place', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample' });
  const y = () => page.evaluate(() => Math.round(scrollY));
  const settle = () => page.waitForTimeout(900);
  await page.evaluate(() =>
    document.querySelector('.st-ripples').scrollIntoView({ block: 'center' }),
  );
  await settle();
  const at = await y();
  for (const k of [0, 1, 2]) {
    await page.$eval(`.st-rip-card:nth-child(${k + 1})`, (el) => el.click());
    await page.waitForTimeout(150);
    await page.$eval('.st-sheet [data-action="story-stop-close"]', (el) => el.click());
    await settle();
    assert.equal(await y(), at, 'closing a ripple moved the page');
  }
  // From the ripple to its stop, then back out: still put.
  await page.$eval('.st-rip-card', (el) => el.click());
  await page.$eval('.st-sheet [data-action="story-stop"]', (el) => el.click());
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.st-sheet [data-action="story-find"]').count(), 1);
  await page.$eval('.st-sheet [data-action="story-stop-close"]', (el) => el.click());
  await settle();
  assert.equal(await y(), at, 'closing the stop moved the page');
  // Asked for, the page goes to the stop in the log.
  await page.$eval('.st-rip-card', (el) => el.click());
  await page.$eval('.st-sheet [data-action="story-stop"]', (el) => el.click());
  await page.$eval('.st-sheet [data-action="story-find"]', (el) => el.click());
  await settle();
  const i = await page.$eval('.st-rip-card', (el) => el.dataset.i);
  assert.equal(await page.locator('.st-sheet').count(), 0);
  assert.notEqual(await y(), at, 'Show in trip log did not move the page');
  const top = await page.$eval(`#st-stop-${i}`, (el) => el.getBoundingClientRect().top);
  assert.ok(top > 0 && top < 900, 'the stop is not in view: ' + top);
  // A log card opens its stop without the button; stepping to the next stop and closing follows.
  await page.$eval('.st-stop[data-i="0"]', (el) => el.click());
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.st-sheet [data-action="story-find"]').count(), 0);
  await page.$eval('.st-sheet [data-action="story-stop-close"]', (el) => el.click());
  await settle();
  const back = await y();
  await page.$eval('.st-stop[data-i="0"]', (el) => el.click());
  await page.$eval('.st-sheet [aria-label="Next stop"]', (el) => el.click());
  await page.$eval('.st-sheet [data-action="story-stop-close"]', (el) => el.click());
  await settle();
  assert.notEqual(await y(), back, 'stepping on from a card did not follow');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('double-tapping a stop photo loves the stop; one tap still opens the photo', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample' });
  await page.evaluate(() => storyStop(0));
  const loves = () => page.locator('.st-sheet [data-action="story-love"] span').textContent();
  const before = Number(await loves());
  const photo = page.locator('.st-sheet [data-action="story-photo"]').first();
  await photo.dblclick();
  await page.waitForTimeout(450);
  assert.equal(Number(await loves()), before + 1, 'the double tap did not love the stop');
  assert.equal(await page.locator('.viewer').count(), 0, 'a double tap opened the photo');
  await photo.dblclick();
  await page.waitForTimeout(450);
  assert.equal(Number(await loves()), before + 1, 'a second double tap took the love back');
  await photo.click();
  await page.waitForTimeout(450);
  assert.equal(await page.locator('.viewer').count(), 1, 'one tap did not open the photo');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('editing a story in place: reorder, hide, remove, add, undo, and typed text stays text', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample/edit' });
  const tap = async (sel) => {
    await page.$eval(sel, (el) => el.click());
    await page.waitForTimeout(150);
  };
  const names = () => page.$$eval('.st-stop h4', (els) => els.map((e) => e.textContent.trim()));
  const pins = () => page.locator('.st-pin[data-pin]').count();
  const changes = async () =>
    Number((await page.locator('.ed-count strong').textContent()).split(' ')[0]);
  assert.equal(await page.locator('.ed-bar').count(), 1, 'no edit bar');
  const start = await names(),
    startPins = await pins(),
    seeded = await changes();
  // Move the second stop earlier: the two swap, and the map redraws with the same pins.
  await tap('#st-stop-1 [data-action="ed-move"][data-dir="-1"]');
  const moved = await names();
  assert.deepEqual([moved[0], moved[1]], [start[1], start[0]], 'the stop did not move');
  assert.equal(await pins(), startPins, 'the map lost or kept extra pins');
  // Hide a photo, remove a stop, add a place.
  await tap('.ed-photo [data-action="ed-hide"]');
  assert.equal(await page.locator('.ed-photo.hid').count(), 1, 'the photo was not hidden');
  await tap('#st-stop-2 .ed-tools [data-action="ed-remove"]');
  assert.equal((await names()).length, start.length - 1, 'the stop was not removed');
  assert.equal(await pins(), startPins - 1, 'the removed stop is still on the map');
  await tap('[data-action="ed-add"][data-day="0"]');
  await tap('[data-action="ed-add-pick"]');
  assert.equal((await names()).length, start.length, 'the place was not added');
  assert.equal(await changes(), seeded + 4);
  // Typed text in the stop sheet, the title and a new place name is only ever text.
  await tap('#st-stop-0 [data-action="ed-stop"]');
  await page.fill('.ed-form textarea', HOSTILE);
  await page.fill('.ed-form input[name="cap0"]', HOSTILE);
  await tap('.ed-form .btn');
  await tap('[data-action="ed-title"]');
  await page.fill('.ed-form input[name="title"]', HOSTILE.slice(0, 60));
  await page.fill('.ed-form input[name="blurb"]', HOSTILE.slice(0, 120));
  await tap('.ed-form .btn');
  await tap('[data-action="ed-add"][data-day="1"]');
  await page.fill('#ed-newplace', HOSTILE.slice(0, 60));
  await tap('.ed-form[data-kind="add"] .btn');
  assert.deepEqual(await injected(page), clean, 'typed text ran as code in the editor');
  await tap('[data-action="ed-stop"]');
  assert.deepEqual(await injected(page), clean, 'typed text ran as code in the stop sheet');
  await tap('[data-action="close-modal"]');
  // Undo from the list of changes, including one someone else made.
  await tap('[data-action="ed-changes"]');
  const before = await page.locator('.ed-changes li.undone').count();
  await tap('.ed-changes li:last-child [data-action="ed-undo-one"]');
  assert.equal(await page.locator('.ed-changes li.undone').count(), before + 1, 'undo failed');
  await tap('[data-action="close-modal"]');
  // Undo every change: the stops are back as they were.
  for (let i = 0; i < 20 && !(await page.locator('[data-action="ed-undo"]').isDisabled()); i++)
    await tap('[data-action="ed-undo"]');
  assert.deepEqual(await names(), start, 'undoing everything did not restore the story');
  assert.equal(await pins(), startPins);
  await tap('[data-action="ed-done"]');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.ed-bar').count(), 0, 'the edit bar stayed after Done');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('an after-trip poll marks the group’s pick on the story, and a where-next poll can be sent', async () => {
  const page = await openApp(browser, origin, { hash: '#/feed' });
  await page.locator('[data-action="soc-needs-all"]').click();
  await page.locator('[data-need="pick-best-view"] [data-k="0"]').click();
  await go(page, '#/story/japan-sample');
  const picks = await page.locator('.soc-grouppick').allTextContents();
  assert.ok(
    picks.some((t) => /best view/.test(t)),
    'no best view pick on the story',
  );
  assert.ok(
    picks.some((t) => /best meal/.test(t)),
    'no best meal pick on the story',
  );
  await go(page, '#/feed');
  await page.locator('[data-action="soc-dream"]').click();
  await page.locator('[data-action="soc-dream-go"]').click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#soc-mypolls .soc-result').count(), 3, 'poll results missing');
  // Look backs come one at a time.
  assert.equal(await page.locator('.soc-look').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('city details load on demand: none on the home page, then the place sheet has its full text', async () => {
  const page = await openApp(browser, origin);
  const files = [];
  page.on('request', (r) => r.url().includes('/city/') && files.push(r.url()));
  await page.waitForTimeout(300);
  assert.equal(files.length, 0, 'home page fetched city files');
  await page.locator('.feelrow .feeltile').first().click();
  await page.waitForSelector('.feelcard');
  // A path whose pictures are places (snow paths show the feel's own winter photos instead).
  await go(page, '#/feel/temples?m=4');
  await page.waitForSelector('.fc-place');
  assert.equal(files.length, 0, 'a feel path fetched city files');
  await page.locator('.fc-place').first().click();
  await page.waitForSelector('.modal [data-place]');
  assert.equal(files.length, 1);
  assert.ok((await page.locator('.modal').innerText()).length > 300, 'place sheet looks empty');
  await go(page, '#/city/lisbon?tab=practical');
  await page.waitForSelector('.cityhero');
  assert.ok(files.some((u) => u.includes('/city/lisbon.')));
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a slow city shows its real header and grey placeholders, then the full page', async () => {
  const page = await openApp(browser, origin);
  let release;
  const held = new Promise((r) => (release = r));
  await page.route(/\/city\/lisbon\./, async (r) => {
    await held;
    await r.continue();
  });
  await page.evaluate(() => (location.hash = '#/city/lisbon'));
  await page.waitForSelector('.skel-page');
  assert.match(await page.locator('.skel-page h1').innerText(), /Lisbon/);
  assert.equal(await page.locator('.skel-page').getAttribute('aria-busy'), 'true');
  release();
  await page.waitForSelector('.citytabs');
  assert.equal(await page.locator('.skel-page').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a stop keeps love, want to go and comment in reach while its page scrolls', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/istanbul-sample' });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.evaluate(() => storyStop(0));
  const foot = page.locator('.st-sheet-foot');
  await page.evaluate(() => {
    const s = document.querySelector('.st-sheet-scroll');
    s.scrollTop = s.scrollHeight;
  });
  const box = await foot.boundingBox();
  assert.ok(box && box.y + box.height <= 700 + 1, 'the action bar scrolled away');
  await foot.locator('[data-action="story-want"]').click();
  assert.equal(
    await page.locator('.st-sheet-foot [data-action="story-want"]').getAttribute('aria-pressed'),
    'true',
  );
  await page.evaluate(() => (document.querySelector('.st-sheet-scroll').scrollTop = 0));
  await page.locator('.st-sheet-foot .st-talk').click();
  await page.waitForTimeout(200);
  const talk = await page.locator('#st-sheet-talk').boundingBox();
  assert.ok(talk && talk.y < box.y, 'Comment did not bring the comments into view');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('friends with something new wear a ring in the feed, and opening their profile clears it', async () => {
  const page = await openApp(browser, origin, { hash: '#/feed' });
  const ringed = () =>
    page
      .locator('.soc-strip .soc-friend.new')
      .evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  const before = await ringed();
  assert.ok(before.length > 1, 'too few rings to test');
  await page.context().close();
  // A fresh visit that opens one friend's profile before the feed: only that ring clears.
  const again = await openApp(browser, origin, { hash: before[0] });
  await again.waitForSelector('.soc-page, .soc-profile, h1');
  await go(again, '#/feed');
  const after = await again
    .locator('.soc-strip .soc-friend.new')
    .evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  assert.ok(!after.includes(before[0]), 'the ring stayed after opening the profile');
  assert.ok(after.includes(before[1]), 'other friends lost their ring too');
  assert.deepEqual(again.errors, []);
  await again.context().close();
});

test('on a phone a story stop peeks at half height, then grows when scrolled', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => storyStop(1));
  const sheet = page.locator('.st-sheet');
  assert.match(await sheet.getAttribute('class'), /\bpeek\b/);
  const top = async () => (await page.locator('.st-sheet-panel').boundingBox()).y;
  assert.ok((await top()) > 300, 'the peeking sheet covers the whole screen');
  assert.ok(
    await page.locator('.st-sheet h2').isVisible(),
    'the stop name is hidden while peeking',
  );
  await page.evaluate(() => (document.querySelector('.st-sheet-scroll').scrollTop = 40));
  await page.waitForTimeout(100);
  assert.doesNotMatch(await sheet.getAttribute('class'), /\bpeek\b/);
  assert.ok((await top()) < 100, 'the sheet did not grow');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('photo credits name the title, author, source, licence and our changes; MICHELIN is plain words', async () => {
  const page = await openApp(browser, origin);
  await go(page, '#/city/kyoto?tab=sources');
  await page.click('#photo-credits');
  const credits = await page.locator('#photo-credits-list').innerText();
  assert.match(credits, /“[^”]+” by .+ · Wikimedia Commons · CC BY/);
  assert.match(credits, /colours adjusted/);
  // Ported licences link to their own country version.
  const ported = await page.evaluate(() => licenceUrl('CC BY-SA 3.0 de'));
  assert.equal(ported, 'https://creativecommons.org/licenses/by-sa/3.0/de/');
  await go(page, '#/city/tokyo?tab=food');
  await page.evaluate(() => openPlace('tokyo-kanda'));
  await page.waitForSelector('.modal .recognition');
  const sheet = await page.locator('.modal').innerText();
  assert.match(sheet, /\d MICHELIN Stars?/);
  assert.doesNotMatch(sheet, /✦|MICHELIN pick|MICHELIN price band/);
  assert.match(sheet, /not affiliated with or endorsed by Michelin/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a place’s own-language name shows under its English one and can be searched', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  const hero = page.locator('.cityherotext .local-name');
  assert.equal(await hero.getAttribute('lang'), 'ja');
  assert.equal(await hero.innerText(), '京都');
  await go(page, '#/');
  await page.fill('#browse-search', '伏見稲荷');
  const hit = page.locator('#search-suggest button').first();
  assert.match(await hit.innerText(), /Fushimi Inari/);
  await hit.evaluate((b) => b.click());
  assert.match(await page.locator('.placesheet .local-name').innerText(), /伏見稲荷/);
  await page.close();
});

test('a search result tapped just as the other places arrive still opens', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  let arrive;
  const held = new Promise((r) => (arrive = r));
  await page.context().route('**/places.*.js', async (r) => {
    await held;
    await r.continue();
  });
  // A first visit again, now with the places on their way for as long as the test likes.
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'commit' });
  // Kyoto as the app draws it: the page's first look has the same words before the app is there,
  // and leaving that early means Kyoto was never fetched.
  await page.waitForSelector('#app > :not(.first-look) .cityherotext .local-name');
  await go(page, '#/');
  await page.fill('#browse-search', '伏見稲荷');
  const hit = await page.locator('#search-suggest button').first().elementHandle();
  assert.equal(await page.evaluate(() => placesDone), false);
  arrive();
  await page.waitForFunction(() => placesDone);
  await hit.evaluate((b) => b.click());
  await page.waitForSelector('.placesheet .local-name');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a city whose details land after the typing joins the search', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  const waits = [],
    held = { places: 0, late: 0 };
  for (const [k, url] of [
    ['places', '**/places.*.js'],
    ['late', '**/late.*.js'],
  ])
    await page.context().route(url, async (r) => {
      held[k]++;
      await new Promise((f) => waits.push([k, f]));
      await r.continue();
    });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'commit' });
  // The page's first look is up; the app takes the city in only once the rest of its code is here.
  await page.waitForSelector('.first-look .local-name');
  await page.waitForFunction(() => typeof codeDone !== 'undefined');
  await go(page, '#/', { taps: false });
  await page.fill('#browse-search', '伏見稲荷');
  assert.equal(await page.locator('#search-suggest button').count(), 0);
  assert.ok(held.late > 0, 'the code is on its way');
  for (const [k, f] of waits) if (k === 'late') f();
  assert.match(await page.locator('#search-suggest button').first().innerText(), /Fushimi Inari/);
  assert.equal(await page.evaluate(() => placesDone), false);
  for (const [, f] of waits) f();
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('logging: the whole map finds any place, and a guide place found there stays the guide place', async () => {
  const page = await openApp(browser, origin, { state: { trip: ['kyoto'] }, hash: '#/log' });
  const asked = [];
  await page.context().route('https://nominatim.openstreetmap.org/**', (r) => {
    asked.push(new URL(r.request().url()));
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify([
        {
          osm_type: 'way',
          osm_id: 1,
          lat: '34.9677',
          lon: '135.7792',
          name: 'Fushimi Inari-taisha',
          display_name: 'Fushimi Inari-taisha, Fushimi, Kyoto, Japan',
          namedetails: { name: '伏見稲荷大社', 'name:en': 'Fushimi Inari-taisha' },
          extratags: { wikidata: 'Q714828' },
        },
        {
          osm_type: 'node',
          osm_id: 42,
          lat: '35.0031',
          lon: '135.7681',
          name: 'Kissa Hostile',
          display_name: `${HOSTILE}, Nakagyo, Kyoto, Japan`,
          namedetails: { name: '喫茶 ' + HOSTILE.slice(0, 20), 'name:en': HOSTILE },
          extratags: {},
        },
      ]),
    });
  });
  const tap = async (sel) => {
    await page.$eval(sel, (el) => el.click());
    await page.waitForTimeout(200);
  };
  await tap('[data-action="tl-else"]');
  await page.fill('.tl-search', 'inari');
  await tap('[data-action="tl-world"]');
  // The answer comes over the network, so wait for the list, not for a time.
  await page.waitForSelector('#tl-world-list li button', { state: 'attached' });
  assert.equal(asked.length, 1, 'the map was not searched');
  const q = asked[0].searchParams;
  assert.equal(q.get('q'), 'inari');
  assert.ok(q.get('viewbox') && !q.has('lat'), 'the search should be bounded by the city only');
  const items = await page.$$eval('#tl-world-list li', (l) => l.map((x) => x.innerText));
  assert.match(
    items[0],
    /Fushimi Inari Taisha[\s\S]*In the guide/,
    'the guide place was not matched',
  );
  // Choosing the guide place logs the guide place itself, not a copy.
  await tap('#tl-world-list li:first-child button');
  let log = await page.evaluate(() => JSON.parse(localStorage.getItem('roam-trip-log')));
  assert.equal(log.stops[0].place, 'kyoto-fushimi');
  // A place only the map knows keeps its map id and local name; its text stays text.
  await tap('[data-action="tl-else"]');
  await page.fill('.tl-search', 'kissa');
  await page.waitForTimeout(1200);
  await tap('[data-action="tl-world"]');
  await tap('#tl-world-list li:nth-child(2) button');
  log = await page.evaluate(() => JSON.parse(localStorage.getItem('roam-trip-log')));
  const own = log.stops.find((s) => !s.place);
  assert.equal(own?.osm, 'node/42');
  assert.ok(own.local.startsWith('喫茶'));
  // Typing the name of a guide place by hand also logs the guide place.
  await tap('[data-action="tl-else"]');
  await page.fill('#tl-newplace', 'nijo castle');
  await tap('.tl-add .btn');
  log = await page.evaluate(() => JSON.parse(localStorage.getItem('roam-trip-log')));
  assert.ok(
    log.stops.some((s) => s.place === 'kyoto-nijo'),
    'a typed guide name made a copy',
  );
  await go(page, '#/story/my-trip');
  await page.waitForTimeout(400);
  assert.deepEqual(await injected(page), clean, 'map text ran as code');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the page refuses code it did not ship, and photos that fail still leave the gallery', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  assert.match(csp, /script-src 'self' 'sha256-/);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<img src="x:y" onerror="window.__ran = 1">');
  });
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__ran), undefined, 'an inline handler ran');
  assert.ok(
    page.errors.some((e) => /Content Security Policy/i.test(e)),
    'no refusal was seen',
  );
  page.errors.length = 0;
  // Commons photos cannot load in tests, so every one must drop out, not sit there broken.
  await page.evaluate(() => openPlace('kyoto-fushimi'));
  await page.waitForTimeout(1200);
  const broken = await page.$$eval('img[data-drop]', (l) => l.filter((i) => i.complete).length);
  assert.equal(broken, 0, 'failed Commons photos were left in the page');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a one-day log reads as one day: no range, no plural, no day switcher, own orange', async () => {
  const page = await openApp(browser, origin, { state: { trip: ['kyoto'] }, hash: '#/trip' });
  await page.clock.install({ time: new Date('2027-07-12T12:00:00') });
  await page.evaluate(() =>
    localStorage.setItem(
      'roam-trip-log',
      JSON.stringify({
        v: 1,
        stops: [
          { uid: 'a1', date: '2027-07-12', in: '09:20', out: '10:30', place: 'kyoto-kiyomizu' },
        ],
      }),
    ),
  );
  await go(page, '#/log');
  assert.equal(await page.locator('#tl-days').isHidden(), true, 'one day still shows a switcher');
  assert.equal(
    await page.getByText('Times marked "about"').count(),
    0,
    'the "about" note shows with nothing marked',
  );
  await go(page, '#/story/my-trip');
  await page.waitForSelector('.st-facts');
  const facts = await page.innerText('.st-facts');
  assert.match(facts, /1\s+day\b/);
  assert.match(facts, /1\s+place\b/);
  assert.doesNotMatch(facts, /km between/, 'zero km is shown');
  assert.doesNotMatch(
    await page.innerText('.story-hero p'),
    / to /,
    'a single day shows as a range',
  );
  // One place on one day: no days to switch between, nothing to compare it with, one stamp, and
  // the map stays at street level rather than zooming all the way in.
  assert.equal(await page.locator('#story-days [data-action="story-day"]').count(), 0);
  assert.equal(await page.locator('.st-ribbon').count(), 0, 'a one-city route is drawn');
  assert.equal(await page.locator('.st-citybars, .st-longest').count(), 0);
  assert.match(await page.innerText('.st-after'), /filled in on your map\./);
  assert.equal(await page.locator('.st-after .st-stamp').count(), 1);
  assert.ok((await page.evaluate(() => storyMap.getZoom())) <= 14, 'one place zooms past streets');
  // The end leads to the next trip. Played through, the trip is its cover, its stop and its end.
  assert.match(await page.innerText('#st-end'), /The end[\s\S]*1\sday · 1\scity · 1\splace/i);
  assert.equal(await page.getAttribute('#st-end a', 'href'), '#/trip');
  await page.$eval('.st-playchip', (el) => el.click());
  const heads = [];
  for (let i = 0; i < 3; i++) {
    heads.push(await page.innerText('.st-tap-head span'));
    await page.$eval('.st-tap-zone.next', (el) => el.click());
  }
  assert.deepEqual(heads, ['The whole trip', 'Day 1 · Kiyomizu-dera & Higashiyama', 'The end']);
  assert.equal(await page.locator('.st-tap').count(), 0, 'the end did not close the tap-through');
  // Only you travelled and only you can see it: the stop does not say who logged it, and there
  // is nobody to comment.
  await page.evaluate(() => storyStop(0));
  assert.doesNotMatch(await page.innerText('.st-sheet'), /logged by/i);
  assert.equal(await page.locator('.st-sheet #st-sheet-talk, .st-sheet .st-talk').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

// A long trip on a phone: 24 days through 9 cities, one day with nine stops.
function longTrip() {
  const cities = [
    ['tokyo', 5, 'sensoji meiji shibuya gyoen teamlab skytree tsukiji akihabara kappabashi'],
    ['nikko', 2, 'nikko-toshogu nikko-shinkyo nikko-rinnoji nikko-kegon'],
    ['hakone', 2, 'hakone-ashi hakone-shrine hakone-owakudani hakone-openair'],
    ['kanazawa', 3, 'kenroku-en kanazawa-castle-park higashi-chaya-district omicho-market'],
    ['takayama', 2, 'tak-sanmachi tak-market tak-jinya tak-folkvillage'],
    ['kyoto', 4, 'fushimi kiyomizu arashiyama kinkakuji nijo gion'],
    ['nara', 1, 'nara-park kasuga-taisha kofuku-ji'],
    ['osaka', 3, 'dotonbori castle aquarium umeda shinsekai'],
    ['hiroshima', 2, 'atomic-bomb-dome shukkeien-garden itsukushima-shrine mitaki-dera'],
  ];
  const stops = [];
  let day = 0;
  for (const [city, n, ids] of cities) {
    const places = ids.split(' ').map((x) => `${city}-${x}`);
    for (let d = 0; d < n; d++, day++) {
      const date = new Date(Date.UTC(2027, 2, 1 + day)).toISOString().slice(0, 10);
      for (let j = 0; j < (day ? 4 : 9); j++)
        stops.push({
          uid: `l${day}-${j}`,
          date,
          in: `${String(8 + j).padStart(2, '0')}:00`,
          out: `${String(8 + j).padStart(2, '0')}:45`,
          place: places[(d * 4 + j) % places.length],
        });
    }
  }
  return { v: 1, stops };
}

test('a long trip reads well: short title, folded route, labels apart, long days listed short', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.clock.install({ time: new Date('2027-04-10T12:00:00') });
  await page.evaluate((l) => localStorage.setItem('roam-trip-log', JSON.stringify(l)), longTrip());
  await go(page, '#/story/my-trip');
  await page.waitForSelector('.st-citytip');
  await page.waitForTimeout(300);
  // Nine cities are named by their country (ltName in src/kit.js), and the cover stays inside the screen.
  assert.equal(await page.innerText('.story-hero h1'), 'Japan');
  assert.ok(
    await page.$eval('.story-hero', (el) => el.scrollWidth <= el.clientWidth),
    'the cover is wider than the screen',
  );
  // The route keeps its first two cities and its last, and folds the six between them.
  assert.deepEqual(await page.$$eval('.st-ribbon strong', (l) => l.map((x) => x.textContent)), [
    'Tokyo',
    'Nikko',
    '6 more',
    'Hiroshima',
  ]);
  assert.match(await page.getAttribute('.st-ribbon', 'aria-label'), /Takayama, then Kyoto/);
  // Seen whole, no two city labels on the map cover each other.
  const labels = await page.$$eval('.st-citytip:not(.st-tip-hid)', (l) =>
    l.map((x) => x.getBoundingClientRect().toJSON()),
  );
  assert.ok(labels.length >= 2, 'too few city labels');
  for (const [i, a] of labels.entries())
    for (const b of labels.slice(i + 1))
      assert.ok(
        a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
        'two city labels overlap',
      );
  // Long city names are squeezed to fit their stamps.
  assert.ok((await page.locator('.st-stamp .city[textLength]').count()) >= 3);
  // While the trip plays, the page underneath does not pull the map to the stop it would be
  // reading there.
  await page.$eval('.st-playchip', (el) => el.click());
  await page.evaluate(() => {
    const top = document.querySelector('#st-stop-3').getBoundingClientRect().top + scrollY;
    window.scrollTo(0, top - innerHeight * 0.65);
  });
  await page.waitForTimeout(500);
  assert.equal(await page.innerText('.st-tap-head span'), 'The whole trip');
  assert.equal(await page.locator('.st-pin.active').count(), 0, 'the map left the whole route');
  // A day of nine stops lists six and counts the rest; they all follow one by one anyway.
  await page.$eval('.st-tap-zone.next', (el) => el.click());
  assert.equal(await page.locator('.st-tap-list li').count(), 7);
  assert.match(await page.innerText('.st-tap-list li:last-child'), /and 3 more/);
  // The end: the whole trip in numbers, the next trip, or the same one again.
  await page.evaluate(() => storyTap(storyNow.slides.length - 1));
  assert.equal(await page.innerText('.st-tap-head span'), 'The end');
  assert.match(await page.innerText('.st-tap-copy'), /24\sdays · 9\scities · 101\splaces/);
  assert.equal(await page.getAttribute('.st-tap-acts a', 'href'), '#/trip');
  await page.$eval('[data-action="story-tap-again"]', (el) => el.click());
  assert.equal(await page.innerText('.st-tap-head span'), 'The whole trip');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on a wide screen, Play walks every stop and ends at the end, with the whole route', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/',
    viewport: { width: 1280, height: 900 },
  });
  await page.clock.install({ time: new Date('2026-12-20T12:00:00') });
  await page.evaluate(() =>
    localStorage.setItem(
      'roam-trip-log',
      JSON.stringify({
        v: 1,
        stops: [
          { uid: 'o1', date: '2026-12-05', in: '10:00', out: '12:00', place: 'osaka-castle' },
          { uid: 'o2', date: '2026-12-05', in: '13:00', out: '14:00', place: 'osaka-dotonbori' },
          { uid: 'o3', date: '2026-12-06', in: '09:30', out: '11:00', place: 'osaka-umeda' },
        ],
      }),
    ),
  );
  await go(page, '#/story/my-trip');
  await page.waitForSelector('#story-play');
  await page.click('#story-play');
  await page.clock.runFor(3 * 3200 + 200);
  await page.waitForTimeout(400);
  assert.equal(await page.getAttribute('#story-play', 'aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => storyNow.ended), true, 'Play stopped short of the end');
  assert.equal(await page.locator('.st-pin.active').count(), 0);
  const end = await page.$eval('#st-end', (el) => el.getBoundingClientRect().toJSON());
  assert.ok(end.top >= 0 && end.bottom <= 900, 'the end of the story is not in view');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a shared plan link added to your plan keeps its trip with friends, and one that replaces it does not', async () => {
  const tie = '11111111-2222-4333-8444-555555555555';
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'], startDate: '2027-07-10', with: tie, saved: [] },
    hash: '#/',
  });
  const link = Buffer.from(
    JSON.stringify({ v: 1, t: ['istanbul'], d: { istanbul: 3 }, s: [] }),
  ).toString('base64url');
  for (const [mode, trip, w] of [
    ['add', ['kyoto', 'istanbul'], tie],
    ['replace', ['istanbul'], ''],
  ]) {
    await go(page, '#/t/j' + link);
    await page.waitForSelector('[data-action="shared-take"]');
    await page.$eval('[data-action="shared-take"]', (el) => el.click());
    await page.waitForSelector(`.modalcontent [data-mode="${mode}"]`);
    await page.$eval(`.modalcontent [data-mode="${mode}"]`, (el) => el.click());
    await page.waitForFunction(() => location.hash === '#/trip');
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')));
    assert.deepEqual([s.trip, s.with], [trip, w], mode);
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a friend’s story ends with its places as pictures, each one tap from your list; two taps on a photo love it', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/istanbul-sample' });
  await page.waitForSelector('#st-end .st-pick');
  // Loving a stop puts it first among the picks.
  await page.$eval('#st-stop-3 [data-action="story-love"]', (el) => el.click());
  await page.reload();
  await page.waitForSelector('#st-end .st-pick');
  const first = await page.$eval('#st-end .st-pick-btn', (el) => el.dataset.id);
  assert.equal(
    first,
    await page.$eval('#st-stop-3 [data-action="story-want"]', (el) => el.dataset.id),
  );
  assert.ok((await page.locator('#st-end .st-pick').count()) <= 6);
  assert.match(await page.innerText('#st-end .st-picks-n'), /Tap \+/);
  await page.$eval('#st-end .st-pick-btn', (el) => el.click());
  assert.match(await page.innerText('#st-end .st-picks-n'), /1 on your list/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')).saved);
  assert.ok(saved.includes(first));
  // The stop's own Want to go button agrees.
  assert.equal(
    await page.getAttribute(`#st-stop-3 [data-action="story-want"]`, 'aria-pressed'),
    'true',
  );
  // Two quick taps on a trip-log photo love its stop and open nothing.
  await page.$eval('#st-stop-0 .st-photo', (el) => (el.click(), el.click()));
  await page.waitForTimeout(450);
  assert.equal(
    await page.getAttribute('#st-stop-0 [data-action="story-love"]', 'aria-pressed'),
    'true',
  );
  assert.equal(await page.locator('.st-sheet').count(), 0);
  // One tap still opens the stop.
  await page.$eval('#st-stop-0 .st-photo', (el) => el.click());
  await page.waitForSelector('.st-sheet');
  // Your own story has no picks: those places are yours already.
  await go(page, '#/story/japan-sample');
  await page.waitForSelector('#st-end');
  assert.equal(await page.locator('#st-end .st-pick').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on a short phone the tap-through never runs its words up under the map', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/story/istanbul-sample/tap',
    viewport: { width: 360, height: 640 },
  });
  await page.waitForSelector('.st-tap-copy');
  const fits = () =>
    page.evaluate(() => {
      const card = document.querySelector('.st-tap-card').getBoundingClientRect(),
        copy = document.querySelector('.st-tap-copy').getBoundingClientRect(),
        map = document.querySelector('.st-tap-map').getBoundingClientRect();
      return copy.top >= card.top - 1 && map.height > innerHeight * 0.4;
    });
  // A day of five stops, then the end with its picks.
  await page.$eval('.st-tap-zone.next', (el) => el.click());
  assert.ok(await fits(), 'the day ran under the map');
  await page.evaluate(() => storyTap(storyNow.slides.length - 1));
  await page.waitForSelector('.st-tap-copy.end');
  assert.ok(await fits(), 'the end ran under the map');
  // Its last buttons are still in reach, by scrolling the words.
  await page.$eval('.st-tap-copy', (el) => (el.scrollTop = el.scrollHeight));
  const b = await page.$eval(
    '.st-tap-copy [data-action="story-tap-again"]',
    (el) => el.getBoundingClientRect().bottom,
  );
  assert.ok(b <= 640);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('plan something like this: a friend’s story becomes your plan, replaced or added, with undo', async () => {
  const plan = { trip: ['kyoto'], startDate: '2027-07-10', saved: [] };
  const page = await openApp(browser, origin, { state: plan, hash: '#/story/istanbul-sample' });
  await page.waitForSelector('#st-end');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('roam-atlas-v1')));
  // A friend's story ends with an offer to plan the same trip. You have a plan, so you choose.
  assert.match(await page.innerText('#st-end'), /Plan something like this/);
  await page.$eval('#st-end [data-action="story-plan"]', (el) => el.click());
  await page.waitForSelector('.modalcontent [data-mode="replace"]');
  await page.$eval('.modalcontent [data-mode="replace"]', (el) => el.click());
  await page.waitForFunction(() => location.hash === '#/trip');
  let s = await saved();
  assert.deepEqual(s.trip, ['istanbul']);
  assert.equal(s.days.istanbul, 3, 'the days spent there were not kept');
  assert.equal(s.startDate, '', 'the old dates stayed on a new trip');
  // Undo brings your own plan back, dates and all.
  await page.$eval('.toast button', (el) => el.click());
  await page.waitForTimeout(300);
  s = await saved();
  assert.deepEqual([s.trip, s.startDate], [['kyoto'], '2027-07-10']);
  // Added instead, its cities go at the end of yours.
  await go(page, '#/story/istanbul-sample');
  await page.waitForSelector('#st-end');
  await page.$eval('#st-end [data-action="story-plan"]', (el) => el.click());
  await page.waitForSelector('.modalcontent [data-mode="add"]');
  await page.$eval('.modalcontent [data-mode="add"]', (el) => el.click());
  await page.waitForFunction(() => location.hash === '#/trip');
  s = await saved();
  assert.deepEqual([s.trip, s.startDate], [['kyoto', 'istanbul'], '2027-07-10']);
  // Your own story leads to your next trip instead.
  await go(page, '#/story/japan-sample');
  await page.waitForSelector('#st-end');
  assert.equal(await page.getAttribute('#st-end a', 'href'), '#/trip');
  assert.equal(await page.locator('#st-end [data-action="story-plan"]').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the trip bar shows only where you pick places, and a failed photo shows no file name', async () => {
  const page = await openApp(browser, origin, {
    state: { trip: ['kyoto'], saved: ['kyoto-kiyomizu'] },
    hash: '#/city/kyoto',
  });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#minicart').isVisible(), true, 'no trip bar on a city');
  for (const h of ['#/feed', '#/account', '#/map']) {
    await go(page, h);
    assert.equal(await page.locator('#minicart').isVisible(), false, `trip bar covers ${h}`);
  }
  // A page that sets no tab of its own (a story that isn't there) does not keep the bar either.
  await go(page, '#/city/kyoto');
  await go(page, '#/story/no-such-story');
  assert.equal(await page.locator('#minicart').isVisible(), false, 'bar left over from the city');
  await go(page, '#/story/japan-sample');
  await page.waitForTimeout(600);
  // Photo hosts are blocked in tests, so every guide photo here has failed.
  const shown = await page.$$eval(
    'img.photo',
    (l) => l.filter((i) => getComputedStyle(i).fontSize !== '0px').length,
  );
  assert.equal(shown, 0, 'a photo that failed still shows its file name');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on a short phone, "I\'m here" and both alternatives sit above the tab bar', async () => {
  const page = await openApp(browser, origin, {
    viewport: { width: 375, height: 667 },
    state: { trip: ['kyoto'], saved: ['kyoto-kiyomizu'] },
    hash: '#/log',
  });
  await page.waitForSelector('[data-action="tl-locate"]');
  const navTop = await page
    .$eval('nav.nav', (n) => n.getBoundingClientRect().top)
    .catch(() => null);
  const bottom = await page.$eval(
    '[data-action="tl-locate"]',
    (b) => b.getBoundingClientRect().bottom,
  );
  assert.ok(navTop, 'no tab bar found');
  assert.ok(
    bottom <= navTop,
    `"Use my location" ends at ${bottom}, under the tab bar at ${navTop}`,
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the world map list folds a country away, and switching city tabs keeps your place', async () => {
  const page = await openApp(browser, origin, {
    viewport: { width: 1280, height: 800 },
    hash: '#/map',
  });
  const first = page.locator('.maplist-group').first();
  const country = await first.getAttribute('data-country');
  assert.equal(await first.evaluate((d) => d.open), true);
  await first.locator('summary').click();
  assert.equal(await first.evaluate((d) => d.open), false, 'the country did not fold');
  assert.equal(await first.locator('.maplistitem').first().isVisible(), false);
  // Folded countries stay folded when the list redraws.
  await page.evaluate(() => renderMapPins());
  assert.equal(
    await page.locator(`.maplist-group[data-country="${country}"]`).evaluate((d) => d.open),
    false,
  );
  await page.$eval('[data-action="map-fold-all"]', (b) => b.click());
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.maplist-group[open]').count(), 0, 'fold all left some open');
  assert.match(await page.innerText('[data-action="map-fold-all"]'), /Open all/);
  // City page on a phone: scrolled into the list, a new tab starts just under the tabs.
  await page.setViewportSize(PHONE);
  await go(page, '#/city/kyoto');
  const tabsTop = () => page.$eval('.citytabs', (t) => Math.round(t.getBoundingClientRect().top));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.6));
  await page.waitForTimeout(100);
  const stuck = await tabsTop();
  await page.$eval('.citytabs [data-tab="food"]', (b) => b.click());
  await page.waitForTimeout(500);
  assert.ok((await page.evaluate(() => scrollY)) > 200, 'switching tabs jumped to the top');
  // (Within a pixel: the cover's photo keeps its own shape, so heights above are not whole numbers.)
  assert.ok(Math.abs((await tabsTop()) - stuck) <= 1, 'the tabs moved after switching');
  // Near the top, the page stays exactly where it was.
  await page.evaluate(() => window.scrollTo(0, 120));
  await page.waitForTimeout(100);
  await page.$eval('.citytabs [data-tab="places"]', (b) => b.click());
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => scrollY), 120);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the map is kept between visits: same dots, your filter, and saves made elsewhere show', async () => {
  const page = await openApp(browser, origin, { hash: '#/map' });
  const leaflet = () => page.evaluate(() => map?._leaflet_id);
  const first = await leaflet();
  await page.$eval('[data-action="map-kind"][data-id="eat"]', (b) => b.click());
  await page.waitForTimeout(100);
  await go(page, '#/feed');
  assert.equal(await page.evaluate(() => map), null, 'a map stayed live off the map tab');
  await go(page, '#/map');
  assert.equal(await leaflet(), first, 'the map was drawn again');
  assert.match(await page.innerText('[data-action="map-kind"].active'), /Eat/);
  // Saving a place on another page shows on the kept map.
  const id = await page.evaluate(() => ((window.oldPin = mapMarkers[mapOrder[0]]), mapOrder[0]));
  await go(page, '#/');
  await page.evaluate((x) => toggleSave(x), id);
  await go(page, '#/map');
  assert.equal(await leaflet(), first);
  assert.equal(
    await page.evaluate((x) => saved(x) && mapMarkers[x] !== window.oldPin, id),
    true,
    'the dots were not redrawn after a save',
  );
  // Going into a city from the world map happens in place, on the same map.
  await go(page, '#/map/kyoto');
  assert.equal(await leaflet(), first);
  assert.match(await page.innerText('#map-count'), /Kyoto/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('home stays light and keeps your place: capped rows, tabs and Back return where you were', async () => {
  const page = await openApp(browser, origin);
  await page.waitForTimeout(300);
  // One row of cities and a picture per continent, so the home page stays small.
  assert.ok((await page.locator('.home .citycard').count()) < 120, 'home draws too many cards');
  assert.equal(await page.locator('.cont').count(), 6);
  assert.equal(await page.locator('#region-chips').isVisible(), false);
  await page.evaluate(() => {
    document.querySelectorAll('.hrow')[1].scrollLeft = 300;
    scrollTo(0, 1500);
  });
  await page.locator('.nav a[data-nav="saved"]').click();
  await page.waitForTimeout(300);
  await page.locator('.nav a[data-nav="explore"]').click();
  await page.waitForTimeout(400);
  const y = await page.evaluate(() => scrollY);
  assert.ok(Math.abs(y - 1500) < 60, `came back at ${y}, not near 1500`);
  assert.ok((await page.evaluate(() => document.querySelectorAll('.hrow')[1].scrollLeft)) > 200);
  // Tapping the tab you are on goes to the top.
  await page.locator('.nav a[data-nav="explore"]').click();
  await page.waitForFunction(() => scrollY === 0);
  // A continent opens its grid, which draws more cards as you scroll, and the chips to switch.
  await page.locator('.cont[data-id="Asia"]').click();
  assert.equal(await page.locator('#region-chips').isVisible(), true);
  assert.equal(await page.locator('.continents').isVisible(), false);
  const first = await page.locator('.citygrid .citycard').count();
  assert.ok(first <= 48, `grid drew ${first} cards at once`);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(
    (n) => document.querySelectorAll('.citygrid .citycard').length > n,
    first,
  );
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a city opened from a card or link starts at its top, and Back still keeps your place', async () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1170, height: 660 },
  ]) {
    const page = await openApp(browser, origin, {
      viewport,
      state: { trip: ['tokyo'], days: { tokyo: 3 }, saved: ['tokyo-sensoji'] },
    });
    const y = () => page.evaluate(() => Math.round(scrollY));
    const open = async (hash) => {
      await page.evaluate((h) => {
        const a = document.createElement('a');
        a.href = h;
        document.querySelector('#app').append(a);
        a.click();
      }, hash);
      await page.waitForTimeout(500);
    };
    await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
    await open('#/city/tokyo');
    await page.waitForSelector('.citypage .cityhero');
    assert.equal(await y(), 0, 'the city did not open at its top');
    for (const via of ['saved', 'map', 'trip', 'feed', 'city/kyoto']) {
      await page.evaluate(() => scrollTo({ top: 330, behavior: 'instant' }));
      await page.waitForTimeout(100);
      await open(`#/${via}`);
      await open('#/city/tokyo');
      assert.equal(await y(), 0, `opened again from ${via}, the city was at its old place`);
      await page.evaluate(() => scrollTo({ top: 330, behavior: 'instant' }));
      await page.waitForTimeout(100);
      await open(`#/${via}`);
      await page.goBack();
      await page.waitForFunction(() => Math.abs(scrollY - 330) < 30);
    }
    // The page's own back link keeps your place too.
    await open('#/city/kyoto');
    await page.locator('.backline a').first().click();
    await page.waitForFunction(() => Math.abs(scrollY - 330) < 30);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('trip days fold to one line each, day 1 open, and a tick keeps your open days', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: { trip: ['tokyo', 'kyoto'] },
  });
  await page.waitForSelector('details.daycard');
  assert.equal(await page.locator('details.daycard[open]').count(), 1);
  assert.equal(await page.locator('details.daycard').first().getAttribute('open'), '');
  const third = page.locator('details.daycard').nth(2);
  await third.locator('> summary').click();
  await page.locator('details.daycard').first().locator('> summary').click();
  await third.locator('input[data-visited]').first().check();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('details.daycard').nth(2).getAttribute('open'), '');
  assert.equal(await page.locator('details.daycard').first().getAttribute('open'), null);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('places that did not fit a short stay fold to one line', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
  await page.waitForSelector('.cityhero');
  const ids = await page.evaluate(() => C.tokyo.items.map((p) => p.id).slice(0, 14));
  await page.context().close();
  const trip = await openApp(browser, origin, {
    hash: '#/trip',
    state: { trip: ['tokyo'], days: { tokyo: 1 }, saved: ids },
  });
  const unfit = trip.locator('details.unfit');
  await unfit.waitFor();
  assert.match(await unfit.locator('summary').textContent(), /more places? if you stay longer/);
  assert.equal(await unfit.getAttribute('open'), null);
  await unfit.locator('summary').click();
  assert.equal(await unfit.getAttribute('open'), '');
  assert.deepEqual(trip.errors, []);
  await trip.context().close();
});

test('the phone map card steps to the next place by arrow or swipe', async () => {
  const page = await openApp(browser, origin, { hash: '#/map/tokyo' });
  await page.waitForFunction(() => typeof mapOrder !== 'undefined' && mapOrder.length > 1);
  const first = await page.evaluate(() => {
    showMapCard(mapOrder[0]);
    return mapOrder.length;
  });
  const pager = page.locator('#map-card .mc-at');
  // The photo leads the card.
  assert.equal(await page.locator('#map-card .mc-photo img').count(), 1);
  assert.equal(await pager.textContent(), `1 of ${first}`);
  await page.locator('#map-card [data-action="map-card-step"][data-id="1"]').click();
  assert.equal(await pager.textContent(), `2 of ${first}`);
  await page.locator('#map-card [data-action="map-card-step"][data-id="-1"]').click();
  await page.locator('#map-card [data-action="map-card-step"][data-id="-1"]').click();
  assert.equal(await pager.textContent(), `${first} of ${first}`);
  // A swipe to the left goes forward, wrapping round to the first place.
  await page.evaluate(() => {
    const el = document.querySelector('#map-card h3');
    const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(300)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [touch(150)] }));
  });
  assert.equal(await pager.textContent(), `1 of ${first}`);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('phone place tiles: two-line names, short tier label, stand-in label on the map card', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/city/washington-dc',
    viewport: { width: 360, height: 740 },
  });
  await page.waitForSelector('.placegrid.pics .placecard');
  // The longest place name in the app stays on two lines.
  const lines = await page.$$eval('.pics .placecard h3 .cardlink', (l) =>
    l.map((b) =>
      Math.round(b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).lineHeight)),
    ),
  );
  assert.ok(
    lines.every((n) => n <= 2),
    `name lines: ${lines}`,
  );
  // "If you have time" is "Spare time" on a tile, so it clears the heart.
  const pill = page.locator('.pics .place-rankpill:has(.rp-s)').first();
  if (await pill.count()) {
    // Tiles off screen are not laid out (content-visibility), so bring this one in first.
    await pill.scrollIntoViewIfNeeded();
    assert.deepEqual(
      await pill.evaluate((e) => [...e.children].map((x) => getComputedStyle(x).display)),
      ['none', 'inline'],
    );
    const [a, b] = await Promise.all([
      pill.boundingBox(),
      pill.locator('xpath=../button[contains(@class,"iconbtn")]').boundingBox(),
    ]);
    assert.ok(a.x + a.width <= b.x, 'tier label runs under the heart');
  }
  await go(page, '#/map/arusha');
  await page.waitForFunction(() => typeof mapOrder !== 'undefined' && mapOrder.length > 1);
  // Any place still shown by a stand-in: real photos keep replacing them.
  await page.evaluate(() => showMapCard(mapOrder.find((id) => PHOTO[id]?.context)));
  assert.equal(await page.locator('#map-card .photo-context').innerText(), 'Stand-in');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the city map is calm: ten numbers per kind, diet only with Eat, a save heart on the card', async () => {
  const page = await openApp(browser, origin, { hash: '#/map/tokyo' });
  await page.waitForFunction(() => typeof mapOrder !== 'undefined' && mapOrder.length > 1);
  const nums = await page.$$eval('.map-pin:not(.mini)', (l) => l.map((x) => Number(x.textContent)));
  assert.ok(nums.length > 0 && nums.every((n) => n >= 1 && n <= 10), `numbered pins: ${nums}`);
  assert.ok((await page.locator('.map-pin.mini').count()) > 0, 'no quiet dots');
  assert.equal(await page.locator('.map-pin.mini').first().textContent(), '');
  // Top picks with their own photo are small round pictures; stand-in photos never go on a pin.
  const pics = await page.$$eval('.map-pin.ph', (l) => l.map((x) => x.textContent));
  assert.ok(pics.length > 0, 'no photo pins');
  assert.ok(
    await page.evaluate(() =>
      [...document.querySelectorAll('.map-pin.ph img')].every(
        (i) => i.src && !i.src.includes('/960px-'),
      ),
    ),
    'photo pins use small files',
  );
  // Diet choices hide until Eat is picked, and leave again (reset) when it is not.
  assert.equal(await page.locator('#map-diet').isVisible(), false);
  await page.locator('[data-action="map-kind"][data-id="eat"]').click();
  assert.equal(await page.locator('#map-diet').isVisible(), true);
  await page.selectOption('#map-diet', 'vegetarian');
  await page.locator('[data-action="map-kind"][data-id="see"]').click();
  assert.equal(await page.locator('#map-diet').isVisible(), false);
  // The pins follow the tapped filter a moment later.
  await page.waitForFunction(() => mapOrder.length && mapOrder.every((id) => P[id].kind === 'see'));
  // The card saves the place in one tap.
  const id = await page.evaluate(() => (showMapCard(mapOrder[0]), mapOrder[0]));
  await page.locator('#map-card [data-action="save"]').click();
  assert.ok(await page.evaluate((x) => saved(x), id));
  // The world list says its order in a few words.
  await go(page, '#/map');
  await page.locator('.sheet-handle').click();
  assert.match(await page.innerText('.maplist-order'), /Busiest first/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('saved places: photo groups by city, quick filters, fold and add to trip', async () => {
  const state = {
    trip: ['kyoto'],
    saved: [
      ...['sensoji', 'meiji', 'shibuya', 'gyoen', 'teamlab', 'skytree', 'tsukiji'].map(
        (x) => 'tokyo-' + x,
      ),
      'kyoto-fushimi',
      'kyoto-nishiki',
    ],
  };
  const page = await openApp(browser, origin, { hash: '#/saved', state });
  await page.waitForSelector('.sv-group');
  // Trip city first, then the rest; Tokyo's 7 fold to 4 with "Show all 7".
  assert.deepEqual(await page.locator('.sv-group').evaluateAll((g) => g.map((x) => x.id)), [
    'sv-kyoto',
    'sv-tokyo',
  ]);
  assert.match(await page.innerText('#sv-kyoto .sv-stop'), /Stop 1/);
  assert.equal(await page.locator('#sv-tokyo .placecard').count(), 4);
  await page.click('#sv-tokyo [data-action="sv-wide"]');
  assert.equal(await page.locator('#sv-tokyo .placecard').count(), 7);
  // Two tiles a row on phones.
  const [a, b] = await page
    .locator('#sv-tokyo .placecard')
    .evaluateAll((l) => l.slice(0, 2).map((x) => x.getBoundingClientRect().top));
  assert.equal(a, b);
  // Eat: only food.
  await page.click('[data-action="sv-kind"][data-id="eat"]');
  assert.equal(await page.locator('.sv .placecard').count(), 2);
  await page.click('[data-action="sv-kind"][data-id="all"]');
  // Not planned: Kyoto is on the trip, so only Tokyo is left.
  await page.click('[data-action="sv-open"]');
  assert.deepEqual(await page.locator('.sv-group').evaluateAll((g) => g.map((x) => x.id)), [
    'sv-tokyo',
  ]);
  // Search finds by name.
  await page.fill('#sv-search', 'skytree');
  assert.equal(await page.locator('.sv .placecard').count(), 1);
  // ...and by everyday words for what it is: Senso-ji is kept as Spiritual, not "temple".
  await page.fill('#sv-search', 'Temple');
  assert.ok(await page.locator('.sv [data-id="tokyo-sensoji"]').count());
  await page.fill('#sv-search', 'zzzz');
  await page.click('[data-action="sv-clear"]');
  // + Trip puts Tokyo on the trip in one tap.
  await page.click('#sv-tokyo [data-action="sv-move"]');
  assert.deepEqual(await page.evaluate(() => S.trip), ['kyoto', 'tokyo']);
  await page.waitForSelector('#sv-tokyo .sv-stop');
  // Unsaving a place takes it off the page.
  await page.locator('#sv-kyoto [data-action="save"]').first().click();
  assert.equal(await page.locator('#sv-kyoto .placecard').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('saved: near me sorts by distance and shows it on each photo', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/saved',
    state: { saved: ['paris-louvre-museum', 'tokyo-sensoji', 'tokyo-skytree'] },
  });
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 35.71, longitude: 139.8 });
  await page.waitForSelector('.sv-group');
  await page.click('[data-action="sv-near"]');
  await page.waitForSelector('.sv-far');
  assert.deepEqual(await page.locator('.sv-group').evaluateAll((g) => g.map((x) => x.id)), [
    'sv-tokyo',
    'sv-paris',
  ]);
  // Phone tiles skip drawing while off screen (content-visibility in pics.css), and innerText of
  // a skipped tile is empty: bring the first one into view before reading what it says.
  const far = page.locator('#sv-tokyo .sv-far').first();
  await far.scrollIntoViewIfNeeded();
  assert.match(await far.innerText(), /km|m/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('saved: one place needs no filters; Near me says so when location is off', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/saved',
    state: { saved: ['kyoto-fushimi'] },
  });
  await page.waitForSelector('.sv-group');
  assert.ok(await page.locator('.sv-bar').isHidden());
  // No "Your places" heading over the only group.
  assert.equal(await page.locator('.sv-band').count(), 0);
  await page.evaluate(() => {
    S.saved.push('kyoto-kiyomizu');
    renderSaved();
  });
  // Two places, no location allowed: the city order stays and a short message says why.
  await page.click('[data-action="sv-near"]');
  await page.waitForSelector('.toast', { state: 'attached' });
  assert.match(await page.innerText('.toast'), /Location is off/);
  assert.equal(await page.locator('.sv-far').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('trip stop: saved count opens its saved places; kind icons on each', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: { trip: ['kyoto'], saved: ['kyoto-nishiki', 'kyoto-fushimi'] },
  });
  await page.waitForSelector('.rc-saved');
  // Sights before food.
  assert.deepEqual(
    await page
      .locator('.routecard .rc-place:not(.add)')
      .evaluateAll((l) => l.map((x) => x.dataset.id)),
    ['kyoto-fushimi', 'kyoto-nishiki'],
  );
  await page.click('.rc-saved');
  await page.waitForSelector('.qp');
  assert.match(await page.innerText('#qp-chips .active'), /Saved/);
  assert.equal(await page.locator('.qp-row').count(), 2);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('your trip: the Trip tab opens it at its stage, and the bar moves between plan, log and story', async () => {
  const plan = { trip: ['kyoto'], startDate: '2027-07-10', saved: ['kyoto-kiyomizu'] };
  const on = async (when) => {
    const page = await openApp(browser, origin, { state: plan, hash: '#/' });
    await page.clock.install({ time: new Date(when) });
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#app')?.children.length > 0);
    return page;
  };
  const tab = (page) => page.getAttribute('.nav a[data-nav="trip"]', 'href');
  // Each stage as "Label", with * for the page open and + for where the trip is now.
  const stages = (page) =>
    page.$$eval('.tp-bar .tp-stage', (l) =>
      l
        .map(
          (a) =>
            a.querySelector('span').textContent +
            (a.getAttribute('aria-current') === 'page' ? '*' : '') +
            (a.querySelector('.tp-now') ? '+' : ''),
        )
        .join(' '),
    );

  // Before the trip the tab opens its plan, and home no longer offers the sample story.
  let page = await on('2027-06-01T10:00:00');
  assert.equal(await tab(page), '#/trip');
  assert.equal(await page.locator('.home-quick .hq-story').count(), 0);
  await page.locator('.nav a[data-nav="trip"]').first().click();
  await page.waitForSelector('.tp-bar');
  assert.equal(await stages(page), 'Plan*+ Log Story');
  assert.match(
    await page.$eval('.tripcover .eyebrow', (e) => e.textContent),
    /^10 to \d+ Jul 2027$/,
  );
  // The log and the story are one tap away, each with its own stage lit.
  await page.click('.tp-bar a[href="#/log"]');
  await page.waitForSelector('#tl-title');
  assert.equal(await page.innerText('#tl-title'), 'Kyoto');
  assert.equal(await stages(page), 'Plan+ Log* Story');
  await page.click('.tp-bar a[href="#/story/my-trip-next"]');
  // Before the trip the story says when it starts and leads back to the plan, not to the log.
  await page.waitForSelector('.empty .btn[href="#/trip"]');
  assert.match(await page.innerText('.empty h1'), /Your story starts Sat 10 Jul/);
  assert.equal(await stages(page), 'Plan+ Log Story*');
  assert.equal(await page.locator('.tp-example').count(), 1, 'no door to the sample story');
  // The tab brings you back to the trip page you had open, and old links land there too.
  assert.equal(await tab(page), '#/story/my-trip-next');
  await go(page, '#/');
  await go(page, '#/my-trips');
  assert.equal(await page.evaluate(() => location.hash), '#/story/my-trip-next');
  assert.deepEqual(page.errors, []);
  await page.context().close();

  // On the road the tab opens Today, even after a look at the log. Afterwards, with nothing
  // logged, the plan: the next trip starts there.
  page = await on('2027-07-12T10:00:00');
  assert.equal(await tab(page), '#/trip');
  await go(page, '#/log');
  assert.equal(await stages(page), 'Today Log*+ Story');
  assert.equal(await tab(page), '#/trip');
  await page.context().close();
  page = await on('2027-08-01T10:00:00');
  assert.equal(await tab(page), '#/trip');
  await page.context().close();

  // With no trip, home keeps its door to the sample. The sample sits under Trip with its log and
  // its story; a friend's story sits under Feed, with no bar.
  page = await openApp(browser, origin, { hash: '#/' });
  assert.equal(await page.locator('.home-quick .hq-story').count(), 1);
  assert.equal(await tab(page), '#/trip');
  await go(page, '#/story/japan-sample');
  await page.waitForSelector('.tp-bar');
  assert.equal(await stages(page), 'Log Story*+');
  assert.equal(await page.getAttribute('.nav a.active', 'data-nav'), 'trip');
  await page.click('.tp-bar a[href="#/story/japan-sample/log"]');
  await page.waitForSelector('.lg-head');
  assert.equal(await stages(page), 'Log* Story+');
  await go(page, '#/story/istanbul-sample');
  await page.waitForSelector('.story-page');
  assert.equal(await page.locator('.tp-bar').count(), 0);
  assert.equal(await page.getAttribute('.nav a.active', 'data-nav'), 'feed');
  // The sample is not your trip, so the tab still opens your (empty) plan.
  assert.equal(await tab(page), '#/trip');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('trips over time on one phone: each has its own days and story, and the next plan starts clean', async () => {
  // Kyoto last December; then Osaka, planned from 10 July and being logged.
  const log = {
    v: 1,
    stops: [
      { uid: 'k1', date: '2026-12-05', in: '10:00', out: '11:00', place: 'kyoto-kiyomizu' },
      { uid: 'k2', date: '2026-12-06', in: '10:00', out: '11:00', place: 'kyoto-fushimi' },
      { uid: 'o1', date: '2027-07-10', in: '10:00', out: '11:00', place: 'osaka-castle' },
      { uid: 'o2', date: '2027-07-12', in: '09:00', out: '', place: 'osaka-castle' },
    ],
  };
  const on = async (when) => {
    const page = await openApp(browser, origin, {
      state: { trip: ['osaka'], startDate: '2027-07-10' },
      hash: '#/trip',
    });
    await page.clock.install({ time: new Date(when) });
    await page.evaluate((l) => localStorage.setItem('roam-trip-log', JSON.stringify(l)), log);
    await page.reload();
    await page.waitForSelector('.tp-trips');
    return page;
  };
  const cards = (page) =>
    page.$$eval('.tp-trip', (l) =>
      l.map(
        (a) => `${a.querySelector('strong').textContent} · ${a.querySelector('small').textContent}`,
      ),
    );
  const days = (page) => page.$$eval('#tl-days .chip', (l) => l.map((c) => c.textContent));

  let page = await on('2027-07-12T12:00:00');
  assert.deepEqual(await cards(page), ['Osaka · On the road · day 3', 'Kyoto · Story · Dec 2026']);
  // Today's log holds this trip's days only.
  await go(page, '#/log');
  assert.deepEqual(await days(page), ['Today', 'Sat 10 Jul']);
  // December has a log of its own, with no today in it, and a story of its own.
  await go(page, '#/log/2026-12-05');
  assert.equal(await page.innerText('#tl-title'), 'Kyoto');
  assert.deepEqual(await days(page), ['Sun 6 Dec', 'Sat 5 Dec']);
  assert.equal(await page.locator('[data-action="tl-here"]').count(), 0);
  await page.$eval('.tl-storydoor', (a) => a.click());
  await page.waitForSelector('.st-facts');
  assert.equal(await page.evaluate(() => location.hash), '#/story/my-trip-2026-12-05');
  assert.match(await page.innerText('.st-facts'), /2\s+days\b/);
  // The latest story is Osaka's.
  await go(page, '#/story/my-trip');
  await page.waitForSelector('.st-facts');
  assert.equal(await page.evaluate(() => location.hash), '#/story/my-trip-2027-07-10');
  assert.match(await page.innerText('.story-hero h1'), /Osaka/);
  assert.deepEqual(page.errors, []);
  await page.context().close();

  // Once Osaka is over its plan offers the next trip: the plan clears, both trips stay, and
  // Undo brings the plan back.
  page = await on('2027-08-01T12:00:00');
  await page.click('[data-action="tp-next"]');
  await page.waitForSelector('.starter-grid');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.startDate]), [[], '']);
  assert.deepEqual(await cards(page), ['Osaka · Story · Jul 2027', 'Kyoto · Story · Dec 2026']);
  await page.click('.toast button');
  await page.waitForSelector('.tripcover');
  assert.deepEqual(await page.evaluate(() => [S.trip, S.startDate]), [['osaka'], '2027-07-10']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a big budget draws a dozen places, then more on request', async () => {
  const page = await openApp(browser, origin, { hash: '#/budget' });
  await page.fill('#bud-amount', '9000');
  await page.selectOption('#bud-origin', { index: 5 });
  await page.waitForSelector('#bud-grid');
  const count = () => page.$$eval('#bud-grid > *', (l) => l.length);
  assert.equal(await count(), 12, 'the whole list was drawn at once');
  await page.click('#bud-more');
  assert.equal(await count(), 36);
  assert.match(await page.textContent('#bud-more'), /^Show \d+ more$/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('festivals and summer tips: listed on Practical, named in the year on the cover, tips on the place', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto?tab=arrival&card=all' });
  await page.waitForSelector('#city-events');
  const card = await page.locator('#city-events').innerText();
  assert.match(card, /Gion Matsuri/);
  assert.match(card, /Gozan no Okuribi/);
  assert.equal(await page.locator('#city-events .in-month').count(), 0);
  // With July chosen, the year on the cover names what is on and July's events lead the list.
  await page.evaluate(() => {
    S.budget.month = 7;
    renderCity('kyoto', 'places');
  });
  assert.match(await page.locator('.yr-fest').innerText(), /Gion Matsuri/);
  await page.evaluate(() => openPlace('kyoto-fushimi'));
  assert.match(await page.locator('.placesheet .season-tip').innerText(), /In Jul: .*8 am/);
  await page.evaluate(() => {
    S.budget.month = 12;
    renderCity('kyoto', 'arrival');
  });
  assert.equal(await page.locator('.yr-fest').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.close();
});

// AM (Dec 2026): blurred fills around whole photos looked rough, made the place sheet's
// thumbnails look blurred and left grey bars on the map. Photos now fill their frames, cropped
// around the subject, and gallery slides take their photo's own shape.
test('photos are sharp and fill their frames: no blurred fill, gallery slides shaped like their photos, crisp thumbnails', async () => {
  for (const viewport of [PHONE, { width: 1280, height: 860 }]) {
    const page = await openApp(browser, origin, { hash: '#/city/barcelona', viewport });
    const tall = await import('node:fs/promises').then((f) =>
      f.readFile(path.join(root, 'tests/fixtures/tall.jpg')),
    );
    const asked = [];
    await page.context().route(/upload\.wikimedia\.org/, (r) => {
      asked.push(r.request().url());
      r.fulfill({ status: 200, contentType: 'image/jpeg', body: tall });
    });
    await page.reload();
    await page.waitForSelector('#app .placecard img.photo');
    await page.evaluate(() => openPlace('barcelona-sagrada-familia'));
    const scope = page.locator('[data-gscope][data-place]');
    await scope.locator('.gslide[data-k="1"][style*="--r"] > img').waitFor({ state: 'attached' });
    await page.waitForFunction(
      () =>
        document.querySelectorAll('[data-place] .gthumb img').length > 2 &&
        [...document.querySelectorAll('[data-place] .gthumb img')].every((i) => i.complete),
      null,
      { timeout: 15000 },
    );
    await page.evaluate(
      () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 300))),
    );
    const r = await page.evaluate(() => ({
      fills: document.querySelectorAll('.ph-fill, img.ph-fit, img.ph-filled').length,
      contained: [...document.querySelectorAll('img.photo')].filter(
        (i) => getComputedStyle(i).objectFit === 'contain' && !i.closest('.viewer'),
      ).length,
      slides: [...document.querySelectorAll('[data-place] .gslide')].map((s) => {
        const img = s.querySelector('img');
        return {
          r: Number(s.style.getPropertyValue('--r')),
          box: s.clientWidth / s.clientHeight,
          capped: s.clientWidth >= s.parentElement.clientWidth - 1,
          cover: img ? getComputedStyle(img).objectFit : 'cover',
        };
      }),
      thumbs: [...document.querySelectorAll('[data-place] .gthumb img')].map((i) => ({
        w: i.clientWidth,
        h: i.clientHeight,
        bw: i.parentElement.clientWidth,
        fit: getComputedStyle(i).objectFit,
        src: i.currentSrc || i.src,
        mask: getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage || 'none',
        filter: getComputedStyle(i).filter,
      })),
    }));
    assert.equal(r.fills, 0, 'no blurred fill anywhere');
    assert.equal(r.contained, 0, 'no photo sits in a frame with bars around it');
    assert.ok(r.slides.length > 2, 'gallery slides');
    for (const s of r.slides.filter((x) => x.r)) {
      assert.equal(s.cover, 'cover');
      // A slide is as wide as its photo at the gallery's height, unless the gallery is narrower.
      if (!s.capped) assert.ok(Math.abs(s.box / s.r - 1) < 0.03, `slide shaped ${s.box} vs ${s.r}`);
    }
    assert.ok(r.thumbs.length > 2, 'thumbnails');
    for (const t of r.thumbs) {
      assert.equal(t.fit, 'cover', 'a thumbnail fills its square');
      assert.ok(t.w >= t.bw - 1 && t.h >= t.bw - 1, 'the photo fills the whole thumbnail');
      assert.equal(t.mask, 'none', 'no faded edges');
      assert.doesNotMatch(t.filter, /blur/);
      // Sharp on a 3x phone screen: the file is at least 3 times as wide as the thumbnail.
      const w = Number(/\/(\d+)px-[^/]+$/.exec(t.src)?.[1] || 0);
      if (w) assert.ok(w >= 3 * t.bw, `thumbnail file ${w}px for a ${t.bw}px square`);
    }
    // Stepping through: the count follows every photo to the last, even where several fit at once.
    const n = r.slides.length;
    for (let i = 1; i < n; i++) await scope.locator('.gnav.next').click();
    await page.waitForFunction(
      (n) => document.querySelector('[data-place] .gcount')?.textContent === `${n} / ${n}`,
      n,
    );
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('a photo whose small copy is missing shows the full photo, not its drawing', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.waitForSelector('.feeltile');
  await page.route(/\/images\/photos\/s\//, (r) => r.fulfill({ status: 404, body: '' }));
  const ok = await page.evaluate(async () => {
    // The deploy makes small copies (images/photos/s/); here there are none, as if one were missing.
    PHOTO['athens-avit'].s = 960;
    const box = document.createElement('div');
    box.style.width = '180px';
    box.innerHTML = photoTag('athens-avit', '', false, true);
    document.body.append(box);
    const img = box.querySelector('img');
    await new Promise((done) => setTimeout(done, 1500));
    const now = box.querySelector('img');
    return {
      img: Boolean(now),
      drawn: Boolean(box.querySelector('.nophoto')),
      w: now?.naturalWidth,
      src: now?.currentSrc,
      same: img === now,
    };
  });
  assert.equal(ok.drawn, false, 'not swapped for the drawing');
  assert.ok(ok.w > 100, 'the full photo loaded');
  assert.doesNotMatch(ok.src, /\/s\//);
  await page.context().close();
});

test("the traveller's quick guide: stamps under the glance tiles open their row in Practical", async () => {
  const page = await openApp(browser, origin, { hash: '#/city/tokyo' });
  await page.waitForSelector('.qg-stamps');
  assert.equal(await page.locator('.qg-stamp').count(), 5);
  await page.click('.qg-stamp[data-key="water"]');
  await page.waitForSelector('#qg-water.qg-flash');
  assert.match(page.url(), /tab=arrival/);
  const guide = page.locator('#city-guide');
  for (const id of ['advisory', 'watch', 'english', 'rules', 'views', 'pack'])
    assert.equal(await guide.locator('#qg-' + id).count(), 1, id);
  // Rows with a card of their own are said there: transit in Getting around, pay and tip in Money.
  for (const id of ['transit', 'pay', 'tip'])
    assert.equal(await guide.locator('#qg-' + id).count(), 0, id);
  assert.equal(await page.locator('.aroundcard #qg-transit').count(), 1);
  // Rows are one line each; the detail opens on tap. Views lists the city's own viewpoints.
  assert.equal(await guide.locator('#qg-water[open]').count(), 1, 'the stamp opened its row');
  assert.equal(await guide.locator('details.qg-row[open]').count(), 1, 'other rows stay folded');
  await guide.locator('#qg-views > summary').click();
  await guide.locator('.qg-place').first().click();
  await page.waitForSelector('.modal');
  // Another country's city mixes its own notes with its country's.
  await go(page, '#/city/paris?tab=arrival&card=all');
  await page.waitForSelector('#city-guide #qg-english');
  assert.equal(await page.locator('#qg-transit').count(), 1);
  // The older practical notes sit beside their topic, each once: what to eat in How eating works,
  // what to bring home in the guide.
  assert.equal(await page.locator('#city-guide #qg-buy').count(), 1);
  assert.equal(await page.locator('#city-guide #qg-food').count(), 0);
  assert.equal(await page.locator('.eatcard .fd-what').count(), 1);
  // Arriving has its own Getting in card (src/arrive.js) instead of a guide row.
  assert.equal(await page.locator('#city-arrive').count(), 1);
  assert.equal(await page.locator('#qg-arrival').count(), 0);
  // Where to stay has its own card (src/wherestay.js) in place of the guide's one-line row.
  assert.equal(await page.locator('#city-guide #qg-base').count(), 0);
  assert.equal(await page.locator('#city-stay').count(), 1);
  const tiles = await page.$$eval('.pr-tile .pr-words b', (bs) => bs.map((b) => b.textContent));
  for (const t of ['Cash to carry', 'What to eat', 'From the airport'])
    assert.ok(!tiles.includes(t), t + ' is not repeated as a tile');
  // When to go sits with the weather.
  assert.equal(await page.locator('#pr-wx .pr-when').count(), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('A place with no photo, or whose photo fails to load, shows a drawing, never a "No photo yet" box', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/jeddah' });
  await page.waitForSelector('.t5card');
  // The rest of the places bring their photos a moment later, which would put back the one taken
  // away below.
  await page.waitForFunction(() => placesDone && moreDone && codeDone);
  const r = await page.evaluate(async () => {
    // Every place has a photo now, so take one away to see the drawing.
    const x = P['jeddah-hayy-jameel'];
    delete PHOTO[x.id];
    const kinds = new Set(
      Object.values(P)
        .filter((p) => p.cityId)
        .map(placeArtScene),
    );
    // A photo that cannot load turns into the place's drawing.
    const id = Object.keys(PHOTO).find((k) => P[k]?.cityId);
    const box = document.createElement('div');
    document.body.append(box);
    box.innerHTML = photoTag(id, '', false)
      .replace(/src="[^"]*"/, 'src="/nowhere.webp"')
      .replace(/srcset="[^"]*"/, '');
    await new Promise((ok) => setTimeout(ok, 600));
    return {
      none: !PHOTO[x.id],
      drawn: /<svg[^>]+viewBox="0 0 320 240"/.test(photoTag(x.id)),
      words: /No photo yet/i.test(photoTag(x.id)),
      kinds: kinds.size,
      swapped: !!box.querySelector('.nophoto svg') && !box.querySelector('img'),
    };
  });
  assert.ok(r.none);
  assert.ok(r.drawn);
  assert.ok(!r.words);
  assert.ok(r.kinds >= 8, 'places draw as only a few kinds of scene');
  assert.ok(r.swapped, 'a broken photo did not turn into a drawing');
  assert.doesNotMatch(await page.locator('body').innerText(), /No photo yet/i);
  await page.context().close();
});

test('lazy photos tell browsers without sizes="auto" their measured width', async () => {
  const page = await openApp(browser, origin, { hash: '#/city/kyoto' });
  await page.waitForSelector('#app img.photo[loading="lazy"]');
  // Commons photos stay loading (not refused at once): a refused photo turns into a drawing,
  // which raced the two frames below and left no img to measure.
  await page.route(/upload\.wikimedia\.org/, () => {});
  // Place tiles pick a fixed size (see the end), so two Commons photos are drawn into a box here
  // and read once the next frame's layout has run the watcher (the cloud blocks Commons, and a
  // failed photo turns into a drawing).
  const sizes = await page.evaluate(async () => {
    const id = Object.keys(PHOTO).find((k) => PHOTO[k].cm && P[k]);
    const box = document.createElement('div');
    box.style.width = '203px';
    box.innerHTML = photoTag(id) + photoTag(id);
    document.querySelector('#app').prepend(box);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return [...box.querySelectorAll('img')].map((i) => [
      i.sizes,
      Math.ceil(i.getBoundingClientRect().width),
    ]);
  });
  assert.equal(sizes.length, 2);
  for (const [s, w] of sizes) assert.equal(s, `auto, ${w}px`);
  // Log thumbnails are small even though they load at once.
  const thumb = await page.evaluate(() =>
    photoSrc({ data: 'images/photos/x.webp', s: 960 }, false, true),
  );
  assert.match(thumb, /images\/photos\/s\/x\.webp 480w/);
  // Place tiles, two a row on phones, ask for the 500px copy, not the 960px one.
  const tile = await page.evaluate(() =>
    photoSrc({ data: 'https://x/960px-a.jpg', cm: 'a.jpg' }, true, 'tile'),
  );
  assert.match(tile, /sizes="\(max-width: 600px\) 40vw,/);
  assert.deepEqual(page.errors, []);
});

test('a story reads with fewer words: bare minutes between stops, photo rows for the longest stops, no zero hearts, photos clear of the time', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/istanbul-sample' });
  await page.waitForSelector('.st-gap');
  // Between stops only the minutes show; a screen reader still hears where they lead.
  const gap = await page.innerText('.st-gap');
  assert.match(gap, /^\d+\s*(h|min)/);
  assert.doesNotMatch(await page.innerText('.st-gap > span:first-child'), /next stop/);
  assert.match(await page.textContent('.st-gap'), /to the next stop/);
  // Day headers say where and how many, not hours at places.
  assert.doesNotMatch(await page.innerText('.st-day p'), /at places|there/);
  // The longest stops are rows with a photo and a bar, each one tap from its stop.
  const rows = page.locator('.st-longest li');
  assert.ok((await rows.count()) >= 3);
  assert.equal(await page.locator('.st-longest li .st-long-pic img').count(), await rows.count());
  assert.equal(await page.locator('.st-longest li .st-long-bar').count(), await rows.count());
  assert.doesNotMatch(await page.innerText('.st-after'), /A preview|later step/);
  // A short duration stays on one line in the narrow time column.
  const dur = page.locator('#st-stop-0 .st-time span');
  assert.equal(await dur.innerText(), '1 h 40');
  // On a phone a stop's photo starts below its time column, never over it.
  const box = await page.evaluate(() => {
    for (const card of document.querySelectorAll('.st-stop')) {
      const ph = card.querySelector('.st-photos');
      if (!ph) continue;
      const t = card.querySelector('.st-time').getBoundingClientRect();
      if (ph.getBoundingClientRect().top < t.bottom - 1) return card.id;
    }
    return '';
  });
  assert.equal(box, '', 'a photo covers the time column');
  // A stop nobody has loved shows a bare heart, and one love shows 1.
  const bare = await page.evaluate(() => stLoveBtn({ ...storyNow.stops[0], loves: 0 }));
  assert.match(bare, /<span><\/span><\/button>$/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

// Drags a finger on the page with real touch events (the app reads touchstart/move/end).
async function swipe(page, x, y, dx, dy) {
  const cdp = await page.context().newCDPSession(page);
  const at = (k) => [{ x: x + dx * k, y: y + dy * k }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (const k of [0.2, 0.4, 0.6, 0.8, 1])
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(250);
}

test('your own story has no "Want to go" on places you have been; a friend\'s does', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/japan-sample' });
  await page.waitForSelector('#st-stop-0 .st-acts');
  assert.equal(await page.locator('[data-action="story-want"]').count(), 0);
  await page.evaluate(() => storyStop(0));
  assert.equal(await page.locator('.st-sheet [data-action="story-want"]').count(), 0);
  await page.goto(origin + '/#/story/istanbul-sample');
  await page.waitForSelector('#st-stop-0 [data-action="story-want"]');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('swiping down closes Play and a stop page; sideways in Play steps through the slides', async () => {
  const page = await openApp(browser, origin, { hash: '#/story/istanbul-sample' });
  await page.$eval('.st-playchip', (el) => el.click());
  await page.waitForSelector('.st-tap');
  // Sideways on the card: on to the next slide, then back.
  const card = await page.locator('.st-tap-card').boundingBox();
  const cx = card.x + card.width / 2,
    cy = card.y + card.height / 2;
  await swipe(page, cx, cy, -150, 0);
  assert.equal(await page.evaluate(() => storyNow.tap), 1);
  await swipe(page, cx, cy, 150, 0);
  assert.equal(await page.evaluate(() => storyNow.tap), 0);
  // A short pull springs back; a long one closes and hands the map back.
  await swipe(page, cx, cy, 0, 40);
  assert.equal(await page.locator('.st-tap').count(), 1, 'a short pull closed Play');
  assert.equal(await page.$eval('.st-tap', (el) => el.style.transform), '');
  await swipe(page, cx, cy, 0, 220);
  assert.equal(await page.locator('.st-tap').count(), 0, 'swiping down did not close Play');
  assert.equal(await page.locator('.story-mapcol #story-map').count(), 1);
  // A stop's page closes the same way from its top bar.
  await page.evaluate(() => storyStop(1));
  const bar = await page.locator('.st-sheet-bar').boundingBox();
  await swipe(page, bar.x + bar.width / 2, bar.y + bar.height / 2, 0, 220);
  assert.equal(await page.locator('.st-sheet').count(), 0, 'swiping down did not close the stop');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('city intro: whole on a computer, More shows the rest on a phone', async () => {
  const cut = (page) => page.$eval('#city-intro', (p) => p.scrollHeight - p.clientHeight > 2);
  // Words stay inside the cover and clear of the photo credit at its top.
  const fits = (page) =>
    page.evaluate(() => {
      const hero = document.querySelector('.cityhero').getBoundingClientRect(),
        first = document.querySelector('.cityherotext .eyebrow').getBoundingClientRect(),
        words = document.querySelector('#city-intro').getBoundingClientRect(),
        credit = document.querySelector('.cityhero .hero-credit').getBoundingClientRect();
      return first.top >= credit.bottom && words.bottom <= hero.bottom;
    });
  // Medina is the one AM could not read; Mashhad has the longest intro.
  for (const width of [1440, 1000, 700, 481]) {
    const page = await openApp(browser, origin, {
      viewport: { width, height: 900 },
      hash: '#/city/mashhad',
    });
    for (const id of ['mashhad', 'medina']) {
      await go(page, '#/city/' + id);
      await page.waitForSelector('.cityhero .hero-credit');
      assert.equal(await cut(page), false, `${id} is cut at ${width}px`);
      assert.ok(await fits(page), `${id} spills at ${width}px`);
      assert.equal(await page.locator('.hero-more').isVisible(), false);
    }
    await page.context().close();
  }
  for (const [width, textScale] of [[390], [320], [390, 200]]) {
    const page = await openApp(browser, origin, {
      viewport: { width, height: 844 },
      hash: '#/city/mashhad',
      textScale,
    });
    await page.waitForSelector('.cityhero .hero-credit');
    assert.equal(await cut(page), true);
    await page.click('.hero-more');
    assert.equal(await cut(page), false, `still cut at ${width}px`);
    assert.ok(await fits(page), `spills at ${width}px`);
    assert.equal(await page.getAttribute('.hero-more', 'aria-expanded'), 'true');
    // Still open after switching tabs.
    await page.click('.citytabs [data-tab="food"]');
    await page.waitForSelector('.citytabs [data-tab="food"].active');
    assert.equal(await cut(page), false);
    await page.click('.hero-more');
    assert.equal(await cut(page), true);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});
