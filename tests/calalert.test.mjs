// Leave times in the phone's own calendar (src/calalert.js). Run `npm run build` first.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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
  trip: ['tokyo', 'kyoto'],
  days: { tokyo: 4, kyoto: 3 },
  startDate: '2027-07-10',
  stays: { tokyo: { label: 'Hotel Gracery', address: '', lat: 35.6951, lon: 139.7016 } },
};
const TICKETS = [
  {
    id: 'tabcdef1',
    title: 'Sushi, the long; counter with a very long name to fold — 寿司カウンターの長い名前です',
    kind: 'food',
    day: '2027-07-12',
    at: '19:30',
    ref: 'SECRET-77',
    place: '',
    imgs: [],
    spot: { label: 'Sushi One', address: 'Tsukiji, Tokyo', lat: 35.665, lon: 139.77 },
  },
  { id: 'tabcdef2', title: 'Nozomi 21', kind: 'train', day: '2027-07-14', at: '11:00', imgs: [] },
];
// `tz` is the phone's own zone: the file must not care.
async function trip(clock, tz, tickets = TICKETS) {
  const page = await openApp(browser, origin, { state: STATE, hash: '#/trip', tz });
  await page.clock.install({ time: new Date(clock) });
  await page.evaluate((t) => localStorage.setItem('tr-tickets', JSON.stringify(t)), tickets);
  await page.reload();
  await page.waitForSelector('.rd-card');
  return page;
}
const save = async (page, button) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
  return { name: d.suggestedFilename(), text: await readFile(await d.path(), 'utf8') };
};
const field = (text, k) =>
  [...text.replace(/\r\n /g, '').matchAll(new RegExp(`^${k}:(.*)\r$`, 'gm'))].map((m) => m[1]);

test('one file with every leave time, right in any time zone, and no booking numbers', async () => {
  const page = await trip('2027-07-01T12:00:00Z', 'America/Toronto');
  await page.evaluate(() => loadOwn().then(() => caDraw()));
  assert.match(await page.innerText('.ca-list'), /Leave for Nozomi 21/);
  const { name, text } = await save(page, '[data-action="ca-add"]');
  assert.equal(name, 'trip-leave-times.ics');
  // The train at 11 am in Tokyo (UTC+9), leaving the stay at 10:15.
  assert.ok(field(text, 'DTSTART').includes('20270714T011500Z'), text);
  assert.ok(field(text, 'DTEND').includes('20270714T020000Z'));
  assert.ok(field(text, 'SUMMARY').some((s) => s.includes('Sushi\\, the long\\; counter')));
  assert.equal(field(text, 'TRIGGER').length, 4, 'two alerts each');
  assert.ok(!text.includes('SECRET'), 'calendars are often shared');
  for (const l of text.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
  assert.ok(!/[^\r]\n/.test(text));
  assert.match(await page.innerText('.ca-sheet'), /Every time in your plan is in the file/);
  assert.match(await page.innerText('.ca-fine'), /depend on your calendar/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a moved time: Today says so, the next file has only that, the old one is named', async () => {
  const page = await trip('2027-07-12T09:00:00+09:00', 'Asia/Tokyo');
  assert.equal(await page.locator('.rd-now .ca-today').count(), 0, 'quiet until it matters');
  await page.click('.rd-more > summary');
  await page.click('.ca-today');
  await save(page, '[data-action="ca-add"]');
  await page.evaluate(() => {
    closeModal();
    const t = tkList();
    t.find((x) => x.kind === 'food').at = '20:30';
    tkWrite(t);
    tkChanged();
  });
  assert.match(await page.innerText('.rd-now .ca-today'), /1 time changed/);
  await page.click('.rd-now .ca-today');
  assert.match(
    await page.innerText('.ca-note'),
    /delete from your calendar: Leave for Sushi.*, 6:45 pm/,
  );
  const { text } = await save(page, '[data-action="ca-add"]');
  assert.equal(field(text, 'SUMMARY').length, 1);
  assert.deepEqual(field(text, 'DTEND'), ['20270712T113000Z']);
  await page.close();
});

test('try one: a test 15 minutes ahead; nothing timed says what to do', async () => {
  const page = await trip('2027-07-12T09:00:00+09:00', 'Asia/Tokyo', []);
  assert.equal(await page.locator('.ca-today').count(), 0);
  await page.evaluate(() => loadOwn().then(() => caDraw()));
  assert.match(await page.innerText('.ca-none'), /Nothing in your plan has a time yet/);
  const { text } = await save(page, '[data-action="ca-try"]');
  assert.match(field(text, 'DTSTART')[0], /^20270712T001[56]00Z$/);
  assert.match(await page.innerText('.ca-note'), /lock your phone/);
  await page.close();
});
