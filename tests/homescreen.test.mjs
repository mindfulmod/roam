// Opened from the icon on the home screen (src/app/15-homescreen.js, src/homescreen.js): lands on
// Today on a trip day and nowhere new otherwise, opens with no or hardly any signal, offers the icon
// once near a trip, and on an iPhone, where the icon starts empty, carries the whole trip over.
// What real phones do when the icon is added is not something a test here can show.
// Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  chromium,
  serveDist,
  root,
  PHONE,
  drawn,
  setOffline,
  isNoise,
  IPHONE as SAFARI,
} from './helpers.mjs';

const IPHONE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  ANDROID =
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  STATE = {
    trip: ['kyoto', 'osaka'],
    days: { kyoto: 2, osaka: 2 },
    startDate: '2027-07-10',
    saved: ['kyoto-fushimi-inari'],
    notes: { kyoto: 'Ask about the garden' },
    stays: { kyoto: { label: 'Gion inn', address: '1 Gion, Kyoto', lat: 35.0, lon: 135.77 } },
  },
  TICKET = { id: 'tabc1234567', kind: 'train', title: 'Haruka 12', day: '2027-07-10', at: '11:00' },
  PIC = 'tpic1234567';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// A phone of its own: which make, opened from the icon or in the browser, on which day.
async function phone({ ua = IPHONE, app = false, now, state, hash = '', sw = false, seed = {} }) {
  const context = await browser.newContext({
    viewport: PHONE,
    hasTouch: true,
    reducedMotion: 'reduce',
    userAgent: ua,
    timezoneId: 'Asia/Tokyo',
    // Safari has no permission for writing to ask for.
    permissions: SAFARI ? ['clipboard-read'] : ['clipboard-read', 'clipboard-write'],
    ...(SAFARI ? { isMobile: true } : {}),
    serviceWorkers: sw ? 'allow' : 'block',
  });
  await context.route(
    (u) => u.origin !== origin,
    (r) => r.abort(),
  );
  await context.addInitScript(
    ({ app, state, seed }) => {
      if (app) Object.defineProperty(navigator, 'standalone', { get: () => true });
      if (localStorage.getItem('seeded')) return;
      localStorage.setItem('seeded', '1');
      if (state) localStorage.setItem('roam-atlas-v1', JSON.stringify(state));
      for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
    },
    { app, state, seed },
  );
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => isNoise(e) || page.errors.push(String(e.stack || e)));
  if (now) await page.clock.install({ time: new Date(now) });
  await page.goto(origin + '/' + hash);
  await drawn(page);
  return page;
}
const at = (page) => page.evaluate(() => location.hash);
const close = async (page) => {
  assert.deepEqual(page.errors, []);
  await page.context().close();
};

test('from the icon: Today on a trip day, home on any other', async () => {
  for (const [now, app, hash, lands] of [
    ['2027-07-11T08:00:00+09:00', true, '', '#/trip'],
    ['2027-07-14T22:00:00+09:00', true, '#/', '#/trip'], // the last day: 2 + 1 to move + 2
    ['2027-07-09T22:00:00+09:00', true, '', ''],
    ['2027-07-15T08:00:00+09:00', true, '', ''],
    ['2027-07-11T08:00:00+09:00', false, '', ''], // a browser tab stays as it was
    ['2027-07-11T08:00:00+09:00', true, '#/city/osaka', '#/city/osaka'], // a link says where
  ]) {
    const page = await phone({ now, app, hash, state: STATE });
    assert.equal(await at(page), lands, `${now} ${app ? 'icon' : 'tab'} ${hash}`);
    if (lands === '#/trip') {
      assert.ok(await page.isVisible('#nu'), 'Next up is not on the first screen');
      const top = await page.evaluate(
        () => document.querySelector('#nu').getBoundingClientRect().top,
      );
      assert.ok(top < PHONE.height * 0.75, `Next up starts at ${Math.round(top)} px`);
      // Explore is still one tap away.
      await page.click('.nav [data-nav="explore"]');
      await page.waitForSelector('.home');
    }
    await close(page);
  }
});

test('picked up again after hours: back on Today, but not over something half written', async () => {
  const page = await phone({
    now: '2027-07-11T21:00:00+09:00',
    app: true,
    hash: '#/city/osaka',
    state: STATE,
  });
  const away = (hours) =>
    page.evaluate((h) => {
      let hidden = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
      const real = Date.now;
      Date.now = () => real() + h * 36e5;
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      Date.now = real;
    }, hours);
  await away(1);
  assert.equal(await at(page), '#/city/osaka', 'an hour away moved the page');
  await page.evaluate(() => showModal('<textarea class="half">Dear</textarea>', 'Note'));
  await away(9);
  assert.equal(await page.inputValue('.half'), 'Dear', 'something half written was closed');
  await page.evaluate(() => closeModal());
  await away(9);
  await page.waitForSelector('#nu');
  assert.equal(await at(page), '#/trip');
  await close(page);
});

