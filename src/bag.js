// Food in your bag: the jerky from home, the cheese bought in Paris, the apple from the plane.
// At some borders a forgotten snack means a fine on the spot (NZ$400 in New Zealand, NT$200,000
// for pork in Taiwan) or worse, and the EU and UK turn back meat and cheese from outside.
//
// - Practical tab (Arriving): "Food in your bag" where the rules are worth knowing. Drawn tiles
//   for meat, cheese and milk, fruit and veg, and, where every bite must be declared, the fine.
//   Then the country line and the island or state line (Galápagos, Hawaii).
// - Ready to go: "Snacks in your bag" when a trip country wants all food declared.
//
// Data: data/bag.json countries{name:{lvl 1|2, meat, dairy, fruit, fine?, note?}}, cities{id:
// line}, built in as const BAG (small, late only).

const BG = typeof BAG !== 'undefined' ? BAG : { countries: {}, cities: {} };
const bgInfo = (c) => (c ? BG.countries[c.country] || null : null);
const bgHas = (c) => !!(bgInfo(c) || BG.cities?.[c?.id]);

const bgSvg = (body) =>
  `<svg class="bg-pic" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
const BG_PICS = {
  // A drumstick.
  meat: bgSvg(
    '<path d="M16 32c-5-6-3-17 6-21s19 1 19 10-7 14-15 14c-4 0-7-1-10-3z"/><path d="M24 19c3-2 7-2 9 1" class="bg-acc"/><path d="M16 32l-6 6a3 3 0 1 1-3-3 3 3 0 1 1 3-3l6-6" class="bg-acc"/>',
  ),
  // A wedge of cheese.
  dairy: bgSvg(
    '<path d="M6 30 30 12l12 6v14H6z"/><path d="M6 30h36"/><circle cx="16" cy="36" r="2" class="bg-acc"/><circle cx="30" cy="25" r="2.5" class="bg-acc"/>',
  ),
  // An apple with a leaf.
  fruit: bgSvg(
    '<path d="M24 16c-4-3-14-3-14 9 0 9 6 15 10 15 2 0 3-1 4-1s2 1 4 1c4 0 10-6 10-15 0-12-10-12-14-9z"/><path d="M24 16c0-4 1-7 4-9"/><path d="M26 11c3-3 7-3 9-1-2 3-6 3-9 1z" class="bg-acc"/>',
  ),
  // A form with a ticked box.
  form: bgSvg(
    '<rect x="10" y="6" width="28" height="36" rx="3"/><path d="M16 15h16M16 21h10"/><rect x="16" y="28" width="8" height="8" rx="1.5" class="bg-acc"/><path d="m17 32 2 2 5-6" class="bg-acc"/>',
  ),
};
// [tile word, warn]
const BG_WORD = {
  no: ['Leave it home', true],
  declare: ['Declare it', false],
  ok: ['Usually fine', false],
};

function bgTile(pic, title, note, warn) {
  return `<li class="bg-tile${warn ? ' bg-tw' : ''}">${BG_PICS[pic]}<b>${esc(title)}</b><small>${esc(note)}</small></li>`;
}

function bagHtml(c) {
  if (!bgHas(c)) return '';
  const x = bgInfo(c);
  const city = BG.cities?.[c.id];
  let tiles = '';
  if (x) {
    const t = [
      bgTile('meat', 'Meat', ...BG_WORD[x.meat]),
      bgTile('dairy', 'Cheese and milk', ...BG_WORD[x.dairy]),
      bgTile('fruit', 'Fruit and veg', ...BG_WORD[x.fruit]),
    ];
    if (x.lvl >= 2)
      t.push(bgTile('form', 'Declare all food', x.fine || 'Fines if you don’t', true));
    else t.push(bgTile('form', 'From outside Europe', 'Eat it or bin it before customs'));
    tiles = `<ul class="bg-tiles">${t.join('')}</ul>`;
  }
  const lines = [
    x?.note,
    x?.lvl === 1 && 'Fresh fruit needs papers, except bananas, pineapples, coconuts and dates.',
    city,
  ]
    .filter(Boolean)
    .map((t) => `<p class="bg-line">${icon('info')}<span>${esc(t)}</span></p>`)
    .join('');
  const warn =
    x?.lvl >= 2
      ? `<p class="bg-line bg-warn">${icon('shield')}<span>Not sure? Tick yes and show it. Declared food may be taken, but not fined.</span></p>`
      : '';
  const where = x ? `at the border in ${esc(c.country)}` : `on the way in and out`;
  return `<section class="bgcard" id="qg-bag" aria-labelledby="bg-h-${c.id}"><header class="mv-head"><span class="mv-badge" aria-hidden="true">${icon('bag')}</span><div><h3 id="bg-h-${c.id}">Food in your bag</h3><p>Snacks ${where}</p></div></header>${tiles}${warn}${lines}<p class="mv-fine">Checked ${esc(BG.checked || 'Dec 2026')}</p></section>`;
}

function bgFact(c) {
  if (!bgHas(c)) return '';
  const x = bgInfo(c);
  if (!x) return prLines('Bags checked for fruit');
  return prLines(
    x.lvl >= 2 ? 'Declare all food' : 'No meat or cheese from home',
    x.lvl >= 2 && x.meat === 'no' ? 'No meat' : '',
  );
}

// --------------------------------------------------------------------------- Ready to go
// Trip countries that want every bite declared, each once.
function bgReadyRow() {
  const seen = new Map();
  for (const id of S.trip) {
    const c = C[id],
      x = bgInfo(c);
    if (x && x.lvl >= 2 && !seen.has(c.country)) seen.set(c.country, c);
  }
  const all = [...seen.values()];
  if (!all.length) return null;
  const names = `${listNames(all.slice(0, 2).map((c) => c.country))}${all.length > 2 ? ` +${all.length - 2}` : ''}`;
  const more = `<ul class="ez-rows bg-ready">${all
    .map((c) => {
      const x = bgInfo(c);
      return `<li><span class="sl-rc"><b>${esc(c.country)}</b><small>${esc(x.fine || 'Declare all food')}</small></span><button class="inline-link" data-action="qg-jump" data-id="${c.id}" data-key="bag">Food in your bag</button></li>`;
    })
    .join('')}</ul>`;
  return {
    id: 'bag',
    ico: 'bag',
    title: 'Snacks in your bag',
    short: `Declare all food in ${names}`,
    more,
  };
}
