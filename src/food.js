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
// What each diet leaves out; a tap sets those chips.
const FD_DIETS = [
  ['veg', 'Vegetarian', ['meat', 'fish', 'shell', 'stock']],
  ['vegan', 'Vegan', ['meat', 'fish', 'shell', 'stock', 'egg', 'milk']],
  ['halal', 'Halal', ['pork', 'alcohol']],
  ['gf', 'Gluten-free', ['wheat']],
];
const FD_DONT = [
  'meat',
  'pork',
  'beef',
  'fish',
  'shell',
  'stock',
  'egg',
  'milk',
  'wheat',
  'alcohol',
];
const FD_ALLERGY = ['peanut', 'nuts', 'shell', 'fish', 'egg', 'milk', 'wheat', 'sesame', 'soy'];
const FD_KEY = 'tr-food';
const FD_CHECKED = 'Dec 2026';
// Arabic and Hebrew read right to left: the whole card turns, English lines stay left to right.
const fdRtl = (l) => /^(ar|he|fa|ur)\b/.test(l?.code || '');

function fdMine() {
  try {
    const s = JSON.parse(localStorage.getItem(FD_KEY) || '{}');
    const ok = (xs, allowed) =>
      [...new Set(Array.isArray(xs) ? xs : [])].filter((x) => allowed.includes(x));
    return { dont: ok(s.dont, FD_DONT), allergic: ok(s.allergic, FD_ALLERGY) };
  } catch {
    return { dont: [], allergic: [] };
  }
}
function fdSave(m) {
  try {
    localStorage.setItem(FD_KEY, JSON.stringify(m));
  } catch {}
}
const fdAny = (m = fdMine()) => m.dont.length + m.allergic.length > 0;