test('opens with no signal, and does not wait on a signal that never answers', async () => {
  const page = await phone({ app: true, now: '2027-07-10T09:00:00+09:00', state: STATE, sw: true });
  await page.waitForSelector('.off-ok', { timeout: 30000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await setOffline(page, true);
  await page.goto(origin + '/');
  await page.waitForSelector('#nu');
  assert.equal(await at(page), '#/trip');
  await setOffline(page, false);
  // One bar in a station: the server takes the request and says nothing.
  const quiet = server.listeners('request')[0];
  server.removeAllListeners('request');
  const log = [], t00 = Date.now();
  server.on('request', (q) => log.push(`${Date.now() - t00}:${q.url.slice(0, 60)}:${q.headers['sec-fetch-dest'] || '-'}`));
  try {
    const t = Date.now();
    // A photo that was never kept may hang for as long as it likes: what counts is seeing the page.
    await page.goto(origin + '/?weak', { timeout: 20000, waitUntil: 'commit' }).catch(async () => { const a = log.join(' ; '); const again = await page.goto(origin + '/?weak2', { timeout: 9000, waitUntil: 'commit' }).then(() => 'opened', () => 'no'); throw new Error('LOG ' + a + ' AGAIN ' + again + ' ' + log.slice(-6).join(' ; ')); });
    await page.waitForSelector('#nu', { timeout: 20000 });
    assert.ok(Date.now() - t < 12000, `took ${Date.now() - t} ms`);
  } finally {
    server.removeAllListeners('request');
    server.on('request', quiet);
  }
  await close(page);
});

test('the offer: near the trip, on a phone, once', async () => {
  const shown = async (o) => {
    const page = await phone({ hash: '#/trip', state: STATE, ...o });
    const n = await page.locator('.hs-offer').count();
    await close(page);
    return n;
  };
  assert.equal(await shown({ now: '2027-06-20T09:00:00+09:00' }), 0, 'three weeks ahead');
  assert.equal(await shown({ now: '2027-07-04T09:00:00+09:00', app: true }), 0, 'in the app');
  assert.equal(
    await shown({ now: '2027-07-04T09:00:00+09:00', ua: 'Mozilla/5.0 (X11; Linux) Chrome/140' }),
    0,
    'on a computer',
  );
  assert.equal(await shown({ now: '2027-07-20T09:00:00+09:00' }), 0, 'after the trip');
  assert.equal(await shown({ now: '2027-07-11T09:00:00+09:00' }), 1, 'on the trip');
  const page = await phone({ now: '2027-07-04T09:00:00+09:00', hash: '#/trip', state: STATE });
  await page.click('.hs-offer [data-action="hs-no"]');
  assert.equal(await page.locator('.hs-offer').count(), 0);
  await page.reload();
  await drawn(page);
  assert.equal(await page.locator('.hs-offer').count(), 0, 'asked again after Not now');
  assert.equal(await page.locator('[data-checklist="rd-homescreen"]').count(), 1);
  await close(page);
});

test('Android: one tap asks the browser itself, else its menu is explained', async () => {
  const page = await phone({
    ua: ANDROID,
    now: '2027-07-04T09:00:00+09:00',
    hash: '#/trip',
    state: STATE,
  });
  await page.click('.hs-offer [data-action="hs-add"]');
  assert.match(await page.textContent('.hs-sheet'), /Add to Home screen/);
  await page.click('.modal [data-action="close-modal"]');
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => (window.asked = true);
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
  await page.click('.hs-offer [data-action="hs-add"]');
  await page.waitForFunction(() => !document.querySelector('.hs-offer'));
  assert.equal(await page.evaluate(() => window.asked), true);
  assert.ok(await page.locator('[data-checklist="rd-homescreen"]').isChecked());
  await close(page);
});

test('iPhone: the whole trip is copied in Safari and pasted in the app', async () => {
  const jpg = (await readFile(path.join(root, 'tests/fixtures/kyoto-0930.jpg'))).toString('base64');
  const safari = await phone({
    now: '2027-07-04T09:00:00+09:00',
    hash: '#/trip',
    state: STATE,
    seed: {
      'tr-tickets': JSON.stringify([{ ...TICKET, imgs: [PIC] }]),
      'rm-door:kyoto': '{"code":"4410"}',
      'tandem-session-v1': '{"access_token":"secret-session"}',
      'tr-wx-fc': '{"kyoto":1}',
    },
  });
  await safari.evaluate(
    async ([id, b64]) => {
      const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], {
        type: 'image/jpeg',
      });
      await tkKeep(id, blob);
    },
    [PIC, jpg],
  );
  await safari.click('.hs-offer [data-action="hs-add"]');
  await safari.click('[data-action="hs-copy"]:not([disabled])');
  await safari.waitForSelector('.hs-ok');
  const text = await safari.evaluate(() => navigator.clipboard.readText());
  assert.ok(!text.includes('secret-session'), 'the sign-in went along');
  assert.ok(!text.includes('tr-wx-fc'), 'a forecast went along');
  await close(safari);

  const app = await phone({ app: true, now: '2027-07-04T09:00:00+09:00' });
  assert.match(await app.textContent('.hs-bring'), /Planned a trip in Safari/);
  await app.evaluate((t) => navigator.clipboard.writeText(t), text);
  await Promise.all([app.waitForNavigation(), app.click('[data-action="hs-paste"]')]);
  await app.waitForSelector('.trippage .tripcover');
  assert.equal(await at(app), '#/trip');
  const got = await app.evaluate(async (id) => {
    const blob = await tkGet(id);
    return {
      trip: S.trip,
      note: S.notes.kyoto,
      stay: S.stays.kyoto.label,
      ticket: tkList()[0].title,
      door: localStorage.getItem('rm-door:kyoto'),
      pic: [blob.type, blob.size],
      keys: Object.keys(localStorage),
    };
  }, PIC);
  assert.deepEqual(got.trip, STATE.trip);
  assert.equal(got.note, STATE.notes.kyoto);
  assert.equal(got.stay, 'Gion inn');
  assert.equal(got.ticket, TICKET.title);
  assert.match(got.door, /4410/);
  assert.deepEqual(got.pic, ['image/jpeg', Buffer.from(jpg, 'base64').length]);
  assert.ok(!got.keys.includes('tr-homescreen'));

  // Pasting over a trip asks first; closing the sheet leaves it alone.
  await app.evaluate(async (t) => {
    const other = JSON.parse(t);
    other.keys['roam-atlas-v1'] = JSON.stringify({ trip: ['rome'], days: { rome: 3 } });
    await hsTake(other);
  }, text);
  assert.match(await app.textContent('.kp-sheet'), /Rome/);
  await app.click('.modal .close');
  assert.deepEqual(await app.evaluate(() => S.trip), STATE.trip);
  await close(app);
});

