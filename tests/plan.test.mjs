// Browser checks for planning a trip together (src/plan.js), with phones signed in as friends
// on one shared trip, against the stand-in for the accounts project (tests/fake-backend.mjs):
// the route going from the plan on one phone to the group and back into another's, polls with
// names and secret ones, ideas with who would go, bookings with costs, to-dos, private packing
// ticks, replies, Needs you, changes made with no signal, and other people's words shown as
// text. Run `npm run build` first; `npm test` does both.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveDist, openApp, PHONE } from './helpers.mjs';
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

const HOSTILE = `"><img src=x onerror="window.__ran=1"><b data-injected>x</b>`;
const LATER = Math.floor(Date.parse('2031-01-01') / 1000);

async function phone(fake, id, { hash = '#/trip', state } = {}) {
  const page = await openApp(browser, origin, {
    backend: fake,
    session: { ...fake.sessionFor(id), expires_at: LATER },
    state,
    hash,
  });
  return page;
}
const tap = async (page, sel) => {
  await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`Nothing on the page matches ${s}`);
    el.click();
  }, sel);
  await page.waitForTimeout(150);
};
const has = (page, sel, re) =>
  page.waitForFunction(
    ([s, src]) => new RegExp(src).test(document.querySelector(s)?.innerText || ''),
    [sel, re.source],
  );
async function until(check, what = 'the stand-in never got there') {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(what);
}
// Fetches the plan again, as the page does every half minute.
const pull = (page) =>
  page.evaluate(async () => {
    await tsPush();
    await plPull(PL.trip);
    plChanged();
  });
// Fills in and sends one of the plan's "Add" forms.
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
    },
    [kind, fields],
  );
  await page.waitForTimeout(150);
}
async function fits(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= PHONE.width, `${await page.evaluate(() => location.hash)} is ${width}px wide`);
}
const done = async (...pages) => {
  for (const p of pages) {
    assert.deepEqual(p.errors, []);
    await p.context().close();
  }
};
function group() {
  const fake = fakeBackend(),
    alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    noor = fake.member('Noor');
  fake.befriend(alex, sam);
  fake.befriend(alex, noor);
  const trip = fake.trip('Japan, the three of us', '2027-07-10', '2027-07-20', [alex, sam, noor]);
  return { fake, alex, sam, noor, trip };
}

test('the route goes from one phone to the group, and a friend’s change comes back', async () => {
  const { fake, alex, sam, trip } = group();
  const a = await phone(fake, alex, {
    state: {
      trip: ['tokyo', 'kyoto'],
      days: { tokyo: 4, kyoto: 3 },
      startDate: '2027-07-10',
      with: trip,
    },
  });
  // The plan on Alex's phone is the trip's: a "Together" tab, and the trip gets the route.
  await a.waitForSelector('[data-action="trip-tab"][data-id="together"]');
  await tap(a, '.pl-card');
  await a.waitForSelector('#pl-body .pl-routebox');
  await until(() => fake.routes.get(trip)?.cities.length === 2, 'the route never reached the trip');
  assert.deepEqual(
    fake.routes.get(trip).cities.map((c) => [c.city, c.days]),
    [
      ['tokyo', 4],
      ['kyoto', 3],
    ],
  );
  await has(a, '.pl-routebox', /Tokyo[\s\S]*4 days[\s\S]*Kyoto[\s\S]*3 days[\s\S]*changed by you/);

  // Sam's phone plans something else: the trip's plan stage is the group's plan.
  const b = await phone(fake, sam, {
    hash: `#/plan/${trip}`,
    state: { trip: ['lisbon'], days: { lisbon: 3 } },
  });
  await has(b, '.pl-routebox', /Tokyo[\s\S]*Kyoto[\s\S]*changed by Alex/);
  assert.equal(await b.getAttribute('.tp-bar a[aria-current]', 'href'), `#/plan/${trip}`);
  await fits(b);
  // Sam takes the route onto their phone and adds a day in Kyoto.
  await tap(b, '[data-action="pl-take"]');
  await b.waitForSelector('.trippage .routecard');
  await tap(b, '[data-action="days"][data-id="kyoto"][data-dir="1"]');
  await until(() => fake.routes.get(trip)?.cities[1]?.days === 4, 'Sam’s change never arrived');
  assert.equal(fake.routes.get(trip).updated_by, sam);
  // Alex's phone fetches the plan and the change comes into the plan there.
  await pull(a);
  await a.waitForFunction(() => S.days.kyoto === 4);
  await has(a, '.pl-routebox', /changed by Sam/);
  await done(a, b);
});

