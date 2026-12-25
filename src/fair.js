// Fair prices: the worry of being ripped off. A fifth of Canadians aged 25-34 who travel say they
// have been scammed abroad (Exoticca, 2025), and the fear is mostly about small things: the taxi,
// the card machine, the meal by the big sight, the market stall. Most bills that feel odd are
// normal there (a cover charge in Rome, "++" in Bangkok), so half of this card is calm: what is
// fine. The local tricks stay on the After dark card (src/safe.js); this one links to them.
//
// One card on the Practical tab, mostly tiles:
// - Three tags: shop prices (fixed, haggle at markets, haggle most things), the taxi (meter, agree
//   first, use an app) with the city's 15-minute fare from data/around.json, and which money to
//   pick when a card machine asks (the local one; Visa: you can always say no to conversion).
// - "On the bill, and fine": the country's normal charges that look like tricks.
// - "Skip the trap meal": four picture signs (a tout at the door, photo menus, no prices, next to
//   the big sight, named) and the good sign.
// - Haggling, kindly (only where it is done), with "How much?" in big local words.
// - "No, thanks" in big local words to hold up, and a link to the city's tricks.
// Today (src/ready.js) gets one line: the taxi and the money to pick.
//
// Data: data/fair.json countries{name:{haggle 0-2, taxi meter|agree|app, ok?:[[icon, name, tell]],
// sources?}}, cities{id:{haggle?, taxi?}}; build.mjs merges them into c.fair {haggle, taxi, ok?,
// sources?}. CITY_DETAIL, so the offline trip copy keeps it.

const FR_CHECKED = 'Dec 2026';
const FAIR_DCC = {
  title: 'Visa: currency conversion is your choice',
  url: 'https://www.visa.com/en-us/personal/travel/dynamic-currency-conversion.html',
};
const FR_HAGGLE = [
  ['Fixed prices', 'No haggling'],
  ['Haggle at markets', 'Shops are fixed'],
  ['Haggle is normal', 'Markets and stalls'],
];
const FR_TAXI = {
  meter: ['Meter on', 'Ask for the meter before you go.'],
  agree: ['Agree the price first', 'No meter: settle the fare before you get in.'],
  app: ['Use a car app', 'Car apps show the price first.'],
};
// The trap meal, by its signs. The fourth names the city's best-known sight.
const FR_TRAP = [
  ['friends', 'Someone at the door calls you in'],
  ['camera', 'Photo menu in many languages'],
  ['ban', 'No prices on the menu'],
];
// Where picture menus are how everyone orders, a photo menu is no warning sign: show the
// sea-food-by-weight trick there instead.
const FR_PICMENU = new Set([
  'Japan',
  'South Korea',
  'Taiwan',
  'Hong Kong SAR',
  'Macau (China)',
  'China',
]);
const FR_WEIGHT = ['receipt', 'Priced by weight, no price shown'];

function frSight(c) {
  const top = (c.items || [])
    .filter((p) => p.kind === 'see')
    .sort((a, b) => (a.priority || 9) - (b.priority || 9))[0];
  return top && top.name.length <= 32 ? top.name : '';
}

// The local words for a phrase key ("no", "price") in the city's first language that has them.
function frWord(c, k) {
  const l = (c.say || []).find((x) => x.p?.[k]);
  return l ? { l, local: l.p[k][0], sound: l.p[k][1] } : null;
}

function frStub(c, k, label, ico, aria) {
  const w = frWord(c, k);
  if (!w) return '';
  return `<button type="button" class="fr-word" data-action="say-show" data-id="${c.id}" data-key="${esc(w.l.code)}:${k}" aria-label="${esc(aria)} in ${esc(w.l.name)}: show it big"><small>${icon(ico)}${esc(label)}</small><b lang="${esc(w.l.voice)}" dir="auto">${esc(w.local)}</b>${w.sound ? `<span>${esc(w.sound)}</span>` : ''}${icon('expand')}</button>`;
}

