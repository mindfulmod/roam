// A surprise trip: setting it up, what the other person has to know and by when, their note, and the
// ways to open it. How it stays out of sight is in src/app/09-hush.js; what they see is in
// src/hushpage.js; why each thing is as it is, in docs/surprise.md. Part of the last script.
//
// Two rules hold it together:
//   - Nothing about someone's health, papers or safety is kept back for a nicer moment. What they must
//     know is worked out from the trip, goes in their note by itself and can't be taken out. What can't
//     be said without the place is given a date to tell them by.
//   - Their note never holds the place: not in its words, nor packed in its link.
const QT_CAN = ['clothes', 'fly'];

const qtHush = (patch) => {
  S.hush = { ...S.hush, ...patch };
  persist();
};
const qtWho = () => S.hush.who || 'them';
const qtDay = (iso) => stDate(iso, { day: 'numeric', month: 'long' });

// ---------------------------------------------------------------- what they must know, by when
// [{ k, ico, by, why, m? }], the soonest first. `by`: the last good day to tell them.
function qtNeeds() {
  const d = rdDates(),
    today = tlToday(),
    before = (n) => (d ? tpShift(d.first, -n) : ''),
    list = enTripCountries(),
    lands = [...new Set(S.trip.map((id) => C[id].country))].filter((n) => n !== enHome()),
    rows = new Map(rdItems().map((r) => [r.id, r])),
    out = [],
    add = (k, ico, by, why, more) =>
      out.push({ k, ico, by: by && by < today ? today : by, why, ...more });
  if (S.trip.some((id) => adOn(C[id].countryGuide)))
    add('advice', 'info', today, 'Official advice says think twice about going');
  if (lands.some((n) => LQ.countries[n]?.lvl === 3))
    add('law', 'shield', today, 'Same-sex relations are illegal there');
  const papers =
    enOurs() && !S.hush.pass ? list.filter((x) => /^(eta|evisa|visa)$/.test(x.e.need)) : [];
  if (papers.length)
    add(
      'visa',
      'sign',
      before(
        Math.max(
          ...papers.map((x) => (x.e.need === 'visa' ? 90 : Math.max(30, (x.e.wait || 0) + 14))),
        ),
      ),
      `${papers[0].e.need === 'visa' ? 'A visa' : 'A travel permit'} for ${papers[0].name}, in their own name`,
    );
  else if (lands.length && (!enOurs() || S.hush.pass))
    add('papers', 'passport', before(90), 'Their passport may need a visa. Look it up');
  if (rows.has('health') || rows.has('yfcard'))
    add(
      'clinic',
      'needle',
      before(RD_DUE.health),
      'Vaccines or malaria tablets, from a clinic that has to know where',
    );
  const strict = lands.map((n) => MEDS.countries[n]).filter(Boolean);
  if (strict.length)
    add(
      'meds',
      'pill',
      before(Math.max(...strict.map((x) => x.apply?.days || 0)) + 14),
      'Some medicines need a permit or are not allowed there',
    );
  const up = Math.max(0, ...hiTripPoints().map((p) => p.m || 0));
  if (rows.has('high') && up >= HI_HIGH)
    add('high', 'peak', before(RD_DUE.high), `Part of it is at about ${hiM(up)}`, {
      m: hiRound(up),
    });
  return out.sort((a, b) => a.by.localeCompare(b.by));
}
// Those that say nothing useful until the place is known.
const QT_PLACE = ['advice', 'visa', 'papers', 'clinic'];
const qtFirst = () =>
  S.hush.told.includes('place') ? null : qtNeeds().find((x) => QT_PLACE.includes(x.k));