test('polls show names, a secret one shows only the lowest answer, and Needs you asks', async () => {
  const { fake, alex, sam, noor, trip } = group();
  const a = await phone(fake, alex, { hash: `#/plan/${trip}` });
  await a.waitForSelector('.pl-form[data-kind="poll"]', { state: 'attached' });
  await add(a, 'poll', {
    title: 'Two nights in Osaka?',
    options: 'Two nights\nA day trip',
    days: '3',
  });
  await add(a, 'poll', {
    title: 'Hotel per night, each',
    options: 'Under $80\n$80 to $150\nOver $150',
    secret: true,
  });
  await until(() => fake.options.size === 5, 'the polls never arrived');
  const [open, secret] = [...fake.items.values()];
  assert.equal(secret.secret, true);
  // Alex answers both. The asker's open poll shows their name on their answer.
  await tap(a, `.pl-poll[data-id="${open.id}"] .pl-opt`);
  await tap(a, `.pl-poll[data-id="${secret.id}"] li:last-child .pl-opt`);
  await until(() => fake.votes.length === 2);

  // Sam sees the polls waiting in Needs you, answers, and sees names on the open one only.
  const b = await phone(fake, sam, { hash: '#/feed' });
  await has(b, '#tg-needs', /Two nights in Osaka\?[\s\S]*Hotel per night/);
  await b.evaluate((t) => (location.hash = '#/plan/' + t), trip);
  await b.waitForSelector(`.pl-poll[data-id="${open.id}"]`);
  await has(b, `.pl-poll[data-id="${open.id}"]`, /Two nights[\s\S]*Alex/);
  assert.doesNotMatch(await b.innerText(`.pl-poll[data-id="${secret.id}"] .pl-opts`), /Alex/);
  await has(b, `.pl-poll[data-id="${secret.id}"]`, /1 of 3 answered/);
  await has(b, '.pl-needs', /Needs you\s*2[\s\S]*Two nights in Osaka\?[\s\S]*Hotel per night/);
  await tap(b, `.pl-poll[data-id="${secret.id}"] li:first-child .pl-opt`);
  await until(() => fake.votes.length === 3);
  // Noor answers through the database: everyone has answered, so the lowest answer shows.
  fake.votes.push({
    trip_id: trip,
    item_id: secret.id,
    account_id: noor,
    option_id: [...fake.options.values()].find((o) => o.label === '$80 to $150').id,
  });
  fake.trips.get(trip).plan_version++;
  await pull(b);
  await has(b, `.pl-poll[data-id="${secret.id}"]`, /Everyone is comfortable with\s*Under \$80/);
  const plan = await b.evaluate(() => plView(PL.trip));
  assert.deepEqual(
    plan.votes.filter((v) => v.item === secret.id).map((v) => v.who),
    [sam],
    'the phone never holds anyone else’s secret answer',
  );
  // Only the asker can close the poll.
  assert.equal(
    await b.locator(`.pl-poll[data-id="${open.id}"] [data-action="pl-close"]`).count(),
    0,
  );
  await tap(a, `.pl-poll[data-id="${open.id}"] [data-action="pl-close"]`);
  await until(() => Date.parse(fake.items.get(open.id).closes_at) < Date.now());
  await pull(a);
  await has(a, `.pl-poll[data-id="${open.id}"]`, /Decided:\s*Two nights/);
  await done(a, b);
});