test('iPhone: something else pasted changes nothing; the file way works too', async () => {
  const app = await phone({ app: true, now: '2027-07-04T09:00:00+09:00' });
  await app.evaluate(() => navigator.clipboard.writeText('Milk, eggs'));
  await app.click('[data-action="hs-paste"]');
  assert.match(await app.textContent('.hs-sheet'), /something else/);
  await app.fill('.hs-box', '{"app":"Other","schema":2,"keys":{}}');
  assert.deepEqual(await app.evaluate(() => S.trip), []);
  await app.click('.modal .close');
  const file = {
    app: 'Tandem Roads',
    schema: 2,
    keys: {
      'roam-atlas-v1': JSON.stringify(STATE),
      'tandem-session-v1': 'nope',
      evil: 'nope',
    },
    pics: { [PIC]: 'data:text/html;base64,PGI+' },
  };
  await Promise.all([
    app.waitForNavigation(),
    app.setInputFiles('#import-file', {
      name: 'Tandem-Roads-Trip.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(file)),
    }),
  ]);
  await app.waitForSelector('.trippage .tripcover');
  const keys = await app.evaluate(() => Object.keys(localStorage));
  assert.ok(!keys.includes('evil') && !keys.includes('tandem-session-v1'));
  assert.equal(await app.evaluate((id) => tkGet(id), PIC), undefined);
  await close(app);
});

test('the leave times put in the calendar and the Calendar page keep separate notes', async () => {
  const page = await phone({
    now: '2027-07-04T09:00:00+09:00',
    state: STATE,
    seed: { 'tr-calendar': '{"me":true,"friends":false,"off":[],"go-30312345":"Leave for lunch"}' },
  });
  assert.deepEqual(await page.evaluate(() => caSent()), { 'go-30312345': 'Leave for lunch' });
  await close(page);
});