// The city's card on the Practical tab.
function fairHtml(c) {
  const f = c.fair;
  if (!f) return '';
  const cur = c.currency,
    other = !mnSame(cur),
    // Getting around owns the taxi fare and the car apps; this card says only how to pay.
    owned = typeof aroundHtml === 'function' && !!aroundHtml(c),
    taxi = owned ? null : c.around?.taxi,
    apps =
      f.taxi === 'app' && !owned
        ? (c.around?.apps || []).filter((x) => x[1] === 'taxi').map((x) => x[0])
        : [];
  const tiles = [
    `<li class="mv-app fr-h${f.haggle}">${icon('sign')}<small>Shop prices</small><b>${esc(FR_HAGGLE[f.haggle][0])}</b></li>`,
    `<li class="mv-app fr-taxi fr-t-${f.taxi}">${icon('taxi')}<small>Taxi</small><b>${esc(FR_TAXI[f.taxi][0])}</b>${apps.length ? `<small class="mv-home">${esc(apps.slice(0, 3).join(' · '))}</small>` : ''}${taxi ? `<small class="mv-home">15 min: <span class="fr-nw">${esc(mnRange(taxi, cur))}</span>${other ? ` <span class="fr-nw">${esc(mnHomeRange(taxi, cur))}</span>` : ''}</small>` : ''}</li>`,
    other &&
      `<li class="mv-app fr-dcc">${icon('card')}<small>Card asks which money?</small><b>${esc(mnCurName(cur))}</b></li>`,
  ].filter(Boolean);
  const ok = (f.ok || [])
    .map(
      ([ico, name, tell]) => `<li>${icon(ico)}<span><b>${esc(name)}</b> ${esc(tell)}</span></li>`,
    )
    .join('');
  const sight = frSight(c);
  const trap = [
    ...FR_TRAP.map((t, i) => (i === 1 && FR_PICMENU.has(c.country) ? FR_WEIGHT : t)),
    ['pin', sight ? `Next to ${sight}` : 'Next to the big sight'],
  ]
    .map(([ico, t]) => `<li>${icon(ico)}<span>${esc(t)}</span></li>`)
    .join('');
  const haggle = f.haggle
    ? `<details class="help-fold fr-haggle" id="fr-hg-${c.id}"><summary>${icon('coin')}<span>Haggle, kindly</span>${icon('down')}</summary><div class="help-body"><ol class="fr-steps"><li>Ask the price, with a smile</li><li>${f.haggle === 2 ? 'Offer about half' : 'Offer a bit less'}</li><li>Meet in the middle</li><li>Walking away is fine</li></ol>${f.haggle === 1 ? `<p class="fr-note">${icon('check')}Shops, malls and food stalls are fixed.</p>` : ''}${frStub(c, 'price', 'How much?', 'coin', 'How much?')}</div></details>`
    : '';
  const no = frStub(c, 'no', 'Say no kindly, keep walking', 'close', 'No, thanks');
  const tricks = c.safe?.tricks?.length || 0;
  const srcs = [...(f.sources || []), other && FAIR_DCC].filter(Boolean);
  return `<section class="faircard" id="qg-fair" aria-labelledby="fr-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('receipt')}</span><div><h3 id="fr-h-${c.id}">Fair prices</h3><p>Paying what locals pay</p></div></header><ul class="mv-apps fr-tiles">${tiles.join('')}</ul>${f.taxi === 'agree' ? `<p class="fr-note">${icon('taxi')}${esc(FR_TAXI.agree[1])}</p>` : ''}${ok ? `<h4 class="mv-sub">On the bill, and fine</h4><ul class="fr-ok">${ok}</ul>` : ''}<h4 class="mv-sub">Skip the trap meal</h4><ul class="fr-trap">${trap}</ul><p class="fr-good">${icon('check')}<span>Locals inside, a short menu with prices. Two streets away is often better.</span></p>${haggle}${no}<div class="fd-actions">${owned && (c.around.taxi || f.taxi === 'app') ? `<button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="around">${icon('taxi')} Taxi fares and apps</button>` : ''}${tricks ? `<button type="button" class="btn small light" data-action="qg-jump" data-id="${c.id}" data-key="safe">${icon('eye')} Tricks to know (${tricks})</button>` : ''}</div><p class="mv-fine">${[`Checked ${esc(FR_CHECKED)}`, ...srcs.map((s) => external(s.url, esc(s.title) + ' ↗')), external('https://en.wikivoyage.org/wiki/Common_scams', 'Wikivoyage ↗')].join(' · ')}</p></section>`;
}

// Today, on the trip: the taxi and which money to pick, a tap to the card.
function frTodayHtml(c) {
  const f = c.fair;
  if (!f || c.safari) return '';
  const other = !mnSame(c.currency);
  if (!other && f.taxi === 'meter') return '';
  return `<button type="button" class="fr-today" data-action="qg-jump" data-id="${c.id}" data-key="fair" aria-label="Fair prices in ${esc(c.name)}"><span class="fr-tw"><span>${icon('taxi')}${esc(FR_TAXI[f.taxi][0])}</span>${other ? `<span>${icon('card')}Pay in ${esc(mnCurName(c.currency))}</span>` : ''}</span>${icon('arrow')}</button>`;
}
