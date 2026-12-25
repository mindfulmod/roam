// Keeping a trip from getting lost (src/app/00-keep.js, src/keep.js, docs/keeping-trips.md): two
// tabs, full storage, text that can't be read, a version that doesn't know a place, a copy saved and
// brought back with and without something there already, earlier copies, and the quiet reminder.
// What a real phone's own storage clean-up does is not something a test here can show.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, serveDist, openApp, go, drawn, root, IPHONE } from './helpers.mjs';

const KEY = 'roam-atlas-v1',
  PIC = 'tm1abcdefghijkl', // an id made long ago, so only what points to it keeps it
  SHOT = 'um1abcdefghijkl',
  STATE = {
    trip: ['kyoto', 'osaka'],
    days: { kyoto: 2, osaka: 2 },
    startDate: '2031-07-10',
    saved: ['kyoto-fushimi'],
    notes: { kyoto: 'Ask about the garden' },
    stays: { kyoto: { label: 'Gion inn', address: '1 Gion, Kyoto', lat: 35.0, lon: 135.77 } },
  },
  TICKET = {
    id: 'tabc1234567',
    kind: 'train',
    title: 'Haruka 12',
    day: '2031-07-10',
    at: '11:00',
    imgs: [PIC],
  },
  STOP = {
    uid: 's1',
    date: '2031-07-10',
    in: '12:00',
    out: '13:00',
    place: 'kyoto-fushimi',
    photos: [{ id: SHOT, t: '12:10' }],
  };

let browser, server, origin, jpg;
before(async () => {
  jpg = (await readFile(path.join(root, 'tests/fixtures/kyoto-0930.jpg'))).toString('base64');
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
const close = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};
const plan = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const reload = async (page, act) => {
  await page.evaluate(() => (window.before = true));
  await act();
  await page.waitForFunction(() => !window.before && typeof codeDone !== 'undefined' && codeDone);
  await drawn(page);
};
// A phone with a whole trip on it: plan, a ticket and its picture, a logged stop and its photo.
async function full() {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  await page.evaluate(
    async ([t, s, pic, shot, b64]) => {
      const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], {
        type: 'image/jpeg',
      });
      await tkKeep(pic, blob);
      await tlpPut(shot, { blob, date: '2031-07-10', t: '12:10' });
      localStorage.setItem('tr-tickets', JSON.stringify([t]));
      localStorage.setItem('roam-trip-log', JSON.stringify({ v: 1, stops: [s] }));
      localStorage.setItem('tandem-session-v1', '{"access_token":"secret-session"}');
    },
    [TICKET, STOP, PIC, SHOT, jpg],
  );
  return page;
}
async function saveCopy(page) {
  await page.evaluate(() => kpSheet());
  const got = page.waitForEvent('download');
  await page.click('[data-action="kp-save"]:not([disabled])');
  const text = await readFile(await (await got).path(), 'utf8');
  await page.waitForSelector('.kp-sheet .hs-ok');
  return text;
}
const open = (page, text) =>
  page.setInputFiles('#import-file', {
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });

test('two tabs: what each one adds and takes out stays, notes of both too', async () => {
  const a = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  const b = await a.context().newPage();
  await b.goto(origin + '/#/trip');
  await drawn(b);
  // As if the second tab had been asleep: it hears nothing until it writes.
  await b.evaluate(() => addEventListener('storage', (e) => e.stopImmediatePropagation(), true));
  await b.evaluate(() => (stateCame = () => {}));
  await a.evaluate(() => {
    toggleTrip('rome', true);
    S.notes.kyoto = 'Ask about the garden. Bring cash';
    S.notes.osaka = 'From A';
    persist();
  });
  // Tabs can run in separate processes, where a write reaches the other one a moment later.
  await b.waitForFunction((k) => /From A/.test(localStorage.getItem(k)), KEY);
  await b.evaluate(() => {
    S.trip = ['kyoto'];
    S.saved.push('kyoto-kinkakuji');
    S.notes.kyoto = 'Closed on Monday';
    S.people = 3;
    persist();
  });
  // Another tab reads it a moment later; the one that wrote has it at once.
  const s = await plan(b);
  assert.deepEqual(s.trip, ['kyoto', 'rome']);
  assert.equal(s.saved.length, 2);
  assert.match(s.notes.kyoto, /Bring cash/);
  assert.match(s.notes.kyoto, /Closed on Monday/);
  assert.equal(s.notes.osaka, 'From A');
  assert.equal(s.people, 3);
  // The first tab heard of it and shows it.
  await a.waitForFunction(() => S.people === 3 && !S.trip.includes('osaka'));
  await a.waitForFunction(
    () => !document.querySelector('.tripcover h1').textContent.includes('Osaka'),
  );
  await close(a);
});

