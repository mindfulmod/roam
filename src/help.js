// If something goes wrong: what to do when you feel unwell, lose a passport, a phone or a card,
// or a deal feels off. Getting sick and losing things are travellers' top worries in recent
// surveys (Global Rescue 2026: illness 31%, lost passport/cards 12%; InsureandGo AU: sick 22%,
// losing belongings or passport 20%; Exoticca CA, ages 25-34: scammed or overcharged 22%).
// Calm and short: the local emergency numbers first, then four folds, each a few steps.
// A card on the Practical tab, and a sheet from Today on the trip ("Something wrong?").

// The traveller's own country's 24/7 line abroad, from each government's page (Dec 2026):
// travel.gc.ca/assistance/emergency-assistance, gov.uk FCDO consular assistance,
// smartraveller.gov.au/help. Others get a map search for their embassy.
// Added Dec 2026: US (usa.gov Bureau of Consular Affairs, "for emergencies abroad"), New Zealand
// (safetravel.govt.nz/contact) and Ireland (ireland.ie DFA, urgent and out of hours).
const HELP_HOME = {
  Canada: ['+1 613 996 8885', 'Canada’s 24/7 line'],
  'United Kingdom': ['+44 20 7008 5000', 'UK’s 24/7 line'],
  Australia: ['+61 2 6261 3305', 'Australia’s 24/7 line'],
  'United States': ['+1 202 501 4444', 'the US line for emergencies abroad'],
  'New Zealand': ['+64 99 20 20 20', 'New Zealand’s line'],
  Ireland: ['+353 1 408 2000', 'Ireland’s line'],
};

// Show how you feel: eight cards to hand to someone, big local words with the English small.
// Words in data/phrases.json langs[code].h (29 languages, Claude's own translations, Dec 2026);
// a language without them shows the English big with a translate link.
const HP_FEEL = [
  ['hurt', 'It hurts here', 'pin'],
  ['fever', 'I have a fever', 'thermo'],
  ['stomach', 'Stomach pain and diarrhoea', 'tummy'],
  ['breath', 'I can’t breathe well', 'lungs'],
  ['allergy', 'I’m having an allergic reaction', 'rash'],
  ['ambulance', 'Please call an ambulance', 'ambulance'],
  ['english', 'Does anyone speak English?', 'chat'],
  ['insured', 'I have travel insurance', 'shield'],
  // Shown from the steps for a bad allergic reaction only.
  ['severe', 'Severe allergic reaction. Please call an ambulance.', 'rash'],
];
const HP_INS = 'tr-insurer';

function hpLang(c) {
  return (c.say || []).find((x) => x.h) || null;
}

function hpFeelHtml(c) {
  if (!c.say?.length) return '';
  return `<div class="hp-feel" role="group" aria-label="Show how you feel">${HP_FEEL.filter(
    ([k]) => k !== 'severe',
  )
    .map(
      ([k, en, ico]) =>
        `<button type="button" class="hp-tile" data-action="hp-feel" data-id="${c.id}" data-key="${k}" aria-label="${esc(en)}: show it big">${icon(ico)}<span>${esc(en)}</span></button>`,
    )
    .join('')}</div>`;
}