// The passport: how long it must last, said to the end of a month so the rule does not name the place.
function qtPass() {
  const list = enTripCountries();
  if (!list.length) return null;
  const need = enOurs() && !S.hush.pass ? enPassNeed(list) : null,
    d = rdDates();
  if (!need && !d) return '';
  // Without a rule we can stand by: six months after the trip, which is enough almost anywhere.
  const t = new Date(
    (need ? enIso(need.d) : enIso(enAddMonths(new Date(d.last + 'T12:00:00Z'), 6))) + 'T12:00:00Z',
  );
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0, 12))
    .toISOString()
    .slice(0, 10);
}
// What to wear and bring: the packing list's own rows, without a city beside them.
function qtBring() {
  const seen = new Set();
  return pkList()
    .groups.flatMap(([, rows]) => rows)
    .filter((r) => QT_BRING[r.id] && !seen.has(r.id) && seen.add(r.id))
    .map((r) => r.id);
}
const qtFive = (n) => Math.round(n / 5) * 5;
// The note, as it goes into its link. Codes and numbers, no words of the plan.
function qtNoteOf() {
  const d = rdDates(),
    { skip } = S.hush,
    wx = pkStops()
      .map((s) => pkWeather(s.c, s.months))
      .filter(Boolean),
    pass = qtPass();
  return {
    v: 1,
    to: S.hush.who,
    by: S.hush.from,
    d: d ? [d.first, d.last] : [],
    ...(skip.includes('clothes')
      ? {}
      : {
          ...(S.startDate && wx.length
            ? {
                w: [
                  qtFive(Math.min(...wx.map((x) => x.lo))),
                  qtFive(Math.max(...wx.map((x) => x.hi))),
                ],
              }
            : {}),
          p: qtBring().filter((k) => !skip.includes(k)),
        }),
    ...(gwLand() === null && !skip.includes('fly') ? { f: 1 } : {}),
    ...(pass === null ? {} : { pp: pass || 1 }),
    n: qtNeeds()
      .filter((x) => x.k !== 'papers')
      .map((x) => [x.k, x.by, ...(x.m ? [x.m] : [])]),
    ...(S.hush.pass || !enOurs() ? { q: 1 } : {}),
  };
}

// ---------------------------------------------------------------- on the Trip page
function qtCard() {
  const at = $('.qt-slot');
  if (!at || !S.hush.on) return;
  const x = S.startDate ? qtFirst() : null,
    due = x?.by || '',
    today = tlToday(),
    on = S.startDate && S.startDate <= today;
  if ((S.hush.due || '') !== due) qtHush({ due });
  at.innerHTML = `<section class="qt-card" aria-labelledby="qt-h">${qtEnvelope(S.hush.who)}<div class="qt-say"><h2 id="qt-h">A surprise for ${esc(qtWho())}</h2>${
    x
      ? `<p class="qt-due">${icon(x.ico)}<span><b>Tell ${esc(qtWho())} where ${x.by <= today ? 'now' : `by ${esc(qtDay(x.by))}`}</b><small>${esc(x.why)}</small></span></p>`
      : ''
  }<div class="actions"><button type="button" class="btn small${on ? ' light' : ''}" data-action="qt-open" data-id="note">${icon('pencil')} Their note</button><button type="button" class="btn small${on ? '' : ' light'}" data-action="qt-open" data-id="reveal">${icon('gift')} Reveal it</button><button type="button" class="btn text small" data-action="qt-open" data-id="more">${icon('sliders')}<span class="sr-only">Surprise settings</span></button></div></div></section>`;
}

addEventListener('qt-card', qtCard);

// ---------------------------------------------------------------- the sheets
const qtLine = (i, t, s = '') =>
  `<li>${icon(i)}<span><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span></li>`;
const qtField = (id, label, value, hint = '') =>
  `<div class="field"><label for="${id}">${label}</label><input id="${id}" maxlength="30" autocomplete="off" value="${esc(value)}"${hint ? ` placeholder="${hint}"` : ''}></div>`;
const qtSheet = (html, label) =>
  showModal(`<div class="modalcontent chg-sheet qt-sheet">${html}</div>`, label);