test('two tabs: a note box left open does not write old words over new ones', async () => {
  const a = await openApp(browser, origin, { state: STATE, hash: '#/city/kyoto' });
  const b = await a.context().newPage();
  await b.goto(origin + '/#/city/kyoto');
  await drawn(b);
  const box = 'textarea[data-note="kyoto"]';
  await b.focus(box); // a box in use is not drawn again under the hand
  await a.fill(box, 'Ask about the garden. Bring cash');
  await b.waitForFunction((x) => /Bring cash/.test(document.querySelector(x).value), box);
  await b.type(box, '!');
  assert.match((await plan(b)).notes.kyoto, /Bring cash/);
  await close(a);
});

test('two tabs: a log open in both keeps the stops of both', async () => {
  const a = await openApp(browser, origin, { state: STATE, hash: '#/log' });
  const b = await a.context().newPage();
  await b.goto(origin + '/#/log');
  await drawn(b);
  await b.waitForFunction(() => TL);
  const add = (page, uid, at) =>
    page.evaluate(
      ([s, uid, at]) => {
        TL.log.stops.push(tlClean({ ...s, uid, in: at, out: '', photos: [] }));
        tlWrite();
      },
      [STOP, uid, at],
    );
  await add(a, 'sa', '09:00');
  // Safari's tabs are separate processes: a write made before the first one is seen replaces it.
  await b.waitForFunction(() =>
    JSON.parse(localStorage.getItem('roam-trip-log') || '{"stops":[]}').stops.some(
      (s) => s.uid === 'sa',
    ),
  );
  await add(b, 'sb', '10:00');
  // A browser shows one tab what another wrote a moment later.
  await a.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem('roam-trip-log'))
        .stops.map((s) => s.uid)
        .join() === 'sa,sb',
  );
  await close(a);
});

test('full storage: forecasts make room, then the bar says so until it is saved', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  const block = (all) =>
    page.evaluate((all) => {
      window.realSet ||= Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (all || this.getItem('tr-wx-fc')) throw new DOMException('full', 'QuotaExceededError');
        return realSet.call(this, k, v);
      };
    }, all);
  await page.evaluate(() => localStorage.setItem('tr-wx-fc', '{"kyoto":1}'));
  await block(false);
  await page.evaluate(() => ((S.people = 2), persist()));
  assert.equal((await plan(page)).people, 2);
  assert.equal(await page.locator('#br-flag').count(), 0);

  await block(true);
  await page.evaluate(() => ((S.people = 4), persist()));
  await page.waitForSelector('#br-flag');
  assert.match(await page.textContent('#br-flag'), /Not saved/);
  await go(page, '#/saved');
  assert.match(await page.textContent('#br-flag'), /Not saved/, 'gone on another screen');
  // A copy made now holds what is on the screen, not what storage has.
  assert.equal(await page.evaluate(() => JSON.parse(kpNow()['roam-atlas-v1']).people), 4);
  await page.click('#br-flag');
  await page.click('[data-action="kp-retry"]');
  assert.ok(await page.locator('.kp-sheet').isVisible());
  await page.evaluate(() => (Storage.prototype.setItem = realSet));
  await page.click('[data-action="kp-retry"]');
  await page.waitForFunction(() => !document.querySelector('#br-flag'));
  assert.equal((await plan(page)).people, 4);
  await close(page);
});

test('what this version does not know is kept, and comes back', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: {
      ...STATE,
      trip: ['kyoto', 'atlantis'],
      saved: ['atlantis-gate'],
      notes: { 'atlantis-gate': 'Bring fins' },
      days: { kyoto: 2, atlantis: 4 },
      hologram: { on: true },
    },
  });
  await page.evaluate(() => ((S.people = 2), persist()));
  const s = await plan(page);
  assert.deepEqual(s.trip, ['kyoto']);
  assert.deepEqual(s.old.trip, ['atlantis']);
  assert.equal(s.old.notes['atlantis-gate'], 'Bring fins');
  assert.deepEqual(s.old.more.hologram, { on: true });
  // The guide learns of it.
  const back = await page.evaluate((s) => {
    C.atlantis = C.kyoto;
    P['atlantis-gate'] = P['kyoto-fushimi'];
    const x = cleanState(s);
    delete C.atlantis;
    delete P['atlantis-gate'];
    return { trip: x.trip, saved: x.saved, old: x.old };
  }, s);
  assert.deepEqual(back.trip, ['kyoto', 'atlantis']);
  assert.deepEqual(back.saved, ['atlantis-gate']);
  assert.ok(!back.old.trip);
  await close(page);
});