test('ideas, bookings with costs, to-dos, packing and replies, with and without signal', async () => {
  const { fake, alex, sam, trip } = group();
  const a = await phone(fake, alex, {
    hash: `#/plan/${trip}`,
    state: { trip: [], saved: ['kyoto-fushimi', 'kyoto-kiyomizu'] },
  });
  await a.waitForSelector('.pl-form[data-kind="idea"]', { state: 'attached' });
  await add(a, 'idea', { place: 'kyoto-fushimi', title: 'At dawn, before the crowds' });
  await add(a, 'booking', {
    title: 'Ryokan in Kyoto',
    type: 'stay',
    due: '2027-03-01',
    amount: '1200',
    currency: 'CAD',
    per: 'all',
  });
  await add(a, 'pack', { title: 'Plug adapter', who: 'each' });
  await add(a, 'note', { kind: 'question', title: HOSTILE, body: HOSTILE });
  await until(() => fake.items.size === 4, 'the items never arrived');
  await has(a, '.pl-costs', /CAD 400 each/);
  const idea = [...fake.items.values()].find((i) => i.kind === 'idea'),
    booking = [...fake.items.values()].find((i) => i.kind === 'booking'),
    pack = [...fake.items.values()].find((i) => i.kind === 'pack');
  // Whoever has an idea would go.
  await until(() => fake.votes.some((v) => v.item_id === idea.id && v.account_id === alex));
  await tap(a, `.pl-pack[data-id="${pack.id}"] input[data-pl="tick"]`);
  await until(() => fake.ticks.length === 1);

  const b = await phone(fake, sam, { hash: `#/plan/${trip}` });
  await b.waitForSelector(`.pl-idea[data-id="${idea.id}"]`);
  await has(b, `.pl-idea[data-id="${idea.id}"]`, /At dawn[\s\S]*Alex’s idea[\s\S]*Alex/);
  assert.equal(
    await b.locator(`.pl-idea[data-id="${idea.id}"] .pl-x`).count(),
    0,
    'not Sam’s to remove',
  );
  assert.equal(
    await b.isChecked(`.pl-pack[data-id="${pack.id}"] input[data-pl="tick"]`),
    false,
    'Alex’s packing is Alex’s',
  );
  const words = await b.evaluate(() => ({
    ran: window.__ran === 1,
    elements: document.querySelectorAll('[data-injected]').length,
  }));
  assert.deepEqual(words, { ran: false, elements: 0 });
  await has(b, '.pl-question', /onerror/);
  // Sam would go too, and takes the booking on: shared work is anyone's.
  await tap(b, `.pl-idea[data-id="${idea.id}"] [data-action="pl-go"]`);
  await b.selectOption(`.pl-booking[data-id="${booking.id}"] select[data-pl="owner"]`, sam);
  await until(() => fake.items.get(booking.id).owner_id === sam);
  await until(() => fake.votes.filter((v) => v.item_id === idea.id).length === 2);

  // With no signal, Sam adds a to-do and replies; both show at once and go once signal is back.
  fake.offline.on = true;
  await b.context().setOffline(true);
  await add(b, 'todo', { title: 'Look into the JR pass', due: '2027-04-01' });
  await b.evaluate(() => {
    const f = document.querySelector('.pl-replyform');
    f.closest('details').open = true;
    f.querySelector('input').value = 'Booked one like this in 2019!';
    f.requestSubmit();
  });
  await has(b, '#pl-todo', /Look into the JR pass/);
  await has(b, '#pl-sync', /2 changes saved on this phone/);
  fake.offline.on = false;
  await b.context().setOffline(false);
  await b.evaluate(() => dispatchEvent(new Event('online')));
  await until(
    () => [...fake.items.values()].some((i) => i.kind === 'todo') && fake.replies.size === 1,
  );
  await has(b, '#pl-sync', /Up to date/);
  // Sent once each, however the queue went.
  assert.equal([...fake.items.values()].filter((i) => i.kind === 'todo').length, 1);
  await fits(b);
  await done(a, b);
});