// "I don't eat" leaves out what is already on the allergy list: that list says it more strongly.
function fdLists(m) {
  return { dont: m.dont.filter((k) => !m.allergic.includes(k)), allergic: m.allergic };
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

// The card itself: local words big, English small under each.
function fdCardHtml(c, code) {
  const m = fdLists(fdMine()),
    l = fdLang(c, code),
    f = l?.f,
    lang = l ? ` lang="${esc(l.voice)}"` : '',
    rtl = f && fdRtl(l),
    en = (t) => `<small${rtl ? ' dir="ltr"' : ''}>${esc(t)}</small>`,
    item = (k) => `<li><b${lang}>${esc(f ? f[k] : FD_EN[k])}</b>${f ? en(FD_EN[k]) : ''}</li>`,
    part = (key, lead, cls) =>
      m[key].length
        ? `<div class="fd-part ${cls}"><p class="fd-lead"><b${lang}>${esc(f ? f[key] : lead)}</b>${f ? en(lead) : ''}</p><ul class="fd-items">${m[key].map(item).join('')}</ul>${key === 'allergic' ? `<p class="fd-serious"><b${lang}>${esc(f ? f.serious : 'Even a tiny amount makes me very ill.')}</b>${f ? en('Even a tiny amount makes me very ill.') : ''}</p>` : ''}</div>`
        : '';
  const thanks = l?.p?.thanks?.[0];
  const langs = (c.say || []).filter((x) => x.f);
  const tabs =
    langs.length > 1
      ? `<div class="chips say-langs" role="group" aria-label="Language">${langs.map((x) => `<button class="chip${x === l ? ' active' : ''}" aria-pressed="${x === l}" data-action="food" data-id="${c.id}" data-key="${esc(x.code)}">${esc(x.name)}</button>`).join('')}</div>`
      : '';
  const english = [
    m.dont.length && `I don't eat: ${m.dont.map((k) => FD_EN[k]).join(', ')}.`,
    m.allergic.length &&
      `I am allergic to: ${m.allergic.map((k) => FD_EN[k]).join(', ')}. Even a tiny amount makes me very ill.`,
  ]
    .filter(Boolean)
    .join(' ');
  const tr = !f && c.say?.length ? fdTranslate(c, english) : '';
  return `<div class="fd-sheet"><h2>My food card</h2>${tabs}<div class="fd-card"${rtl ? ' dir="rtl"' : ''}>${part('dont', "I don't eat:", 'fd-dont')}${part('allergic', 'I am allergic to:', 'fd-allergic')}${thanks && f ? `<p class="fd-thanks"${lang}>${esc(thanks)}</p>` : ''}</div>${tr ? `<p class="fd-note">${icon('globe')}<span>No ${esc(c.say[0].name)} words here yet. ${external(tr, 'Translate ↗')}</span></p>` : ''}<div class="fd-actions"><button class="btn light small" data-action="fd-edit" data-id="${c.id}">${icon('pencil')} Change</button></div>${f ? `<p class="fd-fine">For a severe allergy, carry your own checked card too.</p>` : ''}</div>`;
}

// Pick once: diets set chips; chips can be changed one by one.
function fdPickHtml(c) {
  const m = fdMine(),
    has = (xs) => xs.every((k) => m.dont.includes(k)),
    chip = (list, k) =>
      `<button type="button" class="chip fd-chip${m[list].includes(k) ? ' active' : ''}" aria-pressed="${m[list].includes(k)}" data-action="fd-pick" data-id="${c.id}" data-key="${list}:${k}">${esc(FD_EN[k])}</button>`;
  return `<div class="fd-sheet fd-pick"><h2>What can't you eat?</h2><div class="chips fd-diets" role="group" aria-label="Diets">${FD_DIETS.map(([id, name, xs]) => `<button type="button" class="chip fd-diet${has(xs) ? ' active' : ''}" aria-pressed="${has(xs)}" data-action="fd-diet" data-id="${c.id}" data-key="${id}">${esc(name)}</button>`).join('')}</div><h3>${icon('close')} I don't eat</h3><div class="chips" role="group" aria-label="I don't eat">${FD_DONT.map((k) => chip('dont', k)).join('')}</div><h3>${icon('health')} Allergies</h3><div class="chips" role="group" aria-label="Allergies">${FD_ALLERGY.map((k) => chip('allergic', k)).join('')}</div><div class="fd-actions"><button class="btn" data-action="food" data-id="${c.id}"${fdAny(m) ? '' : ' disabled'}>${icon('check')} Show my card</button></div><p class="fd-fine">Kept on this phone only.</p></div>`;
}

function fdShow(html, label) {
  const at = $('.fd-sheet') || $('.say-sheet');
  if (at) at.outerHTML = html;
  else showModal(html, label);
}

function foodOpen(cid, code) {
  const c = C[cid];
  if (!c) return;
  fdShow(fdAny() ? fdCardHtml(c, code) : fdPickHtml(c), 'My food card');
}
function fdEdit(cid) {
  const c = C[cid];
  if (c) fdShow(fdPickHtml(c), 'My food card');
}
function fdPick(cid, key) {
  const [list, k] = String(key).split(':'),
    m = fdMine();
  if (!m[list]) return;
  m[list] = m[list].includes(k) ? m[list].filter((x) => x !== k) : [...m[list], k];
  fdSave(m);
  fdEdit(cid);
}
function fdDiet(cid, id) {
  const d = FD_DIETS.find((x) => x[0] === id);
  if (!d) return;
  const m = fdMine(),
    on = d[2].every((k) => m.dont.includes(k));
  m.dont = on ? m.dont.filter((k) => !d[2].includes(k)) : [...new Set([...m.dont, ...d[2]])];
  fdSave(m);
  fdEdit(cid);
}

// A button that opens the card, for Today, Say it and the Practical tab.
function fdButton(c, cls = 'btn light small') {
  return `<button class="${cls}" data-action="food" data-id="${c.id}">${icon('food')} ${fdAny() ? 'My food card' : 'Food card'}</button>`;
}

const FD_LEVEL = ['', 'Easy', 'Some care', 'Hard'];
const FD_STREET = ['', 'Safe', 'Pick busy stalls', 'Take care'];
const FD_WATER = ['', 'Tap water OK', 'Tap: bottled better', 'Bottled water'];
function fdMeter(n, label) {
  return `<span class="fd-meter lv-${n}" role="img" aria-label="${esc(label)}">${[1, 2, 3].map((i) => `<i class="${i <= 4 - n ? 'on' : ''}"></i>`).join('')}</span>`;
}

// "Hard: soy sauce has wheat." -> "Soy sauce has wheat." (the level is already said).
const fdTrim = (t) => t.replace(/^(Easy|Hard)[:.]?\s*/, '').replace(/^./, (x) => x.toUpperCase());

// Which diet rows matter to this traveller: theirs first; all three when nothing is picked.
function fdDietRows(f) {
  const m = fdMine(),
    want = new Set();
  if (['meat', 'fish'].some((k) => m.dont.includes(k))) want.add('veg');
  if (m.dont.includes('pork')) want.add('halal');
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
  const k = c.countryGuide || {},
    tip = c.money?.tip?.[1] || (typeof k.tip === 'string' ? k.tip.split(/[.;:]/)[0] : ''),
    how = f.how.map(([ic, t]) => `<li>${icon(ic)}<span>${esc(t)}</span></li>`).join('');
  const tiles = [
    k.water &&
      `<li class="mv-tile fd-tile">${icon('drop')}<small>Water</small><b>${esc(FD_WATER[k.water[0]])}</b></li>`,
    `<li class="mv-tile fd-tile">${icon('food')}<small>Street food</small><b>${esc(FD_STREET[f.street[0]])}</b>${fdMeter(f.street[0], `Street food: ${FD_STREET[f.street[0]]}`)}</li>`,
    tip && `<li class="mv-tile fd-tile">${icon('coin')}<small>Tip</small><b>${esc(tip)}</b></li>`,
  ].filter(Boolean);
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
  return `<section class="eatcard" id="qg-eat" aria-labelledby="fd-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('food')}</span><div><h3 id="fd-h-${c.id}">How eating works</h3><p>Ordering and paying in ${esc(c.country)}</p></div></header><ul class="fd-how">${how}</ul><ul class="mv-tiles fd-tiles">${tiles.join('')}</ul>${street}<h4 class="mv-sub">Diets</h4><ul class="fd-diets-list">${diets}</ul>${f.know ? `<p class="mv-tip">${icon('star')}<span>${esc(f.know)}</span></p>` : ''}<div class="fd-actions">${fdButton(c, 'btn small')}</div><p class="mv-fine">Checked ${esc(FD_CHECKED)} · ${external(f.url, 'Wikivoyage ↗')}</p></section>`;
}
