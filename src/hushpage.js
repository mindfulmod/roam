// What the person a trip is a surprise for sees (src/hushsheet.js makes both links):
//   #/note/<code>  their note: the days to keep free, what to wear, the passport, and what they must
//                  know for their health or papers. Never where. They can always ask, or say no.
//   #/open/<code>  the envelope. It opens on one tap: the trip's own poster comes out, then its name.
//                  After that it is a shared trip like any other, theirs to take or leave.
// A link can come from anyone, so what is in it is checked and every word shown is escaped; the note
// has room for two names and numbers only. Part of the last script (TAP_FILES).

// Packing words that name no place: [icon, words].
const QT_BRING = {
  hot: ['shirt', 'Light clothes'],
  sticky: ['drop', 'Quick-dry tops'],
  sunhat: ['sun', 'Sun hat'],
  sunscreen: ['sun', 'Sunscreen'],
  evening: ['shirt', 'Light jacket'],
  layers: ['shirt', 'Layers'],
  jumper: ['shirt', 'Warm jumper'],
  coat: ['shirt', 'Warm coat'],
  woolly: ['snow', 'Hat and gloves'],
  thermals: ['shirt', 'Thermal layer'],
  umbrella: ['umbrella', 'Umbrella'],
  rainjacket: ['umbrella', 'Rain jacket'],
  dryshoes: ['walk', 'Shoes that dry fast'],
  grip: ['walk', 'Shoes with grip'],
  cover: ['shirt', 'Something to cover shoulders and knees'],
  scarf: ['shirt', 'A scarf'],
  trail: ['walk', 'Comfy walking shoes'],
  swim: ['wave', 'Swimwear'],
};
// What they must know, said without the place. `s` gets the name to ask and the day.
const QT_SAY = {
  advice: {
    ico: 'info',
    t: () => 'There is an official travel warning',
    s: (by) => `Ask ${by} where, before you say yes.`,
  },
  law: {
    ico: 'shield',
    t: () => 'Laws there are hard on LGBTQ+ people',
    s: (by) => `If that matters to you, ask ${by} where, before you say yes.`,
  },
  visa: {
    ico: 'sign',
    t: () => 'You need a visa or travel permit',
    s: (by, d) => `It is in your own name. Ask ${by} where to get it${d ? ` by ${d}` : ''}.`,
  },
  clinic: {
    ico: 'needle',
    t: () => 'See a travel clinic',
    s: (by, d) => `${d ? `By ${d}. ` : ''}They have to know where: ask ${by}.`,
  },
  meds: {
    ico: 'pill',
    t: () => 'Some medicines aren’t allowed everywhere',
    s: (by, d) => `Take any? Ask ${by}${d ? ` by ${d}` : ''}, or say which.`,
  },
  high: {
    ico: 'peak',
    t: (m) => `Part of it is high up${m ? `, about ${num(m)}\u00a0m` : ''}`,
    s: () => 'Heart or lungs, or pregnant? Ask your doctor first.',
  },
};

// The envelope: our own ticket paper with a road for a ribbon, sealed with a milestone.
function qtEnvelope(to = '', cls = '') {
  const first = [...to.trim()][0]?.toUpperCase() || '';
  return `<span class="qt-env ${cls}" aria-hidden="true"><svg class="qt-back" viewBox="0 0 300 200" preserveAspectRatio="none"><path d="M6 8H294V194H6Z"/></svg><i class="qt-in"></i><svg class="qt-front" viewBox="0 0 300 200"><path class="p1" d="M6 8 150 116 294 8V194H6Z"/><path class="ln" d="M6 194 118 92M294 194 182 92"/><path class="rd" d="M6 166H294"/><path class="rl" d="M6 166H294"/></svg><svg class="qt-flap" viewBox="0 0 300 200"><path class="p2" d="M6 8H294L161 121Q150 130 139 121Z"/><path class="ln" d="M20 8 141 111Q150 118 159 111L280 8"/></svg><svg class="qt-seal" viewBox="0 0 60 60"><path d="M10 56V29a20 20 0 0 1 40 0V56Z"/><path class="in" d="M15 51V29a15 15 0 0 1 30 0V51Z"/>${
    first
      ? `<text x="30" y="41" text-anchor="middle">${esc(first)}</text>`
      : '<path class="in" d="M30 24V42M21 33H39"/>'
  }</svg></span>`;
}

