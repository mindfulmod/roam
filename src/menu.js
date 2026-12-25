// Read the menu. A menu in another script is one of the quiet stresses of eating abroad: you sit
// down, nothing on the page means anything, and you either point at random or leave hungry. Two
// small things fix most of it: knowing the handful of marks that say what is in a dish (chicken,
// pork, beef, fish, shrimp, veg, egg, spicy), and knowing the dishes every menu there has, by
// sight as well as by name.
//
// The sheet shows those marks big, as drawn pictures with the local word beside them, then the
// country's eight everyday dishes with what is in them. Picks from My food card (src/food.js)
// carry over: marks for what you don't eat are ringed, and dishes that usually have them sink to
// the end, faded. Japan gets its ticket machine, Korea its order screens. A tap on a dish opens
// pictures of it. Every sheet ends with the one tool that reads any menu: the camera translator.
//
// Data: data/menu.json langs{code:{chicken..spicy: [local, easy way to say it?], note?}} and
// countries{name:{dishes:[[local, latin, meaning, tags]], steps?:{title, rows, words?}}}, attached
// by build.mjs as c.menu (each dish with a photo from data/dish-photos.json gets a fifth field,
// [src, w, h, {t, a, u, l, lu} credit]) {spot:[{code,name,voice,w}], dishes?, steps?, safe?, checked}.
//
// Safe picks: when a diet makes most everyday dishes fade (every Thai one does for a vegetarian),
// the sheet opens with dishes that usually fit that diet ("Often fits", never "safe": we don't know
// the kitchen), as photos to point at, and the exact words to ask with (Thai "gin jay", Greek "nistísima"). countries[*].safe is
// {lang?, ask:{veg|vegan|halal|gf: [local, say, en] or a one-line note where it is easy},
// dishes:[[local, latin, meaning, tags, diets]]}; build adds the photo as the fifth field.

const MN_SPOT = [
  ['chicken', 'hen', 'Chicken'],
  ['pork', 'pig', 'Pork'],
  ['beef', 'cow', 'Beef'],
  ['fish', 'fish', 'Fish'],
  ['shell', 'shrimp', 'Shrimp'],
  ['veg', 'leaf', 'Veg'],
  ['egg', 'egg', 'Egg'],
  ['spicy', 'chili', 'Spicy'],
];
// Marks only for those who are allergic; the local words come from the food card's own.
const MN_NUTS = [
  ['peanut', 'peanut', 'Peanuts'],
  ['nuts', 'cashew', 'Nuts'],
];
const MN_EN = Object.fromEntries([...MN_SPOT, ...MN_NUTS].map(([k, , en]) => [k, en]));
const MN_ICON = Object.fromEntries([...MN_SPOT, ...MN_NUTS].map(([k, ic]) => [k, ic]));

// Which marks to watch for, from My food card: "meat" covers chicken, pork and beef.
function mnWatch() {
  const m = fdTable(),
    all = [...m.dont, ...m.allergic],
    w = new Set(all.filter((k) => MN_EN[k]));
  if (all.includes('meat')) ['chicken', 'pork', 'beef'].forEach((k) => w.add(k));
  return w;
}

// Diets for safe picks, from My food card: vegan beats veggie, and a veggie pick already keeps
// pork out, so halal only counts on its own.
const MN_DIETS = [
  ['veg', 'Veggie'],
  ['vegan', 'Vegan'],
  ['halal', 'Halal'],
  ['gf', 'Gluten-free'],
];
function mnNeeds() {
  const m = fdTable(),
    no = (k) => m.dont.includes(k) || m.allergic.includes(k),
    veg = no('meat') && no('fish'),
    out = [];
  if (veg) out.push(no('egg') && no('milk') ? 'vegan' : 'veg');
  if (!veg && (no('pork') || no('halal'))) out.push('halal');
  if (no('wheat')) out.push('gf');
  return out;
}
// The diets the sheet shows picks for: My food card's, until a chip on the sheet changes them.
let mnDiet = null;
function mnDietToggle(cid, key) {
  const now = new Set(mnDiet || mnNeeds());
  if (now.has(key)) now.delete(key);
  else {
    now.add(key);
    if (key === 'veg') now.delete('vegan');
    if (key === 'vegan') now.delete('veg');
  }
  mnDiet = MN_DIETS.map(([k]) => k).filter((k) => now.has(k));
  mnOpen(cid, $('.mn-sheet')?.dataset.code);
}