function qtStartHtml() {
  const others = plTabOn() && geTrip() ? plGroupSize() > 1 : false;
  return `<h2>Keep it a surprise</h2><form class="qt-form" data-id="start">${qtField('qt-who', 'Who is it for?', S.hush.who || '')}${qtField('qt-from', 'From', S.hush.from || SOCS.profile?.name || '', 'Your name')}<ul class="chg-diff">${qtLine('eyeoff', 'It can be put away', 'Home, calendar and saved places say nothing. Type one of its cities to open it.')}${qtLine('passport', 'They still hear what matters', 'Dates, packing, passport, health.')}${qtLine('gift', 'A reveal, when you choose')}${others ? qtLine('friends', 'The others on this trip still see it', 'Add the person it’s for after the reveal.') : ''}</ul><button class="btn">${icon('check')} Keep it a surprise</button></form>`;
}
function qtNoteHtml() {
  const n = qtNoteOf(),
    who = esc(qtWho()),
    { skip } = S.hush,
    needs = qtNeeds(),
    sw = (k, ico, t, s) =>
      `<label class="qt-sw">${icon(ico)}<span><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span><input type="checkbox" data-qt="${k}"${skip.includes(k) ? '' : ' checked'}></label>`,
    lock = (ico, t, s) =>
      `<div class="qt-sw qt-lock">${icon(ico)}<span><b>${t}</b><small>${s}</small></span><em>Always in</em></div>`;
  if (!S.startDate)
    return `<h2>${who === 'them' ? 'Their' : `${who}’s`} note</h2><p class="chg-sub">${icon('calendar')} Pick the dates first. They need to keep them free.</p><button type="button" class="btn" data-action="chg-open" data-id="move">Pick dates</button>`;
  const place = needs.filter((x) => QT_PLACE.includes(x.k)),
    due = place[0]?.by || '';
  return `<h2>${who === 'them' ? 'Their' : `${who}’s`} note</h2><p class="chg-sub">${icon('eyeoff')} It never says where</p>${
    place.length
      ? `<section class="qt-must"><h3>Can’t stay a secret</h3><ul class="chg-diff">${place.map((x) => qtLine(x.ico, `Tell ${who} where ${x.by <= tlToday() ? 'now' : `by ${esc(qtDay(x.by))}`}`, esc(x.why))).join('')}</ul>${
          due > tlToday()
            ? `<button type="button" class="btn light small" data-action="qt-remind">${icon('clock')} Remind me</button>`
            : ''
        }<label class="qt-sw"><span><b>I’ve told ${who} where</b></span><input type="checkbox" data-qt="told"${S.hush.told.includes('place') ? ' checked' : ''}></label></section>`
      : ''
  }<div class="qt-list">${lock('calendar', esc(tpRange(...n.d)), 'To keep free')}${n.pp ? lock('passport', 'Passport', n.pp === 1 ? 'Check it is valid' : `Valid to ${esc(stDate(n.pp, { day: 'numeric', month: 'short', year: 'numeric' }))} or later`) : ''}${needs
    .filter((x) => !QT_PLACE.includes(x.k))
    .map((x) =>
      lock(
        x.ico,
        QT_SAY[x.k].t(x.m),
        { meds: 'So they can ask you in time', law: 'For their safety' }[x.k] || 'For their health',
      ),
    )
    .join(
      '',
    )}${n.f || skip.includes('fly') ? sw('fly', 'plane', 'You’ll fly') : ''}${sw('clothes', 'shirt', 'Weather and clothes', 'Tap one to leave it out')}</div>${
    skip.includes('clothes')
      ? ''
      : `<div class="qt-chips">${qtBring()
          .map(
            (k) =>
              `<button type="button" class="chip${skip.includes(k) ? '' : ' active'}" data-action="qt-skip" data-id="${k}" aria-pressed="${!skip.includes(k)}">${QT_BRING[k][1]}</button>`,
          )
          .join('')}</div>`
  }<label class="qt-sw">${icon('passport')}<span><b>Another passport than mine</b></span><input type="checkbox" data-qt="pass"${S.hush.pass ? ' checked' : ''}></label><div class="actions"><button type="button" class="btn" data-action="qt-send" data-id="note">${icon('share')} Send the note</button><button type="button" class="btn light" data-action="qt-see">${icon('eye')} See it</button></div>`;
}
function qtRevealHtml() {
  const who = esc(qtWho());
  return `<h2>Reveal it</h2><div class="chg-tiles qt-ways"><button type="button" class="chg-tile" data-action="qt-together">${icon('gift')}<span>Open it together, on this ${hsPhone() ? 'phone' : 'screen'}</span></button><button type="button" class="chg-tile" data-action="qt-send" data-id="open">${icon('share')}<span>Send it to ${who}</span></button></div><button type="button" class="btn light" data-action="qt-known">${icon('check')} ${who === 'them' ? 'They know' : `${who} knows`} already</button>`;
}
const qtMoreHtml = () =>
  `<h2>The surprise</h2><form class="qt-form" data-id="more">${qtField('qt-who', 'For', S.hush.who)}${qtField('qt-from', 'From', S.hush.from)}<button class="btn">${icon('check')} Save</button></form><h3 class="chg-h3">What this app can’t hide</h3><ul class="chg-diff">${qtLine('receipt', 'Booking emails and bank alerts', 'Use an account you don’t share.')}${qtLine('calendar', 'A calendar you share')}${qtLine('clock', 'This browser’s history')}</ul><button type="button" class="btn light" data-action="qt-known">Not a surprise any more</button>`;

