// Eating abroad, without the worry. Food worries stop people travelling: in a 2025 Allergy &
// Anaphylaxis Australia survey, 76% of people with a food allergy had avoided travel over it, and
// the Safer Tourism Foundation (2024) found 1 in 7 travellers or their companions had a food
// reaction on holiday. Diets (vegetarian, halal, gluten-free) bring the same quiet worry: what is
// in this, how do I ask, how does ordering even work here?
//
// Two helps:
// - My food card: pick once what you don't eat and what you're allergic to; the card shows it in
//   big local words to hand to a waiter, with the English small beneath. Languages without words
//   yet get the English card and a translator link. Picks stay on this phone (localStorage).
// - How eating works: a short card on the Practical tab for the city's country: how ordering and
//   paying go, tap water, tipping, street food, and how easy each diet is there.
//
// Data: data/phrases.json langs[code].f (the card's words, attached with c.say), and
// data/food.json countries{country:{how:[[icon, words]], veg|halal|gf|street:[1-3, words],
// know?, url}}, attached as c.food by build.mjs.

const FD_CHECKED = 'Dec 2026';

// Whose card is open: 0 is yours, then friends at the same table.
let fdWho = 0;
function fdSave(m, who = fdWho) {
  const s = fdStored(),
    also = s.also.map((x, i) => (i + 1 === who ? { ...x, ...m } : x)),
    me = who ? { dont: s.dont, allergic: s.allergic, pen: s.pen } : m;
  lvSet(FD_KEY, JSON.stringify({ ...me, v: 2, also }));
  if (!who) gkKeep('food', true);
}

// The language to show: the city's first with food words, else none (English card).
function fdLang(c, code) {
  const ls = (c.say || []).filter((l) => l.f);
  return ls.find((l) => l.code === code) || ls[0] || null;
}

// Nobody who grew up with these languages has read our words yet, and the card says so. Take a language
// off that note only once a native speaker has checked all of its food words in data/phrases.json.
const FD_RAW = 'A native speaker hasn’t checked our wording.';
// Allergy groups with translated cards of their own (their language lists read Dec 2026).
const FD_ORGS = [
  [
    /^(ja|zh|zh-TW|yue|ko|th|vi|id|ms|hi|ar|el|it|es|pt|pt-BR|fr|de|hr|ru)$/,
    'Allergy & Anaphylaxis Australia',
    'https://allergyfacts.org.au/resources/downloads/translated-chef-cards',
  ],
  [/^nl$/, 'FARE', 'https://www.foodallergy.org/resources/chef-card-dutch-pdf'],
  [
    /^(tr|cs|pl|hu)$/,
    'Allergy UK (to order)',
    'https://www.allergyuk.org/living-with-an-allergy/traveling/',
  ],
];
// Links to the groups' cards for these languages, each group once.
const fdOrgLinks = (langs) =>
  FD_ORGS.filter(([re]) => langs.some((l) => re.test(l.code)))
    .map(([, name, url]) => external(url, `${name} ↗`))
    .join(' · ');

// Opens Read the menu (src/menu.js).
function mnButton(c, cls = 'btn light small') {
  return c.menu
    ? `<button class="${cls}" data-action="menu" data-id="${c.id}">${icon('list')} Read the menu</button>`
    : '';
}

let fdStale = false;
function fdClosed() {
  if (!fdStale || $('.fd-sheet')) return;
  fdStale = false;
  if (location.hash.startsWith('#/trip')) return rerenderTrip();
  const card = $('.eatcard'),
    c = card && C[card.dataset.city];
  if (c) card.outerHTML = eatHtml(c);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action^="fd-"]');
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id,
    s = fdStored();
  if (a === 'fd-who') {
    fdWho = Number(b.dataset.key);
    if ($('.fd-pick')) fdEdit(id);
    else foodOpen(id);
  } else if (a === 'fd-add') {
    lvSet(
      FD_KEY,
      JSON.stringify({ ...s, v: 2, also: [...s.also, { name: '', dont: [], allergic: [] }] }),
    );
    fdWho = s.also.length + 1;
    fdEdit(id);
    $('#fd-name')?.focus();
  } else if (a === 'fd-drop') {
    lvSet(FD_KEY, JSON.stringify({ ...s, v: 2, also: s.also.filter((_, i) => i + 1 !== fdWho) }));
    fdWho = 0;
    fdStale = true;
    foodOpen(id);
  } else if (a === 'fd-pen') {
    const m = fdMine(fdWho);
    m.pen = !m.pen;
    fdSave(m);
    // The doctor's note for the needles is one for the Medicines list too (src/meds.js).
    if (m.pen && !fdWho && !mdPicked().includes('needle')) mdSetPicked([...mdPicked(), 'needle']);
    fdAgain(id);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id !== 'fd-name') return;
  fdSave({ ...fdMine(fdWho), name: e.target.value.trim().slice(0, 20) });
});