// ---------------------------------------------------------------- their note
let qtNoted = null; // the note on the page
function qtNoteClean(x) {
  if (!x || x.v !== 1) throw Error('Not a note');
  const name = (t) => (typeof t === 'string' ? t.trim().slice(0, 30) : ''),
    n = (v, a, b) => (Number.isFinite(v) && v >= a && v <= b ? Math.round(v) : null),
    list = (l) => (Array.isArray(l) ? l : []),
    d = list(x.d).filter(validDate),
    w = list(x.w).map((v) => n(v, -60, 60));
  return {
    to: name(x.to),
    by: name(x.by),
    d: d.length === 2 && d[0] <= d[1] ? d : null,
    w: w.length === 2 && !w.includes(null) ? w : null,
    p: [...new Set(list(x.p))].filter((k) => Object.hasOwn(QT_BRING, k)),
    f: x.f === 1,
    pp: x.pp === 1 ? 1 : validDate(x.pp) ? x.pp : null,
    q: x.q === 1,
    n: list(x.n)
      .filter((r) => Array.isArray(r) && Object.hasOwn(QT_SAY, r[0]))
      .slice(0, 8)
      .map(([k, by, m]) => ({ k, by: validDate(by) ? by : '', m: n(m, 1000, 9000) })),
  };
}
const qtLost = () =>
  `<div class="wrap">${stillBox('lost', 'This link doesn’t open.', 'Part of it was cut off. Ask for it again.', `<a href="#/" class="btn">Start exploring ${icon('arrow')}</a>`)}${footer()}</div>`;