test('signal that comes back right after a failed try sends what waited at once', async () => {
  const { fake, sam, trip } = group();
  const b = await phone(fake, sam, { hash: `#/plan/${trip}` });
  // The network drops first, so one try fails while the phone still thinks it has signal.
  fake.offline.on = true;
  await add(b, 'todo', { title: 'Look into the JR pass', due: '2027-04-01' });
  await b.waitForFunction(() => tsRetryAt > Date.now());
  await b.context().setOffline(true);
  fake.offline.on = false;
  await b.context().setOffline(false);
  await until(() => [...fake.items.values()].some((i) => i.kind === 'todo'));
  await has(b, '#pl-sync', /Up to date/);
  await b.context().close();
});

test('saving a place on a trip with friends offers it to the group’s plan as an idea', async () => {
  const { fake, sam, trip } = group();
  // Sam joined the trip and plans nothing on this phone: saving offers the group, not a trip
  // of Sam's own.
  const b = await phone(fake, sam, { hash: '#/city/kyoto', state: { trip: [], saved: [] } });
  await b.waitForFunction(() => tsTrips().length === 1);
  const toastOf = (p) => p.evaluate(() => document.querySelector('.toast')?.innerText || '');
  await b.evaluate(() => toggleSave('kyoto-kinkakuji'));
  assert.match(await toastOf(b), /Suggest it for Japan, the three of us\?[\s\S]*Add as an idea/);
  await tap(b, '.toast button');
  await until(() => [...fake.items.values()].some((i) => i.place_id === 'kyoto-kinkakuji'));
  const idea = [...fake.items.values()].find((i) => i.place_id === 'kyoto-kinkakuji');
  assert.equal(idea.kind, 'idea');
  assert.equal(idea.city_id, 'kyoto');
  assert.equal(idea.trip_id, trip);
  // Whoever has an idea would go.
  await until(() => fake.votes.some((v) => v.item_id === idea.id && v.account_id === sam));
  assert.deepEqual(
    await b.evaluate(() => ({ trip: S.trip, saved: S.saved })),
    { trip: [], saved: ['kyoto-kinkakuji'] },
    'the place is saved and no trip of Sam’s own began',
  );
  assert.match(
    await toastOf(b),
    /Kinkaku-ji Golden Pavilion is an idea for Japan, the three of us\.[\s\S]*Undo/i,
  );
  await tap(b, '.toast button');
  await until(() => !fake.items.has(idea.id), 'Undo never took the idea off the plan');

  // Saved again with the idea already on the plan: nothing to offer but Undo.
  await b.evaluate(() => toggleSave('kyoto-fushimi'));
  await tap(b, '.toast button');
  await until(() => [...fake.items.values()].some((i) => i.place_id === 'kyoto-fushimi'));
  await b.evaluate(async () => {
    await tsPush();
    await plPull(tsTrips()[0].id);
    toggleSave('kyoto-fushimi', true);
    toggleSave('kyoto-fushimi');
  });
  assert.match(await toastOf(b), /already an idea for Japan[\s\S]*Undo/);
  assert.equal([...fake.items.values()].filter((i) => i.place_id === 'kyoto-fushimi').length, 1);

  // Planning a trip of your own with Kyoto in it: saving stays with that plan.
  await b.evaluate(() => {
    S.trip = ['kyoto'];
    persist();
    toggleSave('kyoto-nijo');
  });
  assert.match(await toastOf(b), /^Saved\.\s*Undo$/);
  await done(b);
});