// One dish ticket: its photo, its local name big, what is in it, and its marks.
function mnDishLi(c, [local, latin, meaning, tags, pic], lang, no, credits) {
  const q = encodeURIComponent(`${latin || local} ${c.country} food`),
    has = tags.map((t) => MN_EN[t].toLowerCase()).join(', ');
  if (pic && !credits.some(([n]) => n === (latin || local))) credits.push([latin || local, pic[3]]);
  return `<li class="mn-dish${no ? ' mn-no' : ''}"><a href="https://www.google.com/search?tbm=isch&amp;q=${q}" target="_blank" rel="noopener noreferrer">${pic ? `<span class="mn-pic"><img class="photo" src="${esc(pic[0])}" width="${pic[1]}" height="${pic[2]}" alt="${esc(latin || local)}" loading="lazy" decoding="async" /></span>` : ''}<b${lang}>${esc(local)}</b>${latin ? `<span class="mn-latin">${esc(latin)}</span>` : ''}<small>${esc(meaning)}</small><span class="mn-tags" role="img" aria-label="${esc(has ? `Usually has: ${has}` : 'Varies')}${no ? (fdTable().many ? '. Not for everyone at your table' : '. Has something you don’t eat') : ''}">${tags
    .filter((t) => MN_SPOT.some(([k]) => k === t) || mnWatch().has(t))
    .map((t) => icon(MN_ICON[t]))
    .join(
      '',
    )}${no ? `<span class="mn-ban">${icon('ban')}</span>` : ''}</span><span class="sr-only">(opens pictures)</span></a></li>`;
}

// Safe picks: diet chips, the words to ask with, and dishes that fit every chosen diet.
function mnSafeHtml(c, sel, credits) {
  const sf = c.menu.safe,
    l = c.menu.spot.find((x) => x.code === sf.lang) || c.menu.spot[0],
    lang = ` lang="${esc(l.voice)}" dir="auto"`,
    easy = (k) => typeof sf.ask[k] === 'string';
  const chips = `<div class="chips mn-diets" role="group" aria-label="My diet">${MN_DIETS.map(([k, name]) => `<button type="button" class="chip${sel.includes(k) ? ' active' : ''}" aria-pressed="${sel.includes(k)}" data-action="menu-diet" data-id="${c.id}" data-key="${k}">${esc(name)}</button>`).join('')}</div>`;
  if (!sel.length)
    return `<section class="mn-safe"><h3 class="mn-sub">Often fits</h3>${chips}</section>`;
  const asks = sel
    .map((k) =>
      easy(k)
        ? `<p class="mn-note">${icon('check')}<span>${esc(sf.ask[k])}</span></p>`
        : `<p class="mn-ask"><b${lang}>${esc(sf.ask[k][0])}</b><small>${sf.ask[k][1] ? `${esc(sf.ask[k][1])} · ` : ''}${esc(sf.ask[k][2])}</small></p>`,
    )
    .join('');
  const watch = mnWatch(),
    fits = (d) =>
      !d[3].some((t) => watch.has(t)) &&
      sel.every((k) => easy(k) || d[5].includes(k) || (k === 'veg' && d[5].includes('vegan')));
  const dishes = sf.dishes.filter(fits);
  return `<section class="mn-safe on"><h3 class="mn-sub">Often fits</h3>${chips}<div class="mn-asks">${asks}</div><p class="mn-note mn-unsure">${icon('info')}<span>${esc(sel.includes('halal') && !easy('halal') ? 'No pork in the usual recipe. That doesn’t make it halal: ask about the meat, stock and sauce.' : 'The usual recipe, not a promise. Ask each time.')}</span></p>${dishes.length ? `<ul class="mn-dishes">${dishes.map((d) => mnDishLi(c, d, lang, false, credits)).join('')}</ul>` : `<p class="mn-none">${icon('info')}<span>No usual dish here. Show the words above.</span></p>`}</section>`;
}

// A dish without a mark is not a safe dish: said once, above the dishes, to anyone with an allergy.
function mnAllergyNote(allergic) {
  if (!allergic.length) return '';
  const blind = allergic.filter((k) => !MN_EN[k]).map((k) => FD_EN[k].toLowerCase());
  return `<p class="mn-note mn-care">${icon('shield')}<span><b>No mark doesn’t mean safe.</b> ${blind.length ? `We don’t mark ${esc(rdJoin(blind))}. ` : ''}Show your card for every dish.</span></p>`;
}

function mnButton(c, cls = 'btn light small') {
  return c.menu
    ? `<button class="${cls}" data-action="menu" data-id="${c.id}">${icon('list')} Read the menu</button>`
    : '';
}

