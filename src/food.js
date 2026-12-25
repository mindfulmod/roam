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

const FD_ITEMS = [
  ['meat', 'Meat'],
  ['halal', 'Meat that isn’t halal'],
  ['pork', 'Pork'],
  ['beef', 'Beef'],
  ['fish', 'Fish'],
  ['shell', 'Shrimp, crab, shellfish'],
  ['stock', 'Meat or fish stock'],
  ['egg', 'Eggs'],
  ['milk', 'Milk, butter, cheese'],
  ['wheat', 'Wheat (gluten)'],
  ['peanut', 'Peanuts'],
  ['nuts', 'Tree nuts'],
  ['sesame', 'Sesame'],
  ['soy', 'Soy'],
  ['alcohol', 'Alcohol'],
];
const FD_EN = Object.fromEntries(FD_ITEMS);
// What the local words of some items say in full.
const FD_CARD_EN = { ...FD_EN, halal: 'Meat that isn’t halal, lard, meat stock' };
const FD_LINES = {
  serious: 'Even a tiny amount makes me very ill.',
  life: 'Even a tiny amount can put my life at risk.',
  clean: 'Please use a clean pan, knife and board.',
  unsure: 'If you are not sure, please tell me.',
};
// What each diet leaves out; a tap sets those chips.
const FD_DIETS = [
  ['veg', 'Vegetarian', ['meat', 'fish', 'shell', 'stock']],
  ['vegan', 'Vegan', ['meat', 'fish', 'shell', 'stock', 'egg', 'milk']],
  ['halal', 'Halal', ['halal', 'pork', 'alcohol']],
  ['gf', 'Gluten-free', ['wheat']],
];
const FD_CHECKED = 'Dec 2026';
// Arabic and Hebrew read right to left: the whole card turns, English lines stay left to right.
const fdRtl = (l) => /^(ar|he|fa|ur)\b/.test(l?.code || '');

// Whose card is open: 0 is yours, then friends at the same table.
let fdWho = 0;
function fdSave(m, who = fdWho) {
  const s = fdStored(),
    also = s.also.map((x, i) => (i + 1 === who ? { ...x, ...m } : x)),
    me = who ? { dont: s.dont, allergic: s.allergic, pen: s.pen } : m;
  lvSet(FD_KEY, JSON.stringify({ ...me, v: 2, also }));
}

// "I don't eat" leaves out what is already on the allergy list: that list says it more strongly.
function fdLists(m) {
  // No meat at all already says no pork, no beef and nothing that isn't halal.
  const no = m.dont.includes('meat') ? ['halal', 'pork', 'beef'] : [];
  return {
    dont: m.dont.filter((k) => !m.allergic.includes(k) && !no.includes(k)),
    allergic: m.allergic,
    pen: m.pen,
  };
}

// The language to show: the city's first with food words, else none (English card).
function fdLang(c, code) {
  const ls = (c.say || []).filter((l) => l.f);
  return ls.find((l) => l.code === code) || ls[0] || null;
}