// One feeling, as large as the screen allows.
function hpShow(cid, k) {
  const c = C[cid],
    f = HP_FEEL.find((x) => x[0] === k);
  if (!c || !f) return;
  const l = hpLang(c),
    local = l?.h?.[k],
    other = !local && c.say?.[0],
    tl = other ? (other.code === 'yue' ? 'zh-TW' : other.code.split('-')[0]) : '',
    tr = other
      ? `<p class="hp-tr">${external(`https://translate.google.com/?sl=en&tl=${encodeURIComponent(tl)}&text=${encodeURIComponent(f[1])}&op=translate`, `${icon('globe')}In ${esc(other.name)} ↗`, 'btn light small')}</p>`
      : '',
    fromSheet = Boolean($('.help-sheet') || $('.hp-big')),
    back = fromSheet
      ? `<button class="btn light" data-action="help" data-id="${cid}">${icon('left')} Back</button>`
      : `<button class="btn light" data-action="close-modal">${icon('left')} Back</button>`,
    html = `<div class="say-sheet say-big hp-big"><span class="hp-big-ico" aria-hidden="true">${icon(f[2])}</span>${
      local
        ? `<b class="say-huge" lang="${esc(l.voice)}" dir="auto">${esc(local)}</b><span class="say-en">${esc(f[1])}</span><small class="fd-fine">${FD_RAW}</small>`
        : `<b class="say-huge">${esc(f[1])}</b>`
    }${k === 'insured' ? hpInsBig() : ''}${tr}${back}</div>`;
  const at = $('.say-sheet') || $('.help-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, f[1]);
  sayFit();
}

// The traveller's insurer: name, 24/7 phone and policy number, kept on this phone only, so it is
// there with no signal. Insurers find a clinic and can pay it, so calling early saves stress.
function hpIns() {
  try {
    const x = JSON.parse(localStorage.getItem(HP_INS) || 'null');
    return x && x.phone ? x : null;
  } catch {
    return null;
  }
}
const hpTel = (n) => String(n).replace(/[^\d+]/g, '');
function hpInsBig() {
  const x = hpIns();
  return x?.policy
    ? `<span class="hp-policy">${esc(x.name || 'Policy')} · <b>${esc(x.policy)}</b></span>`
    : '';
}
// A call button for the top row of numbers.
function hpInsCall() {
  const x = hpIns();
  return x
    ? `<a class="rd-call hp-call" href="tel:${esc(hpTel(x.phone))}">${icon('shield')}<b>Insurer</b><small>${esc(x.name || x.phone)}</small></a>`
    : '';
}
function hpInsHtml(cid) {
  const x = hpIns();
  return x
    ? `<div class="hp-ins">${icon('shield')}<span><b>${esc(x.name || 'Your insurer')}</b>${x.policy ? `<small>Policy ${esc(x.policy)}</small>` : ''}</span><a class="btn small" href="tel:${esc(hpTel(x.phone))}">${icon('phone')} Call</a><button type="button" class="iconbtn" data-action="hp-ins" data-id="${cid}" aria-label="Change insurer">${icon('pencil')}</button></div>`
    : `<button type="button" class="btn light small hp-ins-add" data-action="hp-ins" data-id="${cid}">${icon('shield')} Save your insurer’s number</button>`;
}
// For the Ready to go row: the same, small.
function hpInsRow() {
  return `<div class="hp-ins-row">${hpInsHtml('')}</div>`;
}
function hpInsForm(cid) {
  const x = hpIns() || {},
    back = $('.help-sheet') && cid ? 'help' : '';
  const html = `<div class="help-sheet hp-form"><h2>Your insurer</h2><p class="help-calm">For when you need a doctor. Kept on this phone only.</p><label>Name<input id="hp-name" autocomplete="off" maxlength="40" value="${esc(x.name || '')}" placeholder="e.g. Blue Cross"></label><label>24/7 phone<input id="hp-phone" type="tel" inputmode="tel" maxlength="24" value="${esc(x.phone || '')}" placeholder="On your policy card"></label><label>Policy number<input id="hp-policy" autocomplete="off" maxlength="40" value="${esc(x.policy || '')}"></label><div class="fd-actions"><button class="btn" data-action="hp-ins-save" data-id="${esc(cid)}" data-key="${back}">${icon('check')} Save</button>${x.phone ? `<button class="btn light" data-action="hp-ins-clear" data-id="${esc(cid)}" data-key="${back}">${icon('trash')} Remove</button>` : ''}</div></div>`;
  const at = $('.help-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, 'Your insurer');
}
function hpInsSave(cid, back, clear) {
  const v = (id) => ($(`#${id}`)?.value || '').trim().slice(0, 40);
  const x = clear ? null : { name: v('hp-name'), phone: v('hp-phone'), policy: v('hp-policy') };
  if (x && hpTel(x.phone).replace('+', '').length < 5) {
    $('#hp-phone')?.focus();
    toast('Add the phone number from your policy');
    return;
  }
  lvSet(HP_INS, x ? JSON.stringify(x) : '');
  // Saving a number means the insurance is sorted: tick it in Ready to go.
  if (x && !S.checklist.includes('rd-insurance')) {
    S.checklist = [...S.checklist, 'rd-insurance'];
    persist();
  }
  if (back === 'help' && cid) return helpOpen(cid);
  closeModal();
  if ($('.rd-ready')) route();
  else hpRedraw();
  toast(x ? 'Saved on this phone' : 'Removed');
}
// Draw the Practical tab's card again, in place.
function hpRedraw() {
  const card = $('#city-help'),
    c = card && C[card.dataset.city];
  if (c) card.outerHTML = helpCard(c);
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="hp-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  if (a === 'hp-feel') hpShow(id, b.dataset.key);
  else if (a === 'hp-ins') hpInsForm(id);
  else if (a === 'hp-ins-save') hpInsSave(id, b.dataset.key);
  else if (a === 'hp-ins-clear') hpInsSave(id, b.dataset.key, true);
});

function helpMaps(c, what) {
  return `https://www.google.com/maps/search/${encodeURIComponent(what)}/@${c.lat},${c.lon},14z`;
}

// The local words for "pharmacy" and "I need a doctor", as cards to show someone.
function helpWords(c) {
  const l = (c.say || []).find((x) => x.p?.pharmacy);
  if (!l) return '';
  return `<div class="help-words">${SAY_HELP.filter(([k]) => l.p[k])
    .map(
      ([k, en]) =>
        `<button type="button" class="help-word" data-action="say-show" data-id="${c.id}" data-key="${esc(l.code)}:${k}" aria-label="${esc(en)} in ${esc(l.name)}: show it big"><small>${esc(en)}</small><b lang="${esc(l.voice)}" dir="auto">${esc(l.p[k][0])}</b></button>`,
    )
    .join('')}</div>`;
}

function helpFold(key, ico, title, body, open) {
  return `<details class="help-fold" id="help-${key}"${open ? ' open' : ''}><summary>${icon(ico)}<span>${esc(title)}</span>${icon('down')}</summary><div class="help-body">${body}</div></details>`;
}

// The ambulance's own number in "110 police · 119 ambulance, fire", else the first number given.
function hpAmbulance(text) {
  const t = String(text || '');
  return (
    (t.match(/(\d{2,5})(?: or \d+)? [^·;()\d]*ambulance(?! in )/i) ||
      t.match(/(\d{2,5})/) ||
      [])[1] || ''
  );
}
// A severe allergic reaction, in the order that saves lives: adrenaline before anything else, then
// the ambulance, lying down, a second pen from 5 minutes, hospital even if it passes. From Food
// Allergy Canada, "Dealing with emergencies" (read Dec 2026). For anyone: many first reactions
// happen to people who never had one.
function hpAllergy(c) {
  const n = hpAmbulance(c.countryGuide?.emergency),
    show = (c.say || []).some((l) => l.h?.severe) ? 'severe' : 'ambulance';
  return `<p class="hp-signs">Hard to breathe, swollen face or tongue, faint, or being sick over and over</p><ol class="help-steps hp-steps"><li><b>Adrenaline pen now.</b> Outer thigh. If unsure, still use it.</li><li><b>Call an ambulance.</b> ${n ? `<a class="help-tel" href="tel:${n}">${n}</a>` : ''}</li><li><b>Lie down, legs up.</b> Sit if it’s hard to breathe. Don’t stand or walk.</li><li><b>No better in 5 minutes?</b> Second pen.</li><li><b>Go to hospital,</b> even if it passes.</li></ol>${c.say?.length ? `<div class="help-links"><button type="button" class="btn small" data-action="hp-feel" data-id="${c.id}" data-key="${show}">${icon('chat')} Show someone</button></div>` : ''}<p class="help-tip">${icon('info')}<span>${external('https://foodallergycanada.ca/food-allergy-basics/preventing-and-treating-allergic-reactions/treating-reactions/dealing-with-emergencies', 'Food Allergy Canada ↗')}</span></p>`;
}

// onBoard: on the Practical tab, where the quick guide and After dark already say the
// watch-your-bag words and the tricks, so this fold points to them instead of saying them again.
// Missed a train, bus or flight (Next up asks for the next one's time too, src/nextup.js).
const hpMissed = () =>
  `<ol class="help-steps"><li>Go to the desk or app of who sold the ticket. They can put you on the next one.</li><li>If they caused it, ask for food or a bed. Keep every receipt.</li><li>Your insurer may pay what’s left.</li></ol>`;
function helpBody(c, onBoard = false) {
  const k = c.countryGuide || {},
    g = c.guide || {},
    home = typeof budgetOrigin === 'function' ? budgetOrigin()?.country : '',
    abroad = !home || home !== c.country,
    line = HELP_HOME[home],
    calls = typeof rdCalls === 'function' ? rdCalls(k.emergency) : '',
    w = g.watch || k.watch,
    // A bare "Low." means nothing on its own here: say what is low.
    watch =
      w?.[1] && w[1].length < 16 && typeof QG_SHORT !== 'undefined'
        ? `${QG_SHORT.watch[w[0]] || w[1]}.`
        : w?.[1];
  // With no signal the map links cannot open: point to the words and the stay instead.
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const sick = `${onBoard || typeof phMini !== 'function' ? '' : phMini(c)}${helpWords(c)}${hpFeelHtml(c)}${
    online
      ? `<div class="help-links">${external(helpMaps(c, 'pharmacy'), `${icon('pin')}Pharmacies nearby`, 'btn light small')}${external(helpMaps(c, 'hospital'), `${icon('health')}Hospitals`, 'btn light small')}</div>`
      : `<p class="help-tip hp-nosignal">${icon('kept')}No signal: show a card above, or ask at your stay.</p>`
  }${typeof isCareChip === 'function' ? isCareChip(c) : ''}${hpInsHtml(c.id)}<p class="help-tip">${icon('phone')}Call your insurer early: they find a clinic and can pay it.</p><p class="help-tip">${icon('receipt')}Before you fly home, get the doctor’s report. Keep every receipt.</p>`;
  const passport = `<ol class="help-steps"><li>Tell the police and keep the report.</li><li>${
    line
      ? `Call ${esc(line[1])}: <a class="help-tel" href="tel:${line[0].replace(/\s/g, '')}">${esc(line[0])}</a>`
      : `Contact your embassy: ${external(helpMaps(c, home ? `${home} embassy` : 'embassy'), 'find it on the map')}`
  }</li><li>A photo of your passport on your phone makes it quicker.</li></ol>`;
  const lost = `<ol class="help-steps"><li>Lock your card in your bank app, or call the number on its back.</li><li>Find your phone from any browser: ${external('https://www.icloud.com/find', 'iPhone')} · ${external('https://www.google.com/android/find', 'Android')}</li><li>A police report helps with insurance.</li></ol>`;
  // The city's known tricks (src/safe.js), each one line.
  const tricks = (c.safe?.tricks || [])
    .map(
      ([ico, name, tell]) => `<li>${icon(ico)}<span><b>${esc(name)}</b> ${esc(tell)}</span></li>`,
    )
    .join('');
  const short = w && typeof QG_SHORT !== 'undefined' ? QG_SHORT.watch[w[0]] : '',
    board = onBoard && c.safe;
  const scam = `${board ? (short ? `<p class="help-watch">${esc(short)}.</p>` : '') : watch ? `<p class="help-watch">${esc(watch)}</p>` : ''}${board ? (tricks ? `<div class="help-links"><button type="button" class="btn light small" data-action="qg-jump" data-id="${c.id}" data-key="safe">${icon('eye')} Tricks to know (${c.safe.tricks.length})</button></div>` : '') : tricks ? `<ul class="sf-list">${tricks}</ul>` : ''}<p class="help-tip">${icon('coin')}Ask the price first. It’s fine to smile and walk away.</p>`;
  // Missed a train, bus or flight: the people who sold it rebook first; receipts help later.
  const missed = `${hpMissed()}<div class="help-links"><button type="button" class="btn light small" data-action="sf-share" data-id="${c.id}">${icon('share')} Let someone know</button></div>`;
  // Flight late or bag lost: the rules for a flight home from here, and a bag that flew in (src/delay.js).
  const late = `<div class="help-links"><button type="button" class="btn light small" data-action="dl-open" data-tab="flight" data-from="${c.id}" data-to="">${icon('clock')} Flight late</button><button type="button" class="btn light small" data-action="dl-open" data-tab="bag" data-from="" data-to="${c.id}">${icon('bag')} Bag late or lost</button></div>`;
  const ins = hpInsCall();
  return `${calls || ins ? `<div class="rd-calls help-calls" aria-label="Emergency numbers in ${esc(c.country)}">${calls}${ins}</div>` : ''}${helpFold('allergy', 'rash', 'Bad allergic reaction', hpAllergy(c), !onBoard && fdTable().allergic.length > 0)}${helpFold('sick', 'health', 'Feeling unwell', sick)}${abroad ? helpFold('passport', 'book', 'Lost passport', passport) : ''}${helpFold('lost', 'card', 'Lost phone or card', lost)}${helpFold('missed', 'train', 'Missed a train or flight', missed)}${btHas(c) ? helpFold('boat', 'ship', 'Boat not sailing', btStuck()) : ''}${helpFold('late', 'plane', 'Flight late, bag lost', `<p class="help-tip">${icon('shield')}You may be owed food, a hotel or money.</p>${late}`)}${helpFold('scam', 'shield', 'Something feels off', scam)}`;
}

// The card on the Practical tab.
function helpCard(c) {
  if (!c.countryGuide && !c.guide) return '';
  return `<section class="helpcard" id="city-help" data-city="${c.id}" aria-labelledby="help-h-${c.id}"><header class="mn-head"><span class="mn-coin" aria-hidden="true">${icon('shield')}</span><div><h3 id="help-h-${c.id}">If something goes wrong</h3><p class="mn-cur">One step at a time</p></div></header>${helpBody(c, true)}</section>`;
}

// The sheet, from Today on the trip.
function helpOpen(cid) {
  const c = C[cid];
  if (!c) return;
  const html = `<div class="help-sheet"><h2>If something goes wrong</h2><p class="help-calm">One step at a time.</p>${helpBody(c)}</div>`;
  if ($('.say-sheet')) $('.say-sheet').outerHTML = html;
  else showModal(html, 'If something goes wrong');
}

// Signal comes and goes on a trip: swap the map links and the no-signal hint as it does.
window.addEventListener('online', hpRedraw);
window.addEventListener('offline', hpRedraw);
// Flight late, bag lost (src/delay.js), Read the menu (src/menu.js), what goes on paper (src/paper.js)
// and the calendar sheet (src/calsheet.js) come with the last script. A tap before that waits for it.
document.addEventListener('click', (e) => {
  const b =
    !ownDone &&
    e.target.closest?.(
      '[data-action="dl-open"], [data-action="pb-paper"], [data-action="print"], [data-action="menu"], [data-action="ca-open"], [data-action="bz-open"], [data-action="fl-open"]',
    );
  if (b)
    loadOwn().then(
      () => b.click(),
      () => toast('This needs a signal. Try again in a moment.'),
    );
});