test('checking in each day: what friends did since you looked, what needs you, the next bookings', async () => {
  const { fake, alex, sam, trip } = group();
  const a = await phone(fake, alex, { hash: `#/plan/${trip}`, state: { trip: [] } });
  await a.waitForSelector('.pl-form[data-kind="booking"]', { state: 'attached' });
  await add(a, 'booking', { title: 'Hotel in Tokyo', type: 'stay', from: '2027-07-10' });
  await until(() => fake.items.size === 1);
  // A first look has nothing to compare with: no "Since you looked".
  assert.equal(await a.locator('.pl-news').count(), 0);
  const hotel = [...fake.items.values()][0];

  // Sam books the hotel, has an idea, asks a poll and a question.
  const b = await phone(fake, sam, {
    hash: `#/plan/${trip}`,
    state: { trip: [], saved: ['kyoto-fushimi'] },
  });
  await b.waitForSelector(`.pl-booking[data-id="${hotel.id}"]`);
  await tap(b, `.pl-booking[data-id="${hotel.id}"] input[data-pl="done"]`);
  await add(b, 'idea', { place: 'kyoto-fushimi' });
  await add(b, 'poll', { title: 'Ryokan night?', options: 'One\nTwo' });
  await add(b, 'note', { kind: 'question', title: 'Anyone have a JR Pass?' });
  await until(
    () => fake.items.size === 4 && fake.items.get(hotel.id).done,
    `items ${[...fake.items.values()].map((i) => i.kind + i.done)}`,
  );

  // Alex opens the plan again later.
  await a.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('tr-plan-seen'));
    for (const k in all) all[k] = new Date(Date.now() - 3 * 3600e3).toISOString();
    localStorage.setItem('tr-plan-seen', JSON.stringify(all));
  });
  await a.reload();
  await pull(a);
  await has(a, '.pl-daily', /Since you looked\s*3 hours ago/);
  const news = await a.$$eval('.pl-news', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  assert.ok(
    news.some((t) => /S Booked Hotel in Tokyo/.test(t)),
    news.join(' | '),
  );
  assert.ok(
    news.some((t) => /New idea Fushimi Inari/.test(t)),
    news.join(' | '),
  );
  // The poll and the question need Alex, so they sit in Needs you and not twice.
  await has(
    a,
    '.pl-needs',
    /Needs you\s*2[\s\S]*Ryokan night\?\s*New[\s\S]*left[\s\S]*Anyone have a JR Pass\?[\s\S]*Sam asked/,
  );
  assert.ok(!news.some((t) => /Ryokan|JR Pass/.test(t)));
  // Coming up: the hotel as a dated ticket, booked.
  await has(a, '.pl-next', /10\s*Jul[\s\S]*Hotel in Tokyo[\s\S]*Booked/);
  // Done bookings fold away; a tap on the ticket opens the fold and shows the booking.
  assert.equal(await a.getAttribute('.pl-donefold[data-kind="done-booking"]', 'open'), null);
  await tap(a, `.pl-tix[data-id="${hotel.id}"]`);
  assert.equal(await a.getAttribute('.pl-donefold[data-kind="done-booking"]', 'open'), '');
  assert.ok(
    await a.$eval(`.pl-booking[data-id="${hotel.id}"]`, (e) => e.classList.contains('pl-glow')),
  );
  // Drawn again while Alex reads: the news stays.
  await pull(a);
  assert.ok((await a.locator('.pl-news').count()) >= 2);
  // Answering the poll takes it off Needs you.
  const poll = [...fake.items.values()].find((i) => i.kind === 'poll');
  await tap(a, `.pl-poll[data-id="${poll.id}"] .pl-opt`);
  await has(a, '.pl-needs', /Needs you\s*1/);
  // What Sam booked leads the news (it has no time of its own, only when it was added).
  assert.match(news[0], /Booked Hotel in Tokyo/);
  // A reload or pull to refresh a minute later still shows what was new.
  await a.reload();
  await pull(a);
  await has(a, '.pl-daily', /Since you looked\s*3 hours ago[\s\S]*Booked\s*Hotel in Tokyo/);
  await fits(a);
  await done(a, b);
});
