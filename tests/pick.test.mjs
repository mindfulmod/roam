// Lists, dates and times open our own pickers (src/pick.js), while the boxes on the page stay real
// ones: the page hears the same events, and typing, Escape and the keyboard work as people expect.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium, openApp, serveDist, IPHONE } from './helpers.mjs';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
let server, origin, browser;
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
  days: { tokyo: 3, kyoto: 3 },
  startDate: '2027-07-10',
  budget: { origin: 'toronto' },
};
const DESK = { width: 1280, height: 860 };
const at = async (hash, viewport) => {
  const page = await openApp(browser, origin, {
    hash,
    state: STATE,
    ...(viewport && { viewport }),
  });
  await page.waitForFunction(() => tapDone);
  return page;
};
// A box of each kind in a sheet, as the trip's own forms have them.
const inSheet = (page, html) =>
  page.evaluate((h) => {
    window.heard = [];
    showModal(`<div class="modalcontent">${h}</div>`, 'Test');
    for (const x of document.querySelectorAll('.modal :is(input, select)'))
      for (const type of ['input', 'change'])
        x.addEventListener(type, () => window.heard.push(`${type} ${x.value}`));
  }, html);
const press = (page, sel) => (page.viewportSize().width < 800 ? page.tap(sel) : page.click(sel));
const gone = (page) => page.waitForFunction(() => !document.querySelector('.pik'));
const clean = async (page) => {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () =>
    (await axe.run('.pik', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map(
      (v) => `${v.id}: ${v.nodes[0].html.slice(0, 140)}`,
    ),
  );
  assert.deepEqual(found, []);
};

test('a list is a road of stops: tap one, or find it, and the page follows', async () => {
  const page = await at('#/budget');
  await press(page, '#bud-origin');
  assert.equal(await page.getAttribute('.pik', 'aria-label'), 'Leaving from');
  assert.equal(await page.textContent('.pik-stop.on'), 'Toronto');
  await clean(page);
  await page.fill('.pik-find input', 'montreal');
  assert.deepEqual(await page.locator('.pik-stop:visible').allTextContents(), ['Montréal']);
  await press(page, '.pik-stop:visible');
  await gone(page);
  assert.equal(await page.evaluate(() => S.budget.origin), 'montreal');
  // Twelve months are tiles, and tapping outside changes nothing.
  await press(page, '#bud-month');
  assert.equal(await page.locator('.pik-month').count(), 13);
  await page.touchscreen.tap(190, 60);
  await gone(page);
  await press(page, '#bud-month');
  await press(page, '.pik-month[data-pick="5"]');
  await gone(page);
  assert.equal(await page.inputValue('#bud-month'), '5');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a day is picked on a calendar leaf, inside what the box allows', async () => {
  const page = await at('#/trip');
  await inSheet(
    page,
    '<label>First day <input type="date" id="d" value="2027-07-13" min="2027-07-05"></label>',
  );
  await press(page, '#d');
  assert.equal(await page.textContent('.pik-title'), 'July 2027');
  assert.equal(await page.locator('.pik-day.on').getAttribute('data-pick'), '2027-07-13');
  // The road of the trip runs under its days; a day before the first allowed one stays shut.
  assert.equal(await page.locator('.pik-day.sets-off').getAttribute('data-pick'), '2027-07-10');
  await clean(page);
  await page.locator('[data-pick="2027-07-04"]').tap({ force: true });
  assert.equal(await page.locator('.pik').count(), 1);
  assert.equal(await page.locator('.pik [data-go="-1"]').isDisabled(), true);
  // Years ahead (a passport) are three taps away.
  await press(page, '.pik-title');
  await press(page, '.pik [data-go="1"]');
  await press(page, '.pik-month[data-to="2028-02"]');
  assert.equal(await page.locator('.pik-day').count(), 29);
  await press(page, '[data-pick="2028-02-29"]');
  await gone(page);
  assert.deepEqual(await page.evaluate(() => heard), ['input 2028-02-29', 'change 2028-02-29']);
  // The sheet underneath is still open.
  assert.equal(await page.locator('.modal-backdrop').count(), 1);
  await press(page, '#d');
  await press(page, '.pik-foot [data-pick=""]');
  await gone(page);
  assert.equal(await page.inputValue('#d'), '');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a time is set on the board in two taps, to the minute, and is heard once', async () => {
  const page = await at('#/trip');
  await inSheet(page, '<label>My flight <input type="time" id="t" required></label>');
  await press(page, '#t');
  assert.equal(await page.getAttribute('.pik', 'aria-label'), 'My flight');
  const pm = await page.locator('.pik-half').count();
  if (pm) await press(page, '.pik-half[data-to="1"]');
  await press(page, '.pik-key[data-set="h"][data-to="21"]');
  await press(page, '.pik-key[data-set="m"][data-to="40"]');
  await press(page, '[data-set="step"][data-to="1"]');
  await clean(page);
  await press(page, '[data-set="done"]');
  await gone(page);
  assert.deepEqual(await page.evaluate(() => heard), ['input 21:41', 'change 21:41']);
  // A time that is needed has no Clear; tapping outside keeps what was set.
  await press(page, '#t');
  assert.equal(await page.locator('.pik [data-pick=""]').count(), 0);
  await press(page, '.pik-key[data-set="m"][data-to="5"]');
  await page.touchscreen.tap(190, 40);
  await gone(page);
  assert.equal(await page.inputValue('#t'), '21:05');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the keyboard opens, moves and picks, and Escape closes only the picker', async () => {
  const page = await at('#/trip', DESK);
  await inSheet(
    page,
    `<select id="s" aria-label="Kind">${['Flight', 'Hotel', 'Train', 'Tour'].map((x) => `<option>${x}</option>`).join('')}</select><input type="date" id="d" value="2027-07-13" aria-label="Day"><input type="time" id="t" value="13:45" aria-label="At">`,
  );
  const focus = () => page.evaluate(() => document.activeElement.textContent.trim());
  await page.focus('#s');
  await page.keyboard.press('Enter');
  assert.equal(await focus(), 'Flight');
  await page.keyboard.press('ArrowDown');
  assert.equal(await focus(), 'Hotel');
  await page.keyboard.type('to');
  assert.equal(await focus(), 'Tour');
  await page.keyboard.press('Escape');
  await gone(page);
  assert.equal(await page.locator('.modal-backdrop').count(), 1);
  assert.equal(await page.inputValue('#s'), 'Flight');
  assert.equal(await page.evaluate(() => document.activeElement.id), 's');
  await page.keyboard.press(' ');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await gone(page);
  assert.equal(await page.inputValue('#s'), 'Tour');
  await page.focus('#d');
  await page.keyboard.press(' ');
  for (const k of ['ArrowDown', 'ArrowLeft', 'PageDown']) await page.keyboard.press(k);
  assert.equal(await page.getAttribute('.pik [data-first]', 'data-pick'), '2027-08-19');
  await page.keyboard.press('Enter');
  await gone(page);
  assert.equal(await page.inputValue('#d'), '2027-08-19');
  // Hours are rows of keys: down from 1 is 7.
  await page.focus('#t');
  await page.keyboard.press(' ');
  const was = Number(await page.evaluate(() => document.activeElement.dataset.to));
  await page.keyboard.press('ArrowDown');
  assert.ok(Number(await page.evaluate(() => document.activeElement.dataset.to)) > was);
  await page.keyboard.press('Escape');
  await gone(page);
  assert.equal(await page.inputValue('#t'), '13:45');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test(
  'with a mouse it hangs from its box, and a date can still be typed',
  { skip: IPHONE },
  async () => {
    const page = await at('#/budget', DESK);
    await page.click('#bud-origin');
    const [box, pick] = await page.evaluate(() =>
      ['#bud-origin', '.pik'].map((s) =>
        document.querySelector(s).getBoundingClientRect().toJSON(),
      ),
    );
    assert.ok(Math.abs(box.left - pick.left) < 2 && pick.top >= box.bottom, 'under its box');
    assert.ok(pick.bottom <= DESK.height, 'all on the screen');
    await page.keyboard.press('Escape');
    await gone(page);
    await inSheet(page, '<input type="date" id="d" aria-label="Day">');
    await page.click('#d', { position: { x: 12, y: 12 } });
    assert.equal(await page.locator('.pik').count(), 0);
    await page.keyboard.type('07132027');
    assert.equal(await page.inputValue('#d'), '2027-07-13');
    const b = await page.locator('#d').boundingBox();
    await page.mouse.click(b.x + b.width - 14, b.y + b.height / 2);
    assert.equal(await page.textContent('.pik-title'), 'July 2027');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  },
);
