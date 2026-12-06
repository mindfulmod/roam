// If something goes wrong: what to do when you feel unwell, lose a passport, a phone or a card,
// or a deal feels off. Getting sick and losing things are travellers' top worries in recent
// surveys (Global Rescue 2026: illness 31%, lost passport/cards 12%; InsureandGo AU: sick 22%,
// losing belongings or passport 20%; Exoticca CA, ages 25-34: scammed or overcharged 22%).
// Calm and short: the local emergency numbers first, then four folds, each a few steps.
// A card on the Practical tab, and a sheet from Today on the trip ("Something wrong?").

// The traveller's own country's 24/7 line abroad, from each government's page (Dec 2026):
// travel.gc.ca/assistance/emergency-assistance, gov.uk FCDO consular assistance,
// smartraveller.gov.au/help. Others get a map search for their embassy.
const HELP_HOME = {
  Canada: ['+1 613 996 8885', 'Canada’s 24/7 line'],
  'United Kingdom': ['+44 20 7008 5000', 'UK’s 24/7 line'],
  Australia: ['+61 2 6261 3305', 'Australia’s 24/7 line'],
};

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
        `<button type="button" class="help-word" data-action="say-show" data-id="${c.id}" data-key="${esc(l.code)}:${k}" aria-label="${esc(en)} in ${esc(l.name)}: show it big"><small>${esc(en)}</small><b lang="${esc(l.voice)}">${esc(l.p[k][0])}</b></button>`,
    )
    .join('')}</div>`;
}

function helpFold(key, ico, title, body, open) {
  return `<details class="help-fold" id="help-${key}"${open ? ' open' : ''}><summary>${icon(ico)}<span>${esc(title)}</span>${icon('down')}</summary><div class="help-body">${body}</div></details>`;
}

function helpBody(c) {
  const k = c.countryGuide || {},
    g = c.guide || {},
    home = typeof budgetOrigin === 'function' ? budgetOrigin()?.country : '',
    abroad = !home || home !== c.country,
    line = HELP_HOME[home],
    calls = typeof rdCalls === 'function' ? rdCalls(k.emergency) : '',
    watch = (g.watch || k.watch)?.[1];
  const sick = `${helpWords(c)}<div class="help-links">${external(helpMaps(c, 'pharmacy'), `${icon('pin')}Pharmacies nearby`, 'btn light small')}${external(helpMaps(c, 'hospital'), `${icon('health')}Hospitals`, 'btn light small')}</div><p class="help-tip">${icon('phone')}Call your travel insurer early: they find a clinic and can pay it.</p>`;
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
  const scam = `${watch ? `<p class="help-watch">${esc(watch)}</p>` : ''}${tricks ? `<ul class="sf-list">${tricks}</ul>` : ''}<p class="help-tip">${icon('coin')}Ask the price first. It’s fine to smile and walk away.</p>`;
  return `${calls ? `<div class="rd-calls help-calls" aria-label="Emergency numbers in ${esc(c.country)}">${calls}</div>` : ''}${helpFold('sick', 'health', 'Feeling unwell', sick)}${abroad ? helpFold('passport', 'book', 'Lost passport', passport) : ''}${helpFold('lost', 'card', 'Lost phone or card', lost)}${helpFold('scam', 'shield', 'Something feels off', scam)}`;
}

// The card on the Practical tab.
function helpCard(c) {
  if (!c.countryGuide && !c.guide) return '';
  return `<section class="helpcard" id="city-help" aria-labelledby="help-h-${c.id}"><header class="mn-head"><span class="mn-coin" aria-hidden="true">${icon('shield')}</span><div><h3 id="help-h-${c.id}">If something goes wrong</h3><p class="mn-cur">One step at a time</p></div></header>${helpBody(c)}</section>`;
}

// The sheet, from Today on the trip.
function helpOpen(cid) {
  const c = C[cid];
  if (!c) return;
  const html = `<div class="help-sheet"><h2>If something goes wrong</h2><p class="help-calm">One step at a time.</p>${helpBody(c)}</div>`;
  if ($('.say-sheet')) $('.say-sheet').outerHTML = html;
  else showModal(html, 'If something goes wrong');
}