function mnHtml(c, code) {
  const m = c.menu,
    l = m.spot.find((x) => x.code === code) || m.spot[0],
    lang = ` lang="${esc(l.voice)}" dir="auto"`,
    watch = mnWatch();
  const tabs =
    m.spot.length > 1
      ? `<div class="chips say-langs" role="group" aria-label="Language">${m.spot.map((x) => `<button class="chip${x === l ? ' active' : ''}" aria-pressed="${x === l}" data-action="menu" data-id="${c.id}" data-key="${esc(x.code)}">${esc(x.name)}</button>`).join('')}</div>`
      : '';
  // Peanut and nut marks sit first for those who are allergic, in the words of the food card.
  const fw = fdLang(c, l.code)?.code === l.code ? fdLang(c, l.code).f : null,
    allergic = fdTable().allergic,
    nuts = MN_NUTS.filter(([k]) => allergic.includes(k) && fw?.[k]).map(
      ([k, ic, en]) =>
        `<li class="mn-spot mn-watch mn-wide">${icon(ic)}<span><b${lang}>${esc(fw[k])}</b><small>${esc(en)}</small></span></li>`,
    );
  const spot = MN_SPOT.map(([k, ic, en]) => {
    const [local, sound] = l.w[k],
      w = watch.has(k);
    return `<li class="mn-spot${w ? ' mn-watch' : ''}">${icon(ic)}<span><b${lang}>${local
      .split(' · ')
      .map((v) => `<span class="mn-v">${esc(v)}</span>`)
      .join(
        ' · ',
      )}</b><small>${sound ? `${esc(sound)} · ` : ''}${esc(en)}${w ? '<span class="sr-only"> (you don’t eat this)</span>' : ''}</small></span></li>`;
  }).join('');
  const note = l.w.note
    ? `<p class="mn-note">${icon('info')}<span>${esc(l.w.note)}</span></p>`
    : '';
  // Dishes: the ones fine for you first; the rest faded at the end, in their usual order.
  const credits = [],
    sel = mnDiet || mnNeeds(),
    safe = m.safe ? mnSafeHtml(c, sel, credits) : '';
  const dishes = (m.dishes || [])
    .map((d, i) => ({ d, i, no: d[3].some((t) => watch.has(t)) }))
    .sort((a, b) => a.no - b.no || a.i - b.i)
    .map(({ d, no }) => mnDishLi(c, d, lang, no, credits))
    .join('');
  const st = m.steps;
  const steps = st
    ? `<section class="mn-steps"><h3>${esc(st.title)}</h3><ol>${st.rows.map(([ic, t]) => `<li>${icon(ic)}<span>${esc(t)}</span></li>`).join('')}</ol>${st.words?.length ? `<ul class="mn-words">${st.words.map(([w, s, en]) => `<li><b${lang}>${esc(w)}</b><small>${esc(s)} · ${esc(en)}</small></li>`).join('')}</ul>` : ''}</section>`
    : '';
  // Someone with a diet sees their safe picks first; everyone else finds the chips after the dishes.
  return `<div class="mn-sheet" data-code="${esc(l.code)}"><h2>Read the menu</h2>${tabs}${sel.length ? safe : ''}<h3 class="mn-sub">Spot these</h3><ul class="mn-spots">${nuts.join('')}${spot}</ul>${note}${mnAllergyNote(allergic)}${dishes ? `<h3 class="mn-sub">On most menus</h3><ul class="mn-dishes mn-usual">${dishes}</ul>` : ''}${sel.length ? '' : safe}${steps}<p class="mn-cam">${icon('camera')}<span>Google Translate’s camera reads any menu. Get ${esc(l.name)} offline first.</span></p><div class="fd-actions">${fdButton(c)}</div><p class="fd-fine">Usual recipes; every kitchen differs. Checked ${esc(m.checked || '')}.</p>${credits.length ? `<details class="mn-credits"><summary>Photo credits</summary><ul>${credits.map(([n, k]) => `<li><b>${esc(n)}</b>: ${commonsCredit(k.t, k.a, k.u, k.l, k.lu, 'resized')}</li>`).join('')}</ul></details>` : ''}</div>`;
}

function mnOpen(cid, code) {
  const c = C[cid];
  if (!c?.menu) return;
  const at = $('.mn-sheet');
  if (!at) mnDiet = null;
  const html = mnHtml(c, code);
  if (at) at.outerHTML = html;
  else showModal(html, 'Read the menu');
}
