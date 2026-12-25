// Browser checks on our own avatars (src/faces.js): every part draws, only real codes are drawn,
// the picker saves on this phone and to an account, and friends see each other's.
// Run `npm run build` first; `npm test` does both.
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
// A face is drawn in place until its picture is ready, then shown as that picture.
const faceShows = (page, sel) =>
  page.waitForFunction((s) => {
    const e = document.querySelector(s + ' .st-avatar') || document.querySelector(s);
    if (!e || e.querySelector('i')) return false;
    return e.style.backgroundImage.includes('blob:') || e.querySelectorAll('svg path').length > 5;
  }, sel);

test('every part of every avatar draws, and a code that is not one never does', async () => {
  const page = await openApp(browser, origin, { hash: '#/me' });
  await page.waitForSelector('.fc-mine');
  await page.waitForFunction(() => tapDone);
  const bad = await page.evaluate(() => {
    const out = [];
    for (const [kind, parts] of Object.entries(FC_PARTS))
      parts.forEach((list, at) =>
        list.forEach((_, i) => {
          const n = parts.map(() => 0);
          n[at] = i;
          const svg = fcPic(fcCode(kind, n));
          if (!svg || /undefined|NaN|null/.test(svg)) out.push(`${kind} part ${at} no ${i}`);
        }),
      );
    if (FC_PERCH.length !== FC_ANIMALS.length) out.push('an animal without a place for its hat');
    if (FC_COLOURS.length !== FC_COATS.length) out.push('a coat colour without a name');
    if (FC_HAIR_COLOURS.length !== FC_HAIRS.length) out.push('a hair colour without a name');
    for (const c of [...FC_READY, FC_FIRST, ...Object.values(SOCIAL.people).map((p) => p.face)])
      if (!fcRead(c)) out.push('not a code: ' + c);
    for (let i = 0; i < 200; i++) if (!fcRead(fcMix(i % 2 ? 'p' : 'a'))) out.push('bad surprise');
    for (const c of [
      '',
      null,
      7,
      {},
      'p.1',
      'p.99.0.0.0.0.0.0.0.0',
      'a.-1.0.0.0.0.0',
      'a.0.0.0.0.0.0.0',
      'constructor.0',
      '__proto__.1',
      '<svg onload=alert(1)>',
      'a.0.0.0.0.0.<b>',
    ])
      if (fcPic(c)) out.push('drew ' + c);
    return out;
  });
  assert.deepEqual(bad, []);
  await page.context().close();
});