test('a plan that can not be read is set aside, and an earlier copy brings it back', async () => {
  const page = await full();
  await page.evaluate(() => kpCopy('before'));
  await page.evaluate((k) => localStorage.setItem(k, '{"trip":["kyo'), KEY);
  await page.reload();
  await page.waitForSelector('.toast button');
  await page.evaluate(() => ((S.people = 2), persist()));
  assert.equal(
    await page.evaluate((k) => localStorage.getItem('tr-bad:' + k), KEY),
    '{"trip":["kyo',
  );
  await page.click('.toast button');
  await reload(page, () => page.click('[data-action="kp-back"]'));
  assert.deepEqual((await plan(page)).trip, STATE.trip);
  await close(page);
});

test('a copy holds everything but the sign-in, and brings it to a new phone', async () => {
  const old = await full();
  const text = await saveCopy(old);
  assert.ok(!text.includes('secret-session'), 'the sign-in went along');
  const plain = JSON.parse(text); // ordinary JSON, whatever reads it
  assert.deepEqual(Object.keys(plain.pics), [PIC]);
  assert.deepEqual(Object.keys(plain.photos), [SHOT]);
  await close(old);

  for (const file of [text, JSON.stringify(plain)]) {
    const page = await openApp(browser, origin, { hash: '#/trip' });
    await reload(page, () => open(page, file));
    const got = await page.evaluate(
      async ([pic, shot]) => ({
        trip: S.trip,
        ticket: tkList()[0].title,
        pic: (await tkGet(pic)).size,
        shot: (await tlpGet(shot)).blob.size,
        stops: tlRead().stops.length,
      }),
      [PIC, SHOT],
    );
    const size = Buffer.from(jpg, 'base64').length;
    assert.deepEqual(got, {
      trip: STATE.trip,
      ticket: 'Haruka 12',
      pic: size,
      shot: size,
      stops: 1,
    });
    await close(page);
  }

  // Cut short on the way: nothing comes in.
  const page = await openApp(browser, origin, { hash: '#/trip' });
  await open(page, text.slice(0, -4000));
  await page.waitForSelector('.toast');
  assert.match(await page.textContent('.toast'), /cut short/);
  assert.deepEqual(await page.evaluate(() => S.trip), []);
  await close(page);
});

test('pictures that can not be read are said, not passed over', async () => {
  const page = await full();
  await page.evaluate((id) => tkTx('readwrite', (s) => s.delete(id)), PIC);
  await page.evaluate(() => kpSheet());
  await page.waitForSelector('[data-action="kp-save"]:not([disabled])');
  assert.match(await page.textContent('.kp-sheet .ca-note'), /1 picture/);
  await close(page);
});

test('adding a copy changes nothing newer here; Undo takes it out again', async () => {
  const page = await full();
  const text = await saveCopy(page);
  // Work done since: a note changed, a place to sleep moved, the ticket's time corrected.
  await page.evaluate((t) => {
    closeModal();
    S.notes.kyoto = 'Garden is shut';
    S.stays.kyoto.label = 'New inn';
    S.trip = ['kyoto', 'nara'];
    persist();
    tkWrite([
      { ...t, at: '12:30' },
      { ...t, id: 'tnew1234567', title: 'New one', imgs: [] },
    ]);
  }, TICKET);
  await open(page, text);
  await page.waitForSelector('[data-action="kp-add"]');
  assert.match(await page.textContent('.kp-sheet'), /has newer changes/);
  await reload(page, () => page.click('[data-action="kp-add"]'));
  const look = () =>
    page.evaluate(() => ({
      trip: S.trip,
      stay: S.stays.kyoto.label,
      note: S.notes.kyoto,
      tickets: tkList()
        .map((t) => [t.title, t.at])
        .sort(),
      stops: tlRead().stops.length,
    }));
  let got = await look();
  assert.deepEqual(got.trip, ['kyoto', 'nara', 'osaka']);
  assert.equal(got.stay, 'New inn');
  assert.match(got.note, /^Garden is shut\nAsk about the garden$/);
  assert.deepEqual(got.tickets, [
    ['Haruka 12', '12:30'],
    ['New one', '11:00'],
  ]);
  assert.equal(got.stops, 1, 'the same stop came twice');
  await reload(page, () => page.click('.toast button'));
  got = await look();
  assert.deepEqual(got.trip, ['kyoto', 'nara']);
  assert.equal(got.note, 'Garden is shut');
  await close(page);
});