function fdTranslate(c, text) {
  const l = (c.say || [])[0];
  if (!l) return '';
  const tl = l.code === 'zh-TW' ? 'zh-TW' : l.code === 'yue' ? 'zh-TW' : l.code.split('-')[0];
  return `https://translate.google.com/?sl=en&tl=${encodeURIComponent(tl)}&text=${encodeURIComponent(text)}&op=translate`;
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
function fdRawHtml(l, allergic) {
  const links = allergic ? fdOrgLinks([l]) : '';
  return `<p class="fd-note fd-raw">${icon('info')}<span><b>${FD_RAW}</b>${allergic ? ` Don’t rely on it alone. ${links ? `Take an allergy group’s ${esc(l.name)} card too: ${links}` : `Ask someone who speaks ${esc(l.name)} to read it first.`}` : ''}</span></p>`;
}

// The card itself: local words big, English small under each.
function fdCardHtml(c, code) {
  const m = fdLists(fdMine(fdWho)),
    l = fdLang(c, code),
    f = l?.f,
    lang = l ? ` lang="${esc(l.voice)}"` : '',
    rtl = f && fdRtl(l),
    en = (t) => `<small${rtl ? ' dir="ltr"' : ''}>${esc(t)}</small>`,
    item = (k) =>
      `<li><b${lang}>${esc(f?.[k] || FD_CARD_EN[k])}</b>${f?.[k] ? en(FD_CARD_EN[k]) : ''}</li>`,
    line = (k, words = f ? f[k] : FD_LINES[k]) =>
      words
        ? `<p class="fd-serious${k === 'life' || k === 'serious' ? '' : ' fd-ask'}"><b${lang}>${esc(words)}</b>${f ? en(FD_LINES[k]) : ''}</p>`
        : '',
    // A pen means it can kill: the card says so. Then the two things a kitchen can do about it.
    kitchen = `${line(m.pen && (!f || f.life) ? 'life' : 'serious')}${line('clean')}${line('unsure')}`,
    part = (key, lead, cls) =>
      m[key].length
        ? `<div class="fd-part ${cls}"><p class="fd-lead"><b${lang}>${esc(f ? f[key] : lead)}</b>${f ? en(lead) : ''}</p><ul class="fd-items">${m[key].map(item).join('')}</ul>${key === 'allergic' ? kitchen : ''}</div>`
        : '';
  const thanks = l?.p?.thanks?.[0];
  const langs = (c.say || []).filter((x) => x.f);
  const tabs =
    langs.length > 1
      ? `<div class="chips say-langs" role="group" aria-label="Language">${langs.map((x) => `<button class="chip${x === l ? ' active' : ''}" aria-pressed="${x === l}" data-action="food" data-id="${c.id}" data-key="${esc(x.code)}">${esc(x.name)}</button>`).join('')}</div>`
      : '';
  const english = [
    m.dont.length && `I don't eat: ${m.dont.map((k) => FD_CARD_EN[k]).join(', ')}.`,
    m.allergic.length &&
      `I am allergic to: ${m.allergic.map((k) => FD_EN[k]).join(', ')}. ${FD_LINES[m.pen ? 'life' : 'serious']} ${FD_LINES.clean} ${FD_LINES.unsure}`,
  ]
    .filter(Boolean)
    .join(' ');
  const tr = !f && c.say?.length ? fdTranslate(c, english) : '';
  return `<div class="fd-sheet"><h2>${fdWho ? `${esc(fdName(fdWho))}’s food card` : 'My food card'}</h2>${fdPeople(c)}${tabs}${f ? fdRawHtml(l, m.allergic.length > 0) : ''}<div class="fd-card"${rtl ? ' dir="rtl"' : ''}>${part('dont', "I don't eat:", 'fd-dont')}${part('allergic', 'I am allergic to:', 'fd-allergic')}${thanks && f ? `<p class="fd-thanks"${lang}>${esc(thanks)}</p>` : ''}</div>${tr ? `<p class="fd-note">${icon('globe')}<span>No ${esc(c.say[0].name)} words here yet. ${external(tr, 'Translate ↗')}</span></p>` : ''}<div class="fd-actions"><button class="btn light small" data-action="fd-edit" data-id="${c.id}">${icon('pencil')} Change</button>${mnButton(c)}</div>${m.allergic.length ? `<p class="fd-fine">No kitchen can promise. If in doubt, leave it.</p>` : ''}</div>`;
}

const fdName = (who) => fdStored().also[who - 1]?.name || 'Friend';
// Whose card: yours, then friends you eat with. Their picks count for menus and places too.
function fdPeople(c) {
  const also = fdStored().also,
    id = c ? c.id : '';
  if (!also.length && !fdAny(fdMine(0))) return '';
  const chip = (who, name) =>
    `<button type="button" class="chip${who === fdWho ? ' active' : ''}" aria-pressed="${who === fdWho}" data-action="fd-who" data-id="${id}" data-key="${who}">${esc(name)}</button>`;
  return `<div class="chips fd-people" role="group" aria-label="Whose card">${also.length ? chip(0, 'Me') + also.map((_, i) => chip(i + 1, fdName(i + 1))).join('') : ''}${also.length < FD_ALSO_MAX ? `<button type="button" class="chip" data-action="fd-add" data-id="${id}">${icon('plus')} A friend’s card</button>` : ''}</div>`;
}

// Opens Read the menu (src/menu.js).
function mnButton(c, cls = 'btn light small') {
  return c.menu
    ? `<button class="${cls}" data-action="menu" data-id="${c.id}">${icon('list')} Read the menu</button>`
    : '';
}

// Pick once: diets set chips; chips can be changed one by one.
function fdPickHtml(c) {
  const m = fdMine(fdWho),
    id = c ? c.id : '',
    has = (xs) => xs.every((k) => m.dont.includes(k)),
    chip = (list, k) =>
      `<button type="button" class="chip fd-chip${m[list].includes(k) ? ' active' : ''}" aria-pressed="${m[list].includes(k)}" data-action="fd-pick" data-id="${id}" data-key="${list}:${k}">${esc(FD_EN[k])}</button>`;
  return `<div class="fd-sheet fd-pick"><h2>${fdWho ? `What can’t ${fdStored().also[fdWho - 1]?.name ? esc(fdName(fdWho)) : 'they'} eat?` : 'What can’t you eat?'}</h2>${fdPeople(c)}${fdWho ? `<div class="field fd-name"><label for="fd-name">Name</label><input id="fd-name" maxlength="20" autocomplete="off" value="${esc(fdStored().also[fdWho - 1]?.name || '')}"></div>` : ''}<div class="chips fd-diets" role="group" aria-label="Diets">${FD_DIETS.map(([key, name, xs]) => `<button type="button" class="chip fd-diet${has(xs) ? ' active' : ''}" aria-pressed="${has(xs)}" data-action="fd-diet" data-id="${id}" data-key="${key}">${esc(name)}</button>`).join('')}</div><h3>${icon('close')} I don't eat</h3><div class="chips" role="group" aria-label="I don't eat">${FD_DONT.map((k) => chip('dont', k)).join('')}</div><h3>${icon('health')} Allergies</h3><div class="chips" role="group" aria-label="Allergies">${FD_ALLERGY.map((k) => chip('allergic', k)).join('')}</div>${m.allergic.length ? `<button type="button" class="md-pick fd-pen" aria-pressed="${m.pen}" data-action="fd-pen" data-id="${id}">${icon('needle')}<span><b>${fdWho ? 'They carry' : 'I carry'} an adrenaline pen</b><small>EpiPen, Jext</small></span><i class="md-tick" aria-hidden="true">${icon('check')}</i></button>` : ''}<div class="fd-actions">${c ? `<button class="btn" data-action="food" data-id="${id}"${fdAny(m) ? '' : ' disabled'}>${icon('check')} Show ${fdWho ? 'the' : 'my'} card</button>` : `<button class="btn" data-action="close-modal"${fdAny(m) ? '' : ' disabled'}>${icon('check')} Done</button>`}${fdWho ? `<button type="button" class="btn light" data-action="fd-drop" data-id="${id}">${icon('trash')} Remove</button>` : ''}</div><p class="fd-fine">${c ? '' : 'Your card is in Say it and on Today, in the local language. '}Kept on this phone only.</p></div>`;
}

function fdShow(html, label) {
  const at = $('.fd-sheet') || $('.say-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, label);
}

function foodOpen(cid, code) {
  const c = C[cid];
  if (!$('.fd-sheet')) fdWho = 0;
  if (!c) return fdEdit(cid);
  fdShow(fdAny(fdMine(fdWho)) ? fdCardHtml(c, code) : fdPickHtml(c), 'My food card');
}
// With no city (from the search), the picks alone: the card waits in every city.
function fdEdit(cid) {
  fdShow(fdPickHtml(C[cid]), 'My food card');
}
function fdPick(cid, key) {
  const [list, k] = String(key).split(':'),
    m = fdMine(fdWho);
  if (!m[list]) return;
  m[list] = m[list].includes(k) ? m[list].filter((x) => x !== k) : [...m[list], k];
  fdSave(m);
  fdAgain(cid);
}
function fdDiet(cid, id) {
  const d = FD_DIETS.find((x) => x[0] === id);
  if (!d) return;
  const m = fdMine(fdWho),
    on = d[2].every((k) => m.dont.includes(k));
  m.dont = on ? m.dont.filter((k) => !d[2].includes(k)) : [...new Set([...m.dont, ...d[2]])];
  fdSave(m);
  fdAgain(cid);
}
// The picks drawn again in place, and the page behind them once the sheet closes.
function fdAgain(cid) {
  fdEdit(cid);
  fdStale = true;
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
  const t = fdTable();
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
    ? `<div class="wh-pace fd-pace"><details class="wh-out" data-keep="fd-out"><summary>${icon('food')}${out.length} food stop${out.length > 1 ? 's' : ''} left out for your food card${icon('down')}</summary><p>${out.map((p) => `${whLink(p)} <small>${esc(FD_CLASH[fdClash(p).k].toLowerCase())}</small>`).join(' · ')}</p></details></div>`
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
  const t = fdTable();
  if (p.kind !== 'eat' || !fdAny(t)) return '';
  const x = fdClash(p),
    say = !x && fdHalalSay(p),
    title = x ? FD_CLASH[x.k] : say || 'We don’t know this kitchen',
    text = x
      ? t.many
        ? 'On a food card you keep. Ask before you order.'
        : 'On your food card. Ask before you order.'
      : say
        ? 'Not checked by us. Ask about your dish.'
        : 'Show your card before you order.';
  return `<div class="fd-place${x ? ' fd-no' : ''}">${icon(x ? 'ban' : 'food')}<span><b>${esc(title)}</b><small>${text}</small></span><button type="button" class="btn light small" data-action="food" data-id="${p.cityId}">Food card</button></div>`;
}
// Today: pens don't like the heat, on the first two days of a hot stop.
function fdTodayHtml(here, date) {
  if (!fdTable().pen) return '';
  const hi = here.climate?.hi?.[Number(String(date).slice(5, 7)) - 1];
  return hi >= 28
    ? `<p class="rd-line">${icon('needle')}<span><b>Pens with you, in the shade</b> <small>They spoil above 30 °C</small></span></p>`
    : '';
}

// A button that opens the card, for Today, Say it and the Practical tab.
function fdButton(c, cls = 'btn light small') {
  return `<button class="${cls}" data-action="food" data-id="${c.id}">${icon('food')} ${fdAny() ? 'My food card' : 'Food card'}</button>`;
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
