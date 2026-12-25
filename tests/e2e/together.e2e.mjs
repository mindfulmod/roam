// Logging a trip together with two phones, on a real local Supabase: Alex logs a place and a
// photo, then starts a shared trip from the plan and invites Sam; the log and the photo move in;
// Sam joins from the Feed and is at the place without tapping; Sam's photo goes to the private
// file store and Alex's phone fetches it with Alex's own sign-in; Alex hides it from viewers;
// Sam suggests an earlier time and Alex takes it; Sam logs the next place with no signal and it
// goes when the signal returns. Every call goes to the real database and file store, so the
// app's requests are checked against the real rules (tests/together.test.mjs checks the same
// screens on a stand-in, in more detail).
//
// Run by .github/workflows/accounts.yml after data/backend.json is pointed at the local project
// and the site is built; not part of `npm test`. Needs the same settings as backend.e2e.mjs.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, serveDist, openApp, root } from '../helpers.mjs';
import { sql, rpc, signIn, URL_, DB } from './supabase.mjs';

const FOUNDER = 'alex.together@example.test';
const allow = [new URL(URL_).origin];
const fx = (n) => path.join(root, 'tests/fixtures', n);
// The phones run on the real clock, so the trip starts today, as the phone's calendar has it.
const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const PLAN = { trip: ['kyoto'], saved: ['kyoto-kiyomizu'], startDate: TODAY };
const who = {};
let browser, server, origin, a, b, trip;