test('making your own: person, animal or initial, kept on this phone and shown at once', async () => {
  const page = await openApp(browser, origin, { hash: '#/me' });
  await page.click('.fc-mine');
  assert.equal(await page.locator('.fc-kinds [aria-pressed="true"]').innerText(), 'Person');
  await page.click('.fc-tabs button:text-is("Hair")');
  // A headscarf stands in for the hat, so the Hat tab goes.
  assert.equal(await page.locator('.fc-tabs button:text-is("Hat")').count(), 1);
  await page.click('.fc-opt[aria-label="Headscarf"]');
  assert.equal(await page.locator('.fc-tabs button:text-is("Hat")').count(), 0);
  assert.equal(
    await page.locator('.fc-opt[aria-pressed="true"]').getAttribute('aria-label'),
    'Headscarf',
  );
  assert.equal(
    await page.evaluate(() => document.activeElement.getAttribute('aria-label')),
    'Headscarf',
  );
  await page.click('.fc-sw[aria-label="Blue"]');
  await page.click('[data-kind="a"]');
  await page.click('.fc-opt[aria-label="Owl"]');
  await page.click('[data-action="fc-mix"]');
  await page.click('.fc-tabs button:text-is("Animal")');
  await page.click('.fc-opt[aria-label="Llama"]');
  await page.click('[data-action="fc-save"]');
  await page.waitForSelector('.modal-backdrop', { state: 'detached' });
  const kept = () => page.evaluate(() => fcOwn());
  assert.match(await kept(), /^a\.4\./);
  await faceShows(page, '.fc-mine');
  await page.reload();
  await page.waitForSelector('.fc-mine');
  assert.match(await kept(), /^a\.4\./);
  await page.click('.fc-mine');
  await page.click('[data-kind="s"]');
  await page.click('[data-action="fc-save"]');
  await page.waitForFunction(() => document.querySelector('.fc-mine i')?.textContent === 'A');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('on a small phone the picker fits, and every button is big enough', async () => {
  const page = await openApp(browser, origin, {
    hash: '#/me',
    viewport: { width: 320, height: 568 },
  });
  await page.click('.fc-mine');
  const cut = await page.evaluate(
    () =>
      document.querySelector('.modal').getBoundingClientRect().top +
      8 -
      document.querySelector('.fc-pick h2').getBoundingClientRect().top,
  );
  assert.ok(cut <= 0, 'the title is cut off at the top of the sheet');
  for (const t of ['Ready made', 'Hair', 'Behind']) {
    await page.click(`.fc-tabs button:text-is("${t}")`);
    const r = await page.evaluate(() => ({
      wide:
        document.querySelector('.modal').scrollWidth - document.querySelector('.modal').clientWidth,
      small: [...document.querySelectorAll('.fc-pick button')].filter((b) => {
        const x = b.getBoundingClientRect();
        return x.width < 44 || x.height < 43.5;
      }).length,
    }));
    assert.ok(r.wide <= 0, `${t}: ${r.wide}px too wide`);
    assert.equal(r.small, 0, `${t}: buttons too small to tap`);
  }
  await page.context().close();
});

test('signed in: yours is saved to your account, friends see it, and signing out forgets them', async () => {
  const fake = fakeBackend();
  const alex = fake.member('Alex'),
    sam = fake.member('Sam'),
    jo = fake.member('Jo');
  fake.befriend(alex, sam);
  fake.befriend(alex, jo);
  fake.profiles.get(sam).face = 'a.1.0.0.1.0.1';
  fake.profiles.get(jo).face = '<img src=x onerror=window.__hacked=1>';
  const page = await openApp(browser, origin, {
    hash: '#/feed',
    backend: fake,
    session: { ...fake.sessionFor(alex), expires_at: LATER },
  });
  const friend = (id) => `.soc-friend [data-av="${id}"]`;
  await faceShows(page, friend(sam));
  // What is not a code is never drawn: Jo keeps the stone.
  assert.equal(await page.locator(`${friend(jo)} i`).textContent(), 'J');
  assert.equal(await page.evaluate(() => window.__hacked), undefined);
  await go(page, '#/me');
  await page.waitForSelector('.fc-mine i');
  await page.click('.fc-mine');
  await page.click('[data-kind="a"]');
  await page.click('.fc-opt[aria-label="Penguin"]');
  await page.click('[data-action="fc-save"]');
  await page.waitForSelector('.modal-backdrop', { state: 'detached' });
  assert.match(fake.profiles.get(alex).face, /^a\.9\./);
  // The one in the header changes with it.
  await faceShows(page, '.me-link');
  await page.evaluate(() => bkSignOut());
  assert.equal(await page.evaluate(() => localStorage.getItem('tandem-faces-v1')), null);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the feed shows each face as one ready picture, small ones without the fine marks', async () => {
  const page = await openApp(browser, origin, { hash: '#/' });
  await page.waitForFunction(
    () => typeof fcPics !== 'undefined' && fcPics.size && [...fcPics.values()].every(Boolean),
  );
  await go(page, '#/feed');
  await page.waitForSelector('.soc-item .st-avatar');
  const r = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.soc-feed .st-avatar:not(.fc-free)')];
    return {
      faces: all.length,
      parts: document.querySelectorAll('.soc-feed .st-avatar *').length,
      shown: all.filter((e) => e.style.backgroundImage.includes('blob:')).length,
    };
  });
  assert.ok(r.faces > 20);
  assert.equal(r.shown, r.faces, 'a face was drawn in place though its picture was ready');
  assert.equal(r.parts, 0, 'faces are built from shapes on the page again: this slows the feed');
  const small = await page.evaluate(
    () => [...fcPics.keys()].filter((k) => k.endsWith(' tiny')).length > 0,
  );
  assert.ok(small, 'no simpler drawing for the smallest size');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
