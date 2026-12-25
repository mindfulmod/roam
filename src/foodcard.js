// The food card to show in a restaurant, and choosing what goes on it (food, fd-edit). What pages,
// menus and day plans read of it is in src/food.js.
// Part of the last script (TAP_FILES in scripts/app-files.mjs).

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
// Arabic and Hebrew read right to left: the whole card turns, English lines stay left to right.
const fdRtl = (l) => /^(ar|he|fa|ur)\b/.test(l?.code || '');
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
function fdTranslate(c, text) {
  const l = (c.say || [])[0];
  if (!l) return '';
  const tl = l.code === 'zh-TW' ? 'zh-TW' : l.code === 'yue' ? 'zh-TW' : l.code.split('-')[0];
  return `https://translate.google.com/?sl=en&tl=${encodeURIComponent(tl)}&text=${encodeURIComponent(text)}&op=translate`;
}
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