before(async () => {
  const built = readFileSync(path.join(root, 'data/backend.json'), 'utf8');
  assert.ok(JSON.parse(built).url, 'data/backend.json does not point at the local project');
  // The guide's places, as the Connect accounts workflow writes them to the live project. Rows
  // are added or updated, so loading them again after another test file did is harmless.
  const dir = mkdtempSync(path.join(tmpdir(), 'guide-'));
  const file = path.join(dir, 'guide-places.sql');
  writeFileSync(
    file,
    execFileSync('node', [path.join(root, 'scripts/supabase/guide-places.mjs')], {
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
  execFileSync('psql', [DB, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', file]);
  sql(
    `insert into private.settings (key, value) values ('founder_email', '${FOUNDER}') on conflict (key) do update set value = excluded.value`,
  );
  // Alex runs the app here, and Sam joins with Alex's invite, so the two are friends.
  const alex = await signIn(FOUNDER);
  assert.equal((await rpc('finish_sign_in', { p_name: 'Alex' }, alex.access_token)).status, 200);
  who.alex = alex;
  const code = (await rpc('create_friend_invite', {}, alex.access_token)).json;
  const sam = await signIn('sam.together@example.test', { invite: code });
  const r = await rpc(
    'finish_sign_in',
    { p_invite: code, p_name: 'Sam', p_age_band: '18+' },
    sam.access_token,
  );
  assert.equal(r.json?.invite, 'ok', r.text);
  who.sam = sam;
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

// One phone, signed in with the session the sign-in service gave, with the Kyoto plan.
async function phone(j, hash) {
  const page = await openApp(browser, origin, {
    allow,
    state: PLAN,
    hash,
    session: {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + j.expires_in,
      user: { id: j.user.id, email: j.user.email },
    },
  });
  // Every address the phone fetches from the accounts project, to check how photos are fetched.
  page.calls = [];
  page.on('request', (r) => {
    if (r.url().startsWith(URL_)) page.calls.push(r.method() + ' ' + new URL(r.url()).pathname);
  });
  if (hash.startsWith('#/log')) await page.waitForSelector('#tg-bar .tg-logs');
  return page;
}
const tap = async (page, sel) => {
  await page.$eval(sel, (el) => el.click());
  await page.waitForTimeout(200);
};
const has = (page, sel, re) =>
  page.waitForFunction(
    ([s, src]) => new RegExp(src).test(document.querySelector(s)?.innerText || ''),
    [sel, re.source],
  );
const toastSays = (page, re) =>
  page.waitForFunction(
    (src) =>
      [...document.querySelectorAll('.toast')].some((t) => new RegExp(src, 'i').test(t.innerText)),
    re.source,
  );
// What a phone does when signal comes back: send what waits, then fetch the trip's news.
const refresh = (page) => page.evaluate(() => dispatchEvent(new Event('online')));
// Waits up to fifteen seconds for one SQL answer, as the phones send in the background.
async function inDb(query, want, what) {
  let got;
  for (let i = 0; i < 60; i++) {
    got = sql(query);
    if (got === want) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.equal(got, want, what);
}
const one = (query) => sql(query);

test('Alex starts a shared trip from the plan; the log and photo move in; Sam joins and adds a photo', async () => {
  a = await phone(who.alex, '#/log');
  // Logged on this phone before there was a shared trip, with a photo.
  await a.waitForSelector('[data-action="tl-here"]');
  await tap(a, '[data-action="tl-here"]');
  await a.setInputFiles('.lg-card .tl-addphoto input', [fx('kyoto-0930.jpg')]);
  await a.waitForFunction(() => document.querySelector('.lg-card img.tl-photo[src]'));
  await tap(a, '[data-action="tg-start"]');
  await a.waitForSelector(`.tg-start input[name="who"][value="${who.sam.user.id}"]`);
  assert.equal(await a.inputValue('#tg-from'), TODAY);
  await a.check(`.tg-start input[name="who"][value="${who.sam.user.id}"]`);
  await a.$eval('.tg-start', (f) => f.requestSubmit());
  await toastSays(a, /is ready/);
  trip = one(
    `select trip_id from public.trip_travellers where account_id = '${who.alex.user.id}' and status = 'active'`,
  );
  assert.match(trip, /^[0-9a-f-]{36}$/, 'the trip was not made');
  assert.equal(
    one(
      `select string_agg(status::text, ',' order by status::text) from public.trip_travellers where trip_id = '${trip}'`,
    ),
    'active,invited',
  );
  // The stop and its photo moved in: the row, and the file in the private store.
  await inDb(
    `select count(*) from public.trip_stops where trip_id = '${trip}' and place_id = 'kyoto-kiyomizu' and logged_by = '${who.alex.user.id}' and left_at is null`,
    '1',
    'the stop did not move in',
  );
  await inDb(
    `select count(*) from public.photos p join storage.objects o on o.bucket_id = 'trip-photos' and o.name = p.trip_id || '/' || p.id || '.jpg' where p.trip_id = '${trip}'`,
    '1',
    'the photo or its file did not move in',
  );
  await has(a, '#tl-sync', /Sent/);
  assert.match(await a.innerText('#tg-bar'), /Sam is invited/);

  // Sam: the Feed says Alex invited them, and inviting was Alex's yes, so Sam can join.
  b = await phone(who.sam, '#/feed');
  await b.waitForSelector('#tg-needs [data-action="tg-join"]:not([disabled])');
  assert.match(await b.innerText('#tg-needs'), /Alex invited you to travel/);
  await tap(b, '#tg-needs [data-action="tg-join"]');
  await toastSays(b, /on the trip/);
  await b.waitForFunction(() => location.hash.startsWith('#/log'));
  // One tap logs the group: Sam is at Kiyomizu too, and sees Alex's photo, fetched with Sam's
  // own sign-in.
  await has(b, '#tl-panel', /You are at[\s\S]*Kiyomizu[\s\S]*Alex logged it/);
  await b.waitForFunction(() => document.querySelector('.lg-card .tg-shot img[src^="blob:"]'));
  assert.ok(b.calls.some((c) => c.includes(`/object/authenticated/trip-photos/${trip}/`)));

  // Sam adds a photo of their own. Alex's phone shows both.
  await b.setInputFiles('.lg-card .tl-addphoto input', [fx('kyoto-0942.jpg')]);
  await inDb(
    `select count(*) from public.photos p join storage.objects o on o.bucket_id = 'trip-photos' and o.name = p.trip_id || '/' || p.id || '.jpg' where p.trip_id = '${trip}' and p.added_by = '${who.sam.user.id}'`,
    '1',
    'Sam’s photo or its file was not sent',
  );
  await refresh(a);
  await has(a, '#tg-bar', /You and Sam/);
  await a.waitForFunction(
    () => document.querySelectorAll('.lg-card .tg-shot img[src^="blob:"]').length === 2,
  );
  // Nobody's photo ever has an address someone else could open.
  for (const p of [a, b])
    assert.ok(!p.calls.some((c) => /\/object\/(public|sign)\//.test(c)), p.calls.join('\n'));
});

test('Alex hides Sam’s photo from viewers, Sam suggests an earlier time and Alex takes it', async () => {
  // Alex hides Sam's photo from viewers. Sam's phone shows it as hidden.
  const samsPhoto = one(
    `select id from public.photos where trip_id = '${trip}' and added_by = '${who.sam.user.id}'`,
  );
  await tap(a, `.lg-card .tg-shot[data-id="${samsPhoto}"]`);
  await a.waitForSelector('.tg-photosheet [data-action="tg-hide"]');
  await tap(a, '.tg-photosheet [data-action="tg-hide"]');
  await inDb(
    `select count(*) from public.photo_hides where photo_id = '${samsPhoto}' and hidden_by = '${who.alex.user.id}'`,
    '1',
    'hiding was not sent',
  );
  await refresh(b);
  await b.waitForSelector(`.lg-card .tg-shot.hid[data-id="${samsPhoto}"]`);

  // Sam got there five minutes before Alex logged it: a suggestion, which Alex takes.
  const logged = one(
    `select left(arrived_at::text, 5) from public.trip_stops where trip_id = '${trip}'`,
  );
  const [h, m] = logged.split(':').map(Number);
  let mins = Math.max(0, h * 60 + m - 5);
  if (mins === h * 60 + m) mins += 1;
  const earlier = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
  // On the screen it reads "9:05 am".
  const shown = `${Math.floor(mins / 60) % 12 || 12}:${pad(mins % 60)} ${mins < 720 ? 'am' : 'pm'}`;
  await tap(b, '.lg-card [data-action="tl-fix"]');
  await b.waitForSelector('.tg-fix');
  await b.fill('.tg-fix input[name="in"]', earlier);
  await b.fill('.tg-fix input[name="reason"]', 'We met at the gate');
  await b.$eval('.tg-fix', (f) => f.requestSubmit());
  await toastSays(b, /Suggested to Alex/);
  await inDb(
    `select count(*) from public.trip_stop_corrections where trip_id = '${trip}' and status = 'open' and left(arrived_at::text, 5) = '${earlier}'`,
    '1',
    'the suggestion was not sent',
  );
  await refresh(a);
  await has(a, '.tg-fix.ask', new RegExp(`Sam suggests from ${shown}[\\s\\S]*We met at the gate`));
  await tap(a, '.tg-fix.ask [data-action="tg-take"]');
  await inDb(
    `select left(arrived_at::text, 5) from public.trip_stops where trip_id = '${trip}'`,
    earlier,
    'taking it did not change the stop',
  );
  await refresh(b);
  await toastSays(b, /took your suggestion/);
});

test('Sam logs the next place with no signal; it goes when the signal returns', async () => {
  await b.context().setOffline(true);
  await b.waitForSelector('.lg-card [data-action="tl-else"]');
  await tap(b, '.lg-card [data-action="tl-else"]');
  await b.fill('.tl-search', 'Fushimi');
  await b.waitForSelector('[data-action="tl-choose"][data-id="kyoto-fushimi"]');
  await tap(b, '[data-action="tl-choose"][data-id="kyoto-fushimi"]');
  await has(b, '#tl-sync', /Saved here/);
  assert.equal(
    one(`select count(*) from public.trip_stops where trip_id = '${trip}'`),
    '1',
    'a stop was sent with no signal',
  );
  await b.context().setOffline(false);
  await inDb(
    `select count(*) from public.trip_stops where trip_id = '${trip}' and place_id = 'kyoto-fushimi' and logged_by = '${who.sam.user.id}'`,
    '1',
    'the stop was not sent when the signal came back',
  );
  await has(b, '#tl-sync', /Sent/);
  // Kiyomizu ended when Fushimi began, on Alex's phone too, with nobody tapping "We've left".
  await refresh(a);
  await has(
    a,
    '.tl-list',
    /Kiyomizu[\s\S]*\d+:\d\d [ap]m to (about )?\d+:\d\d [ap]m[\s\S]*Fushimi/,
  );
  for (const p of [a, b]) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
});