function qtOpen(view) {
  const [html, label] = {
    start: [qtStartHtml, 'Keep it a surprise'],
    note: [qtNoteHtml, 'Their note'],
    reveal: [qtRevealHtml, 'Reveal it'],
    more: [qtMoreHtml, 'The surprise'],
  }[S.hush.on ? view : 'start'];
  qtSheet(html(), label);
}
function qtRedraw() {
  const m = $('.modal'),
    y = m?.scrollTop;
  qtOpen('note');
  $('.modal').scrollTop = y;
  qtCard();
}

// ---------------------------------------------------------------- bringing it back
function qtFind() {
  qtSheet(
    `<h2>Put away</h2><form class="qt-form" data-id="find">${qtField('qt-name', 'Type its name to open it', '')}<p class="qt-no" role="status"></p><button class="btn">Open</button></form>`,
    'Put away',
  );
  $('#qt-name').focus();
}
function qtTry(q) {
  const plans = qtAway(),
    said = q.trim(),
    // A slip of the finger is fine, the first few letters are not.
    names = (c) => [c.name, shortName(c), c.local?.name],
    is = (c) =>
      names(c).some((n) => n && plain(n) === plain(said)) ||
      (said.length >= Math.max(4, shortName(c).length - 1) &&
        forgive([c], said, 'qt', names, () => []).length > 0),
    found = plans.find((p) => p.trip.some((id) => is(C[id])));
  // No hint of how close it was, nor of what it wanted.
  if (!found) {
    $('.qt-no').textContent = 'Nothing by that name.';
    return;
  }
  closeModal();
  qtTake(found);
  tripTab = 'plan';
  if (location.hash === '#/trip') route();
  else location.hash = '#/trip';
}

// ---------------------------------------------------------------- sending
function qtAskSend(b) {
  qtSheet(
    `<h2>This gives it away</h2><p>It names the trip. ${S.hush.who ? `Not for ${esc(S.hush.who)} yet.` : ''}</p><div class="actions"><button type="button" class="btn light" data-action="qt-anyway">Go on, it’s for someone else</button><button type="button" class="btn" data-action="close-modal">Not now</button></div>`,
    'This gives it away',
  );
  $('[data-action="qt-anyway"]').onclick = () => {
    qtMaySend = true;
    closeModal();
    if (b.isConnected) b.click();
  };
}
const qtOpenPack = async () =>
  '#/open/' + (await packShare({ ...tripPayload(), to: S.hush.who, by: S.hush.from }));