// Ready to go: what an allergy or a diet asks for before leaving. Only for those who have one.
// Sources (Dec 2026): Food Allergy Canada (two pens in the hand bag, ask the airline before
// booking, 15 to 30 °C), CDC Yellow Book (doctor's note, pens hard to find in many countries),
// Korean Air, Vietnam Airlines, Air Canada (meals 24 h ahead, 48 h on a partner's flight; no
// nut-free promise).
function fdReadyRow() {
  const t = fdTable(false);
  if (!fdAny(t) || !S.trip.length) return null;
  const diet = t.dont.length > 0,
    meal = t.dont.includes('halal') ? 'Muslim meal' : diet ? 'special meal' : '',
    rows = [
      ...(t.pen
        ? [
            ['needle', 'Two pens, in your hand bag', 'Don’t count on buying one there'],
            ['receipt', 'A doctor’s note for the pens', 'Pens stay in their labelled box'],
            ['thermo', 'Pens at 15 to 30 °C', 'Never in a hot car, a fridge or the sun'],
          ]
        : t.allergic.length
          ? [['health', 'Ask your doctor before you go', 'Do you need an adrenaline pen?']]
          : []),
      ...(t.allergic.length
        ? [
            ['plane', 'Ask the airline before you book', 'None promises a nut-free flight'],
            ['bag', 'Your own food for the flight', 'Finish it before you land'],
          ]
        : []),
      ...(meal
        ? [['food', `Order the ${meal}`, 'At least 24 h before; 48 h on a partner airline']]
        : []),
    ],
    seen = new Set(),
    cards = [...new Set(S.trip)]
      .map((id) => C[id])
      .filter((c) => {
        const l = c && fdLang(c);
        return l && !seen.has(l.code) && seen.add(l.code);
      });
  return {
    id: 'food',
    ico: 'food',
    title: t.allergic.length ? 'Eating with an allergy' : 'Eating your way',
    short: t.pen
      ? 'Pens, a note, the airline'
      : t.allergic.length
        ? 'Doctor, airline, food card'
        : `Order the ${meal}`,
    more: `${mdList(rows)}${cards.length ? `<h5 class="rd-when">Food card</h5><div class="fd-actions">${cards.map((c) => `<button type="button" class="btn light small" data-action="food" data-id="${c.id}">${esc(fdLang(c).name)}</button>`).join('')}</div><p class="pk-foot">${FD_RAW}${t.allergic.length ? ` Take an allergy group’s own too: ${fdOrgLinks(cards.map((c) => fdLang(c)))}` : ''}</p>` : ''}${t.allergic.length ? `<p class="pk-foot">${external('https://foodallergycanada.ca/allergy-safety/travelling/', 'Food Allergy Canada ↗')} · ${external('https://www.cdc.gov/yellow-book/hcp/travelers-with-additional-considerations/severely-allergic-travelers.html', 'CDC ↗')}</p>` : ''}`,
  };
}
// Above the days: food stops left out, so nothing goes missing in silence.
function fdPaceHtml() {
  if (!fdAny()) return '';
  const out = S.trip
    .filter((id) => !hasSaved(C[id]))
    .flatMap((id) => C[id].items.map((x) => P[x.id]).filter(fdSkip));
  return out.length
    ? `<div class="wh-pace fd-pace"><details class="wh-out" data-keep="fd-out"><summary>${icon('food')}${out.length} food stop${out.length > 1 ? 's' : ''} left out for ${fdOwn() ? 'your food card' : 'what one of you can’t eat'}${icon('down')}</summary><p>${out.map((p) => `${whLink(p)} <small>${esc(FD_CLASH[fdClash(p).k].toLowerCase())}</small>`).join(' · ')}</p></details></div>`
    : '';
}
const fdPill = (p) => {
  const x = fdClash(P[p.id] || p),
    say = !x && fdHalalSay(P[p.id] || p);
  return x
    ? `<span class="pill warm fd-warn">${icon('ban')}${esc(FD_CLASH[x.k])}</span>`
    : say
      ? `<span class="pill">${esc(say)}</span>`
      : '';
};
// Place sheet: what we know clashes, else that we don't know, and the card to show.
function fdPlaceHtml(p) {
  const t = fdTable(false),
    own = fdAny(t),
    // Yours first, then what a friend told the group.
    mine = own && fdClash(p, t),
    x = mine || fdClash(p);
  if (p.kind !== 'eat' || !(own || x)) return '';
  const say = !x && fdHalalSay(p),
    title = x ? FD_CLASH[x.k] : say || 'We don’t know this kitchen',
    text = x
      ? !mine
        ? 'For someone on your trip. Ask before you order.'
        : t.many
          ? 'On a food card you keep. Ask before you order.'
          : 'On your food card. Ask before you order.'
      : say
        ? 'Not checked by us. Ask about your dish.'
        : 'Show your card before you order.';
  return `<div class="fd-place${x ? ' fd-no' : ''}">${icon(x ? 'ban' : 'food')}<span><b>${esc(title)}</b><small>${text}</small></span>${own ? `<button type="button" class="btn light small" data-action="food" data-id="${p.cityId}">Food card</button>` : ''}</div>`;
}
// Today: pens don't like the heat, on the first two days of a hot stop.
function fdTodayHtml(here, date) {
  if (!fdTable(false).pen) return '';
  const hi = here.climate?.hi?.[Number(String(date).slice(5, 7)) - 1];
  return hi >= 28
    ? `<p class="rd-line">${icon('needle')}<span><b>Pens with you, in the shade</b> <small>They spoil above 30 °C</small></span></p>`
    : '';
}

