// Two friends on one trip, one with a serious nut allergy, one who eats halal: search, food cards,
// menus, places and day plans know both, and nothing ever says a dish or a kitchen is safe.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium, drawn, openApp, serveDist } from './helpers.mjs';

let browser, server, origin;
before(async () => {
  ({ server, origin } = await serveDist());
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

const TWO = {
  dont: [],
  allergic: ['peanut', 'nuts'],
  pen: true,
  v: 2,
  also: [{ name: 'Sam', dont: ['halal', 'pork', 'alcohol'], allergic: [], pen: false }],
};
const state = {
  trip: ['seoul', 'hanoi', 'bangkok'],
  days: { seoul: 5, hanoi: 4, bangkok: 4 },
  startDate: '2027-04-03',
  people: 2,
};
async function phone(food, opts = {}) {
  const page = await openApp(browser, origin, { state, ...opts });
  await page.evaluate((f) => localStorage.setItem('tr-food', JSON.stringify(f)), food);
  await page.reload();
  await drawn(page);
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  return page;
}

test('three cities named together are one trip, with the days asked for', async () => {
  const page = await openApp(browser, origin, { state: {} });
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.fill('#browse-search', 'Seoul, Hanoi and Bangkok for two weeks');
  await page.waitForSelector('#search-suggest [data-kind="route"]');
  await page.press('#browse-search', 'Enter');
  await page.waitForFunction(() => location.hash === '#/trip');
  const got = await page.evaluate(() => [S.trip, S.trip.reduce((a, id) => a + S.days[id], 0)]);
  // Two of the fourteen days go on the way between the cities.
  assert.deepEqual(got, [['seoul', 'hanoi', 'bangkok'], 12]);
  // A choice is not a route.
  assert.equal(await page.evaluate(() => searchRoute('paris or rome')), null);
  await page.context().close();
});

test('"nut allergy" opens the food card, and Enter does not shut it again', async () => {
  const page = await openApp(browser, origin, { state: {} });
  await page.waitForFunction(() => typeof moreDone !== 'undefined' && moreDone);
  await page.fill('#browse-search', 'nut allergy');
  await page.waitForSelector('#search-suggest [data-kind="foodcard"]');
  await page.press('#browse-search', 'Enter');
  await page.waitForTimeout(500);
  await page.click('[data-key="allergic:peanut"]');
  await page.click('[data-key="allergic:nuts"]');
  await page.click('[data-action="fd-pen"]');
  await page.click('[data-action="fd-add"]');
  await page.fill('#fd-name', 'Sam');
  await page.click('.fd-diet[data-key="halal"]');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('tr-food')));
  assert.deepEqual(kept, TWO);
  // The pen is a medicine to carry, too.
  assert.ok(await page.evaluate(() => localStorage.getItem('tr-meds').includes('needle')));
  await page.context().close();
});

test('the cards name cashews, halal meat and a clean pan in the local words', async () => {
  const page = await phone(TWO);
  await page.waitForFunction(() => tapDone);
  const say = (cid, who) =>
    page.evaluate(
      ([cid, who]) => {
        fdWho = who;
        return fdCardHtml(C[cid]);
      },
      [cid, who],
    );
  for (const [cid, cashew, halal] of [
    ['seoul', '캐슈넛', '할랄'],
    ['hanoi', 'hạt điều', 'halal'],
    ['bangkok', 'มะม่วงหิมพานต์', 'ฮาลาล'],
  ]) {
    const nut = await say(cid, 0),
      sam = await say(cid, 1);
    assert.ok(nut.includes(cashew), cid + ' names cashews');
    assert.match(nut, /clean pan/);
    assert.match(nut, /not sure/);
    assert.ok(sam.includes(halal), cid + ' says halal');
    assert.doesNotMatch(sam, /life at risk/);
  }
  await page.context().close();
});

test('plans and lists steer clear of what is known to clash, and say so', async () => {
  const page = await phone(TWO);
  const got = await page.evaluate(() => ({
    padthai: fdClash(PLACES.find((p) => /Thipsamai/.test(p.name)))?.k,
    pork: fdClash(PLACES.find((p) => /Huong Lien/.test(p.name)))?.k,
    picked: rdDayList()
      .flatMap((d) => d.items || [])
      .filter((p) => fdClash(p)?.main)
      .map((p) => p.name),
    cook: twList().map((x) => x.t),
    now: ['seoul', 'hanoi', 'bangkok'].map((id) => {
      const marks = nnList(C[id], 'eat', { ...C[id], key: 'x' }, false).map((r) =>
        Boolean(fdClash(r.p)),
      );
      return marks.join() === [...marks].sort().join();
    }),
  }));
  assert.equal(got.pork, 'pork');
  assert.equal(got.padthai, 'peanut');
  assert.deepEqual(got.picked, []);
  assert.ok(!got.cook.includes('Summer rolls'));
  assert.deepEqual(got.now, [true, true, true], 'clashes come last');
  await page.context().close();
});