async function qtGive({ title, text, url }) {
  if (navigator.share)
    try {
      await navigator.share({ title, text, url });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  const all = [text, url].filter(Boolean).join(' ');
  try {
    await navigator.clipboard.writeText(all);
    toast('Copied. Paste it into a message.');
    return true;
  } catch {
    qtSheet(
      `<h2>Copy this</h2><div class="share-line"><input id="share-url" readonly value="${esc(all)}" aria-label="Message"></div>`,
      'Copy this',
    );
    $('#share-url').select();
    return false;
  }
}
async function qtSend(id) {
  const note = id === 'note',
    hash = note ? '#/note/' + (await packShare(qtNoteOf())) : await qtOpenPack(),
    ok = await qtGive({
      title: note ? 'Keep these days free' : 'For you to open',
      text: note
        ? 'Keep these days free. The rest is a surprise.'
        : 'This is for you. Open it when you have a moment.',
      url: linkTo(id, hash),
    });
  if (!ok) return;
  if (note) {
    // The note says what needs the place; the place itself is still to be told.
    closeModal();
    return;
  }
  qtSheet(
    `<h2>On its way</h2><p>Once ${esc(qtWho())} ${S.hush.who ? 'has' : 'have'} opened it, plan the rest together.</p><div class="actions"><button type="button" class="btn" data-action="qt-known">${icon('check')} Opened</button><button type="button" class="btn light" data-action="close-modal">Not yet</button></div>`,
    'On its way',
  );
}
// No secret any more: an ordinary trip, for two.
function qtKnown() {
  const was = S.hush,
    who = was.who;
  S.hush = { on: false };
  const n = S.people;
  S.people = Math.max(2, S.people);
  persist();
  closeModal();
  tripTab = 'share';
  if (location.hash === '#/trip') route();
  else location.hash = '#/trip';
  toast(`Now it’s ${who ? `${who}’s` : 'their'} trip too. Share the plan here.`, {
    label: 'Undo',
    run() {
      S.hush = was;
      S.people = n;
      tripTab = 'plan';
      persist();
      route();
    },
  });
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-action^="qt-"]');
  if (!b || !tapDone) return;
  const { action, id } = b.dataset;
  if (action === 'qt-open') qtOpen(id);
  else if (action === 'qt-find') qtFind();
  else if (action === 'qt-known') qtKnown();
  else if (action === 'qt-send') qtSend(id);
  else if (action === 'qt-see') {
    const h = '#/note/' + (await packShare(qtNoteOf()));
    closeModal();
    location.hash = h;
  } else if (action === 'qt-together') {
    const h = await qtOpenPack();
    closeModal();
    location.hash = h;
  } else if (action === 'qt-remind') {
    // In your own calendar, with nothing in it that says what or for whom.
    qtDays('open-tandem-roads.ics', 'Open Tandem Roads', qtFirst()?.by || S.startDate);
  } else if (action === 'qt-skip') {
    const { skip } = S.hush;
    qtHush({ skip: skip.includes(id) ? skip.filter((k) => k !== id) : [...skip, id] });
    qtRedraw();
    $(`[data-action="qt-skip"][data-id="${id}"]`)?.focus({ preventScroll: true });
  }
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset?.qt;
  if (!k) return;
  const on = e.target.checked;
  if (k === 'pass') qtHush({ pass: on ? 'other' : '' });
  else if (k === 'told') qtHush({ told: on ? ['place'] : [] });
  else if (QT_CAN.includes(k))
    qtHush({ skip: on ? S.hush.skip.filter((x) => x !== k) : [...S.hush.skip, k] });
  qtRedraw();
  $(`[data-qt="${k}"]`)?.focus({ preventScroll: true });
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest?.('.qt-form');
  if (!f) return;
  e.preventDefault();
  if (f.dataset.id === 'find') return qtTry($('#qt-name').value);
  const first = !S.hush.on;
  S.hush = cleanHush({ ...S.hush, on: true, who: $('#qt-who').value, from: $('#qt-from').value });
  if (first) S.people = Math.max(2, S.people);
  persist();
  closeModal();
  tripTab = 'plan';
  if (location.hash === '#/trip') route();
  else location.hash = '#/trip';
  window.scrollTo({ top: 0, behavior: 'instant' });
  toast(first ? 'A surprise now. “Put away” hides it from every page.' : 'Saved.');
});

// Brings one back. The plan that was open waits, and is remembered.
function qtTake(p) {
  const open = S.trip.length ? new Set(S.aside.map((x) => x.id)) : null;
  if (!asTake(p.id)) return;
  const kept = S.hush.kept || {};
  S.saved = [...new Set([...S.saved, ...(kept.saved || [])])];
  S.shops = [...new Set([...S.shops, ...(kept.shops || [])])];
  S.hush = {
    ...S.hush,
    kept: { saved: [], shops: [] },
    was: (open && S.aside.find((x) => !open.has(x.id))?.id) || '',
  };
  persist();
}