test('swapping keeps what was here, pictures too, and no room changes nothing', async () => {
  const page = await full();
  const other = JSON.stringify({
    app: 'Tandem Roads',
    schema: 2,
    at: '2030-01-01T00:00:00Z',
    keys: { [KEY]: '{"trip":["rome"]}' },
  });
  await open(page, other);
  await page.waitForSelector('[data-action="kp-swap"]');
  // No room for it.
  await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    let once = true;
    Storage.prototype.setItem = function (k, v) {
      if (once && v.includes('rome')) {
        once = false;
        throw new DOMException('full', 'QuotaExceededError');
      }
      return real.call(this, k, v);
    };
  });
  await page.click('[data-action="kp-swap"]');
  await page.waitForSelector('.toast');
  assert.match(await page.textContent('.toast'), /Nothing changed/);
  assert.deepEqual((await plan(page)).trip, STATE.trip);
  await reload(page, () => page.click('[data-action="kp-swap"]'));
  assert.deepEqual(await page.evaluate(() => [S.trip, tkList().length]), [['rome'], 0]);
  // The tidy-up leaves the ticket's picture: the earlier copy still points to it.
  await page.evaluate(() => tkPouch());
  await page.waitForTimeout(300);
  await page.evaluate(() => kpEarlier());
  const row = page.locator('.kp-list li', { hasText: 'Kyoto' }).first();
  await reload(page, () => row.locator('button').click());
  assert.deepEqual(await page.evaluate(() => [S.trip, tkList().length]), [STATE.trip, 1]);
  assert.ok(await page.evaluate((id) => tkGet(id).then(Boolean), PIC));
  await close(page);
});

test('an older plan-only backup swaps the plan and leaves tickets and log alone', async () => {
  const page = await full();
  await open(
    page,
    JSON.stringify({
      app: 'Roam Atlas',
      schema: 1,
      exportedAt: '2030-01-01T00:00:00Z',
      state: { trip: ['rome'] },
    }),
  );
  await page.waitForSelector('[data-action="kp-swap"]');
  await reload(page, () => page.click('[data-action="kp-swap"]'));
  assert.deepEqual(await page.evaluate(() => [S.trip, tkList().length, tlRead().stops.length]), [
    ['rome'],
    1,
    1,
  ]);
  await close(page);
});

test('earlier copies: made on opening, thinned out, offered on an empty Trip page, deletable', async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  await page.waitForFunction(async () => (await kpCopies()).length === 1);
  // Nothing new, nothing kept twice.
  const n = () => page.evaluate(async () => (await kpCopy('before'), (await kpCopies()).length));
  assert.equal(await n(), await n());
  const left = await page.evaluate(() => {
    const list = [];
    for (let h = 0; h < 24 * 60; h += 8)
      list.push({ at: new Date(Date.now() - h * 36e5).toISOString() });
    const gone = new Set(kpSpare(list));
    return list.filter((c) => !gone.has(c)).length;
  });
  assert.equal(left, 10);
  await page.evaluate(() => ((S.trip = []), persist(), renderTrip()));
  await page.waitForSelector('.kp-last:not([hidden])');
  assert.match(await page.textContent('.kp-last'), /Kyoto and Osaka/);
  await page.click('.kp-last button');
  await page.click('[data-action="kp-clear"]');
  await page.waitForFunction(async () => !(await kpCopies()).length);
  await page.click('.toast button');
  await page.waitForFunction(async () => (await kpCopies()).length > 0);
  await close(page);
});

test('the reminder: only once there is something to lose, and it takes no for an answer', async () => {
  const small = await openApp(browser, origin, { state: { trip: ['kyoto'] }, hash: '#/trip' });
  assert.equal(await small.locator('.kp-offer').count(), 0);
  await close(small);
  const page = await openApp(browser, origin, {
    hash: '#/trip',
    state: {
      ...STATE,
      notes: { kyoto: 'a', osaka: 'b', 'kyoto-fushimi': 'c', 'kyoto-kinkakuji': 'd' },
    },
  });
  assert.match(
    await page.textContent('.kp-offer'),
    IPHONE ? /Safari can clear it/ : /only on this/,
  );
  await page.click('[data-action="kp-no"]');
  assert.equal(await page.locator('.kp-offer').count(), 0);
  await page.evaluate(() => (kpNote({ no: '2025-01-01T00:00:00Z' }), rerenderTrip()));
  assert.equal(await page.locator('.kp-offer').count(), 1);
  await saveCopy(page);
  await page.evaluate(() => (closeModal(), rerenderTrip()));
  assert.equal(await page.locator('.kp-offer').count(), 0);
  await close(page);
});

test("taking a friend's trip over your own can be undone", async () => {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip' });
  await page.evaluate(() => {
    sharedTrip = cleanState({ trip: ['rome'] });
    takeSharedTrip('replace');
  });
  assert.deepEqual((await plan(page)).trip, ['rome']);
  await page.click('.toast button');
  const s = await plan(page);
  assert.deepEqual(s.trip, STATE.trip);
  assert.equal(s.startDate, STATE.startDate);
  await close(page);
});