async function renderNote(code) {
  headerActive('');
  const at = location.hash;
  try {
    qtNoted = qtNoteClean(await unpackShare(code));
  } catch {
    if (location.hash === at) $('#app').innerHTML = qtLost();
    return;
  }
  if (location.hash !== at) return;
  const x = qtNoted,
    by = esc(x.by || 'them'),
    line = (ico, b, s = '') =>
      `<li>${icon(ico)}<span><b>${b}</b>${s ? `<small>${s}</small>` : ''}</span></li>`,
    needs = x.n.map((r) => {
      const say = QT_SAY[r.k];
      return line(
        say.ico,
        esc(say.t(r.m)),
        say.s(by, r.by && r.by > tlToday() ? esc(qtDay(r.by)) : ''),
      );
    });
  const papers = [
    x.pp &&
      line(
        'passport',
        x.pp === 1
          ? 'Your passport'
          : `Passport valid to ${esc(stDate(x.pp, { day: 'numeric', month: 'long', year: 'numeric' }))} or later`,
        x.pp === 1 ? 'Check that it is valid.' : 'Look today: a new one can take weeks.',
      ),
    x.q && line('sign', 'Your passport may need a visa', `Tell ${by} which passport you have.`),
    ...needs,
  ].filter(Boolean);
  $('#app').innerHTML =
    `<div class="wrap qt-page"><header class="qt-top">${qtEnvelope(x.to)}<div><span class="eyebrow">${x.to ? `For ${esc(x.to)}` : 'For you'}${x.by ? `, from ${by}` : ''}</span><h1>${x.d ? `Keep ${esc(tpRange(...x.d))} free` : 'Something is coming'}</h1><p>Where is a surprise.</p>${x.d ? `<button type="button" class="btn light small" data-action="qt-ics">${icon('calendar')} Add to my calendar</button>` : ''}</div></header>${
      papers.length
        ? `<section class="qt-box qt-first"><h2>Before you go</h2><ul class="chg-diff">${papers.join('')}</ul></section>`
        : ''
    }${
      x.w || x.p.length || x.f
        ? `<section class="qt-box"><h2>Pack for</h2>${x.w || x.f ? `<ul class="qt-wx">${x.w ? `<li>${icon('thermo')}<b>${x.w[1]}°</b><small>by day</small></li><li>${icon('moon')}<b>${x.w[0]}°</b><small>at night</small></li>` : ''}${x.f ? `<li>${icon('plane')}<span>By plane</span></li>` : ''}</ul>` : ''}${x.p.length ? `<ul class="qt-bring">${x.p.map((k) => `<li>${icon(QT_BRING[k][0])}<span>${QT_BRING[k][1]}</span></li>`).join('')}</ul>` : ''}</section>`
        : ''
    }<section class="qt-box qt-ask"><h2>You can always ask where</h2><p>Health, medicines, work, or you’d just rather know. You don’t have to say why.</p><div class="qt-replies"><button type="button" class="btn" data-action="qt-reply" data-id="yes">${icon('check')} Count me in</button><button type="button" class="btn light" data-action="qt-reply" data-id="where">Tell me where</button><button type="button" class="btn light" data-action="qt-reply" data-id="days">Not those days</button></div></section>${footer()}</div>`;
}
const QT_REPLY = {
  yes: () => `I’m in${qtNoted.d ? `. ${tpRange(...qtNoted.d)} is free` : ''}!`,
  where: () => 'Before I say yes, I’d like to know where we’re going.',
  days: () =>
    `${qtNoted.d ? tpRange(...qtNoted.d) : 'Those days'} doesn’t work for me. Can we move it?`,
};
// One all-day entry for the phone's calendar, with nothing in it but `said`.
async function qtDays(name, said, a, b = a) {
  const day = (iso) => iso.replaceAll('-', ''),
    text =
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Tandem Roads//Note//EN',
        'BEGIN:VEVENT',
        `UID:${name.split('.')[0]}-${day(a)}-${day(b)}@tandemroads.com`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
        `DTSTART;VALUE=DATE:${day(a)}`,
        `DTEND;VALUE=DATE:${day(tpShift(b, 1))}`,
        `SUMMARY:${said}`,
        ...(a === b
          ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${said}`, 'TRIGGER:PT10H', 'END:VALARM']
          : []),
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n') + '\r\n',
    file = new File([text], name, { type: 'text/calendar' });
  // An iPhone's home screen app shows no downloads (caHand in src/calalert.js does the same).
  if (navigator.standalone && navigator.canShare?.({ files: [file] }))
    return navigator.share({ files: [file] }).catch(() => {});
  download(name, text, 'text/calendar');
}

// ---------------------------------------------------------------- the envelope
let qtOpenedCode = ''; // opened in this visit: coming back to it does not seal it again
async function renderOpen(code) {
  headerActive('');
  const at = location.hash;
  let x, st;
  try {
    x = await unpackShare(code);
    st = cleanShared(x);
    await loadCities(st.trip);
  } catch {
    if (location.hash === at) $('#app').innerHTML = qtLost();
    return;
  }
  if (location.hash !== at) return;
  sharedTrip = st;
  const name = (t) => (typeof t === 'string' ? t.trim().slice(0, 30) : ''),
    to = name(x.to),
    by = name(x.by),
    names = st.trip.map((id) => shortName(C[id])),
    d = st.startDate,
    end = d && tpShift(d, tripLength(st) - 1),
    left = d ? tpDays(tlToday(), d) : 0,
    local = st.trip.length === 1 ? localName(C[st.trip[0]]) : '',
    // The phone it was made on, still holding the secret: after this it can be theirs too.
    mine = S.hush.on && S.trip.join() === st.trip.join(),
    open = qtOpenedCode === code;
  $('#app').innerHTML =
    `<div class="wrap qt-reveal${open ? ' is-open' : ''}"><div class="qt-stage"><div class="qt-poster">${poTag(poSpec({ key: 'open', cities: poPlanCities(st.trip, st.days), from: d, more: Math.max(2, st.people) }), 'tall', photoTag(st.trip[0], '', false), false)}</div>${qtEnvelope(to, 'big')}</div><div class="qt-shut"${open ? ' hidden' : ''}><h1>${to ? `For ${esc(to)}` : 'For you'}</h1>${by ? `<p>From ${esc(by)}</p>` : ''}<button type="button" class="btn qt-go" data-action="qt-unseal">${icon('gift')} Open it</button></div><div class="qt-told" aria-live="polite"${open ? '' : ' hidden'}><span class="eyebrow">You’re going to</span><h1>${esc(listNames(names))}</h1>${local}<p class="qt-when">${[d ? esc(tpRange(d, end)) : `${tripLength(st)} days`, left > 0 ? `${left} day${left > 1 ? 's' : ''} to go` : left === 0 && d ? 'Today' : ''].filter(Boolean).join(' · ')}</p><div class="actions">${
      mine
        ? `<button type="button" class="btn" data-action="qt-known">${icon('friends')} Plan the rest together</button>`
        : `<button type="button" class="btn" data-action="shared-take">${icon('plus')} Put it on my phone</button>`
    }<a class="btn light" href="#/t/${esc(code)}">${icon('route')} See the days</a></div>${mine ? '' : `<p class="qt-fine">Yours to change, or to say no to. ${icon('passport')} Ready to go lists what you need for it.</p>`}</div></div>`;
  $('.qt-go')?.addEventListener('click', () => qtUnseal(code), { once: true });
}
function qtUnseal(code) {
  qtOpenedCode = code;
  const page = $('.qt-reveal'),
    told = $('.qt-told');
  page.classList.add('is-open');
  $('.qt-shut').hidden = true;
  // The name comes once the picture is out; at once for those who keep movement off.
  setTimeout(
    () => {
      if (!told.isConnected) return;
      told.hidden = false;
      const h = told.querySelector('h1');
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    },
    mvCalm() ? 0 : 1500,
  );
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-action="qt-reply"], [data-action="qt-ics"]');
  if (!b || !qtNoted) return;
  if (b.dataset.action === 'qt-ics') qtDays('keep-free.ics', 'Keep free', ...qtNoted.d);
  else qtGive({ title: 'Our trip', text: QT_REPLY[b.dataset.id]() });
});