// A button that opens the card, for Today, Say it and the Practical tab.
function fdButton(c, cls = 'btn light small') {
  return `<button class="${cls}" data-action="food" data-id="${c.id}">${icon('food')} ${fdOwn() ? 'My food card' : 'Food card'}</button>`;
}

const FD_LEVEL = ['', 'Easy', 'Some care', 'Hard'];
const FD_STREET = ['', 'Usually clean', 'Pick busy stalls', 'Take care'];
function fdMeter(n, label) {
  return `<span class="fd-meter lv-${n}" role="img" aria-label="${esc(label)}">${[1, 2, 3].map((i) => `<i class="${i <= 4 - n ? 'on' : ''}"></i>`).join('')}</span>`;
}

// "Hard: soy sauce has wheat." -> "Soy sauce has wheat." (the level is already said).
const fdTrim = (t) => t.replace(/^(Easy|Hard)[:.]?\s*/, '').replace(/^./, (x) => x.toUpperCase());

// Which diet rows matter to this traveller: theirs first; all three when nothing is picked.
function fdDietRows(f) {
  const m = fdTable(),
    want = new Set();
  if (['meat', 'fish'].some((k) => m.dont.includes(k))) want.add('veg');
  if (['halal', 'pork'].some((k) => m.dont.includes(k))) want.add('halal');
  if (m.dont.includes('wheat') || m.allergic.includes('wheat')) want.add('gf');
  const rows = [
    ['veg', 'Veggie'],
    ['halal', 'Halal'],
    ['gf', 'Gluten-free'],
  ];
  return want.size ? rows.filter(([k]) => want.has(k)) : rows;
}

// The city's card on the Practical tab.
function eatHtml(c) {
  const f = c.food;
  if (!f) return '';
  const how = f.how.map(([ic, t]) => `<li>${icon(ic)}<span>${esc(t)}</span></li>`).join('');
  // Tap water is in the quick guide and tipping in the Money card, so they are not said here too.
  const tiles = [
    `<li class="mv-tile fd-tile">${icon('food')}<small>Street food</small><b>${esc(FD_STREET[f.street[0]])}</b>${fdMeter(f.street[0], `Street food: ${FD_STREET[f.street[0]]}`)}</li>`,
  ];
  const diets = fdDietRows(f)
    .map(
      ([key, name]) =>
        `<li class="fd-diet-row">${fdMeter(f[key][0], `${name}: ${FD_LEVEL[f[key][0]]}`)}<span><b>${esc(name)} · ${esc(FD_LEVEL[f[key][0]].toLowerCase())}</b><small>${esc(fdTrim(f[key][1]))}</small></span></li>`,
    )
    .join('');
  const street =
    f.street[0] > 1
      ? `<p class="fd-street">${icon('info')}<span>${esc(f.street[1])}</span></p>`
      : '';
  return `<section class="eatcard" id="qg-eat" data-city="${c.id}" aria-labelledby="fd-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('food')}</span><div><h3 id="fd-h-${c.id}">How eating works</h3><p>Ordering and paying in ${esc(c.country)}</p></div></header><ul class="fd-how">${how}</ul><ul class="mv-tiles fd-tiles">${tiles.join('')}</ul>${street}${c.foodTip ? `<details class="soft-fold fd-what"><summary>What to eat here</summary><p>${esc(c.foodTip)}</p></details>` : ''}<h4 class="mv-sub">Diets</h4><ul class="fd-diets-list">${diets}</ul>${f.know ? `<p class="mv-tip">${icon('star')}<span>${esc(f.know)}</span></p>` : ''}<div class="fd-actions">${fdButton(c, 'btn small')}${mnButton(c)}</div><p class="mv-fine">Checked ${esc(FD_CHECKED)} · ${external(f.url, 'Wikivoyage ↗')}</p></section>`;
}