test('a card from before halal was asked still means halal', async () => {
  const page = await phone({ dont: ['pork', 'alcohol'], allergic: [] });
  assert.ok(await page.evaluate(() => fdMine(0).dont.includes('halal')));
  await page.context().close();
});

test('every country has an ambulance number in the severe reaction steps', async () => {
  const page = await phone(TWO);
  const { countries } = JSON.parse(readFileSync(new URL('../data/guide.json', import.meta.url)));
  const numbers = await page.evaluate(
    (l) => l.map(([name, text]) => [name, hpAmbulance(text)]),
    Object.entries(countries).map(([name, g]) => [name, g.emergency]),
  );
  assert.deepEqual(
    numbers.filter(([, n]) => !/^\d{2,5}$/.test(n)),
    [],
  );
  const of = Object.fromEntries(numbers);
  assert.deepEqual([of['South Korea'], of.Vietnam, of.Thailand], ['119', '115', '1669']);
  await page.waitForFunction(() => tapDone);
  await page.evaluate(() => mnOpen('hanoi'));
  await page.waitForSelector('.mn-sheet');
  const menu = await page.evaluate(() => document.querySelector('.mn-sheet').innerText);
  assert.match(menu, /No mark doesn’t mean safe/);
  await page.context().close();
});

test('nothing in the food code promises that food is safe', () => {
  for (const f of ['food', 'foodfit', 'menu', 'nownear']) {
    const src = readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8').replace(
      /^\s*\/\/.*$|No mark doesn’t mean safe/gm,
      '',
    );
    assert.doesNotMatch(
      src,
      /\b(?:is|are|usually|picks?) safe\b|\bsafe (?:picks?|for you|to eat)\b/i,
      f,
    );
  }
});

test('Print tapped before the last script is here prints once it comes', async () => {
  const page = await phone(TWO, { hash: '#/trip' });
  let come;
  const wait = new Promise((r) => (come = r));
  await page.route(/\/tap\.[0-9a-f]+\.js/, (r) => wait.then(() => r.continue()));
  // Not until "load": a slow machine asks for the held script before that, and it would never come.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await drawn(page, { taps: false });
  await page.waitForFunction(() => codeDone);
  await page.evaluate(() => {
    window.print = () => (window.printed = true);
    const b = document.createElement('button');
    b.dataset.action = 'print';
    document.querySelector('.trippage').append(b);
    b.click();
  });
  assert.ok(!(await page.evaluate(() => tapDone || window.printed)));
  come();
  await page.waitForFunction(() => window.printed);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('every card in another language says its words are unchecked, and points to an allergy group’s own', async () => {
  const page = await phone(TWO, { hash: '#/city/bangkok' });
  const { langs } = JSON.parse(readFileSync(new URL('../data/phrases.json', import.meta.url)));
  const codes = Object.keys(langs).filter((k) => langs[k].f);
  await page.waitForFunction(() => tapDone);
  const cards = await page.evaluate(
    ([codes, langs]) =>
      codes.map((code) => {
        const c = { ...C.bangkok, say: [{ ...langs[code], code }] };
        fdWho = 0;
        const nut = fdCardHtml(c);
        fdWho = 1;
        return [code, nut, fdCardHtml(c)];
      }),
    [codes, langs],
  );
  assert.ok(cards.length >= 26);
  for (const [code, nut, halal] of cards) {
    assert.match(nut, /native speaker hasn’t checked/, code);
    assert.match(halal, /native speaker hasn’t checked/, code);
    // Before the words, so it is read before the card is handed over.
    assert.ok(nut.indexOf('fd-raw') < nut.indexOf('class="fd-card"'), code);
    assert.match(
      nut,
      code === 'he' ? /speaks Hebrew/ : /allergyfacts\.org\.au|foodallergy\.org|allergyuk\.org/,
    );
  }
  await page.context().close();
});
